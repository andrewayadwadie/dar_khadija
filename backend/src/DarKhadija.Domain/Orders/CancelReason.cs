namespace DarKhadija.Domain.Orders;

/// <summary>Why an order was cancelled. She and the staff have lists of their own, so the reasons can be counted (015).</summary>
public enum CancelReason : byte
{
    ChangedMind = 1,
    WrongItems = 2,
    WrongAddress = 3,
    TakesTooLong = 4,
    CustomerOther = 5,

    /// <summary>She could not be reached to confirm it.</summary>
    NoAnswer = 11,

    /// <summary>She asked the staff to cancel.</summary>
    CustomerAsked = 12,
    OutOfStock = 13,
    Suspicious = 14,
    StaffOther = 15,
}

public static class CancelReasons
{
    private static readonly IReadOnlyList<CancelReason> Hers =
        [CancelReason.ChangedMind, CancelReason.WrongItems, CancelReason.WrongAddress, CancelReason.TakesTooLong, CancelReason.CustomerOther];

    private static readonly IReadOnlyList<CancelReason> Staff =
        [CancelReason.NoAnswer, CancelReason.CustomerAsked, CancelReason.OutOfStock, CancelReason.Suspicious, CancelReason.StaffOther];

    public static IReadOnlyList<CancelReason> For(OrderActorType actor) => actor is OrderActorType.Customer ? Hers : Staff;
}
