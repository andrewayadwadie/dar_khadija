using System.Text.Json.Serialization;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Promotions;
using DarKhadija.Application.Promotions.Storefront;
using DarKhadija.Application.Storefront.Shopping;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Checkout;

/// <summary>What her bag costs, delivered to this governorate, and whether she can order it (011, FR-004). It writes nothing.</summary>
/// <param name="GovernorateId">Null until she has chosen an address.</param>
public sealed record GetCheckout(int? GovernorateId, Language Language) : IQuery<CheckoutView>;

/// <summary>Why she cannot order now, although her bag is fine.</summary>
public enum CheckoutBlock
{
    [JsonStringEnumMemberName("TOO_MANY_OPEN_ORDERS")]
    TooManyOpenOrders,

    [JsonStringEnumMemberName("COD_LIMIT_EXCEEDED")]
    CodLimitExceeded,
}

/// <param name="Lines">What she can order, newest first.</param>
/// <param name="LeftOut">What cannot be bought now, with the reason in its warnings. It stays in her bag.</param>
/// <param name="ItemsCount">The pieces of the lines she can order.</param>
/// <param name="Subtotal">Before the discount.</param>
/// <param name="Discount">What the coupon takes off; 0 without one, while it waits, and for free shipping.</param>
/// <param name="Shipping">Null without a governorate, and when there is nothing to order.</param>
/// <param name="Total">With shipping and less the discount, so null without shipping.</param>
/// <param name="FreeShipping">Null when no order ships free.</param>
/// <param name="MaxTotal">The most that can be paid on delivery, null for no limit.</param>
/// <param name="Coupon">The code in her bag, judged again. Null without one.</param>
public sealed record CheckoutView(
    IReadOnlyList<CartLineView> Lines, IReadOnlyList<CartLineView> LeftOut, int ItemsCount, decimal Subtotal,
    decimal Discount, CheckoutShipping? Shipping, decimal? Total, FreeShippingProgress? FreeShipping, CheckoutBlock? BlockedBy,
    decimal? MaxTotal, CartCouponView? Coupon);

internal sealed class GetCheckoutHandler(IAppDbContext db, ICartStore carts, ICurrentCustomer caller, IClock clock)
    : IQueryHandler<GetCheckout, CheckoutView>
{
    public async Task<Result<CheckoutView>> HandleAsync(GetCheckout query, CancellationToken cancellationToken)
    {
        if (caller.Id is not { } id)
        {
            return CustomerErrors.SessionEnded;
        }

        var governorate = await db.Governorates.AsNoTracking()
            .SingleOrDefaultAsync(found => found.Id == query.GovernorateId, cancellationToken);
        if (governorate is null && query.GovernorateId is not null)
        {
            return SettingsErrors.GovernorateNotServed;
        }

        var rules = await CheckoutRules.ReadAsync(db, id, cancellationToken);
        var stored = await carts.ReadAsync(ShopperId.Customer(id), cancellationToken);
        var lines = stored.Lines;
        var texts = await CartView.DescribeAsync(db, [.. lines.Select(line => line.VariantId)], cancellationToken);
        var bag = await CartView.PriceAsync(db, lines, rules.LowStockThreshold, cancellationToken);
        var check = stored.CouponCode is { } code && lines.Count > 0
            ? await CouponChecks.ReadAsync(db, code, id, clock.UtcNow, cancellationToken)
            : null;
        var priced = CheckoutQuote.For(bag, governorate, rules.FreeShippingThreshold, check);
        if (priced.IsFailure)
        {
            return priced.Error;
        }

        var quote = priced.Value;
        CheckoutBlock? blockedBy = rules.CheckOpenOrders().IsFailure ? CheckoutBlock.TooManyOpenOrders
            : quote.CheckMaximum(rules.MaxOrderTotal).IsFailure ? CheckoutBlock.CodLimitExceeded
            : null;
        return new CheckoutView(
            CartView.Show(quote.Lines, texts, query.Language), CartView.Show(quote.LeftOut, texts, query.Language), quote.ItemsCount,
            quote.Subtotal, quote.Discount, quote.Shipping, quote.Total, quote.FreeShipping, blockedBy, rules.MaxOrderTotal?.Amount,
            quote.Coupon is { } coupon ? CartCouponView.For(coupon.Code, coupon.Coupon, coupon.Result, query.Language) : null);
    }
}
