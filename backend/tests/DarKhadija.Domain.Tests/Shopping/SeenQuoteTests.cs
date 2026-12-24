using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Shopping;
using static DarKhadija.Domain.Tests.Catalog.ProductTests;
using static DarKhadija.Domain.Tests.Orders.OrderSamples;
using static DarKhadija.Domain.Tests.Promotions.CouponSamples;

namespace DarKhadija.Domain.Tests.Shopping;

/// <summary>T003: what she was shown against what it is now (011, FR-005, SC-000).</summary>
public sealed class SeenQuoteTests
{
    private static readonly SeenQuote Seen = new([new(Dress, 1, 1200), new(Scarf, 2, 100)], 0, 60, 1460);

    private static CheckoutQuote Now(params (int VariantId, int Wanted, int Stock, decimal Price)[] lines) => Now(60, lines);

    private static CheckoutQuote Now(decimal fee, params (int VariantId, int Wanted, int Stock, decimal Price)[] lines) => CheckoutQuote.For(
        CartPricing.Price(
            lines.Select(line => Line(line.VariantId, line.Wanted)),
            lines.ToDictionary(line => line.VariantId, line => Offer(line.Stock, line.Price)), threshold: 5),
        Served(fee), freeShippingThreshold: null).Value;

    private static string? Code(SeenQuote seen, CheckoutQuote now)
    {
        var compared = seen.Compare(now);
        return compared.IsSuccess ? null : compared.Error.Code;
    }

    [Fact]
    public void The_same_is_fine()
    {
        Assert.Null(Code(Seen, Now((Dress, 1, 20, 1200), (Scarf, 2, 20, 100))));
        Assert.Null(Code(Seen, Now((Scarf, 2, 2, 100), (Dress, 1, 1, 1200)))); // In another order, with the last pieces.
    }

    [Fact]
    public void A_line_she_saw_reduced_is_fine_while_it_stays_so() =>
        Assert.Null(Code(Seen, Now((Dress, 1, 20, 1200), (Scarf, 5, 2, 100))));

    [Theory]
    [InlineData(1)]
    [InlineData(0)]
    public void Fewer_pieces_than_she_saw_is_out_of_stock(int left) =>
        Assert.Equal("OUT_OF_STOCK", Code(Seen, Now((Dress, 1, 20, 1200), (Scarf, 2, left, 100))));

    [Fact]
    public void The_stock_is_the_first_reason() =>
        Assert.Equal("OUT_OF_STOCK", Code(Seen, Now(80, (Dress, 1, 20, 1300), (Scarf, 2, 1, 100), (13, 1, 9, 10))));

    [Fact]
    public void Everything_sold_out_is_out_of_stock_too() =>
        Assert.Equal("OUT_OF_STOCK", Code(Seen, Now((Dress, 1, 0, 1200), (Scarf, 2, 0, 100))));

    [Fact]
    public void Other_lines_than_she_saw_is_another_bag()
    {
        Assert.Equal("BAG_CHANGED", Code(Seen, Now((Dress, 1, 20, 1200))));
        Assert.Equal("BAG_CHANGED", Code(Seen, Now((Dress, 1, 20, 1200), (Scarf, 2, 20, 100), (13, 1, 9, 10))));
        Assert.Equal("BAG_CHANGED", Code(Seen, Now((Dress, 1, 20, 1200), (Scarf, 1, 20, 100)))); // Changed on her phone.
        Assert.Equal("BAG_CHANGED", Code(Seen, Now((Dress, 1, 20, 1200), (Scarf, 3, 20, 100))));
    }

    [Fact]
    public void A_line_named_twice_is_another_bag() =>
        Assert.Equal("BAG_CHANGED", Code(
            new SeenQuote([new(Dress, 1, 1200), new(Dress, 1, 1200)], 0, 60, 2460), Now((Dress, 1, 20, 1200), (Scarf, 2, 20, 100))));

    [Fact]
    public void Nothing_to_buy_is_an_empty_bag()
    {
        Assert.Equal("CART_EMPTY", Code(Seen, Now()));
        Assert.Equal("CART_EMPTY", Code(new SeenQuote([], 0, 0, 0), Now((Dress, 1, 0, 1200))));
    }

    [Theory]
    [InlineData(1201, "100", 60)]
    [InlineData(1200, "99.99", 60)]
    [InlineData(1200, "100", 61)]
    [InlineData(1200, "100", 0)]
    [InlineData(1000, "200", 60)] // The same total by chance.
    [InlineData(1210, "100", 50)] // Again, with the fee.
    public void Another_price_or_fee_is_a_changed_price(int dress, string scarf, int fee) =>
        Assert.Equal("PRICE_CHANGED",
            Code(Seen, Now(fee, (Dress, 1, 20, dress), (Scarf, 2, 20, decimal.Parse(scarf, System.Globalization.CultureInfo.InvariantCulture)))));

