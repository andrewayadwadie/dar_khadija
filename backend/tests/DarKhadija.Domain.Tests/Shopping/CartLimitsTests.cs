using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Shopping;
using static DarKhadija.Domain.Tests.Catalog.ProductTests;

namespace DarKhadija.Domain.Tests.Shopping;

/// <summary>T002: how much a bag and the favourites hold (009, FR-009).</summary>
public sealed class CartLimitsTests
{
    private static ProductVariant Variant(int stock, bool active = true)
    {
        var product = Draft();
        product.SetVariants(new Dictionary<int, string>(), new Dictionary<int, string>(), [new VariantRow(null, null, null, stock, active)], 7);
        return product.Variants[0];
    }

    [Fact]
    public void A_bag_holds_30_lines_and_the_favourites_200_products() =>
        Assert.Equal((30, 200), (CartLimits.MaxLines, CartLimits.MaxFavorites));

    [Theory]
    [InlineData(40, 5, 10)]
    [InlineData(6, 5, 6)]
    [InlineData(3, 5, 3)]
    public void A_total_up_to_the_stock_and_ten_is_approved(int stock, int threshold, int total) =>
        Assert.True(CartLimits.CheckLine(Variant(stock), threshold, total).IsSuccess);

    [Theory]
    [InlineData(40, 5)]
    [InlineData(3, 5)]
    [InlineData(0, 5)]
    [InlineData(15, 20)] // Low, but still more than a line holds.
    public void A_total_over_ten_reaches_the_line_limit_whatever_the_stock(int stock, int threshold) =>
        Assert.Equal("CART_LIMIT_QUANTITY", CartLimits.CheckLine(Variant(stock), threshold, 11).Error.Code);

    [Theory]
    [InlineData(6, 5, 7)]
    [InlineData(3, 5, 4)]
    [InlineData(0, 5, 1)]
    public void A_total_above_the_stock_is_out_of_stock_and_names_no_number(int stock, int threshold, int total)
    {
        var error = CartLimits.CheckLine(Variant(stock), threshold, total).Error;

        Assert.Equal("OUT_OF_STOCK", error.Code);
        Assert.Null(error.Fields);
        Assert.DoesNotMatch(@"\d", error.Message);
    }

    [Fact]
    public void A_variant_that_is_off_is_out_of_stock() =>
        Assert.Equal("OUT_OF_STOCK", CartLimits.CheckLine(Variant(8, active: false), 5, 1).Error.Code);

    [Theory]
    [InlineData(40, true, 10)]
    [InlineData(7, true, 7)]
    [InlineData(2, true, 2)]
    [InlineData(0, true, 0)]
    [InlineData(8, false, 0)]
    public void The_most_a_line_can_hold_follows_the_stock_up_to_ten(int stock, bool active, int most) =>
        Assert.Equal(most, CartLimits.MostPieces(Variant(stock, active)));
}
