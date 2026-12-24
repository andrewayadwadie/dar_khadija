using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.Shopping;
using static DarKhadija.Domain.Tests.Catalog.ProductTests;
using static DarKhadija.Domain.Tests.Orders.OrderSamples;
using static DarKhadija.Domain.Tests.Promotions.CouponSamples;

namespace DarKhadija.Domain.Tests.Shopping;

/// <summary>T003: the only place that adds up an order (011, FR-002, FR-004).</summary>
public sealed class CheckoutQuoteTests
{
    private const int Bag = 13;

    private static decimal Amount(string amount) => decimal.Parse(amount, System.Globalization.CultureInfo.InvariantCulture);

    private static PricedCart Cart(params (int VariantId, int Quantity, CartOffer Offer)[] lines) => CartPricing.Price(
        lines.Select(line => Line(line.VariantId, line.Quantity)),
        lines.ToDictionary(line => line.VariantId, line => line.Offer), threshold: 5);

    [Fact]
    public void Only_what_can_be_bought_is_ordered_and_the_rest_is_left_out()
    {
        var quote = CheckoutQuote.For(
            Cart((Dress, 1, Offer(20, 1200)), (Scarf, 3, Offer(0, 99.50m)), (Bag, 1, Offer(9, 500, shown: false))), Served(), null).Value;

        Assert.Equal([Dress], quote.Lines.Select(line => line.VariantId));
        Assert.Equal([Scarf, Bag], quote.LeftOut.Select(line => line.VariantId).Order());
        Assert.Equal((1, 1200m, 1260m), (quote.ItemsCount, quote.Subtotal, quote.Total));
    }

    [Fact]
    public void A_line_with_fewer_pieces_than_she_wanted_counts_what_is_left()
    {
        var quote = CheckoutQuote.For(Cart((Dress, 3, Offer(2, 1200))), Served(), null).Value;

        Assert.Equal((2, 2400m, 2460m), (quote.ItemsCount, quote.Subtotal, quote.Total));
        Assert.Equal(3, Assert.Single(quote.Lines).PreviousQuantity);
    }

    [Theory]
    [InlineData("1199.99", 60)]
    [InlineData("1200", 0)]
    [InlineData("1300", 0)]
    public void Delivery_is_free_from_exactly_the_threshold(string price, int fee)
    {
        var quote = CheckoutQuote.For(Cart((Dress, 1, Offer(20, Amount(price)))), Served(), Egp(1200)).Value;

        Assert.Equal((fee, fee == 0), (quote.Shipping!.Fee, quote.Shipping.IsFree));
        Assert.Equal(Amount(price) + fee, quote.Total);
        Assert.Equal((1200m, fee == 0 ? 0 : 0.01m), (quote.FreeShipping!.Threshold, quote.FreeShipping.Remaining));
    }

    [Fact]
    public void Without_a_governorate_there_is_no_fee_and_no_total()
    {
        var quote = CheckoutQuote.For(Cart((Dress, 1, Offer(20, 1200))), governorate: null, null).Value;

        Assert.Equal((1200m, null, null, null), (quote.Subtotal, quote.Shipping, quote.Total, quote.FreeShipping));
    }

    [Fact]
    public void The_delivery_days_are_the_governorates()
    {
        var shipping = CheckoutQuote.For(Cart((Dress, 1, Offer(20, 1200))), Served(), null).Value.Shipping!;

        Assert.Equal((60m, false, 1, 3), (shipping.Fee, shipping.IsFree, shipping.DeliveryDaysMin, shipping.DeliveryDaysMax));
    }

    [Fact]
    public void A_governorate_that_is_switched_off_is_refused()
    {
        var closed = new Governorate(Giza, 2);

        Assert.Equal("GOVERNORATE_NOT_SERVED", CheckoutQuote.For(Cart((Dress, 1, Offer(20, 1200))), closed, null).Error.Code);
    }

    [Fact]
    public void Nothing_to_buy_costs_nothing_to_deliver()
    {
        var quote = CheckoutQuote.For(Cart((Dress, 1, Offer(0, 1200))), Served(), null).Value;

        Assert.Equal((0, 0, 0m, null, null), (quote.Lines.Count, quote.ItemsCount, quote.Subtotal, quote.Shipping, quote.Total));
    }

    [Theory]
    [InlineData("1260", true)]
    [InlineData("1259.99", false)]
    [InlineData("1200", false)] // The fee counts.
    [InlineData(null, true)]
    public void The_maximum_is_compared_with_the_total_including_the_fee(string? maximum, bool allowed)
    {
        var quote = CheckoutQuote.For(Cart((Dress, 1, Offer(20, 1200))), Served(), null).Value;

        var checkedMaximum = quote.CheckMaximum(maximum is null ? null : Egp(Amount(maximum)));

        Assert.Equal(allowed ? null : "COD_LIMIT_EXCEEDED", checkedMaximum.IsSuccess ? null : checkedMaximum.Error.Code);
    }

    [Fact]
    public void Without_a_total_the_maximum_is_not_known_to_be_passed() =>
        Assert.True(CheckoutQuote.For(Cart((Dress, 1, Offer(20, 1200))), null, null).Value.CheckMaximum(Egp(1)).IsSuccess);

    private static PricedCart OneDress(decimal price = 1200) => Cart((Dress, 1, Offer(20, price)));

