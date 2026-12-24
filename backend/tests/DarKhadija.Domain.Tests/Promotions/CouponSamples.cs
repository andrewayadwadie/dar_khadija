using DarKhadija.Domain.Common;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Shopping;
using static DarKhadija.Domain.Tests.Catalog.ProductTests;

namespace DarKhadija.Domain.Tests.Promotions;

/// <summary>EID20 of the spec without its conditions: 20% off everything, from 1 April 2027 on.</summary>
internal static class CouponSamples
{
    public static readonly DateTime Start = new(2027, 4, 1, 0, 0, 0, DateTimeKind.Utc);

    public static readonly DateTime During = Start.AddDays(2);

    public static CouponTerms Terms { get; } = new()
    {
        Name = "Eid offer",
        Type = CouponType.Percentage,
        Value = 20,
        StartsAt = Start,
        Scope = CouponScope.All,
        IsActive = true,
    };

    public static CouponTerms Fixed(decimal pounds) => Terms with { Type = CouponType.FixedAmount, Value = pounds };

    public static CouponTerms FreeShipping { get; } = Terms with { Type = CouponType.FreeShipping, Value = null };

    public static Coupon Single(CouponTerms? terms = null, string code = "EID20") => Coupon.Create(terms ?? Terms, code, Start).Value;

    public static Coupon Batch(CouponTerms? terms = null, int count = 3) =>
        Coupon.CreateBatch(terms ?? Terms, "RMD", count, Start).Value;

    /// <summary>The code EID20 in her bag. No order has used it, unless <paramref name="uses"/> says so.</summary>
    public static CouponCheck Check(CouponTerms? terms = null, DateTime? now = null, int uses = 0, string code = "EID20") =>
        new(code, WithId(Single(terms, code), 9), new CouponUsage(uses), now ?? During);

    /// <summary>The fields a refusal names.</summary>
    public static IEnumerable<string> Fields(Result result)
    {
        Assert.Equal("VALIDATION_FAILED", result.Error.Code);
        return result.Error.Fields!.Keys.Order(StringComparer.Ordinal);
    }

    /// <summary>A line that can be bought, of product 1 in category 10 unless it says otherwise.</summary>
    public static PricedLine Line(
        int variantId, decimal unitPrice, int quantity = 1, int product = 1, int category = 10, int? parent = null, bool onSale = false) =>
        new(variantId, unitPrice, null, quantity, null, 10, unitPrice * quantity, IsAvailable: true, [],
            new LineProduct(product, category, parent, onSale));

    /// <summary>A line that can only be removed.</summary>
    public static PricedLine Gone(int variantId, decimal unitPrice, int quantity = 1) =>
        new(variantId, unitPrice, null, quantity, null, 0, 0, IsAvailable: false, [CartWarning.OutOfStock]);

    public static PricedCart Bag(params PricedLine[] lines) =>
        new(lines, lines.Sum(line => line.Quantity), lines.Sum(line => line.LineTotal));
}
