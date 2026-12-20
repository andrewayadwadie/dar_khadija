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
    public void Low_stock_requires_all_sellable_variants_below_the_threshold()
    {
        VariantStock[] variants = [new(1, 0, true, false), new(2, 4, true, false), new(3, 10, false, false), new(4, 10, true, true)];
        var result = ProductBadges.For(100, 150, Today, Today, true, 5, variants);
        Assert.Equal([ProductBadge.Sale, ProductBadge.LowStock, ProductBadge.New, ProductBadge.BestSeller], result.Badges);
        Assert.True(result.InStock);
        Assert.Empty(ProductBadges.For(100, null, null, Today, false, 4, variants).Badges);
    }

    [Fact]
    public void Sold_out_precedes_sale_and_excludes_low_stock()
    {
        VariantStock[] variants = [new(1, 0, true, false), new(2, 10, false, false), new(3, 10, true, true)];
        var result = ProductBadges.For(100, 150, Today, Today, true, 5, variants);
        Assert.Equal([ProductBadge.SoldOut, ProductBadge.Sale, ProductBadge.New, ProductBadge.BestSeller], result.Badges);
        Assert.False(result.InStock);
        Assert.Equal([ProductBadge.SoldOut], ProductBadges.For(100, null, null, Today, false, 5, []).Badges);
    }
}
