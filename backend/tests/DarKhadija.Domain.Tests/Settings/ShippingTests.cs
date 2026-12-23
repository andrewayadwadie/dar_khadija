using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Settings;

public class ShippingTests
{
    private static readonly DateTime Now = new(2026, 12, 17, 9, 0, 0, DateTimeKind.Utc);

    private readonly Governorate _giza = new(LocalizedText.Create("الجيزة", "Giza", Governorate.MaxNameLength).Value, 2);

    private static Money Egp(decimal amount) => Money.Create(amount).Value;

    [Fact]
    public void A_governorate_starts_inactive_without_a_fee()
    {
        Assert.False(_giza.IsActive);
        Assert.Null(_giza.ShippingFee);
        Assert.Null(_giza.DeliveryDaysMin);
        Assert.Null(_giza.DeliveryDaysMax);
        Assert.Equal(2, _giza.DisplayOrder);
    }

    [Theory]
    [InlineData(false, false, "shippingFee,deliveryDaysMin,deliveryDaysMax")]
    [InlineData(true, false, "deliveryDaysMin,deliveryDaysMax")]
    [InlineData(false, true, "shippingFee")]
    public void Activation_needs_a_fee_and_delivery_days(bool withFee, bool withDays, string missing)
    {
        var result = _giza.Change(
            withFee ? Egp(50) : null, withDays ? (byte)1 : null, withDays ? (byte)2 : null, isActive: true);

        Assert.Equal("GOVERNORATE_INCOMPLETE", result.Error.Code);
        Assert.Equal(missing.Split(','), result.Error.Fields!.Keys);
        Assert.False(_giza.IsActive);
        Assert.Null(_giza.ShippingFee);
    }

    [Fact]
    public void A_fee_of_zero_is_valid_and_means_free_delivery()
    {
        Assert.True(_giza.Change(Egp(0), 1, 2, isActive: true).IsSuccess);

        Assert.True(_giza.IsActive);
        Assert.Equal(0m, _giza.ShippingFee!.Amount);
        Assert.Equal(0m, _giza.ShippingFor(Egp(100), freeShippingThreshold: null).Value.Amount);
    }

    [Fact]
    public void An_inactive_governorate_may_be_half_filled()
    {
        Assert.True(_giza.Change(Egp(50), null, null, isActive: false).IsSuccess);

        Assert.Equal(50m, _giza.ShippingFee!.Amount);
    }

    [Fact]
    public void Negative_fees_are_refused()
    {
        Assert.Equal("MONEY_INVALID", Money.Create(-1).Error.Code);
    }

    [Theory]
    [InlineData(3, 2, "deliveryDaysMax")]
    [InlineData(0, 2, "deliveryDaysMin")]
    [InlineData(1, 31, "deliveryDaysMax")]
    [InlineData(1, null, "deliveryDaysMax")]
    [InlineData(null, 2, "deliveryDaysMin")]
    public void Delivery_days_are_1_to_30_with_the_minimum_first(int? min, int? max, string field)
    {
        var result = _giza.Change(Egp(50), (byte?)min, (byte?)max, isActive: false);

        Assert.Equal("VALIDATION_FAILED", result.Error.Code);
        Assert.Equal([field], result.Error.Fields!.Keys);
        Assert.Null(_giza.ShippingFee);
    }

    [Fact]
    public void Clearing_the_fee_of_an_active_governorate_is_refused()
    {
        _giza.Change(Egp(50), 1, 2, isActive: true);

        var result = _giza.Change(null, 1, 2, isActive: true);

        Assert.Equal("GOVERNORATE_INCOMPLETE", result.Error.Code);
        Assert.Equal(50m, _giza.ShippingFee!.Amount);
    }

    [Fact]
    public void Clearing_the_fee_while_turning_it_off_is_allowed()
    {
        _giza.Change(Egp(50), 1, 2, isActive: true);

        Assert.True(_giza.Change(null, null, null, isActive: false).IsSuccess);

        Assert.False(_giza.IsActive);
        Assert.Null(_giza.ShippingFee);
    }

    [Theory]
    [InlineData("1499.99", 60)]
    [InlineData("1500", 0)]
    [InlineData("2000", 0)]
    public void Shipping_is_free_from_exactly_the_threshold(string subtotalAfterDiscounts, int fee)
    {
        _giza.Change(Egp(60), 1, 2, isActive: true);

        var subtotal = Egp(decimal.Parse(subtotalAfterDiscounts, System.Globalization.CultureInfo.InvariantCulture));
        Assert.Equal(fee, _giza.ShippingFor(subtotal, Egp(1500)).Value.Amount);
    }

