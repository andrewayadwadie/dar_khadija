using System.Linq.Expressions;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog.Images;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Query;

namespace DarKhadija.Application.Catalog.Products;

/// <summary>Low: a variant still offered has less stock than the shop's threshold. Out: none has any.</summary>
public enum ProductStockFilter
{
    Low = 1,
    Out = 2,
}

public enum ProductSort
{
    Newest = 0,
    Oldest = 1,
    Name = 2,
    PriceAsc = 3,
    PriceDesc = 4,
    StockAsc = 5,
    Updated = 6,
}

public enum BulkProductAction
{
    Activate = 1,
    Deactivate = 2,
    Move = 3,
    BestSeller = 4,
}

/// <summary>
/// One row of the product list. <paramref name="Stock"/> adds up the variants still offered;
/// <paramref name="IsLowStock"/> says one of them is below the shop's threshold.
/// </summary>
public sealed record ProductListItem(
    int Id, string? NameAr, string? NameEn, string Slug, ProductStatus Status, decimal Price, decimal? CompareAtPrice,
    int CategoryId, string CategoryNameAr, string CategoryNameEn, bool IsBestSeller, int Stock, bool IsLowStock,
    int VariantCount, ProductImageView? Cover, DateTime? PublishedAt, DateTime UpdatedAt);

/// <summary>
/// The product list (FR-014). <paramref name="Q"/> is matched however Arabic is written, word by word, or as
/// the start of a SKU.
/// </summary>
public sealed record ListProducts(
    string? Q, int? CategoryId, ProductStatus? Status, bool? IsBestSeller, ProductStockFilter? Stock,
    ProductSort Sort, int Page, int PageSize) : IQuery<PagedList<ProductListItem>>;

/// <summary>A draft copy of a product with its pictures, its colours and sizes, and no stock (FR-004, FR-014).</summary>
public sealed record DuplicateProduct(int Id) : ICommand<ProductView>;

/// <summary>Why one product of a bulk action was left as it was; <paramref name="Missing"/> for the publish checks.</summary>
public sealed record BulkSkip(int Id, string Code, IReadOnlyList<string> Missing);

public sealed record BulkProductsResult(IReadOnlyList<int> Updated, IReadOnlyList<BulkSkip> Skipped);

/// <summary>
/// One action on each product on its own (FR-015): activate (with the publish checks), deactivate (archive),
/// move to <paramref name="CategoryId"/> (last, in the order sent) or set <paramref name="IsBestSeller"/>
/// (added last, in the order sent).
/// </summary>
public sealed record BulkUpdateProducts(IReadOnlyList<int> Ids, BulkProductAction Action, int? CategoryId, bool? IsBestSeller)
    : ICommand<BulkProductsResult>, IPublicChange
{
    IReadOnlyCollection<string> IPublicChange.ChangedTags =>
    [
        CacheTags.Catalog, CacheTags.BestSellers,
        .. Action == BulkProductAction.BestSeller ? [CacheTags.Home] : Array.Empty<string>(),
        .. Ids.Distinct().Select(CacheTags.Product),
    ];
}

/// <summary>The body of POST /products/bulk.</summary>
public sealed record BulkProductsBody(IReadOnlyList<int> Ids, BulkProductAction Action, int? CategoryId = null, bool? IsBestSeller = null)
{
    public BulkUpdateProducts ToCommand() => new(Ids, Action, CategoryId, IsBestSeller);
}

internal sealed class ListProductsValidator : AbstractValidator<ListProducts>
{
    public ListProductsValidator()
    {
        RuleFor(query => query.Q).MaximumLength(200);
        RuleFor(query => query.Status).IsInEnum();
        RuleFor(query => query.Stock).IsInEnum();
        RuleFor(query => query.Sort).IsInEnum();
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).ValidPageSize();
    }
}

internal sealed class BulkUpdateProductsValidator : AbstractValidator<BulkUpdateProducts>
{
    public const int MaxIds = 200;

    public BulkUpdateProductsValidator()
    {
        RuleFor(command => command.Ids).NotEmpty().Must(ids => ids.Count <= MaxIds).WithMessage($"Pick at most {MaxIds}.");
        RuleFor(command => command.Action).IsInEnum();
        RuleFor(command => command.CategoryId).NotNull().When(command => command.Action == BulkProductAction.Move)
            .WithMessage("Pick the category to move them to.");
        RuleFor(command => command.IsBestSeller).NotNull().When(command => command.Action == BulkProductAction.BestSeller)
            .WithMessage("Say whether they are best sellers.");
    }
}

internal sealed class ListProductsHandler(IAppDbContext db) : IQueryHandler<ListProducts, PagedList<ProductListItem>>
{
    /// <summary>More words than anyone types into a list search.</summary>
    private const int MaxWords = 6;

