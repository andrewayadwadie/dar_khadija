using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Products;

/// <summary>The orders a shopper can choose (plan.md, Contracts). Every one puts sold-out products last.</summary>
public enum ProductSort
{
    Recommended,
    Newest,
    PriceAsc,
    PriceDesc,
    BestSelling,
    TopRated,
}

/// <summary>A listing that is not a category.</summary>
public enum ProductListKind
{
    /// <summary>Every visible published product, newest first, like the home new-arrivals row (FR-008).</summary>
    New,

    /// <summary>The products marked Best seller, in their dashboard order.</summary>
    BestSellers,
}

/// <summary>
/// One page of a category, /new or /best-sellers (006 FR-001, FR-008). Exactly one of
/// <see cref="CategorySlug"/> and <see cref="Collection"/> is given. Sort and collection keep the names they
/// have in the address (<c>price_asc</c>, <c>best-sellers</c>), so the validator can refuse unknown ones.
/// </summary>
public sealed record ListProducts(
    Language Language, string? CategorySlug, string? Collection, string? Sort, int Page, int PageSize,
    bool? InStock = null, bool? OnSale = null, bool? IsNew = null) : IQuery<PagedList<ProductCardView>>
{
    public const int MaxPageSize = 48;

    internal static readonly IReadOnlyDictionary<string, ProductSort> Sorts = new Dictionary<string, ProductSort>(StringComparer.Ordinal)
    {
        ["recommended"] = ProductSort.Recommended,
        ["newest"] = ProductSort.Newest,
        ["price_asc"] = ProductSort.PriceAsc,
        ["price_desc"] = ProductSort.PriceDesc,
        ["best_selling"] = ProductSort.BestSelling,
        ["top_rated"] = ProductSort.TopRated,
    };

    internal static readonly IReadOnlyDictionary<string, ProductListKind> Collections =
        new Dictionary<string, ProductListKind>(StringComparer.Ordinal)
        {
            ["new"] = ProductListKind.New,
            ["best-sellers"] = ProductListKind.BestSellers,
        };

    internal ProductSort SortOrder => Sort is null ? ProductSort.Recommended : Sorts[Sort];

    internal ProductListKind? CollectionKind => Collection is null ? null : Collections[Collection];
}

internal sealed class ListProductsValidator : AbstractValidator<ListProducts>
{
    public ListProductsValidator()
    {
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).InclusiveBetween(1, ListProducts.MaxPageSize);
        RuleFor(query => query.CategorySlug)
            .Must(slug => Slug.Create(slug).IsSuccess).When(query => query.CategorySlug is not null)
            .WithMessage("Use the category's slug.");
        RuleFor(query => query.Collection)
            .Must(collection => ListProducts.Collections.ContainsKey(collection!)).When(query => query.Collection is not null)
            .WithMessage("Use new or best-sellers.");
        RuleFor(query => query.Sort)
            .Must(sort => ListProducts.Sorts.ContainsKey(sort!)).When(query => query.Sort is not null)
            .WithMessage("Use recommended, newest, price_asc, price_desc, best_selling or top_rated.");
        RuleFor(query => query.CategorySlug)
            .Must((query, slug) => (slug is null) != (query.Collection is null))
            .WithMessage("Give either a category or a collection.");
    }
}

