using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Orders;

public static class OrderErrors
{
    public static readonly Error CartEmpty = new("CART_EMPTY", "Nothing in the bag can be bought.", ErrorType.Conflict);

    /// <summary>Other lines than she was shown. She looks at them and confirms again.</summary>
    public static readonly Error BagChanged = new("BAG_CHANGED", "The bag is not the one she saw.", ErrorType.Conflict);

    /// <summary>A unit price, the shipping fee or the total is not what was shown before confirming.</summary>
    public static readonly Error PriceChanged = new("PRICE_CHANGED", "A price is not the one that was shown.", ErrorType.Conflict);

    public static readonly Error TooManyOpen = new(
        "TOO_MANY_OPEN_ORDERS", "She has as many open orders as the shop allows.", ErrorType.Conflict);

    public static readonly Error CodLimitExceeded = new(
        "COD_LIMIT_EXCEEDED", "The total is above the most that is paid on delivery.", ErrorType.Conflict);

    /// <summary>Another order took the number at that moment. Her browser tries once more by itself, with the same key.</summary>
    public static readonly Error NumberTaken = new(
        "CONCURRENCY_CONFLICT", "The order number was taken by another order. Try again.", ErrorType.Conflict);

    /// <summary>Also for an order of another customer.</summary>
    public static readonly Error NotFound = new("ORDER_NOT_FOUND", "There is no such order.", ErrorType.NotFound);

    /// <summary>She can cancel only while it is pending.</summary>
    public static readonly Error NotCancellable = new("ORDER_NOT_CANCELLABLE", "This order cannot be cancelled any more.", ErrorType.Conflict);

    /// <summary>For the staff: this status does not follow the one the order has.</summary>
    public static readonly Error StatusInvalid = new("ORDER_STATUS_INVALID", "The order cannot take this status now.", ErrorType.Conflict);

    /// <summary>The same code as a request the validator refuses.</summary>
    internal static Error Invalid(IReadOnlyDictionary<string, string[]> fields) =>
        new("VALIDATION_FAILED", "One or more fields are invalid.", ErrorType.Validation) { Fields = fields };

    internal static Error Invalid(string field, string message) =>
        Invalid(new Dictionary<string, string[]> { [field] = [message] });
}