    [Fact] // T031 (012, US3, FR-011).
    public void A_percentage_and_an_amount_come_off_before_the_fee_is_added()
    {
        var percentage = CheckoutQuote.For(OneDress(), Served(), null, Check()).Value;
        var amount = CheckoutQuote.For(OneDress(), Served(), null, Check(Fixed(300))).Value;

        Assert.Equal((1200m, 240m, 60m, 1020m), (percentage.Subtotal, percentage.Discount, percentage.Shipping!.Fee, percentage.Total));
        Assert.Equal((1200m, 300m, 60m, 960m), (amount.Subtotal, amount.Discount, amount.Shipping!.Fee, amount.Total));
        Assert.Equal((0m, 0m), (percentage.ShippingDiscount, amount.ShippingDiscount));
        Assert.Equal(("EID20", true), (percentage.Coupon!.Code, percentage.Coupon.Result.IsApplied));
    }

    [Fact]
    public void A_free_shipping_coupon_waives_the_fee_of_the_governorate()
    {
        var quote = CheckoutQuote.For(OneDress(), Served(85), null, Check(FreeShipping)).Value;

        Assert.Equal((0m, true, 85m, 0m, 1200m), (
            quote.Shipping!.Fee, quote.Shipping.IsFree, quote.ShippingDiscount, quote.Discount, quote.Total));
        Assert.Equal((1, 3), (quote.Shipping.DeliveryDaysMin, quote.Shipping.DeliveryDaysMax));
    }

    [Fact]
    public void Without_a_governorate_the_coupon_is_judged_as_in_the_bag()
    {
        var percentage = CheckoutQuote.For(OneDress(), null, null, Check()).Value;
        var freeShipping = CheckoutQuote.For(OneDress(), null, Egp(1201), Check(FreeShipping)).Value;
        var freeAlready = CheckoutQuote.For(OneDress(), null, Egp(1200), Check(FreeShipping)).Value;

        Assert.Equal((240m, null, null), (percentage.Discount, percentage.Shipping, percentage.Total));
        Assert.Equal((null, 0m, null), (freeShipping.Coupon!.Result.Problem, freeShipping.ShippingDiscount, freeShipping.Total));
        Assert.Equal(CouponProblem.DeliveryFree, freeAlready.Coupon!.Result.Problem);
    }

    [Theory]
    [InlineData(60, 1200)] // From the threshold on.
    [InlineData(0, null)] // This governorate costs nothing.
    public void A_free_shipping_coupon_waits_where_delivery_is_free_anyway(int fee, int? threshold)
    {
        var quote = CheckoutQuote.For(OneDress(), Served(fee), threshold is { } from ? Egp(from) : null, Check(FreeShipping)).Value;

        Assert.Equal((CouponProblem.DeliveryFree, 0m, 1200m), (quote.Coupon!.Result.Problem, quote.ShippingDiscount, quote.Total));
    }

    [Fact]
    public void Free_delivery_looks_at_the_subtotal_before_the_discount()
    {
        var reached = CheckoutQuote.For(OneDress(), Served(), Egp(1200), Check()).Value;
        var missed = CheckoutQuote.For(OneDress(1199), Served(), Egp(1200), Check()).Value;

        Assert.Equal((0m, 0m, 960m), (reached.Shipping!.Fee, reached.FreeShipping!.Remaining, reached.Total));
        Assert.Equal((60m, 1m, 1199m - 240 + 60), (missed.Shipping!.Fee, missed.FreeShipping!.Remaining, missed.Total));
    }

    [Theory]
    [InlineData(1020, true)]
    [InlineData(1019, false)]
    public void The_maximum_is_compared_with_the_total_after_the_discount(int maximum, bool allowed) =>
        Assert.Equal(allowed, CheckoutQuote.For(OneDress(), Served(), null, Check()).Value.CheckMaximum(Egp(maximum)).IsSuccess);

    [Fact]
    public void A_coupon_that_waits_changes_nothing()
    {
        var quote = CheckoutQuote.For(OneDress(), Served(), null, Check(Terms with { MinSubtotal = 2000 })).Value;

        Assert.Equal((0m, 0m, 60m, 1260m), (quote.Discount, quote.ShippingDiscount, quote.Shipping!.Fee, quote.Total));
        Assert.Equal((CouponProblem.MinSubtotal, 800m), (quote.Coupon!.Result.Problem, quote.Coupon.Result.Remaining));
    }

    [Fact]
    public void An_order_can_cost_nothing()
    {
        var quote = CheckoutQuote.For(OneDress(), Served(), Egp(1000), Check(Fixed(5000))).Value;

        Assert.Equal((1200m, 0m, 0m), (quote.Discount, quote.Shipping!.Fee, quote.Total));
        Assert.True(quote.CheckMaximum(Egp(1)).IsSuccess);
    }

    [Fact]
    public void Nothing_comes_off_what_is_left_out()
    {
        var cart = Cart((Dress, 1, Offer(20, 1200)), (Scarf, 1, Offer(0, 500)));
        var quote = CheckoutQuote.For(cart, Served(), null, Check()).Value;
        var nothing = CheckoutQuote.For(Cart((Dress, 1, Offer(0, 1200))), Served(), null, Check()).Value;

        Assert.Equal((240m, 1020m), (quote.Discount, quote.Total));
        Assert.Equal((0m, null, CouponProblem.NotApplicable), (nothing.Discount, nothing.Total, nothing.Coupon!.Result.Problem));
    }
}
