using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Orders;

/// <summary>One thing that happened to an order (FR-006). She is shown only the statuses and their times.</summary>
public sealed class OrderHistoryEntry : Entity<int>
{
    public const int MaxNoteLength = 300;

    /// <summary>Room for the name of every delivery field.</summary>
    public const int MaxChangedFieldsLength = 200;

    private OrderHistoryEntry()
    {
    }

    internal OrderHistoryEntry(
        OrderEventKind kind, OrderStatus? fromStatus, OrderStatus toStatus, OrderActor actor, string? note, DateTime createdAt,
        string? changedFields = null)
    {
        Kind = kind;
        FromStatus = fromStatus;
        ToStatus = toStatus;
        ActorType = actor.Type;
        AdminUserId = actor.AdminUserId;
        Note = note;
        CreatedAt = createdAt;
        ChangedFields = changedFields;
    }

    public int OrderId { get; private set; }

    public OrderEventKind Kind { get; private set; }

    public OrderStatus? FromStatus { get; private set; }

    /// <summary>The status after it, also when it did not change.</summary>
    public OrderStatus ToStatus { get; private set; }

    public OrderActorType ActorType { get; private set; }

    public int? AdminUserId { get; private set; }

    /// <summary>Which delivery fields were corrected, with commas in between, never what they said.</summary>
    public string? ChangedFields { get; private set; }

    /// <summary>For the staff. Erased with her account, since names and numbers end up here.</summary>
    public string? Note { get; private set; }

    public DateTime CreatedAt { get; private set; }

    internal void EraseNote() => Note = null;
}
