using DarKhadija.Domain.Shopping;

namespace DarKhadija.Domain.Promotions;

/// <summary>What the orders say about a coupon. A use is an order that was not cancelled.</summary>
/// <param name="Uses">Of everybody, over all codes of a batch.</param>
/// <param name="IsCodeUsed">Whether an order has this very code. Only a batch asks.</param>
/// <param name="Customer">Null for a guest.</param>
public sealed record CouponUsage(int Uses, bool IsCodeUsed = false, CustomerCouponUsage? Customer = null);

/// <param name="IsChosen">Whether the coupon names her.</param>
/// <param name="HasOrdered">Whether she has any order that was not cancelled, with a coupon or without.</param>
/// <param name="Uses">Her orders with the coupon.</param>
public sealed record CustomerCouponUsage(bool IsChosen, bool HasOrdered, int Uses);

/// <summary>What a coupon gives for a bag, or why it gives nothing now.</summary>
/// <param name="Problem">Null when it is applied.</param>
/// <param name="Remaining">The pounds or pieces that are missing, with the two minimums only.</param>
/// <param name="Discount">0 for free shipping, and while it waits.</param>
/// <param name="Shares">What it takes off each line it counts for, by variant id.</param>
/// <param name="WaivesShipping">She does not pay for the delivery.</param>
/// <param name="CheckedAtCheckout">She is a guest, and it has rules about the customer.</param>
public sealed record CouponResult(
    CouponProblem? Problem, decimal? Remaining, decimal Discount, IReadOnlyDictionary<int, decimal> Shares, bool WaivesShipping,
    bool CheckedAtCheckout)
{
    public bool IsApplied => Problem is null;
}

/// <summary>
/// The only place that decides whether a coupon fits a bag and what it takes off (012, FR-009 to FR-012). The bag, the
/// checkout and placing an order all ask it again.
/// </summary>
/// <param name="code">The one she typed, as <see cref="CouponCode.Clean"/> writes it.</param>
/// <param name="coupon">Null when no coupon has the code.</param>
/// <param name="usage">Counted at the same moment.</param>
public sealed class CouponCheck(string code, Coupon? coupon, CouponUsage usage, DateTime now)
{
    private static readonly IReadOnlyDictionary<int, decimal> NoShares = new Dictionary<int, decimal>();

    public string Code => code;

    public Coupon? Coupon => coupon;

    /// <param name="isDeliveryFree">Without this coupon, as far as it is known yet.</param>
    public CouponResult Judge(PricedCart cart, bool isDeliveryFree)
    {
        ArgumentNullException.ThrowIfNull(cart);
        if (coupon is not { ArchivedAt: null, IsActive: true })
        {
            return Waits(CouponProblem.Invalid);
        }

        if (now < coupon.StartsAt)
        {
            return Waits(CouponProblem.NotStarted);
        }

        if (now >= coupon.EndsAt)
        {
            return Waits(CouponProblem.Expired);
        }

        if (usage.Uses >= coupon.MostUses || (coupon.IsBatch && usage.IsCodeUsed))
        {
            return Waits(CouponProblem.UsedUp);
        }

        List<PricedLine> available = [.. cart.Lines.Where(line => line.IsAvailable)];
        List<PricedLine> eligible = [.. available.Where(line => line.Product is { } product && CountsFor(coupon, product))];
        if (eligible.Count == 0)
        {
            return Waits(CouponProblem.NotApplicable);
        }

        if (coupon.MinSubtotal - cart.Subtotal is > 0 and var pounds)
        {
            return Waits(CouponProblem.MinSubtotal, pounds);
        }

        if (coupon.MinItems - available.Sum(line => line.Quantity) is > 0 and var pieces)
        {
            return Waits(CouponProblem.MinItems, pieces);
        }

        if (coupon.Type is CouponType.FreeShipping && isDeliveryFree)
        {
            return Waits(CouponProblem.DeliveryFree);
        }

        return ProblemOf(coupon, usage.Customer) is { } problem ? Waits(problem) : Applied(coupon, eligible);
    }

    private static bool CountsFor(Coupon coupon, LineProduct product)
    {
        var isInScope = coupon.Scope switch
        {
            CouponScope.Categories => coupon.CategoryIds.Contains(product.CategoryId)
                || (product.ParentCategoryId is { } parent && coupon.CategoryIds.Contains(parent)),
            CouponScope.Products => coupon.ProductIds.Contains(product.ProductId),
            _ => true,
        };
        return isInScope && !coupon.ExcludedProductIds.Contains(product.ProductId) && !(coupon.ExcludeSaleItems && product.IsOnSale);
    }

    private static CouponProblem? ProblemOf(Coupon coupon, CustomerCouponUsage? customer) => customer switch
    {
        null => null, // Checked once she signs in.
        { IsChosen: false } when coupon.OnlyChosenCustomers => CouponProblem.NotForYou,
        { HasOrdered: true } when coupon.FirstOrderOnly => CouponProblem.FirstOrderOnly,
        _ when customer.Uses >= coupon.PerCustomerLimit => CouponProblem.CustomerLimit,
        _ => null,
    };

    private CouponResult Applied(Coupon found, List<PricedLine> eligible)
    {
        if (found.Type is CouponType.FreeShipping)
        {
            return new CouponResult(null, null, 0, NoShares, WaivesShipping: true, IsCheckedLater);
        }

        // Paid in cash, so a percentage is rounded up to a whole pound (FR-011).
        var subtotal = eligible.Sum(line => line.LineTotal);
        var value = found.Value.GetValueOrDefault();
        var wanted = found.Type is CouponType.Percentage
            ? Math.Min(decimal.Ceiling(subtotal * value / 100), found.MaxDiscount ?? decimal.MaxValue)
            : value;
        var discount = Math.Min(wanted, subtotal);
        var shares = DiscountShares.Split([.. eligible.Select(line => line.LineTotal)], discount);
        return new CouponResult(
            null, null, discount, eligible.Zip(shares).ToDictionary(line => line.First.VariantId, line => line.Second),
            WaivesShipping: false, IsCheckedLater);
    }

    private CouponResult Waits(CouponProblem problem, decimal? remaining = null) =>
        new(problem, remaining, 0, NoShares, WaivesShipping: false, IsCheckedLater);

    private bool IsCheckedLater => usage.Customer is null
        && coupon is { OnlyChosenCustomers: true } or { FirstOrderOnly: true } or { PerCustomerLimit: not null };
}
