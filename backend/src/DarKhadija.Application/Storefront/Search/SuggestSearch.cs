using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Storefront.Products;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Search;

public sealed record SuggestedProduct(
    int Id, string Slug, string Name, CardImage? Image, decimal Price, decimal? CompareAtPrice);

public sealed record SuggestedCategory(string Slug, string Name);

/// <param name="Categories">Those that match, or the first main ones when there is no text or nothing was found.</param>
/// <param name="Popular">Texts the shop's team chose; never what other shoppers typed (008 FR-012).</param>
/// <param name="DidYouMean">The corrected text, when it added products.</param>
public sealed record SearchSuggestions(
    IReadOnlyList<SuggestedProduct> Products, IReadOnlyList<SuggestedCategory> Categories,
    IReadOnlyList<string> Popular, string? DidYouMean);

/// <summary>
/// What the search overlay shows while she types (008 FR-004). Nothing is refused: a long text is cut and one that
/// says nothing counts as none.
/// </summary>
public sealed record SuggestSearch(Language Language, string? Text) : IQuery<SearchSuggestions>;

internal sealed class SuggestSearchHandler(IAppDbContext db, ICacheService cache, ISearchService search, IClock clock)
    : IQueryHandler<SuggestSearch, SearchSuggestions>
{
    private const int MaxProducts = 6;

    private const int MaxCategories = 3;

    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(2);

    public async Task<Result<SearchSuggestions>> HandleAsync(SuggestSearch query, CancellationToken cancellationToken)
    {
        var selection = (await ProductSelection.FindAsync(
            db, cache, clock, new ProductFilter { Text = query.Text }, cancellationToken)).Value;
        var lang = query.Language == Language.En ? "en" : "ar";
        return await cache.GetOrCreateAsync(
            $"search:suggest:{selection.Hash()}:{lang}",
            token => ReadAsync(query, selection, token),
            [CacheTags.Catalog],
            Lifetime,
            cancellationToken);
    }

    private async Task<SearchSuggestions> ReadAsync(SuggestSearch query, ProductSelection selection, CancellationToken cancellationToken)
    {
        var selected = await selection.LoadAsync(search, cancellationToken);
        IReadOnlyList<SuggestedProduct> products = [];
        IReadOnlyList<FilterCategory> categories = [];
        if (SearchPhrase.Parse(query.Text) is { } phrase)
        {
            var ids = await selected.ByRelevanceAsync(cancellationToken);
            products = await ProductsAsync([.. ids.Take(MaxProducts)], query.Language, cancellationToken);
            categories = await MatchingAsync(phrase, selected, cancellationToken);
        }

        // The tree order keeps children beside their main category; here every main one leads.
        var shown = products.Count == 0 && categories.Count == 0
            ? selected.Options.Categories.Where(category => category.ParentId is null)
            : categories.OrderBy(category => category.ParentId is not null);
        var popular = await db.PopularSearches.AsNoTracking()
            .OrderBy(text => text.DisplayOrder).ThenBy(text => text.Id).Select(text => text.Text).ToListAsync(cancellationToken);
        return new SearchSuggestions(
            products,
            [.. shown.Take(MaxCategories).Select(category => new SuggestedCategory(category.Slug, category.Name(query.Language)))],
            [.. popular.Select(text => text.In(query.Language))],
            selected.Matches?.CorrectedText);
    }

    /// <summary>In tree order. The corrected text is tried when nothing matches what she typed.</summary>
    private async Task<IReadOnlyList<FilterCategory>> MatchingAsync(
        SearchPhrase phrase, SelectedProducts selected, CancellationToken cancellationToken)
    {
        var ids = await search.FindCategoriesAsync(phrase, cancellationToken);
        if (ids.Count == 0 && SearchPhrase.Parse(selected.Matches?.CorrectedText) is { } corrected)
        {
            ids = await search.FindCategoriesAsync(corrected, cancellationToken);
        }

        return [.. selected.Options.Categories.Where(category => ids.Contains(category.Id))];
    }

    private async Task<IReadOnlyList<SuggestedProduct>> ProductsAsync(
        List<int> ids, Language language, CancellationToken cancellationToken)
    {
        var english = language == Language.En;
        var rows = await db.Products.AsNoTracking().Where(product => ids.Contains(product.Id)).Select(product => new
        {
            product.Id,
            product.Slug,
            Name = english ? product.NameEn : product.NameAr,
            product.Price,
            product.CompareAtPrice,
            Image = db.ProductImages.Where(image => image.ProductId == product.Id)
                .OrderBy(image => image.DisplayOrder).ThenBy(image => image.Id)
                .Select(image => new CardImage(image.Url, image.Width, image.Height, image.Lqip, english ? image.AltEn : image.AltAr))
                .FirstOrDefault(),
        }).ToListAsync(cancellationToken);
        return [.. rows.OrderBy(row => ids.IndexOf(row.Id)).Select(row => new SuggestedProduct(
            row.Id, row.Slug.Value, row.Name!, row.Image, row.Price.Amount, row.CompareAtPrice?.Amount))];
    }
}