internal sealed class ListProductsHandler(IAppDbContext db, ICacheService cache, IClock clock)
    : IQueryHandler<ListProducts, PagedList<ProductCardView>>
{
    private static readonly TimeSpan ListLifetime = TimeSpan.FromMinutes(5);

    /// <summary>Fewer ratings than this do not count for the top-rated sort (US5 scenario 2).</summary>
    private const int MinRatings = 3;

    public async Task<Result<PagedList<ProductCardView>>> HandleAsync(ListProducts query, CancellationToken cancellationToken)
    {
        ProductListScope? scope = null;
        List<string> tags = [CacheTags.Catalog, CacheTags.Settings];
        if (query.CategorySlug is { } slug)
        {
            // Category saves and reorders send `catalog`, so the scope may live as long as the lists.
            scope = (await cache.GetOrCreateAsync(
                $"products:scope:{slug}",
                async token => new FoundScope(await ProductListScope.FindAsync(db, Slug.Create(slug).Value, token)),
                [CacheTags.Catalog],
                ListLifetime,
                cancellationToken)).Scope;
            if (scope is null)
            {
                return CatalogErrors.CategoryNotFound;
            }

            tags.AddRange(scope.CategoryIds.Select(CacheTags.Category));
        }
        else if (query.CollectionKind == ProductListKind.BestSellers)
        {
            tags.Add(CacheTags.BestSellers);
        }

        var lang = query.Language == Language.En ? "en" : "ar";
        var today = CairoTime.DateAt(clock.UtcNow);
        return await cache.GetOrCreateAsync(
            $"products:list:{Hash(query, today)}:{lang}",
            token => ReadAsync(query, scope, today, token),
            tags,
            ListLifetime,
            cancellationToken);
    }

    private async Task<PagedList<ProductCardView>> ReadAsync(
        ListProducts query, ProductListScope? scope, DateOnly today, CancellationToken cancellationToken)
    {
        var page = await Order(query, scope, today).ToPageAsync(query.Page, query.PageSize, cancellationToken);
        var items = await ProductCard.ReadInOrderAsync(db, page.Items, query.Language, clock.UtcNow, cancellationToken);
        return new PagedList<ProductCardView>(items, page.Page, page.PageSize, page.Total);
    }

    /// <summary>
    /// The chips (all must hold), then sold-out products last under every sort (Clarifications Q3), then the
    /// chosen sort, then the listing's own order, then Id.
    /// </summary>
    private IQueryable<int> Order(ListProducts query, ProductListScope? scope, DateOnly today)
    {
        var visible = db.Products.AsNoTracking().VisibleToShoppers(db.Categories);
        var categoryIds = scope?.CategoryIds.ToArray() ?? [];
        var products = query.CollectionKind switch
        {
            ProductListKind.New => visible.Where(product => product.PublishedAt != null),
            ProductListKind.BestSellers => db.BestSellers(),
            _ => visible.Where(product => categoryIds.Contains(product.CategoryId)),
        };

        // The same rules as ProductBadges: Sale is an old price above the price, New lasts to the end of NewUntil in Cairo.
        if (query.OnSale == true)
        {
            products = products.Where(product => product.CompareAtPrice != null && product.CompareAtPrice > product.Price);
        }

        if (query.IsNew == true)
        {
            products = products.Where(product => product.NewUntil != null && product.NewUntil >= today);
        }

        var rootId = scope?.CategoryId;
        var rows =
            from product in products
            join category in db.Categories on product.CategoryId equals category.Id
            select new ListedProduct
            {
                Product = product,

                // The same rule as ProductBadges: an active, not retired choice with stock.
                SoldOut = !product.Variants.Any(variant => variant.IsActive && !variant.IsRetired && variant.StockQuantity > 0),
                OtherCategory = product.CategoryId != rootId,
                CategoryOrder = category.DisplayOrder,
            };
        if (query.InStock == true)
        {
            rows = rows.Where(row => !row.SoldOut);
        }

        var ordered = rows.OrderBy(row => row.SoldOut);
        ordered = query.SortOrder switch
        {
            ProductSort.Newest => ordered.ThenByDescending(row => row.Product.PublishedAt).ThenByDescending(row => row.Product.Id),
            ProductSort.PriceAsc => ordered.ThenBy(row => row.Product.Price),
            ProductSort.PriceDesc => ordered.ThenByDescending(row => row.Product.Price),

            // Best sellers first in their dashboard order, then the rest in the listing's order (FR-010).
            ProductSort.BestSelling => Recommended(
                ordered.ThenByDescending(row => row.Product.IsBestSeller).ThenBy(row => row.Product.BestSellerOrder),
                query.CollectionKind),

            // Products with at least MinRatings ratings by average, then the rest in the listing's order.
            ProductSort.TopRated => Recommended(
                ordered.ThenByDescending(row => row.Product.RatingCount >= MinRatings)
                    .ThenByDescending(row => row.Product.RatingCount >= MinRatings ? row.Product.RatingAverage : 0)
                    .ThenByDescending(row => row.Product.RatingCount >= MinRatings ? row.Product.RatingCount : 0),
                query.CollectionKind),
            _ => Recommended(ordered, query.CollectionKind),
        };
        return ordered.ThenBy(row => row.Product.Id).Select(row => row.Product.Id);
    }

    /// <summary>The listing's own order: newest first, the best-seller order, or the category order of FR-001.</summary>
    private static IOrderedQueryable<ListedProduct> Recommended(IOrderedQueryable<ListedProduct> ordered, ProductListKind? kind) =>
        kind switch
        {
            ProductListKind.New => ordered
                .ThenByDescending(row => row.Product.PublishedAt).ThenByDescending(row => row.Product.Id),
            ProductListKind.BestSellers => ordered.ThenBy(row => row.Product.BestSellerOrder),

            // The category's own products first, then each child's in the child order (FR-001).
            _ => ordered.ThenBy(row => row.OtherCategory).ThenBy(row => row.CategoryOrder)
                .ThenBy(row => row.Product.CategoryId).ThenBy(row => row.Product.DisplayOrder),
        };

    /// <summary>
    /// Every field that changes the answer, so two queries share a copy only when they mean the same list. A chip
    /// that is off is the same as no chip, and the New chip depends on the day in Cairo.
    /// </summary>
    private static string Hash(ListProducts query, DateOnly today)
    {
        var text = string.Join('|',
            query.CategorySlug, query.Collection, query.SortOrder, query.Page.ToString(CultureInfo.InvariantCulture),
            query.PageSize.ToString(CultureInfo.InvariantCulture), query.InStock == true, query.OnSale == true,
            query.IsNew == true ? today.ToString("O", CultureInfo.InvariantCulture) : "");
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(text)))[..16];
    }

    private sealed class ListedProduct
    {
        public required Product Product { get; init; }

        public required bool SoldOut { get; init; }

        public required bool OtherCategory { get; init; }

        public required int CategoryOrder { get; init; }
    }
}

/// <summary>A cached lookup that may have found nothing.</summary>
internal sealed record FoundScope(ProductListScope? Scope);
