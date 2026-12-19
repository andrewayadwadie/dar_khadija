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
}
