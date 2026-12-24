using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Promotions;
using DarKhadija.Application.Promotions.Storefront;
using DarKhadija.Application.Storefront.Products;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Shopping;

/// <summary>Her bag at current prices and stock. It has a subtotal and no total: the exact shipping fee comes at checkout.</summary>
/// <param name="Lines">Newest first.</param>
/// <param name="ItemsCount">The pieces of every line, also of those that can only be removed.</param>
/// <param name="Subtotal">Before the discount.</param>
/// <param name="Discount">What the coupon takes off; 0 without one, while it waits, and for free shipping.</param>
/// <param name="FreeShipping">Compares the subtotal before the discount, so a coupon never makes delivery dearer.</param>
/// <param name="Coupon">Null without a code, and in an empty bag, which has nothing to judge it by.</param>
public sealed record CartView(
    IReadOnlyList<CartLineView> Lines, int ItemsCount, decimal Subtotal, decimal Discount, decimal DiscountedSubtotal,
    CartShippingView? Shipping = null, FreeShippingProgress? FreeShipping = null, CartCouponView? Coupon = null)
{
    public static readonly CartView Empty = new([], 0, 0, 0, 0);

    /// <summary>Reads the bag, prices it and judges its coupon again. It never writes, so a refresh changes nothing.</summary>
    internal static async Task<CartView> ReadAsync(
        IAppDbContext db, ICartStore carts, ShopperId shopper, Language language, DateTime now, CancellationToken cancellationToken) =>
        await ShowAsync(db, await carts.ReadAsync(shopper, cancellationToken), shopper, language, now, cancellationToken);

    /// <summary>What a bag with these lines and this code costs now, whether or not it is saved like that.</summary>
    internal static async Task<CartView> ShowAsync(
        IAppDbContext db, StoredCart stored, ShopperId shopper, Language language, DateTime now, CancellationToken cancellationToken)
    {
        var lines = stored.Lines;
        if (lines.Count == 0)
        {
            return Empty;
        }

        List<int> ids = [.. lines.Select(line => line.VariantId)];
        // Read the rates and their threshold together so one bag uses the same dashboard save.
        var rates = await (
            from settings in db.SiteSettings.AsNoTracking()
            from governorate in db.Governorates.Where(governorate => governorate.IsActive).DefaultIfEmpty()
            select new { settings.LowStockThreshold, settings.FreeShippingThreshold, Governorate = governorate }
        ).ToListAsync(cancellationToken);
        var shipping = rates[0];
        var texts = await DescribeAsync(db, ids, cancellationToken);

        // Whatever was in a bag had stock once, and such a variant always stays in the database.
        var cart = await PriceAsync(
            db, [.. lines.Where(line => texts.ContainsKey(line.VariantId))], shipping.LowStockThreshold, cancellationToken);
        var estimate = ShippingEstimate.For(
            cart, rates.Select(rate => rate.Governorate).OfType<Governorate>(), shipping.FreeShippingThreshold);

        CartCouponView? coupon = null;
        CouponResult? given = null;
        if (stored.CouponCode is { } code)
        {
            var check = await CouponChecks.ReadAsync(db, code, shopper.CustomerId, now, cancellationToken);
            given = check.Judge(cart, estimate is { IsFree: true });
            coupon = CartCouponView.For(code, check.Coupon, given, language);
        }

        var discount = given?.Discount ?? 0;
        return new CartView(
            Show(cart.Lines, texts, language), cart.ItemsCount, cart.Subtotal, discount, cart.Subtotal - discount,
            estimate is null ? null : new CartShippingView(estimate.From, estimate.IsFree || given is { WaivesShipping: true }),
            estimate?.Progress, coupon);
    }

    /// <summary>These lines at current prices and stock, straight from the database.</summary>
    internal static async Task<PricedCart> PriceAsync(
        IAppDbContext db, IReadOnlyList<CartLine> lines, CancellationToken cancellationToken)
    {
        var threshold = await db.SiteSettings.Select(settings => settings.LowStockThreshold).SingleAsync(cancellationToken);
        return await PriceAsync(db, lines, threshold, cancellationToken);
    }

    internal static async Task<PricedCart> PriceAsync(
        IAppDbContext db, IReadOnlyList<CartLine> lines, int lowStockThreshold, CancellationToken cancellationToken)
    {
        List<int> ids = [.. lines.Select(line => line.VariantId)];
        var shown = await db.VariantsShoppersSee().Where(item => ids.Contains(item.Variant.Id)).ToListAsync(cancellationToken);
        var offers = shown.ToDictionary(
            item => item.Variant.Id, item => new CartOffer(item.Variant, item.Price.Amount, IsShown: true, item.Product));
        return CartPricing.Price(lines, offers, lowStockThreshold);
    }

    /// <param name="texts">From <see cref="DescribeAsync"/>.</param>
    internal static IReadOnlyList<CartLineView> Show(
        IEnumerable<PricedLine> lines, IReadOnlyDictionary<int, CartLineText> texts, Language language) =>
        [.. lines.Select(line => Show(line, texts[line.VariantId], language))];

    private static CartLineView Show(PricedLine line, CartLineText text, Language language) => new(
        line.VariantId, text.ProductId, text.Slug, text.NameIn(language), text.Image?.In(language), text.Color?.Name.In(language),
        text.Size, line.UnitPrice, line.PreviousUnitPrice, line.Quantity, line.PreviousQuantity, line.MaxQuantity, line.LineTotal,
        line.IsAvailable, line.Warnings);

    /// <summary>
    /// What the lines are called, also those of a product that was hidden or deleted since: she put it in her bag,
    /// so she is told which one it was. Whether it can be bought is not decided here.
    /// </summary>
    internal static async Task<Dictionary<int, CartLineText>> DescribeAsync(
        IAppDbContext db, IReadOnlyCollection<int> variantIds, CancellationToken cancellationToken) => await (
            from product in db.Products.IgnoreQueryFilters().AsNoTracking()
            from variant in product.Variants
            where variantIds.Contains(variant.Id)
            join color in db.Colors on variant.ColorId equals color.Id into colors
            from color in colors.DefaultIfEmpty()
            join size in db.Sizes on variant.SizeId equals size.Id into sizes
            from size in sizes.DefaultIfEmpty()
            select new
            {
                VariantId = variant.Id,
                Text = new CartLineText(
                    product.Id,
                    product.Slug.Value,
                    product.NameAr,
                    product.NameEn,
                    color,
                    size == null ? null : size.Code,
                    variant.Sku!,
                    product.CompareAtPrice,
                    // The picture of her colour, and otherwise the product's first.
                    db.ProductImages.Where(image => image.ProductId == product.Id)
                        .OrderBy(image => variant.ColorId != null && image.ColorId == variant.ColorId ? 0 : 1)
                        .ThenBy(image => image.DisplayOrder).ThenBy(image => image.Id)
                        .Select(image => new CartLineImage(
                            image.Url, image.Width, image.Height, image.Lqip, image.AltAr, image.AltEn))
                        .FirstOrDefault()),
            }).ToDictionaryAsync(row => row.VariantId, row => row.Text, cancellationToken);
}

/// <param name="From">The lowest active governorate fee, or null when shipping is calculated at checkout.</param>
/// <param name="IsFree">From the shop's threshold on, or by her coupon.</param>
public sealed record CartShippingView(decimal? From, bool IsFree);

/// <param name="PreviousUnitPrice">The price she was last shown, with PRICE_CHANGED only.</param>
/// <param name="PreviousQuantity">What she had asked for, with QUANTITY_REDUCED only.</param>
/// <param name="MaxQuantity">Where the stepper ends: the low-stock count of a low variant, otherwise 10.</param>
/// <param name="Available">False when it can only be removed. It is then left out of the subtotal.</param>
/// <param name="Warnings">What changed since she was last shown the line. They stay until she has seen them.</param>
public sealed record CartLineView(
    int VariantId, int ProductId, string Slug, string Name, CardImage? Image, string? Color, string? Size,
    decimal UnitPrice, decimal? PreviousUnitPrice, int Quantity, int? PreviousQuantity, int MaxQuantity, decimal LineTotal,
    bool Available, IReadOnlyList<CartWarning> Warnings);
