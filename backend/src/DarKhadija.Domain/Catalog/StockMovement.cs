using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Catalog;

/// <summary>Why stock changed (FR-009). Orders and their cancellations (011) have their own.</summary>
public enum StockReason
{
    Restock = 1,
    Damage = 2,
    Correction = 3,
    Return = 4,
    Order = 5,
    OrderCancel = 6,
}

/// <summary>
/// One change to a variant's stock. Movements are only added, never changed, so a variant's stock is always
/// the sum of its movements (SC-004).
/// </summary>
public sealed class StockMovement : AuditableEntity<long>
{
    public const int MaxNoteLength = 300;

    private StockMovement()
    {
    }

    internal StockMovement(int change, int quantityAfter, StockReason reason, int? adminUserId, string? note, int? orderId)
    {
        Change = change;
        QuantityAfter = quantityAfter;
        Reason = reason;
        AdminUserId = adminUserId;
        Note = note;
        OrderId = orderId;
    }

    public int VariantId { get; private set; }

    public int Change { get; private set; }

    public int QuantityAfter { get; private set; }

    public StockReason Reason { get; private set; }

    public int? OrderId { get; private set; }

    public int? AdminUserId { get; private set; }

    public string? Note { get; private set; }
}
