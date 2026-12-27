using System.Text.Json.Serialization;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Customers.Addresses;
using DarKhadija.Application.Notifications;
using DarKhadija.Application.Orders;
using DarKhadija.Application.Promotions;
using DarKhadija.Application.Storefront.Shopping;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Checkout;

/// <summary>Who receives the parcel when it is not the customer herself. Kept on that order only (FR-002a).</summary>
/// <param name="Phone">An Egyptian mobile number in any usual form.</param>
public sealed record OrderRecipient(string Name, string Phone);

/// <summary>The body of POST /checkout/place-order.</summary>
/// <param name="Seen">What the page showed when she confirmed. It is only compared, never charged.</param>
/// <param name="IdempotencyKey">Made once per visit of the page. The same key never makes a second order.</param>
/// <param name="AddressId">One of her saved addresses, or else <paramref name="Address"/>.</param>
/// <param name="Address">Typed for this order only. It is not saved in her account.</param>
/// <param name="Recipient">Without it the order takes her own name and phone.</param>
public sealed record PlaceOrderBody(
    SeenQuote Seen, Guid IdempotencyKey, int? AddressId = null, AddressInput? Address = null, OrderRecipient? Recipient = null,
    string? Note = null)
{
    public PlaceOrder ToCommand(Language language) => new(Seen, IdempotencyKey, AddressId, Address, Recipient, Note, language);
}

/// <summary>
/// Turns what she can buy of her bag into an order, exactly once and never oversold (011, FR-005). Everything is read
/// and priced again; if anything is not as she saw it, nothing is saved and she confirms again.
/// </summary>
/// <param name="Language">The one she orders in, for messages about the order.</param>
public sealed record PlaceOrder(
    SeenQuote Seen, Guid IdempotencyKey, int? AddressId, AddressInput? Address, OrderRecipient? Recipient, string? Note,
    Language Language) : ICommand<PlacedOrder>, IPublicChange
{
    /// <summary>Set by the handler: only the stock tells whether shoppers see a difference.</summary>
    internal IReadOnlyCollection<string> ChangedTags { get; set; } = [];

    IReadOnlyCollection<string> IPublicChange.ChangedTags => ChangedTags;
}

/// <param name="IsNew">False when an earlier request with the same key made it.</param>
public sealed record PlacedOrder(string OrderNumber, decimal Total, [property: JsonIgnore] bool IsNew);

internal sealed class PlaceOrderValidator : AbstractValidator<PlaceOrder>
{
    public PlaceOrderValidator()
    {
        RuleFor(command => command.IdempotencyKey).NotEmpty();
        RuleFor(command => command.Address)
            .Must((command, address) => address is null != command.AddressId is null)
            .WithMessage("Send either a saved address or a typed one.");
        RuleFor(command => command.Seen.Lines).Must(lines => lines.Count <= CartLimits.MaxLines);
        RuleForEach(command => command.Seen.Lines).NotNull();
    }
}

