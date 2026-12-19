using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog.Products;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Catalog.Ordering;

/// <summary>One card of an arrange screen: enough to recognise the product while dragging it.</summary>
public sealed record OrderedProduct(
    int Id, string? NameAr, string? NameEn, string Slug, ProductStatus Status, decimal Price, int CategoryId,
    bool IsBestSeller, ProductImageView? Cover);

/// <summary>The new order: every product of the list, each once, first to last.</summary>
public sealed record ProductOrderBody(IReadOnlyList<int> Ids);

public sealed record BestSellerBody(bool IsBestSeller);

/// <summary>Every product of one category in its order, drafts and archived ones included (FR-014).</summary>
public sealed record GetCategoryProductOrder(int CategoryId) : IQuery<IReadOnlyList<OrderedProduct>>;

/// <summary>Puts every product of the category in this order, or none (FR-014).</summary>
public sealed record ReorderCategoryProducts(int CategoryId, IReadOnlyList<int> Ids)
    : ICommand<IReadOnlyList<OrderedProduct>>, IPublicChange
{
    // `catalog` as well: a parent category's page lists its children's products in this order.
    IReadOnlyCollection<string> IPublicChange.ChangedTags => [CacheTags.Category(CategoryId), CacheTags.Catalog];
}

/// <summary>Every best seller, from any category, in their own order (FR-015).</summary>
public sealed record GetBestSellerOrder : IQuery<IReadOnlyList<OrderedProduct>>;

/// <summary>Puts every best seller in this order, or none (FR-015).</summary>
public sealed record ReorderBestSellers(IReadOnlyList<int> Ids) : ICommand<IReadOnlyList<OrderedProduct>>, IPublicChange
{
    IReadOnlyCollection<string> IPublicChange.ChangedTags => [CacheTags.BestSellers, CacheTags.Home];
}

/// <summary>Flags a product as a best seller, last in their list, or takes it out (FR-015).</summary>
public sealed record SetBestSeller(int ProductId, bool IsBestSeller) : ICommand<OrderedProduct>, IPublicChange
{
    IReadOnlyCollection<string> IPublicChange.ChangedTags =>
        [CacheTags.BestSellers, CacheTags.Home, CacheTags.Product(ProductId), CacheTags.Catalog];
}

internal sealed class ReorderCategoryProductsValidator : AbstractValidator<ReorderCategoryProducts>
{
    public ReorderCategoryProductsValidator() => RuleFor(command => command.Ids).NotNull();
}

internal sealed class ReorderBestSellersValidator : AbstractValidator<ReorderBestSellers>
{
    public ReorderBestSellersValidator() => RuleFor(command => command.Ids).NotNull();
}

internal sealed class GetCategoryProductOrderHandler(IAppDbContext db)
    : IQueryHandler<GetCategoryProductOrder, IReadOnlyList<OrderedProduct>>
{
    public async Task<Result<IReadOnlyList<OrderedProduct>>> HandleAsync(GetCategoryProductOrder query, CancellationToken cancellationToken)
    {
        if (!await db.Categories.AnyAsync(category => category.Id == query.CategoryId, cancellationToken))
        {
            return CatalogErrors.CategoryNotFound;
        }

        return Result.Success(await OrderedProducts.InCategoryAsync(db, query.CategoryId, cancellationToken));
    }
}