    public async Task<Result<PagedList<ProductListItem>>> HandleAsync(ListProducts query, CancellationToken cancellationToken)
    {
        var threshold = await db.SiteSettings.AsNoTracking().Select(settings => settings.LowStockThreshold).SingleAsync(cancellationToken);
        var products = Filter(db.Products.AsNoTracking(), query, threshold);
        products = query.Sort switch
        {
            ProductSort.Oldest => products.OrderBy(product => product.CreatedAt).ThenBy(product => product.Id),
            ProductSort.Name => products.OrderBy(product => product.NameAr).ThenBy(product => product.NameEn).ThenBy(product => product.Id),
            ProductSort.PriceAsc => products.OrderBy(product => product.Price).ThenBy(product => product.Id),
            ProductSort.PriceDesc => products.OrderByDescending(product => product.Price).ThenBy(product => product.Id),
            ProductSort.StockAsc => products.OrderBy(product => product.Variants
                .Where(variant => variant.IsActive && !variant.IsRetired).Sum(variant => (int?)variant.StockQuantity) ?? 0)
                .ThenBy(product => product.Id),
            ProductSort.Updated => products.OrderByDescending(product => product.UpdatedAt).ThenByDescending(product => product.Id),
            _ => products.OrderByDescending(product => product.CreatedAt).ThenByDescending(product => product.Id),
        };

        var page = await (
                from product in products
                join category in db.Categories on product.CategoryId equals category.Id
                select new Row(
                    product.Id, product.NameAr, product.NameEn, product.Slug, product.Status, product.Price, product.CompareAtPrice,
                    product.CategoryId, category.Name.Ar, category.Name.En, product.IsBestSeller,
                    product.Variants.Where(variant => variant.IsActive && !variant.IsRetired).Sum(variant => (int?)variant.StockQuantity) ?? 0,
                    product.Variants.Any(variant => variant.IsActive && !variant.IsRetired && variant.StockQuantity < threshold),
                    product.Variants.Count(variant => !variant.IsRetired),
                    db.ProductImages.Where(image => image.ProductId == product.Id)
                        .OrderBy(image => image.DisplayOrder).ThenBy(image => image.Id).FirstOrDefault(),
                    product.PublishedAt, product.UpdatedAt))
            .ToPageAsync(query.Page, query.PageSize, cancellationToken);

        return new PagedList<ProductListItem>(
            [.. page.Items.Select(row => new ProductListItem(
                row.Id, row.NameAr, row.NameEn, row.Slug.Value, row.Status, row.Price.Amount, row.CompareAtPrice?.Amount,
                row.CategoryId, row.CategoryNameAr, row.CategoryNameEn, row.IsBestSeller, row.Stock, row.IsLowStock,
                row.VariantCount, row.Cover is null ? null : ProductImageView.Of(row.Cover), row.PublishedAt, row.UpdatedAt))],
            page.Page, page.PageSize, page.Total);
    }

    private static IQueryable<Product> Filter(IQueryable<Product> products, ListProducts query, int threshold)
    {
        if (query.CategoryId is { } categoryId)
        {
            products = products.Where(product => product.CategoryId == categoryId);
        }

        if (query.Status is { } status)
        {
            products = products.Where(product => product.Status == status);
        }

        if (query.IsBestSeller is { } bestSeller)
        {
            products = products.Where(product => product.IsBestSeller == bestSeller);
        }

        products = query.Stock switch
        {
            ProductStockFilter.Low => products.Where(product => product.Variants
                .Any(variant => variant.IsActive && !variant.IsRetired && variant.StockQuantity < threshold)),
            ProductStockFilter.Out => products.Where(product => !product.Variants
                .Any(variant => variant.IsActive && !variant.IsRetired && variant.StockQuantity > 0)),
            _ => products,
        };

        var words = ArabicTextNormalizer.Words(query.Q).Take(MaxWords).ToList();
        return words.Count == 0 ? products : products.Where(Matches(words, query.Q!.Trim().ToUpperInvariant()));
    }

    /// <summary>Every word is in the search text, or the whole query starts a SKU.</summary>
    private static Expression<Func<Product, bool>> Matches(IReadOnlyList<string> words, string sku)
    {
        var start = string.Concat(sku.Select(c => c is '%' or '_' or '[' ? $"[{c}]" : c.ToString())) + "%";
        Expression<Func<Product, bool>> bySku = product => product.Variants.Any(variant => variant.Sku != null && EF.Functions.Like(variant.Sku, start));
        var parameter = bySku.Parameters[0];
        var body = words
            .Select(word => (Expression<Func<Product, bool>>)(product => product.SearchText.Contains(word)))
            .Select(each => ReplacingExpressionVisitor.Replace(each.Parameters[0], parameter, each.Body))
            .Aggregate(Expression.AndAlso);
        return Expression.Lambda<Func<Product, bool>>(Expression.OrElse(body, bySku.Body), parameter);
    }

    private sealed record Row(
        int Id, string? NameAr, string? NameEn, Slug Slug, ProductStatus Status, Money Price, Money? CompareAtPrice,
        int CategoryId, string CategoryNameAr, string CategoryNameEn, bool IsBestSeller, int Stock, bool IsLowStock,
        int VariantCount, ProductImage? Cover, DateTime? PublishedAt, DateTime UpdatedAt);
}

