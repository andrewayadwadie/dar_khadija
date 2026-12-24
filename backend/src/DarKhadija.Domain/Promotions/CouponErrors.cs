using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Promotions;

public static class CouponErrors
{
    public static readonly Error NotFound = new("COUPON_NOT_FOUND", "There is no such coupon.", ErrorType.NotFound);

    /// <summary>Also by an archived coupon: its orders name the code, so it is never used again (FR-004).</summary>
    public static readonly Error CodeTaken = new("COUPON_CODE_TAKEN", "This code already exists.", ErrorType.Conflict)
    {
        Fields = new Dictionary<string, string[]> { ["code"] = ["This code already exists."] },
    };

    public static readonly Error Locked = new(
        "COUPON_LOCKED", "Orders have this coupon, so its code and its type stay as they are.", ErrorType.Conflict);

    public static readonly Error LimitBelowUses = new(
        "COUPON_LIMIT_BELOW_USES", "The coupon was used more often than this limit.", ErrorType.Conflict)
    {
        Fields = new Dictionary<string, string[]> { ["usageLimit"] = ["The coupon was used more often than this."] },
    };

    public static readonly Error Archived = new("COUPON_ARCHIVED", "An archived coupon cannot be changed.", ErrorType.Conflict);

    /// <summary>A colleague saved the coupon after this admin read it.</summary>
    public static readonly Error OldVersion = new(
        "CONCURRENCY_CONFLICT", "Someone changed this coupon after you opened it.", ErrorType.Conflict);

    /// <summary>Only when an order is placed. She looks at the new total and confirms again.</summary>
    public static readonly Error Changed = new("COUPON_CHANGED", "The discount is not the one she saw.", ErrorType.Conflict);

    /// <summary>She tried too many codes that are not valid (FR-016).</summary>
    public static Error TooManyTries(TimeSpan wait) =>
        new("RATE_LIMITED", "Too many codes that are not valid were tried.", ErrorType.RateLimited) { RetryAfter = wait };

    /// <summary>A refusal of what <see cref="CouponCheck"/> found.</summary>
    /// <param name="remaining">The missing pounds or pieces, when that is the reason.</param>
    public static Error For(CouponProblem problem, decimal? remaining = null)
    {
        var (code, message) = problem switch
        {
            CouponProblem.Invalid => ("COUPON_INVALID", "This code is not valid."),
            CouponProblem.NotStarted => ("COUPON_NOT_STARTED", "This code has not started yet."),
            CouponProblem.Expired => ("COUPON_EXPIRED", "This code has expired."),
            CouponProblem.UsedUp => ("COUPON_USED_UP", "This code has been fully used."),
            CouponProblem.NotApplicable => ("COUPON_NOT_APPLICABLE", "This code does not apply to anything in the bag."),
            CouponProblem.MinSubtotal => ("COUPON_MIN_SUBTOTAL", "The bag costs too little for this code."),
            CouponProblem.MinItems => ("COUPON_MIN_ITEMS", "The bag has too few pieces for this code."),
            CouponProblem.DeliveryFree => ("COUPON_DELIVERY_FREE", "Delivery is free already."),
            CouponProblem.NotForYou => ("COUPON_NOT_FOR_YOU", "This code is for other customers."),
            CouponProblem.FirstOrderOnly => ("COUPON_FIRST_ORDER_ONLY", "This code is for a first order only."),
            CouponProblem.CustomerLimit => ("COUPON_CUSTOMER_LIMIT", "She has used this offer as often as she may."),
            _ => throw new ArgumentOutOfRangeException(nameof(problem), problem, null),
        };
        return new Error(code, message, ErrorType.Conflict) { Remaining = remaining };
    }

    /// <summary>The same code as a request the validator refuses.</summary>
    internal static Error Invalid(IReadOnlyDictionary<string, string[]> fields) =>
        new("VALIDATION_FAILED", "One or more fields are invalid.", ErrorType.Validation) { Fields = fields };
}
