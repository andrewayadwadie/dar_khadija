using System.Text.Json.Serialization;

namespace DarKhadija.Domain.Promotions;

/// <summary>
/// Why a coupon gives nothing now, in the order in which <see cref="CouponCheck"/> looks (012, FR-009). The names are
/// also the error codes of a refusal, see <see cref="CouponErrors.For"/>.
/// </summary>
public enum CouponProblem
{
    /// <summary>Unknown, archived or switched off. She is not told which.</summary>
    [JsonStringEnumMemberName("COUPON_INVALID")]
    Invalid,

    [JsonStringEnumMemberName("COUPON_NOT_STARTED")]
    NotStarted,

    [JsonStringEnumMemberName("COUPON_EXPIRED")]
    Expired,

    [JsonStringEnumMemberName("COUPON_USED_UP")]
    UsedUp,

    /// <summary>Nothing it counts for can be bought from her bag.</summary>
    [JsonStringEnumMemberName("COUPON_NOT_APPLICABLE")]
    NotApplicable,

    /// <summary>The missing pounds go with it.</summary>
    [JsonStringEnumMemberName("COUPON_MIN_SUBTOTAL")]
    MinSubtotal,

    /// <summary>The missing pieces go with it.</summary>
    [JsonStringEnumMemberName("COUPON_MIN_ITEMS")]
    MinItems,

    /// <summary>Free shipping that would be used up for nothing (FR-009a).</summary>
    [JsonStringEnumMemberName("COUPON_DELIVERY_FREE")]
    DeliveryFree,

    [JsonStringEnumMemberName("COUPON_NOT_FOR_YOU")]
    NotForYou,

    [JsonStringEnumMemberName("COUPON_FIRST_ORDER_ONLY")]
    FirstOrderOnly,

    /// <summary>With a batch she may have used another code of it.</summary>
    [JsonStringEnumMemberName("COUPON_CUSTOMER_LIMIT")]
    CustomerLimit,
}