internal sealed class DuplicateProductHandler(IAppDbContext db, IFileStorage storage) : ICommandHandler<DuplicateProduct, ProductView>
{
    public async Task<Result<ProductView>> HandleAsync(DuplicateProduct command, CancellationToken cancellationToken)
    {
        var source = await ProductStore.Whole(db.Products.AsNoTracking()).FirstOrDefaultAsync(found => found.Id == command.Id, cancellationToken);
        if (source is null)
        {
            return CatalogErrors.ProductNotFound;
        }

        var store = new ProductStore(db);
        var slug = await store.ChooseSlugAsync(null, null, source.NameEn ?? source.Slug.Value, source.NameAr, cancellationToken);
        if (slug.IsFailure)
        {
            return slug.Error;
        }

        var copy = source.Duplicate(slug.Value, await store.NextPlaceAsync(source.CategoryId, cancellationToken));
        await ProductSearch.RebuildAsync(db, [copy], cancellationToken);
        db.Products.Add(copy);
        await db.SaveChangesAsync(cancellationToken);

        // The SKUs and the pictures' folder are made from the id, which the first save gave.
        var colorIds = copy.Variants.Where(variant => variant.ColorId is not null).Select(variant => variant.ColorId!.Value).Distinct().ToList();
        var sizeIds = copy.Variants.Where(variant => variant.SizeId is not null).Select(variant => variant.SizeId!.Value).Distinct().ToList();
        var colors = await db.Colors.AsNoTracking().Where(color => colorIds.Contains(color.Id))
            .ToDictionaryAsync(color => color.Id, color => color.Slug.Value, cancellationToken);
        var sizes = await db.Sizes.AsNoTracking().Where(size => sizeIds.Contains(size.Id))
            .ToDictionaryAsync(size => size.Id, size => size.Code, cancellationToken);
        copy.AssignMissingSkus(colors, sizes);

        foreach (var image in source.Images)
        {
            var key = $"products/{copy.Id}/{Guid.NewGuid():N}";
            foreach (var width in image.StoredWidths)
            {
                await storage.CopyAsync(ProductImagePaths.Of(image.StorageKey, width), ProductImagePaths.Of(key, width), cancellationToken);
            }

            copy.AddImage(image.CopyAs(key, storage.UrlOf(ProductImagePaths.Of(key, image.StoredWidths.Max()))));
        }

        await db.SaveChangesAsync(cancellationToken);
        return ProductView.Of(copy, showCost: true);
    }
}

internal sealed class BulkUpdateProductsHandler(IAppDbContext db, IClock clock) : ICommandHandler<BulkUpdateProducts, BulkProductsResult>
{
    public async Task<Result<BulkProductsResult>> HandleAsync(BulkUpdateProducts command, CancellationToken cancellationToken)
    {
        var ids = command.Ids.Distinct().ToList();
        if (command.Action == BulkProductAction.Move
            && !await db.Categories.AnyAsync(category => category.Id == command.CategoryId, cancellationToken))
        {
            return CatalogErrors.Invalid("categoryId", "There is no such category.");
        }

        var products = await ProductStore.Whole(db.Products).Where(product => ids.Contains(product.Id)).ToDictionaryAsync(product => product.Id, cancellationToken);
        var nextPlace = command.Action switch
        {
            BulkProductAction.Move => await new ProductStore(db).NextPlaceAsync(command.CategoryId!.Value, cancellationToken),
            BulkProductAction.BestSeller => ProductOrdering.NextBestSellerPlace(
                await db.Products.Where(product => product.IsBestSeller).MaxAsync(product => product.BestSellerOrder, cancellationToken)),
            _ => 0,
        };

        var updated = new List<int>();
        var skipped = new List<BulkSkip>();
        var moved = new List<Product>();
        foreach (var id in ids)
        {
            if (!products.TryGetValue(id, out var product))
            {
                skipped.Add(new BulkSkip(id, CatalogErrors.ProductNotFound.Code, []));
                continue;
            }

            var done = Apply(command, product, ref nextPlace, moved);
            if (done.IsFailure)
            {
                skipped.Add(new BulkSkip(id, done.Error.Code, done.Error.Missing ?? []));
                continue;
            }

            updated.Add(id);
        }

        await ProductSearch.RebuildAsync(db, moved, cancellationToken); // The category's name is part of it.
        await db.SaveChangesAsync(cancellationToken);
        return new BulkProductsResult(updated, skipped);
    }

    private Result Apply(BulkUpdateProducts command, Product product, ref int nextPlace, List<Product> moved)
    {
        switch (command.Action)
        {
            case BulkProductAction.Activate:
                return product.Publish(clock.UtcNow);
            case BulkProductAction.Deactivate:
                product.Archive();
                return Result.Success();
            case BulkProductAction.Move:
                if (product.MoveToCategory(command.CategoryId!.Value, nextPlace))
                {
                    nextPlace++;
                    moved.Add(product);
                }

                return Result.Success();
            default:
                var flag = command.IsBestSeller!.Value;
                if (flag && !product.IsBestSeller)
                {
                    product.MarkBestSeller(true, nextPlace++);
                }
                else
                {
                    product.MarkBestSeller(flag, nextPlace);
                }

                return Result.Success();
        }
    }
}
