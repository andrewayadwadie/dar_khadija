using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Products;

/// <summary>"You may also like" under a visible product (007 FR-007): up to 12 cards, never the product itself.</summary>
public sealed record GetSimilarProducts(Language Language, string Slug, int Take = SimilarProductsRanker.MaxShown)
    : IQuery<IReadOnlyList<ProductCardView>>;

internal sealed class GetSimilarProductsValidator : AbstractValidator<GetSimilarProducts>
{
    public GetSimilarProductsValidator()
    {
        RuleFor(query => query.Slug).Must(slug => Slug.Create(slug).IsSuccess).WithMessage("Use the product's slug.");
        RuleFor(query => query.Take).GreaterThanOrEqualTo(1);
    }
}

internal sealed class GetSimilarProductsHandler(IAppDbContext db, ICacheService cache, IClock clock)
    : IQueryHandler<GetSimilarProducts, IReadOnlyList<ProductCardView>>
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(30);

    public async Task<Result<IReadOnlyList<ProductCardView>>> HandleAsync(
        GetSimilarProducts query, CancellationToken cancellationToken)
    {
        // The page already followed any old slug, so only a current, visible slug has a row.
        var slug = Slug.Create(query.Slug).Value;
        var found = await cache.GetOrCreateAsync(
            $"product-id:{slug.Value}",
            async token => new FoundProduct(await db.Products.AsNoTracking().VisibleToShoppers(db.Categories)
                .Where(product => product.Slug == slug).Select(product => (int?)product.Id).SingleOrDefaultAsync(token)),
            [CacheTags.Catalog],
            cancellationToken);
        if (found.Id is not { } id)
        {
            return CatalogErrors.ProductNotFound;
        }

        var take = Math.Min(query.Take, SimilarProductsRanker.MaxShown);
        var lang = query.Language == Language.En ? "en" : "ar";
        return Result.Success<IReadOnlyList<ProductCardView>>(await cache.GetOrCreateAsync(
            FormattableString.Invariant($"similar:{id}:{lang}:{take}"),
            token => ReadAsync(id, take, query.Language, token),
            // Cards carry the low-stock count, which depends on the threshold in the settings.
            [CacheTags.Product(id), CacheTags.Catalog, CacheTags.Settings],
            Lifetime,
            cancellationToken));
    }

    private async Task<IReadOnlyList<ProductCardView>> ReadAsync(int id, int take, Language language, CancellationToken cancellationToken)
    {
        var page = await db.Products.AsNoTracking().Where(product => product.Id == id)
            .Select(product => new
            {
                product.CategoryId,
                TagIds = EF.Property<IEnumerable<ProductTag>>(product, "_tags")
                    .Where(link => db.Tags.Any(tag => tag.Id == link.TagId && tag.IsActive))
                    .Select(link => link.TagId).ToList(),
            }).SingleAsync(cancellationToken);
        var tagIds = page.TagIds;
        var categoryId = page.CategoryId;

        var candidates = db.Products.AsNoTracking().VisibleToShoppers(db.Categories)
            .Where(product => product.Id != id)
            .Select(product => new SimilarCandidate
            {
                Id = product.Id,
                InStock = product.Variants.Any(variant => variant.IsActive && !variant.IsRetired && variant.StockQuantity > 0),
                SharedTags = EF.Property<IEnumerable<ProductTag>>(product, "_tags").Count(link => tagIds.Contains(link.TagId)),
                SameCategory = product.CategoryId == categoryId,
                IsBestSeller = product.IsBestSeller,
                PublishedAt = product.PublishedAt,
            });
        var ids = await SimilarProductsRanker.Rank(candidates).Take(take).Select(candidate => candidate.Id)
            .ToListAsync(cancellationToken);
        return await ProductCard.ReadInOrderAsync(db, ids, language, clock.UtcNow, cancellationToken);
    }

    private sealed record FoundProduct(int? Id);
}
