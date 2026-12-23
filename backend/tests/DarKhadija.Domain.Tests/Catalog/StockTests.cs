using DarKhadija.Domain.Catalog;
using static DarKhadija.Domain.Tests.Catalog.ProductTests;

namespace DarKhadija.Domain.Tests.Catalog;

/// <summary>T052: an admin's stock adjustments (US5: FR-009, SC-004).</summary>
public sealed class StockTests
{
    private static ProductVariant Variant(int stock)
    {
        var product = Draft();
        product.SetVariants(new Dictionary<int, string>(), new Dictionary<int, string>(), [new VariantRow(null, null, null, stock, true)], 7);
        return product.Variants[0];
    }

    [Fact]
    public void A_change_that_makes_stock_negative_is_refused()
    {
        var variant = Variant(2);

        var refused = variant.AdjustByAdmin(-3, StockReason.Damage, 7, null);

        Assert.Equal("STOCK_NEGATIVE", refused.Error.Code);
        Assert.Equal(2, variant.StockQuantity);
        Assert.Single(variant.Movements);
    }

    [Fact]
    public void A_change_of_zero_is_refused()
    {
        var variant = Variant(2);

        var refused = variant.AdjustByAdmin(0, StockReason.Restock, 7, null);

        Assert.Equal("VALIDATION_FAILED", refused.Error.Code);
        Assert.Contains("change", refused.Error.Fields!.Keys);
        Assert.Single(variant.Movements);
    }

    [Fact]
    public void The_movement_records_the_stock_after_it_who_made_it_and_the_note()
    {
        var variant = Variant(2);

        Assert.True(variant.AdjustByAdmin(5, StockReason.Restock, 9, "  New delivery  ").IsSuccess);
        Assert.True(variant.AdjustByAdmin(-7, StockReason.Damage, 9, " ").IsSuccess);

        Assert.Equal(0, variant.StockQuantity);
        var restock = variant.Movements[1];
        Assert.Equal((5, 7, StockReason.Restock, 9, "New delivery"), (restock.Change, restock.QuantityAfter, restock.Reason, restock.AdminUserId, restock.Note));
        var damage = variant.Movements[2];
        Assert.Equal((-7, 0, (string?)null), (damage.Change, damage.QuantityAfter, damage.Note));
        Assert.Equal(variant.StockQuantity, variant.Movements.Sum(movement => movement.Change));
    }

    [Theory]
    [InlineData(StockReason.Restock, true)]
    [InlineData(StockReason.Damage, true)]
    [InlineData(StockReason.Correction, true)]
    [InlineData(StockReason.Return, true)]
    [InlineData(StockReason.Order, false)]
    [InlineData(StockReason.OrderCancel, false)]
    [InlineData((StockReason)99, false)]
    public void An_admin_can_use_only_her_own_reasons(StockReason reason, bool allowed)
    {
        var variant = Variant(4);

        var result = variant.AdjustByAdmin(-1, reason, 7, null);

        Assert.Equal(allowed, result.IsSuccess);
        Assert.Equal(allowed ? 3 : 4, variant.StockQuantity);
        if (!allowed)
        {
            Assert.Contains("reason", result.Error.Fields!.Keys);
        }
    }

    [Fact]
    public void A_note_that_is_too_long_is_refused()
    {
        var variant = Variant(4);

        var refused = variant.AdjustByAdmin(1, StockReason.Restock, 7, new string('a', StockMovement.MaxNoteLength + 1));

        Assert.Contains("note", refused.Error.Fields!.Keys);
        Assert.Equal(4, variant.StockQuantity);
    }

    /// <summary>007 T062: the only stock number a shopper sees is the count of a sellable variant below the threshold.</summary>
    [Theory]
    [InlineData(0, null)]
    [InlineData(1, 1)]
    [InlineData(4, 4)]
    [InlineData(5, null)]
    [InlineData(12, null)]
    public void Only_sellable_stock_below_the_threshold_has_a_low_stock_count(int stock, int? expected) =>
        Assert.Equal(expected, Variant(stock).LowStockCount(5));

    [Fact]
    public void An_inactive_variant_has_no_low_stock_count()
    {
        var product = Draft();
        product.SetVariants(new Dictionary<int, string>(), new Dictionary<int, string>(), [new VariantRow(null, null, null, 3, false)], 7);

        Assert.Null(product.Variants[0].LowStockCount(5));
    }

    [Fact]
    public void A_retired_variant_has_no_low_stock_count()
    {
        var product = Draft();
        product.SetVariants(new Dictionary<int, string> { [1] = "black" }, new Dictionary<int, string>(),
            [new VariantRow(1, null, null, 3, true)], 7);
        product.SetVariants(new Dictionary<int, string> { [2] = "rose" }, new Dictionary<int, string>(),
            [new VariantRow(2, null, null, 2, true)], 7);

        var retired = Assert.Single(product.Variants, variant => variant.ColorId == 1);
        Assert.True(retired.IsRetired);
        Assert.Null(retired.LowStockCount(5));
        Assert.Equal(2, Assert.Single(product.Variants, variant => variant.ColorId == 2).LowStockCount(5));
    }

    /// <summary>T004 of 011: which orders and returns change what the shop shows.</summary>
    [Theory]
    [InlineData(40, -1, false)]
    [InlineData(6, -1, false)] // Five is not yet below the threshold of five.
    [InlineData(5, -1, true)]
    [InlineData(4, -1, true)]
    [InlineData(1, -1, true)]
    [InlineData(0, 1, true)]
    [InlineData(4, 1, true)]
    [InlineData(5, 1, false)]
    public void Shoppers_see_a_change_only_when_the_piece_sells_out_comes_back_or_is_low(int stock, int change, bool seen)
    {
        var variant = Variant(stock);
        var before = variant.ShownStock(threshold: 5);

        Assert.True(variant.AdjustStock(change, StockReason.Order, null).IsSuccess);

        Assert.Equal(seen, before != variant.ShownStock(threshold: 5));
    }

    [Fact]
    public void Shoppers_see_no_change_of_a_variant_that_is_off()
    {
        var product = Draft();
        product.SetVariants(new Dictionary<int, string>(), new Dictionary<int, string>(), [new VariantRow(null, null, null, 1, false)], 7);
        var variant = product.Variants[0];
        var before = variant.ShownStock(threshold: 5);

        Assert.True(variant.AdjustStock(-1, StockReason.Order, null).IsSuccess);

        Assert.Equal(before, variant.ShownStock(threshold: 5));
    }
}
