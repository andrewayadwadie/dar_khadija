using System.Text.Json.Serialization;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Promotions.Storefront;

public enum CartCouponStatus
{
    [JsonStringEnumMemberName("APPLIED")]
    Applied,

    /// <summary>It gives nothing now, and comes back by itself once it fits again (FR-008a).</summary>
    [JsonStringEnumMemberName("WAITING")]
    Waiting,
}

/// <summary>The code in her bag, and what became of it at this moment.</summary>
/// <param name="Title">For shoppers, when the shop gave it one.</param>
/// <param name="Type">Null like the title and the value when the code is not valid.</param>
/// <param name="Value">A percentage or pounds. Null for free shipping.</param>
/// <param name="Problem">Why it waits.</param>
/// <param name="Remaining">The pounds or pieces that are missing, with the two minimums only.</param>
/// <param name="CheckedAtCheckout">She is a guest, and it has rules about the customer.</param>
public sealed record CartCouponView(
    string Code, string? Title, string? Description, CouponType? Type, decimal? Value, CartCouponStatus Status,
    CouponProblem? Problem, decimal? Remaining, bool CheckedAtCheckout)
{
    /// <param name="coupon">Null when none has the code.</param>
    internal static CartCouponView For(string code, Coupon? coupon, CouponResult result, Language language)
    {
        // Whether it was switched off or never was there is not told.
        var shown = result.Problem is CouponProblem.Invalid ? null : coupon;
        return new CartCouponView(
            code, shown?.Title?.In(language), shown?.Description?.In(language), shown?.Type, shown?.Value,
            result.IsApplied ? CartCouponStatus.Applied : CartCouponStatus.Waiting,
            result.Problem, result.Remaining, shown is not null && result.CheckedAtCheckout);
    }
}
