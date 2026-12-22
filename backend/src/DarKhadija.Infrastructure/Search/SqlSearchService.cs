using System.Linq.Expressions;
using System.Security.Cryptography;
using System.Text;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Search;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Query;

namespace DarKhadija.Infrastructure.Search;

/// <summary>Search on our own word table (specs/008-search-filters-sort/plan.md, Query algorithm).</summary>
internal sealed class SqlSearchService(IAppDbContext db, ICacheService cache) : ISearchService
{
    private static readonly TimeSpan MatchesLifetime = TimeSpan.FromMinutes(2);

    private static readonly TimeSpan SynonymsLifetime = TimeSpan.FromMinutes(5);

    private static readonly TimeSpan ShopWordsLifetime = TimeSpan.FromMinutes(5);

    /// <summary>With fewer direct matches than this, a misspelled word is corrected.</summary>
    private const int Enough = 3;

    /// <summary>Enough names to find how the shop writes a corrected word.</summary>
    private const int NamesToRead = 20;

    public Task<SearchMatches> FindAsync(SearchPhrase phrase, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(phrase);

        // Hashed: a key must not carry what someone typed, nor grow with it.
        var key = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(phrase.Text)));
        return cache.GetOrCreateAsync(
            $"search:matches:{key}", token => ReadAsync(phrase, token), [CacheTags.Catalog], MatchesLifetime, cancellationToken);
    }

    public async Task<IReadOnlyList<int>> FindCategoriesAsync(SearchPhrase phrase, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(phrase);
        var categories = await db.Categories.AsNoTracking().VisibleToShoppers()
            .Select(category => new { category.Id, category.Name }).ToListAsync(cancellationToken);
        var synonyms = await SynonymsAsync(cancellationToken);
        var words = phrase.Words.Select(synonyms.Alternatives).ToList();
        return [.. categories
            .Where(category =>
            {
                // Stored words of products also have a form without the article, so a name must too.
                var terms = SearchWords.Of(category.Name.Ar).Concat(SearchWords.Of(category.Name.En)).SelectMany(SearchWords.Forms).ToList();
                return words.All(alternatives => terms.Exists(term => StartsWithAny(term, alternatives)));
            })
            .Select(category => category.Id)];
    }

    private async Task<SearchMatches> ReadAsync(SearchPhrase phrase, CancellationToken cancellationToken)
    {
        var synonyms = await SynonymsAsync(cancellationToken);
        var direct = await MatchAsync(phrase, synonyms, cancellationToken);
        if (direct.Count >= Enough || Correct(phrase, synonyms, await ShopWordsAsync(cancellationToken)) is not { } corrected)
        {
            return new SearchMatches(direct, direct.Count, null);
        }

        var found = direct.Select(hit => hit.ProductId).ToHashSet();
        var added = (await MatchAsync(corrected, synonyms, cancellationToken)).Where(hit => !found.Contains(hit.ProductId)).ToList();
        return added.Count == 0
            ? new SearchMatches(direct, direct.Count, null)
            : new SearchMatches([.. direct, .. added], direct.Count, await AsWrittenAsync(corrected, added, cancellationToken));
    }

    /// <summary>
    /// The corrected text is shown to her, so its words take the spelling of the products it found: سهرة, not the
    /// stored سهره.
    /// </summary>
    private async Task<string> AsWrittenAsync(SearchPhrase corrected, List<SearchHit> added, CancellationToken cancellationToken)
    {
        var ids = added.Take(NamesToRead).Select(hit => hit.ProductId).ToList();
        var names = await (
            from product in db.Products.AsNoTracking()
            join category in db.Categories on product.CategoryId equals category.Id
            where ids.Contains(product.Id)
            select new { product.NameAr, product.NameEn, Category = category.Name }).ToListAsync(cancellationToken);
        return SearchWords.AsWritten(
            corrected.Text, names.SelectMany(name => new[] { name.NameAr, name.NameEn, name.Category.Ar, name.Category.En }));
    }

    /// <summary>
    /// The visible products that have every word, best first. The words are read from their index and put together
    /// here: as subqueries or joins, SQL Server guesses their sizes wrong and takes seconds for two common words.
    /// </summary>
    private async Task<IReadOnlyList<SearchHit>> MatchAsync(
        SearchPhrase phrase, Synonyms synonyms, CancellationToken cancellationToken)
    {
        var words = phrase.Words.Select(synonyms.Alternatives).ToList();
        var rows = await db.ProductSearchTerms.AsNoTracking()
            .Where(StartsWithAny([.. words.SelectMany(alternatives => alternatives).Distinct()]))
            .Select(term => new { term.ProductId, term.Term, term.Source })
            .ToListAsync(cancellationToken);

        // The strongest source of each word, for the products that have them all.
        var sources = new Dictionary<int, SearchTermSource?[]>();
        foreach (var row in rows)
        {
            if (!sources.TryGetValue(row.ProductId, out var strongest))
            {
                sources[row.ProductId] = strongest = new SearchTermSource?[words.Count];
            }

            for (var word = 0; word < words.Count; word++)
            {
                if ((strongest[word] is not { } known || row.Source < known) && StartsWithAny(row.Term, words[word]))
                {
                    strongest[word] = row.Source;
                }
            }
        }

        int[] ids = [.. sources.Where(found => !found.Value.Contains(null)).Select(found => found.Key)];
        if (ids.Length == 0)
        {
            return [];
        }

        // One JSON parameter, as in SelectedProducts.
        var products = await db.Products.AsNoTracking().VisibleToShoppers(db.Categories)
            .Where(product => EF.Parameter(ids).Contains(product.Id))
            .Select(product => new
            {
                product.Id,
                product.SearchNameAr,
                product.SearchNameEn,
                product.IsBestSeller,
                product.PublishedAt,
            }).ToListAsync(cancellationToken);
        return SearchRank.Order(phrase.Text, products.Select(product => new SearchCandidate(
            product.Id, product.SearchNameAr, product.SearchNameEn,
            [.. sources[product.Id].Select(source => source!.Value)], product.IsBestSeller, product.PublishedAt)));
    }

    /// <summary>
    /// The phrase with each word the shop does not use replaced by the closest one it does, or null when there
    /// is nothing to replace or nothing close. A word only a description has does not count as used: a mistake
    /// in one description must not stop the correction.
    /// </summary>
    private static SearchPhrase? Correct(SearchPhrase phrase, Synonyms synonyms, IReadOnlyList<ShopWord> shopWords)
    {
        var corrections = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var word in phrase.Words)
        {
            var alternatives = synonyms.Alternatives(word);
            if (shopWords.Any(used => StartsWithAny(used.Word, alternatives)))
            {
                continue;
            }

            if (SpellingMatcher.Closest(word, shopWords) is { } closest)
            {
                corrections[word.Text] = closest;
            }
        }

        return corrections.Count == 0 ? null : phrase.Replace(corrections);
    }

    /// <summary>The words of names, keywords and attributes of products she may see: a correction may be shown to her.</summary>
    private async Task<IReadOnlyList<ShopWord>> ShopWordsAsync(CancellationToken cancellationToken) =>
        (await cache.GetOrCreateAsync(
            "search:shop-words",
            async token =>
            {
                var visible = db.Products.AsNoTracking().VisibleToShoppers(db.Categories).Select(product => product.Id);
                return new ShopWords(await db.ProductSearchTerms
                    .Where(term => term.Source != SearchTermSource.Description && visible.Contains(term.ProductId))
                    .GroupBy(term => term.Term)
                    .Select(word => new ShopWord(word.Key, word.Count()))
                    .ToListAsync(token));
            },
            [CacheTags.Catalog],
            ShopWordsLifetime,
            cancellationToken)).Words;

    private Task<Synonyms> SynonymsAsync(CancellationToken cancellationToken) => cache.GetOrCreateAsync(
        "search:synonyms",
        async token => new Synonyms([.. (await db.SynonymGroups.AsNoTracking().ToListAsync(token))
            .Select(group => group.Words.Select(word => word.NormalizedWord).ToList())]),
        [CacheTags.Catalog],
        SynonymsLifetime,
        cancellationToken);

    private static bool StartsWithAny(string term, IReadOnlyList<string> starts) =>
        starts.Any(start => term.StartsWith(start, StringComparison.Ordinal));

    /// <summary>One LIKE 'start%' for each, which the index on Term can answer; a list parameter could not use it.</summary>
    private static Expression<Func<ProductSearchTerm, bool>> StartsWithAny(IReadOnlyList<string> starts)
    {
        var parameter = Expression.Parameter(typeof(ProductSearchTerm), "term");
        var body = starts
            .Select(start => (Expression<Func<ProductSearchTerm, bool>>)(term => term.Term.StartsWith(start)))
            .Select(each => ReplacingExpressionVisitor.Replace(each.Parameters[0], parameter, each.Body))
            .Aggregate(Expression.OrElse);
        return Expression.Lambda<Func<ProductSearchTerm, bool>>(body, parameter);
    }

    /// <summary>The dashboard's groups of words that mean the same (008 FR-013).</summary>
    [System.ComponentModel.ImmutableObject(true)]
    private sealed record Synonyms(IReadOnlyList<IReadOnlyList<string>> Groups)
    {
        /// <summary>What a typed word may be found as: itself, without its article, and its synonyms.</summary>
        public IReadOnlyList<string> Alternatives(SearchWord word)
        {
            // A group's words are kept without their article, the last of the forms.
            var plain = word.Forms[^1];
            var same = Groups.FirstOrDefault(group => group.Contains(plain, StringComparer.Ordinal)) ?? [];
            return [.. word.Forms.Concat(same).Distinct(StringComparer.Ordinal)];
        }
    }

    [System.ComponentModel.ImmutableObject(true)]
    private sealed record ShopWords(IReadOnlyList<ShopWord> Words);
}
