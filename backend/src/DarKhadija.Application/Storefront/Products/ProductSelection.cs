using System.Security.Cryptography;
using System.Text;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Products;

/// <summary>
/// The scope of a <see cref="ProductFilter"/>, found: what its cached answers are called and which changes clear
/// them. The rest is only read when the answer is not cached, by <see cref="LoadAsync"/>.
/// </summary>
internal sealed class ProductSelection
{
    private static readonly TimeSpan ScopeLifetime = TimeSpan.FromMinutes(5);

    private readonly IAppDbContext _db;
    private readonly ICacheService _cache;
    private readonly ProductFilter _filter;
    private readonly DateOnly _today;

    private ProductSelection(IAppDbContext db, ICacheService cache, ProductFilter filter, ProductListScope? scope, DateOnly today)
    {
        (_db, _cache, _filter, _today) = (db, cache, filter, today);
        Scope = scope;
        Tags = [CacheTags.Catalog, CacheTags.Settings, .. scope?.CategoryIds.Select(CacheTags.Category) ?? []];
        if (filter.Kind == ProductListKind.BestSellers)
        {
            Tags.Add(CacheTags.BestSellers);
        }
    }

    public ProductListScope? Scope { get; }

    public List<string> Tags { get; }

    /// <summary>Fails when the category page does not exist.</summary>
    public static async Task<Result<ProductSelection>> FindAsync(
        IAppDbContext db, ICacheService cache, IClock clock, ProductFilter filter, CancellationToken cancellationToken)
    {
        ProductListScope? scope = null;
        if (filter.Category is { } slug)
        {
            // Category saves and reorders send `catalog`, so the scope may live as long as the lists.
            scope = (await cache.GetOrCreateAsync(
                $"products:scope:{slug}",
                async token => new FoundScope(await ProductListScope.FindAsync(db, Slug.Create(slug).Value, token)),
                [CacheTags.Catalog],
                ScopeLifetime,
                cancellationToken)).Scope;
            if (scope is null)
            {
                return CatalogErrors.CategoryNotFound;
            }
        }

        return new ProductSelection(db, cache, filter, scope, CairoTime.DateAt(clock.UtcNow));
    }

    /// <summary>Hashed: a key must not carry what someone typed, nor grow with it.</summary>
    /// <param name="more">What else changes the answer, such as the sort.</param>
    public string Hash(params object[] more) => Convert.ToHexStringLower(
        SHA256.HashData(Encoding.UTF8.GetBytes(string.Join('|', [_filter.Key(_today), .. more]))))[..32];

    public async Task<SelectedProducts> LoadAsync(ISearchService search, CancellationToken cancellationToken) => new(
        _db, _filter, Scope, _today,
        await FilterOptions.GetAsync(_db, _cache, cancellationToken),
        await FindTagAsync(cancellationToken),
        _filter.Phrase is { } phrase ? await search.FindAsync(phrase, cancellationToken) : null);

    private async Task<ListedTag?> FindTagAsync(CancellationToken cancellationToken)
    {
        if (_filter.Tag is null)
        {
            return null;
        }

        var slug = Slug.Create(_filter.Tag).Value;
        return await _db.Tags.AsNoTracking().Where(tag => tag.Slug == slug && tag.IsActive)
            .Select(tag => new ListedTag(tag.Id, tag.Name.Ar, tag.Name.En)).SingleOrDefaultAsync(cancellationToken);
    }

    /// <summary>A cached lookup that may have found nothing.</summary>
    private sealed record FoundScope(ProductListScope? Scope);
}

/// <summary>The active tag a listing is of.</summary>
internal sealed record ListedTag(int Id, string NameAr, string NameEn)
{
    public string Name(Language language) => language == Language.En ? NameEn : NameAr;
}