    [Fact]
    public void Shipping_is_never_free_without_a_threshold()
    {
        _giza.Change(Egp(60), 1, 2, isActive: true);

        Assert.Equal(60m, _giza.ShippingFor(Egp(1_000_000), freeShippingThreshold: null).Value.Amount);
    }

    [Fact]
    public void An_inactive_governorate_is_not_served()
    {
        _giza.Change(Egp(60), 1, 2, isActive: false);

        Assert.Equal("GOVERNORATE_NOT_SERVED", _giza.ShippingFor(Egp(100), null).Error.Code);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(50)]
    public void Low_stock_is_1_to_50(int threshold)
    {
        var settings = new SiteSettings();

        Assert.True(settings.UpdateShipping(settings.ShippingVersion, null, (byte)threshold, null, 3, 7, Now).IsSuccess);

        Assert.Equal(threshold, settings.LowStockThreshold);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(51)]
    public void Low_stock_outside_1_to_50_is_refused(int threshold)
    {
        var settings = new SiteSettings();

        var result = settings.UpdateShipping(settings.ShippingVersion, null, (byte)threshold, null, 3, 7, Now);

        Assert.Equal("VALIDATION_FAILED", result.Error.Code);
        Assert.Equal(["lowStockThreshold"], result.Error.Fields!.Keys);
        Assert.Equal(5, settings.LowStockThreshold);
    }

    [Fact]
    public void A_free_shipping_threshold_of_zero_is_refused()
    {
        var settings = new SiteSettings();

        var result = settings.UpdateShipping(settings.ShippingVersion, Egp(0), 5, null, 3, 7, Now);

        Assert.Equal(["freeShippingThreshold"], result.Error.Fields!.Keys);
    }

    [Fact]
    public void Saving_the_shipping_tab_raises_only_its_own_version()
    {
        var settings = new SiteSettings();
        var (contact, shipping) = (settings.ContactVersion, settings.ShippingVersion);

        Assert.True(settings.UpdateShipping(shipping, Egp(1500), 8, Egp(9000), 2, savedById: 7, Now).IsSuccess);
        Assert.Equal("CONCURRENCY_CONFLICT", settings.UpdateShipping(shipping, null, 9, null, 5, savedById: 8, Now).Error.Code);

        Assert.Equal(1500m, settings.FreeShippingThreshold!.Amount);
        Assert.Equal(8, settings.LowStockThreshold);
        Assert.Equal((9000m, 2), (settings.MaxOrderTotal!.Amount, settings.MaxOpenOrders));
        Assert.Equal((contact, shipping + 1), (settings.ContactVersion, settings.ShippingVersion));
        Assert.Equal((7, Now), (settings.ShippingSavedById, settings.ShippingSavedAt));
    }

    /// <summary>T006 of 011: the limits of FR-011 and FR-011a.</summary>
    [Fact]
    public void An_order_may_cost_20000_and_three_may_be_open_until_she_changes_it()
    {
        var settings = new SiteSettings();

        Assert.Equal((20_000m, 3), (settings.MaxOrderTotal!.Amount, settings.MaxOpenOrders));
    }

    [Theory]
    [InlineData(1)]
    [InlineData(20)]
    public void One_to_twenty_orders_may_be_open(byte most)
    {
        var settings = new SiteSettings();

        Assert.True(settings.UpdateShipping(settings.ShippingVersion, null, 5, null, most, 7, Now).IsSuccess);

        Assert.Equal((null, most), (settings.MaxOrderTotal, settings.MaxOpenOrders));
    }

    [Theory]
    [InlineData(0, 3, "maxOrderTotal")]
    [InlineData(100, 0, "maxOpenOrders")]
    [InlineData(100, 21, "maxOpenOrders")]
    public void Limits_that_would_stop_every_order_or_none_are_refused(int maxTotal, byte maxOpen, string field)
    {
        var settings = new SiteSettings();

        var result = settings.UpdateShipping(settings.ShippingVersion, null, 5, Egp(maxTotal), maxOpen, 7, Now);

        Assert.Equal([field], result.Error.Fields!.Keys);
        Assert.Equal((20_000m, 3, 1), (settings.MaxOrderTotal!.Amount, settings.MaxOpenOrders, settings.ShippingVersion));
    }
}
