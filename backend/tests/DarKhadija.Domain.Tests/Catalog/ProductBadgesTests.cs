using DarKhadija.Domain.Catalog;

namespace DarKhadija.Domain.Tests.Catalog;

public sealed class ProductBadgesTests
{
    private static readonly DateOnly Today = new(2026, 12, 20);

    [Theory]
    [InlineData(150, 33)]
    [InlineData(101, 0)]
    [InlineData(100, null)]
    [InlineData(80, null)]
    [InlineData(null, null)]
    public void Sale_requires_a_higher_old_price_and_rounds_down(int? oldPrice, int? percent)
    {
        var result = ProductBadges.For(100m, oldPrice, null, Today, false, 5, [new(1, 5, true, false)]);
        Assert.Equal(percent, result.DiscountPercent);
        Assert.Equal(percent.HasValue, result.Badges.Contains(ProductBadge.Sale));
    }

    [Fact]
    public void New_includes_the_last_Cairo_day()
    {
        Assert.Contains(ProductBadge.New, ProductBadges.For(100, null, Today, Today, false, 5, []).Badges);
        Assert.DoesNotContain(ProductBadge.New, ProductBadges.For(100, null, Today, Today.AddDays(1), false, 5, []).Badges);
    }

    [Fact]
    public void Low_stock_counts_the_total_of_sellable_variants_below_the_threshold()
    {
        VariantStock[] variants = [new(1, 0, true, false), new(2, 1, true, false), new(3, 2, true, false), new(4, 10, false, false), new(5, 10, true, true)];
        var result = ProductBadges.For(100, null, null, Today, false, 5, variants);
        Assert.Equal([ProductBadge.LowStock], result.Badges);
        Assert.Equal(3, result.LowStockLeft);
        Assert.True(result.InStock);

        var atThreshold = ProductBadges.For(100, null, null, Today, false, 3, variants);
        Assert.Empty(atThreshold.Badges);
        Assert.Null(atThreshold.LowStockLeft);
    }

    [Fact]
    public void Low_stock_ignores_one_nearly_gone_size_when_the_total_is_high()
    {
        VariantStock[] variants = [new(1, 1, true, false), new(2, 20, true, false), new(3, 19, true, false)];
        var result = ProductBadges.For(100, null, null, Today, false, 5, variants);
        Assert.DoesNotContain(ProductBadge.LowStock, result.Badges);
        Assert.Null(result.LowStockLeft);
    }

    [Fact]
    public void At_most_two_badges_are_kept_by_priority()
    {
        VariantStock[] few = [new(1, 2, true, false)];
        var lowStock = ProductBadges.For(100, 150, Today, Today, true, 5, few);
        Assert.Equal([ProductBadge.Sale, ProductBadge.LowStock], lowStock.Badges);
        Assert.Equal(2, lowStock.LowStockLeft);

        var plenty = ProductBadges.For(100, null, Today, Today, true, 5, [new(1, 10, true, false)]);
        Assert.Equal([ProductBadge.New, ProductBadge.BestSeller], plenty.Badges);

        var sale = ProductBadges.For(100, 150, Today, Today, true, 5, [new(1, 10, true, false)]);
        Assert.Equal([ProductBadge.Sale, ProductBadge.New], sale.Badges);
        Assert.Equal(33, sale.DiscountPercent);
    }

    [Fact]
    public void Sold_out_precedes_sale_and_excludes_low_stock()
    {
        VariantStock[] variants = [new(1, 0, true, false), new(2, 10, false, false), new(3, 10, true, true)];
        var result = ProductBadges.For(100, 150, Today, Today, true, 5, variants);
        Assert.Equal([ProductBadge.SoldOut, ProductBadge.Sale], result.Badges);
        Assert.Null(result.LowStockLeft);
        Assert.False(result.InStock);
        Assert.Equal([ProductBadge.SoldOut], ProductBadges.For(100, null, null, Today, false, 5, []).Badges);
    }
}