/// <summary>The products of a <see cref="ProductFilter"/>. The only place its rules are turned into queries.</summary>
internal sealed class SelectedProducts(
    IAppDbContext db, ProductFilter filter, ProductListScope? scope, DateOnly today, FilterOptions options,
    ListedTag? tag, SearchMatches? matches)
{
    private readonly List<int> _categoryIds = options.CategoryIds(filter.Categories);
    private readonly List<int> _typeIds = FilterOptions.Ids(options.Types, filter.Types);
    private readonly List<int> _ageIds = FilterOptions.Ids(options.Ages, filter.Ages);
    private readonly List<int> _colorIds = FilterOptions.Ids(options.Colors, filter.Colors);
    private readonly List<int> _sizeIds = options.SizeIds(filter.Sizes);
    private readonly List<int> _materialIds = FilterOptions.Ids(options.Materials, filter.Materials);
    private readonly List<int> _occasionIds = FilterOptions.Ids(options.Occasions, filter.Occasions);
    private readonly List<int> _seasonIds = FilterOptions.Ids(options.Seasons, filter.Seasons);
    private readonly List<int> _fitIds = FilterOptions.Ids(options.Fits, filter.Fits);
    private readonly int[] _found = [.. matches?.Hits.Select(hit => hit.ProductId) ?? []];

    public FilterOptions Options => options;

    public DateOnly Today => today;

    /// <summary>Set when the listing is of a tag that shoppers may see.</summary>
    public ListedTag? Tag => tag;

    /// <summary>Set when the listing is of a text.</summary>
    public SearchMatches? Matches => matches;

    /// <summary>Whether she chose anything in this group.</summary>
    public bool IsChosen(FilterGroup group) => group switch
    {
        FilterGroup.None => false,
        FilterGroup.Category => filter.Categories.Count > 0,
        FilterGroup.Type => filter.Types.Count > 0,
        FilterGroup.Age => filter.Ages.Count > 0,
        FilterGroup.Color => filter.Colors.Count > 0,
        FilterGroup.Size => filter.Sizes.Count > 0,
        FilterGroup.Material => filter.Materials.Count > 0,
        FilterGroup.Occasion => filter.Occasions.Count > 0,
        FilterGroup.Season => filter.Seasons.Count > 0,
        FilterGroup.Fit => filter.Fits.Count > 0,
        FilterGroup.Price => filter.MinPrice is not null || filter.MaxPrice is not null,
        FilterGroup.Rating => filter.MinRating is not null,
        FilterGroup.InStock => filter.InStock == true,
        FilterGroup.OnSale => filter.OnSale == true,
        FilterGroup.IsNew => filter.IsNew == true,
        FilterGroup.BestSeller => filter.BestSeller == true,
        _ => throw new ArgumentOutOfRangeException(nameof(group)),
    };

    /// <summary>The products every filter lets through, or every filter but one group.</summary>
    public IQueryable<Product> Products(FilterGroup except = FilterGroup.None)
    {
        var products = ProductsOfAnyChoice(except);
        if (!NeedsChoice(except))
        {
            return products;
        }

        var choices = Choices(except);
        return products.Where(product => choices.Any(choice => choice.ProductId == product.Id));
    }

    /// <summary>Whether a filter other than this group asks for a choice in stock, so that every product has one.</summary>
    public bool NeedsChoice(FilterGroup except) =>
        new[] { FilterGroup.Color, FilterGroup.Size, FilterGroup.InStock }.Any(group => group != except && IsChosen(group));

    /// <summary>
    /// The same without colour, size and stock, for a query that joins <see cref="Choices"/> and so asks for them already.
    /// </summary>
    public IQueryable<Product> ProductsOfAnyChoice(FilterGroup except)
    {
        bool On(FilterGroup group) => group != except && IsChosen(group);

        var products = InScope();
        if (On(FilterGroup.Category))
        {
            products = products.Where(product => _categoryIds.Contains(product.CategoryId));
        }

        if (On(FilterGroup.Type))
        {
            products = products.Where(product => _typeIds.Contains(product.ProductTypeId));
        }

        if (On(FilterGroup.Age))
        {
            products = products.Where(product => _ageIds.Contains(product.AgeGroupId));
        }

        if (On(FilterGroup.Material))
        {
            products = products.Where(product => product.MaterialId != null && _materialIds.Contains(product.MaterialId.Value));
        }

        if (On(FilterGroup.Season))
        {
            products = products.Where(product => product.SeasonId != null && _seasonIds.Contains(product.SeasonId.Value));
        }

        if (On(FilterGroup.Fit))
        {
            products = products.Where(product => product.FitId != null && _fitIds.Contains(product.FitId.Value));
        }

        if (On(FilterGroup.Occasion))
        {
            products = products.Where(product => EF.Property<IEnumerable<ProductOccasion>>(product, "_occasions")
                .Any(link => _occasionIds.Contains(link.OccasionId)));
        }

        if (On(FilterGroup.Price))
        {
            if (filter.MinPrice is { } lowest)
            {
                var min = Money.Create(lowest).Value;
                products = products.Where(product => product.Price >= min);
            }

            if (filter.MaxPrice is { } highest)
            {
                var max = Money.Create(highest).Value;
                products = products.Where(product => product.Price <= max);
            }
        }

        if (On(FilterGroup.Rating))
        {
            products = products.Where(product =>
                product.Rating.Count >= ProductFilter.MinRatings && product.Rating.Average >= filter.MinRating);
        }

        // The same rules as ProductBadges: Sale is an old price above the price, New lasts to the end of NewUntil in Cairo.
        if (On(FilterGroup.OnSale))
        {
            products = products.Where(product => product.CompareAtPrice != null && product.CompareAtPrice > product.Price);
        }

        if (On(FilterGroup.IsNew))
        {
            products = products.Where(product => product.NewUntil != null && product.NewUntil >= today);
        }

        return On(FilterGroup.BestSeller) ? products.Where(product => product.IsBestSeller) : products;
    }

    /// <summary>Choices in stock of the chosen colours and sizes: one choice must have both (FR-006a).</summary>
    public IQueryable<ProductVariant> Choices(FilterGroup except = FilterGroup.None)
    {
        var choices = db.ProductVariants.AsNoTracking()
            .Where(choice => choice.IsActive && !choice.IsRetired && choice.StockQuantity > 0);
        if (except != FilterGroup.Color && IsChosen(FilterGroup.Color))
        {
            choices = choices.Where(choice => choice.ColorId != null && _colorIds.Contains(choice.ColorId.Value));
        }

        return except != FilterGroup.Size && IsChosen(FilterGroup.Size)
            ? choices.Where(choice => choice.SizeId != null && _sizeIds.Contains(choice.SizeId.Value))
            : choices;
    }

    /// <summary>All of them, the best match for the text first, sold-out ones last (006 Clarifications Q3).</summary>
    public async Task<IReadOnlyList<int>> ByRelevanceAsync(CancellationToken cancellationToken)
    {
        var rows = await Products().Select(product => new
        {
            product.Id,
            SoldOut = !product.Variants.Any(variant => variant.IsActive && !variant.IsRetired && variant.StockQuantity > 0),
        }).ToListAsync(cancellationToken);
        var place = _found.Index().ToDictionary(found => found.Item, found => found.Index);
        return [.. rows.OrderBy(row => row.SoldOut).ThenBy(row => place[row.Id]).Select(row => row.Id)];
    }

    private IQueryable<Product> InScope()
    {
        var visible = db.Products.AsNoTracking().VisibleToShoppers(db.Categories);
        var products = filter.Kind switch
        {
            ProductListKind.New => visible.Where(product => product.PublishedAt != null),
            ProductListKind.BestSellers => db.BestSellers(),
            _ => visible,
        };
        if (scope is not null)
        {
            var categoryIds = scope.CategoryIds.ToArray();
            products = products.Where(product => categoryIds.Contains(product.CategoryId));
        }

        if (filter.Tag is not null)
        {
            // No tag has the id 0, so an unknown one lists nothing.
            var tagId = tag?.Id ?? 0;
            products = products.Where(product => EF.Property<IEnumerable<ProductTag>>(product, "_tags").Any(link => link.TagId == tagId));
        }

        // One JSON parameter: a text may find more products than a query can have parameters.
        return matches is null ? products : products.Where(product => EF.Parameter(_found).Contains(product.Id));
    }
}
