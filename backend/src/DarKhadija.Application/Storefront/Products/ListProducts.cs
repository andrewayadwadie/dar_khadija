using System.Globalization;
using DarKhadija.Application.Abstractions;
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

/// <summary>One page of products.</summary>
/// <param name="DidYouMean">The corrected text, when some of these only match after a spelling correction.</param>
/// <param name="TagName">The name of the listed tag; without one, or when it is unknown or inactive, null.</param>
public sealed record ProductListing(
    IReadOnlyList<ProductCardView> Items, int Page, int PageSize, int Total,
    string? DidYouMean = null, string? TagName = null);

/// <summary>
/// One page of a category, a collection, a tag, a text or the whole shop (006 FR-001, FR-008; 008 FR-005). The sort keeps
/// the name it has in the address (<c>price_asc</c>), so the validator can refuse unknown ones.
/// </summary>
public sealed record ListProducts(Language Language, ProductFilter Filter, string? Sort, int Page, int PageSize) : IQuery<ProductListing>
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

    internal ProductSort SortOrder => Sort is null ? ProductSort.Recommended : Sorts[Sort];
}

internal sealed class ListProductsValidator : AbstractValidator<ListProducts>
{
    public ListProductsValidator()
    {
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).InclusiveBetween(1, ListProducts.MaxPageSize);
        RuleFor(query => query.Sort)
            .Must(sort => ListProducts.Sorts.ContainsKey(sort!)).When(query => query.Sort is not null)
            .WithMessage("Use recommended, newest, price_asc, price_desc, best_selling or top_rated.");
        RuleFor(query => query.Filter).SetValidator(new ProductFilterValidator());
    }
}

internal sealed class ListProductsHandler(IAppDbContext db, ICacheService cache, ISearchService search, IClock clock)
    : IQueryHandler<ListProducts, ProductListing>
{
    private static readonly TimeSpan ListLifetime = TimeSpan.FromMinutes(5);

    /// <summary>Shorter, because what people type repeats less than what pages link to.</summary>
    private static readonly TimeSpan TextLifetime = TimeSpan.FromMinutes(2);

    public async Task<Result<ProductListing>> HandleAsync(ListProducts query, CancellationToken cancellationToken)
    {
        var found = await ProductSelection.FindAsync(db, cache, clock, query.Filter, cancellationToken);
        if (found.IsFailure)
        {
            return found.Error;
        }

        var selection = found.Value;
        var lang = query.Language == Language.En ? "en" : "ar";
        var hash = selection.Hash(
            query.SortOrder, query.Page.ToString(CultureInfo.InvariantCulture), query.PageSize.ToString(CultureInfo.InvariantCulture));
        return await cache.GetOrCreateAsync(
            $"products:list:{hash}:{lang}",
            token => ReadAsync(query, selection, token),
            selection.Tags,
            query.Filter.Phrase is null ? ListLifetime : TextLifetime,
            cancellationToken);
    }

    private async Task<ProductListing> ReadAsync(ListProducts query, ProductSelection selection, CancellationToken cancellationToken)
    {
        var selected = await selection.LoadAsync(search, cancellationToken);
        PagedList<int> page;
        if (selected.Matches is not null && query.SortOrder == ProductSort.Recommended)
        {
            var ids = await selected.ByRelevanceAsync(cancellationToken);
            page = new([.. ids.Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)], query.Page, query.PageSize, ids.Count);
        }
        else
        {
            page = await Order(query, selected, selection.Scope).ToPageAsync(query.Page, query.PageSize, cancellationToken);
        }

        var items = await ProductCard.ReadInOrderAsync(db, page.Items, query.Language, clock.UtcNow, cancellationToken);
        return new ProductListing(items, page.Page, page.PageSize, page.Total,
            selected.Matches?.CorrectedText, selected.Tag?.Name(query.Language));
    }

    /// <summary>
    /// Sold-out products last under every sort (006 Clarifications Q3), then the chosen sort, then the listing's own
    /// order, then Id.
    /// </summary>
    private IQueryable<int> Order(ListProducts query, SelectedProducts selected, ProductListScope? scope)
    {
        var rootId = scope?.CategoryId;
        var rows =
            from product in selected.Products()
            join category in db.Categories on product.CategoryId equals category.Id
            select new ListedProduct
            {
                Product = product,

                // The same rule as ProductBadges: an active, not retired choice with stock.
                SoldOut = !product.Variants.Any(variant => variant.IsActive && !variant.IsRetired && variant.StockQuantity > 0),
                OtherCategory = product.CategoryId != rootId,
                CategoryOrder = category.DisplayOrder,
            };

        const int MinRatings = ProductFilter.MinRatings;
        IOrderedQueryable<ListedProduct> Recommended(IOrderedQueryable<ListedProduct> ordered) =>
            InListingOrder(ordered, query.Filter.Kind, scope);

        var ordered = rows.OrderBy(row => row.SoldOut);
        ordered = query.SortOrder switch
        {
            ProductSort.Newest => ordered.ThenByDescending(row => row.Product.PublishedAt).ThenByDescending(row => row.Product.Id),
            ProductSort.PriceAsc => ordered.ThenBy(row => row.Product.Price),
            ProductSort.PriceDesc => ordered.ThenByDescending(row => row.Product.Price),

            // Best sellers first in their dashboard order, then the rest in the listing's order (FR-010).
            ProductSort.BestSelling => Recommended(
                ordered.ThenByDescending(row => row.Product.IsBestSeller).ThenBy(row => row.Product.BestSellerOrder)),

            // Products with at least MinRatings ratings by average, then the rest in the listing's order.
            ProductSort.TopRated => Recommended(
                ordered.ThenByDescending(row => row.Product.Rating.Count >= MinRatings)
                    .ThenByDescending(row => row.Product.Rating.Count >= MinRatings ? row.Product.Rating.Average : 0)
                    .ThenByDescending(row => row.Product.Rating.Count >= MinRatings ? row.Product.Rating.Count : 0)),
            _ => Recommended(ordered),
        };
        return ordered.ThenBy(row => row.Product.Id).Select(row => row.Product.Id);
    }

    /// <summary>
    /// Newest first, the best-seller order, or the category order of FR-001. The whole shop and a text have no
    /// order from the dashboard, so best sellers then the newest lead, as between equal matches (008 FR-003).
    /// </summary>
    private static IOrderedQueryable<ListedProduct> InListingOrder(
        IOrderedQueryable<ListedProduct> ordered, ProductListKind? kind, ProductListScope? scope) => (kind, scope) switch
        {
            (ProductListKind.New, _) => ordered
                .ThenByDescending(row => row.Product.PublishedAt).ThenByDescending(row => row.Product.Id),
            (ProductListKind.BestSellers, _) => ordered.ThenBy(row => row.Product.BestSellerOrder),

            // The category's own products first, then each child's in the child order (FR-001).
            (_, not null) => ordered.ThenBy(row => row.OtherCategory).ThenBy(row => row.CategoryOrder)
                .ThenBy(row => row.Product.CategoryId).ThenBy(row => row.Product.DisplayOrder),
            _ => ordered.ThenByDescending(row => row.Product.IsBestSeller)
                .ThenByDescending(row => row.Product.PublishedAt).ThenByDescending(row => row.Product.Id),
        };

    private sealed class ListedProduct
    {
        public required Product Product { get; init; }

        public required bool SoldOut { get; init; }

        public required bool OtherCategory { get; init; }

        public required int CategoryOrder { get; init; }
    }
}
