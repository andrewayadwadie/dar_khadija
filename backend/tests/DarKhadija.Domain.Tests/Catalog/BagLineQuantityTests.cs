using DarKhadija.Domain.Catalog;
using static DarKhadija.Domain.Tests.Catalog.ProductTests;

namespace DarKhadija.Domain.Tests.Catalog;

/// <summary>T063: the proposed total of one bag line against current stock and the line limit (FR-002a).</summary>
public sealed class BagLineQuantityTests
{
    private static ProductVariant Variant(int stock, bool active = true)
    {
        var product = Draft();
        product.SetVariants(new Dictionary<int, string>(), new Dictionary<int, string>(), [new VariantRow(null, null, null, stock, active)], 7);
        return product.Variants[0];
    }

    [Theory]
    [InlineData(3, 5, 3)]
    [InlineData(4, 5, 4)]
    [InlineData(5, 5, 10)]
    [InlineData(6, 5, 10)]
    [InlineData(40, 5, 10)]
    [InlineData(9, 20, 9)]
    [InlineData(15, 20, 10)]
    [InlineData(25, 20, 10)]
    public void The_line_limit_is_the_low_stock_count_when_low_and_ten_otherwise(int stock, int threshold, int limit) =>
        Assert.Equal(limit, BagLineQuantity.Limit(Variant(stock), threshold));

    [Theory]
    [InlineData(1)]
    [InlineData(3)]
    public void A_total_up_to_a_low_count_is_approved(int total) =>
        Assert.True(BagLineQuantity.Check(Variant(3), 5, total).IsSuccess);

    [Theory]
    [InlineData(1)]
    [InlineData(10)]
    public void A_total_up_to_ten_is_approved_for_plenty_of_stock(int total) =>
        Assert.True(BagLineQuantity.Check(Variant(40), 5, total).IsSuccess);

    [Theory]
    [InlineData(3, 5, 4)]
    [InlineData(40, 5, 11)]
    [InlineData(6, 5, 7)]
    [InlineData(15, 20, 11)]
    [InlineData(25, 20, 11)]
    public void A_total_beyond_the_stock_or_the_line_limit_is_refused(int stock, int threshold, int total) =>
        Assert.Equal("OUT_OF_STOCK", BagLineQuantity.Check(Variant(stock), threshold, total).Error.Code);

    [Fact]
    public void Stock_equal_to_the_threshold_is_not_low_but_still_caps_the_total()
    {
        var variant = Variant(5);

        Assert.Equal(10, BagLineQuantity.Limit(variant, 5));
        Assert.True(BagLineQuantity.Check(variant, 5, 5).IsSuccess);
        Assert.Equal("OUT_OF_STOCK", BagLineQuantity.Check(variant, 5, 6).Error.Code);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void A_total_below_one_is_invalid(int total) =>
        Assert.Equal("VALIDATION_FAILED", BagLineQuantity.Check(Variant(4), 5, total).Error.Code);

    [Fact]
    public void A_sold_out_variant_is_refused() =>
        Assert.Equal("OUT_OF_STOCK", BagLineQuantity.Check(Variant(0), 5, 1).Error.Code);

    [Fact]
    public void A_disabled_variant_is_refused() =>
        Assert.Equal("OUT_OF_STOCK", BagLineQuantity.Check(Variant(8, active: false), 5, 1).Error.Code);

    [Fact]
    public void A_retired_variant_is_refused()
    {
        var product = Draft();
        product.SetVariants(new Dictionary<int, string> { [1] = "black" }, new Dictionary<int, string>(),
            [new VariantRow(1, null, null, 8, true)], 7);
        product.SetVariants(new Dictionary<int, string> { [2] = "rose" }, new Dictionary<int, string>(),
            [new VariantRow(2, null, null, 8, true)], 7);
        var retired = Assert.Single(product.Variants, variant => variant.IsRetired);

        Assert.Equal("OUT_OF_STOCK", BagLineQuantity.Check(retired, 5, 1).Error.Code);
    }

    [Fact]
    public void A_refusal_carries_no_quantity()
    {
        var error = BagLineQuantity.Check(Variant(6), 5, 7).Error;

        Assert.Null(error.Fields);
        Assert.DoesNotContain("6", error.Message, StringComparison.Ordinal);
    }
}
