using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using static DarKhadija.Domain.Tests.Catalog.ProductTests;

namespace DarKhadija.Domain.Tests.Shopping;

public sealed class ShippingEstimateTests
{
    private static readonly Governorate[] Rates = [Rate(90), Rate(50), Rate(70), Rate(10, active: false)];

    [Fact]
    public void Uses_the_lowest_active_fee_and_only_shows_progress_with_a_threshold()
    {
        var estimate = Assert.IsType<ShippingEstimate>(ShippingEstimate.For(Bag(1300), Rates, null));

        Assert.Equal(50m, estimate.From);
        Assert.False(estimate.IsFree);
        Assert.Null(estimate.Progress);
    }

    [Fact]
    public void No_active_governorates_means_no_starting_fee()
    {
        var estimate = Assert.IsType<ShippingEstimate>(
            ShippingEstimate.For(Bag(1300), [Rate(50, active: false)], Amount(1500)));

        Assert.Null(estimate.From);
        Assert.False(estimate.IsFree);
        Assert.Equal(new FreeShippingProgress(1500, 200), estimate.Progress);
    }

    [Theory]
    [InlineData(1300, 200, false)]
    [InlineData(1500, 0, true)]
    [InlineData(1600, 0, true)]
    public void Uses_the_same_threshold_as_delivery_to_a_governorate(int subtotal, int remaining, bool isFree)
    {
        var threshold = Amount(1500);
        var estimate = Assert.IsType<ShippingEstimate>(ShippingEstimate.For(Bag(subtotal), Rates, threshold));

        Assert.Equal(Rates[1].ShippingFor(Amount(subtotal), threshold).Value.Amount == 0, estimate.IsFree);
        Assert.Equal(isFree, estimate.IsFree);
        Assert.Equal(new FreeShippingProgress(1500, remaining), estimate.Progress);
    }

    [Fact]
    public void An_empty_bag_has_neither_shipping_nor_progress() =>
        Assert.Null(ShippingEstimate.For(new PricedCart([], 0, 0), Rates, Amount(1500)));

    [Fact]
    public void Unavailable_lines_do_not_count_toward_free_shipping()
    {
        var cart = CartPricing.Price(
            [new CartLine(1, 1, 1500, DateTime.UnixEpoch)],
            new Dictionary<int, CartOffer>(),
            threshold: 5);

        var estimate = Assert.IsType<ShippingEstimate>(ShippingEstimate.For(cart, Rates, Amount(1500)));

        Assert.Equal(1, cart.ItemsCount);
        Assert.False(estimate.IsFree);
        Assert.Equal(1500m, estimate.Progress?.Remaining);
    }

    private static PricedCart Bag(decimal subtotal)
    {
        var product = Draft();
        product.SetVariants(new Dictionary<int, string>(), new Dictionary<int, string>(),
            [new VariantRow(null, null, null, 20, IsActive: true)], 7);
        return CartPricing.Price(
            [new CartLine(1, 1, subtotal, DateTime.UnixEpoch)],
            new Dictionary<int, CartOffer> { [1] = new(product.Variants[0], subtotal, IsShown: true) },
            threshold: 5);
    }

    private static Governorate Rate(decimal fee, bool active = true)
    {
        var governorate = new Governorate(LocalizedText.Create("القاهرة", "Cairo", Governorate.MaxNameLength).Value, 1);
        Assert.True(governorate.Change(Amount(fee), 1, 3, active).IsSuccess);
        return governorate;
    }

    private static Money Amount(decimal amount) => Money.Create(amount).Value;
}