    [Fact]
    public void A_total_she_did_not_see_is_a_changed_price() =>
        Assert.Equal("PRICE_CHANGED", Code(Seen with { Total = 1459 }, Now((Dress, 1, 20, 1200), (Scarf, 2, 20, 100))));

    /// <summary>EID20 took 20% off the two lines: 280 of 1400.</summary>
    private static readonly SeenQuote SeenWithCoupon = Seen with { Discount = 280, Total = 1180, CouponCode = "EID20" };

    private static CheckoutQuote With(
        CouponCheck? coupon, decimal dress = 1200, int scarves = 20, decimal fee = 60, bool freeFrom1000 = false) => CheckoutQuote.For(
        CartPricing.Price(
            [Line(Dress, 1), Line(Scarf, 2)],
            new Dictionary<int, CartOffer> { [Dress] = Offer(20, dress), [Scarf] = Offer(scarves, 100) }, threshold: 5),
        Served(fee), freeFrom1000 ? Egp(1000) : null, coupon).Value;

    [Fact] // T031 (012, US3, FR-013).
    public void The_same_coupon_with_the_same_discount_is_fine()
    {
        Assert.Null(Code(SeenWithCoupon, With(Check())));
        Assert.Null(Code(Seen with { ShippingFee = 0, Total = 1400, CouponCode = "EID20" }, With(Check(FreeShipping))));
    }

    [Fact]
    public void A_coupon_that_waited_and_still_does_is_fine() =>
        Assert.Null(Code(Seen, With(Check(now: Start.AddDays(-1)))));

    [Fact]
    public void A_coupon_that_gives_nothing_any_more_names_its_reason()
    {
        Assert.Equal("COUPON_INVALID", Code(SeenWithCoupon, With(Check(Terms with { IsActive = false }))));
        Assert.Equal("COUPON_INVALID", Code(SeenWithCoupon, With(new CouponCheck("EID20", null, new CouponUsage(0), During))));
        Assert.Equal("COUPON_EXPIRED", Code(SeenWithCoupon, With(Check(Terms with { EndsAt = During }))));
        Assert.Equal("COUPON_USED_UP", Code(SeenWithCoupon, With(Check(Terms with { UsageLimit = 1 }, uses: 1))));
        Assert.Equal("COUPON_DELIVERY_FREE", Code(
            Seen with { ShippingFee = 0, Total = 1400, CouponCode = "EID20" }, With(Check(FreeShipping), freeFrom1000: true)));

        var refused = SeenWithCoupon.Compare(With(Check(Terms with { MinSubtotal = 1500 })));
        Assert.Equal(("COUPON_MIN_SUBTOTAL", 100m), (refused.Error.Code, refused.Error.Remaining));
    }

    [Fact]
    public void Another_discount_than_she_saw_is_a_changed_coupon()
    {
        Assert.Equal("COUPON_CHANGED", Code(SeenWithCoupon, With(Check(Terms with { Value = 10 }))));
        Assert.Equal("COUPON_CHANGED", Code(SeenWithCoupon, With(Check(Terms with { Value = 30 })))); // Also a better one.
        Assert.Equal("COUPON_CHANGED", Code(SeenWithCoupon, With(Check(code: "RAMADAN")))); // Another code on her phone.
        Assert.Equal("COUPON_CHANGED", Code(SeenWithCoupon, With(null))); // Taken off on her phone.
        Assert.Equal("COUPON_CHANGED", Code(Seen with { Discount = 280, Total = 1180 }, With(null)));
    }

    [Fact]
    public void A_coupon_she_did_not_see_is_a_changed_coupon()
    {
        Assert.Equal("COUPON_CHANGED", Code(Seen, With(Check())));
        Assert.Equal("COUPON_CHANGED", Code(Seen, With(Check(FreeShipping))));
        Assert.Equal("COUPON_CHANGED", Code(Seen with { Discount = 280, Total = 1180 }, With(Check()))); // Its code is missing.
    }

    [Fact]
    public void Pieces_lines_and_unit_prices_come_before_the_coupon_and_the_fee_after_it()
    {
        var ended = Check(Terms with { EndsAt = During });

        Assert.Equal("OUT_OF_STOCK", Code(SeenWithCoupon, With(ended, dress: 1300, scarves: 1)));
        Assert.Equal("BAG_CHANGED", Code(SeenWithCoupon with { Lines = [new(Dress, 1, 1200)] }, With(ended, dress: 1300)));
        Assert.Equal("PRICE_CHANGED", Code(SeenWithCoupon, With(ended, dress: 1300)));
        Assert.Equal("COUPON_EXPIRED", Code(SeenWithCoupon, With(ended, fee: 80)));
        Assert.Equal("PRICE_CHANGED", Code(SeenWithCoupon, With(Check(), fee: 80)));
    }
}