internal sealed class PlaceOrderHandler(
    IAppDbContext db, ICurrentCustomer caller, ICustomerLocks customers, IVariantLock variants, ICouponLocks coupons, ICartStore carts,
    OrderNotices notices, IClock clock)
    : ICommandHandler<PlaceOrder, PlacedOrder>
{
    /// <summary>Locks are always taken in the order customer, order, variants, coupon.</summary>
    public async Task<Result<PlacedOrder>> HandleAsync(PlaceOrder command, CancellationToken cancellationToken)
    {
        // Her other requests wait here, so neither her limit nor her key can be passed by two at once.
        if (caller.Id is not { } id || await customers.LockAsync(id, cancellationToken) is not { DeletedAt: null } customer)
        {
            return CustomerErrors.SessionEnded;
        }

        if (customer.IsBlocked)
        {
            return CustomerErrors.Blocked;
        }

        var earlier = await db.Orders.Where(order => order.CustomerId == id && order.IdempotencyKey == command.IdempotencyKey)
            .Select(order => new PlacedOrder(order.Number, order.Total, false)).SingleOrDefaultAsync(cancellationToken);
        if (earlier is not null)
        {
            return earlier;
        }

        var rules = await CheckoutRules.ReadAsync(db, id, cancellationToken);
        var room = rules.CheckOpenOrders();
        if (room.IsFailure)
        {
            return room.Error;
        }

        var address = await ReadAddressAsync(command, id, cancellationToken);
        if (address.IsFailure)
        {
            return address.Error;
        }

        var governorate = await db.Governorates.AsNoTracking()
            .SingleOrDefaultAsync(found => found.Id == address.Value.GovernorateId, cancellationToken);
        if (governorate is null)
        {
            return SettingsErrors.GovernorateNotServed;
        }

        var delivery = DeliveryDetails.Create(
            command.Recipient is null ? customer.FullName : command.Recipient.Name,
            command.Recipient is null ? customer.Phone?.Value : command.Recipient.Phone,
            customer, address.Value, governorate.Name);
        if (delivery.IsFailure)
        {
            return delivery.Error;
        }

        var now = clock.UtcNow;
        if (await FindNumberAsync(CairoTime.DateAt(now), cancellationToken) is not { } number)
        {
            return OrderErrors.NumberTaken;
        }

        var shopper = ShopperId.Customer(id);
        var stored = await carts.ReadAsync(shopper, cancellationToken);
        var lines = stored.Lines;
        List<int> variantIds = [.. lines.Select(line => line.VariantId)];
        var texts = await CartView.DescribeAsync(db, variantIds, cancellationToken);
        var costs = await ReadCostsAsync([.. texts.Values.Select(text => text.ProductId)], cancellationToken);

        // From here on, buyers of the same pieces, and then of the same offer, wait for each other, so whatever is slow comes before.
        var held = await variants.LockAsync(variantIds, cancellationToken);
        var bag = await CartView.PriceAsync(db, lines, rules.LowStockThreshold, cancellationToken);
        var check = stored.CouponCode is { } code ? await CouponChecks.HoldAsync(db, coupons, code, id, now, cancellationToken) : null;
        var quote = CheckoutQuote.For(bag, governorate, rules.FreeShippingThreshold, check);
        if (quote.IsFailure)
        {
            return quote.Error;
        }

        var asSeen = command.Seen.Compare(quote.Value);
        if (asSeen.IsFailure)
        {
            return asSeen.Error;
        }

        var payable = quote.Value.CheckMaximum(rules.MaxOrderTotal);
        if (payable.IsFailure)
        {
            return payable.Error;
        }

        var placed = Order.Place(
            new OrderRequest(number, command.IdempotencyKey, command.Note, command.Language), customer, delivery.Value, quote.Value,
            quote.Value.Lines.Select(line => (line.VariantId, Text: texts[line.VariantId])).ToDictionary(
                line => line.VariantId, line => line.Text.ToOrdered(costs.GetValueOrDefault(line.Text.ProductId))),
            now);
        if (placed.IsFailure)
        {
            return placed.Error;
        }

        var order = placed.Value;
        db.Orders.Add(order);
        await db.SaveChangesAsync(cancellationToken); // The movements of the stock, and her message, point to its id.
        command.ChangedTags = StockChanges.Take(order, held, rules.LowStockThreshold);
        await notices.AddAsync(order, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await carts.RemoveAsync(shopper, [.. order.Items.Select(item => item.VariantId)], cancellationToken);
        if (order.CouponId is not null)
        {
            await carts.SaveCouponAsync(shopper, code: null, cancellationToken); // One that waited stays for her next order.
        }

        return new PlacedOrder(order.Number, order.Total, IsNew: true);
    }

    private async Task<Result<AddressDetails>> ReadAddressAsync(PlaceOrder command, int customerId, CancellationToken cancellationToken)
    {
        if (command.Address is not null)
        {
            return command.Address.Check();
        }

        var saved = await db.CustomerAddresses.AsNoTracking()
            .SingleOrDefaultAsync(row => row.Id == command.AddressId && row.CustomerId == customerId, cancellationToken);
        return saved is null ? CustomerErrors.AddressNotFound : saved.ToDetails();
    }

    /// <summary>What a piece of each product costs the shop now, by product id (015, FR-008). Without an entry nobody knows.</summary>
    private async Task<Dictionary<int, decimal?>> ReadCostsAsync(List<int> productIds, CancellationToken cancellationToken) =>
        (await db.Products.Where(product => productIds.Contains(product.Id) && product.CostPrice != null)
            .Select(product => new { product.Id, product.CostPrice }).ToListAsync(cancellationToken))
        .ToDictionary(product => product.Id, product => product.CostPrice?.Amount);

    /// <summary>Free at the moment. The unique index has the last word.</summary>
    private async Task<string?> FindNumberAsync(DateOnly day, CancellationToken cancellationToken)
    {
        var candidates = OrderNumber.Candidates(day);
        return OrderNumber.FirstFree(candidates, await db.Orders
            .Where(order => candidates.Contains(order.Number)).Select(order => order.Number).ToListAsync(cancellationToken));
    }
}
