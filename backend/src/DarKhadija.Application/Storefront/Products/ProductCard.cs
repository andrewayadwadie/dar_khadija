using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Products;

public sealed record CardImage(string Url, int Width, int Height, string Lqip, string? Alt);

public sealed record CardColor(string Name, string Hex);

public sealed record ProductCardView(
    int Id, string Slug, string Name, string CategoryName, decimal Price, decimal? CompareAtPrice, int? DiscountPercent,
    IReadOnlyList<CardImage> Images, IReadOnlyList<CardColor> Colors, int MoreColors, decimal RatingAverage, int RatingCount,
    IReadOnlyList<ProductBadge> Badges, int? LowStockLeft, bool InStock, bool HasVariants, int? DefaultVariantId);

/// <summary>Read a whole set of cards once. The calling list owns the order and may use a card in several rows.</summary>
public static class ProductCard
{
    private const int MaxImages = 5;
    private const int MaxColors = 4;

    public static async Task<IReadOnlyList<ProductCardView>> ReadInOrderAsync(
        IAppDbContext db, IReadOnlyList<int> ids, Language language, DateTime utcNow, CancellationToken cancellationToken)
    {
        var cards = await ReadAsync(db, ids, language, utcNow, cancellationToken);
        return [.. ids.Where(cards.ContainsKey).Select(id => cards[id])];
    }

    public static async Task<IReadOnlyDictionary<int, ProductCardView>> ReadAsync(
        IAppDbContext db, IReadOnlyCollection<int> ids, Language language, DateTime utcNow, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(ids);
        if (ids.Count == 0)
        {
            return new Dictionary<int, ProductCardView>();
        }

        var english = language == Language.En;
        var today = CairoTime.DateAt(utcNow);
        var threshold = await db.SiteSettings.Select(settings => settings.LowStockThreshold).SingleAsync(cancellationToken);
        var products = db.Products.AsNoTracking().VisibleToShoppers(db.Categories).Where(product => ids.Contains(product.Id));
        var cards = await (
            from product in products
            join category in db.Categories.VisibleToShoppers() on product.CategoryId equals category.Id
            select new
            {
                product.Id,
                product.Slug,
                Name = english ? product.NameEn : product.NameAr,
                CategoryName = english ? category.Name.En : category.Name.Ar,
                product.Price,
                product.CompareAtPrice,
                product.NewUntil,
                product.IsBestSeller,
                RatingAverage = product.Rating.Average,
                RatingCount = product.Rating.Count,
                Images = db.ProductImages.Where(image => image.ProductId == product.Id)
                    .OrderBy(image => image.DisplayOrder).ThenBy(image => image.Id).Take(MaxImages)
                    .Select(image => new CardImage(image.Url, image.Width, image.Height, image.Lqip, english ? image.AltEn : image.AltAr))
                    .ToList(),
            }).ToListAsync(cancellationToken);

        // Keep stock separate so a large matrix never multiplies the image rows and their blur previews.
        var variants = await (
            from product in products
            from variant in product.Variants
            join color in db.Colors.Where(color => color.IsActive) on variant.ColorId equals color.Id into matches
            from color in matches.DefaultIfEmpty()
            orderby color.DisplayOrder, color.Id
            select new
            {
                variant.ProductId,
                variant.ColorId,
                variant.SizeId,
                Stock = new VariantStock(variant.Id, variant.StockQuantity, variant.IsActive, variant.IsRetired),
                Color = color == null ? null : new CardColor(english ? color.Name.En : color.Name.Ar, color.Hex),
            }).ToListAsync(cancellationToken);
        var byProduct = variants.ToLookup(variant => variant.ProductId);
        return cards.ToDictionary(card => card.Id, card =>
        {
            var options = byProduct[card.Id];
            var colors = options.Where(option => option.Stock.IsActive && !option.Stock.IsRetired)
                .Select(option => option.Color).OfType<CardColor>().Distinct().ToList();
            var result = ProductBadges.For(card.Price.Amount, card.CompareAtPrice?.Amount, card.NewUntil, today,
                card.IsBestSeller, threshold, [.. options.Select(option => option.Stock)]);
            var hasOptions = options.Any(option => option.Stock.IsActive && !option.Stock.IsRetired &&
                (option.ColorId is not null || option.SizeId is not null));
            return new ProductCardView(
                card.Id, card.Slug.Value, card.Name!, card.CategoryName, card.Price.Amount, card.CompareAtPrice?.Amount,
                result.DiscountPercent, card.Images, [.. colors.Take(MaxColors)], Math.Max(0, colors.Count - MaxColors),
                card.RatingAverage, card.RatingCount, result.Badges, result.LowStockLeft, result.InStock, hasOptions, hasOptions ? null : result.DefaultVariantId);
        });
    }
}