internal sealed class ReorderCategoryProductsHandler(IAppDbContext db)
    : ICommandHandler<ReorderCategoryProducts, IReadOnlyList<OrderedProduct>>
{
    public async Task<Result<IReadOnlyList<OrderedProduct>>> HandleAsync(ReorderCategoryProducts command, CancellationToken cancellationToken)
    {
        if (!await db.Categories.AnyAsync(category => category.Id == command.CategoryId, cancellationToken))
        {
            return CatalogErrors.CategoryNotFound;
        }

        var products = await db.Products.Where(product => product.CategoryId == command.CategoryId).ToListAsync(cancellationToken);
        var ordered = ProductOrdering.InCategory(products, command.Ids);
        if (ordered.IsFailure)
        {
            return ordered.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return Result.Success(await OrderedProducts.InCategoryAsync(db, command.CategoryId, cancellationToken));
    }
}

internal sealed class GetBestSellerOrderHandler(IAppDbContext db) : IQueryHandler<GetBestSellerOrder, IReadOnlyList<OrderedProduct>>
{
    public async Task<Result<IReadOnlyList<OrderedProduct>>> HandleAsync(GetBestSellerOrder query, CancellationToken cancellationToken) =>
        Result.Success(await OrderedProducts.BestSellersAsync(db, cancellationToken));
}

internal sealed class ReorderBestSellersHandler(IAppDbContext db)
    : ICommandHandler<ReorderBestSellers, IReadOnlyList<OrderedProduct>>
{
    public async Task<Result<IReadOnlyList<OrderedProduct>>> HandleAsync(ReorderBestSellers command, CancellationToken cancellationToken)
    {
        var bestSellers = await db.Products.Where(product => product.IsBestSeller).ToListAsync(cancellationToken);
        var ordered = ProductOrdering.BestSellers(bestSellers, command.Ids);
        if (ordered.IsFailure)
        {
            return ordered.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return Result.Success(await OrderedProducts.BestSellersAsync(db, cancellationToken));
    }
}

internal sealed class SetBestSellerHandler(IAppDbContext db) : ICommandHandler<SetBestSeller, OrderedProduct>
{
    public async Task<Result<OrderedProduct>> HandleAsync(SetBestSeller command, CancellationToken cancellationToken)
    {
        var product = await db.Products.FirstOrDefaultAsync(found => found.Id == command.ProductId, cancellationToken);
        if (product is null)
        {
            return CatalogErrors.ProductNotFound;
        }

        var last = await db.Products.Where(other => other.IsBestSeller)
            .MaxAsync(other => other.BestSellerOrder, cancellationToken);
        product.MarkBestSeller(command.IsBestSeller, ProductOrdering.NextBestSellerPlace(last));
        await db.SaveChangesAsync(cancellationToken);

        var cards = await OrderedProducts.CardsAsync(db, [product], cancellationToken);
        return Result.Success(cards[0]);
    }
}

/// <summary>Reads the cards of the arrange screens, each with its first picture.</summary>
internal static class OrderedProducts
{
    public static async Task<IReadOnlyList<OrderedProduct>> InCategoryAsync(IAppDbContext db, int categoryId, CancellationToken cancellationToken) =>
        await CardsAsync(db, await db.Products.AsNoTracking()
            .Where(product => product.CategoryId == categoryId)
            .OrderBy(product => product.DisplayOrder).ThenBy(product => product.Id)
            .ToListAsync(cancellationToken), cancellationToken);

    public static async Task<IReadOnlyList<OrderedProduct>> BestSellersAsync(IAppDbContext db, CancellationToken cancellationToken) =>
        await CardsAsync(db, await db.Products.AsNoTracking()
            .Where(product => product.IsBestSeller)
            .OrderBy(product => product.BestSellerOrder).ThenBy(product => product.Id)
            .ToListAsync(cancellationToken), cancellationToken);

    public static async Task<IReadOnlyList<OrderedProduct>> CardsAsync(
        IAppDbContext db, IReadOnlyList<Product> products, CancellationToken cancellationToken)
    {
        var ids = products.Select(product => product.Id).ToList();
        var covers = (await db.ProductImages.AsNoTracking()
                .Where(image => ids.Contains(image.ProductId))
                .ToListAsync(cancellationToken))
            .GroupBy(image => image.ProductId)
            .ToDictionary(group => group.Key, group => group.OrderBy(image => image.DisplayOrder).ThenBy(image => image.Id).First());

        return [.. products.Select(product => new OrderedProduct(
            product.Id, product.NameAr, product.NameEn, product.Slug.Value, product.Status, product.Price.Amount,
            product.CategoryId, product.IsBestSeller,
            covers.TryGetValue(product.Id, out var cover) ? ProductImageView.Of(cover) : null))];
    }
}
