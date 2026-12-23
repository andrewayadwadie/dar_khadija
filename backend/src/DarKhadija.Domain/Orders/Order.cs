using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Orders;

/// <param name="Number">Free at the moment, see <see cref="OrderNumber"/>.</param>
/// <param name="IdempotencyKey">Made by her browser. The same key never makes a second order of hers.</param>
/// <param name="Note">What she wants the shop to know.</param>
/// <param name="Locale">The language she ordered in.</param>
public sealed record OrderRequest(string Number, Guid IdempotencyKey, string? Note, Language Locale);

/// <summary>
/// A cash-on-delivery order (011). It owns its statuses, its amounts and its history; stock is moved by the use case.
/// Everything in it is a copy, so nothing that changes in the shop later changes the order.
/// </summary>
/// <remarks>The personal columns are empty only after she deleted her account.</remarks>
public sealed class Order : AuditableEntity<int>, IAggregateRoot, IAuditedForAdmins
{
    public const int MaxCustomerNoteLength = 300;

    public const int MaxAdminNoteLength = 1000;

    public const int MaxSearchNameLength = 250;

    private readonly List<OrderItem> _items = [];

    private readonly List<OrderHistoryEntry> _history = [];

    private Order()
    {
    }

    public string Number { get; private set; } = null!;

    public int CustomerId { get; private set; }

    public OrderStatus Status { get; private set; }

    public PaymentMethod PaymentMethod { get; private set; }

    public decimal Subtotal { get; private set; }

    /// <summary>A return never changes it, also when what is left would not ship free.</summary>
    public decimal ShippingFee { get; private set; }

    /// <summary>What was ordered, with shipping.</summary>
    public decimal Total { get; private set; }

    /// <summary>What the courier takes: the total less each returned line, and 0 once cancelled or returned (FR-007a).</summary>
    public decimal AmountToCollect { get; private set; }

    [AuditedWithoutValue]
    public string? RecipientName { get; private set; }

    [AuditedWithoutValue]
    public PhoneNumber? RecipientPhone { get; private set; }

    public bool HasOtherRecipient { get; private set; }

    public int GovernorateId { get; private set; }

    public LocalizedText GovernorateName { get; private set; } = null!;

    [AuditedWithoutValue]
    public string? City { get; private set; }

    [AuditedWithoutValue]
    public string? Area { get; private set; }

    [AuditedWithoutValue]
    public string? Street { get; private set; }

    [AuditedWithoutValue]
    public string? Building { get; private set; }

    [AuditedWithoutValue]
    public string? Floor { get; private set; }

    [AuditedWithoutValue]
    public string? Apartment { get; private set; }

    [AuditedWithoutValue]
    public string? Landmark { get; private set; }

    [AuditedWithoutValue]
    public PhoneNumber? ExtraPhone { get; private set; }

    /// <summary>The recipient's and the customer's name, folded so that any way of typing them finds the order.</summary>
    [NotAudited]
    public string? SearchName { get; private set; }

    [AuditedWithoutValue]
    public string? CustomerNote { get; private set; }

    /// <summary>Between the staff. She never sees it.</summary>
    [AuditedWithoutValue]
    public string? AdminNote { get; private set; }

    public CancelReason? CancelReason { get; private set; }

    public Language Locale { get; private set; }

    public Guid IdempotencyKey { get; private set; }

    public DateTime PlacedAt { get; private set; }

    public DateTime? ConfirmedAt { get; private set; }

    public DateTime? ShippedAt { get; private set; }

    public DateTime? DeliveredAt { get; private set; }

    public DateTime? CancelledAt { get; private set; }

    public DateTime? ReturnedAt { get; private set; }

    /// <summary>When she deleted her account and the personal columns were emptied.</summary>
    public DateTime? ErasedAt { get; private set; }

    public byte[] RowVersion { get; private set; } = [];

    public IReadOnlyList<OrderItem> Items => _items;

    /// <summary>In the order it happened. After a load it holds only what was added since, unless it was loaded too.</summary>
    public IReadOnlyList<OrderHistoryEntry> History => _history;

    /// <summary>An order from what the quote says she can buy. The caller has compared the quote with what she saw.</summary>
    /// <param name="quote">Made for the governorate of <paramref name="delivery"/>.</param>
    /// <param name="products">By variant id, one for every line of the quote.</param>
    public static Result<Order> Place(
        OrderRequest request, Customer customer, DeliveryDetails delivery, CheckoutQuote quote,
        IReadOnlyDictionary<int, OrderedProduct> products, DateTime now)
    {
        ArgumentNullException.ThrowIfNull(request);
        ArgumentNullException.ThrowIfNull(customer);
        ArgumentNullException.ThrowIfNull(quote);
        ArgumentNullException.ThrowIfNull(products);
        if (quote is not { Shipping: { } shipping, Total: { } total })
        {
            throw new InvalidOperationException("An order needs a quote with a governorate and something to buy.");
        }

        var note = OrderNote.Create("note", request.Note, MaxCustomerNoteLength);
        if (note.IsFailure)
        {
            return note.Error;
        }

        var order = new Order
        {
            Number = request.Number,
            CustomerId = customer.Id,
            Status = OrderStatus.Pending,
            PaymentMethod = PaymentMethod.CashOnDelivery,
            Subtotal = quote.Subtotal,
            ShippingFee = shipping.Fee,
            Total = total,
            AmountToCollect = total,
            CustomerNote = note.Value,
            Locale = request.Locale,
            IdempotencyKey = request.IdempotencyKey,
            PlacedAt = now,
        };
        order.DeliverTo(delivery, customer);
        foreach (var line in quote.Lines)
        {
            order._items.Add(new OrderItem(line, products.GetValueOrDefault(line.VariantId)
                ?? throw new InvalidOperationException($"Variant {line.VariantId} was ordered without its product.")));
        }

        order.Record(OrderEventKind.Placed, from: null, OrderActor.Customer, note: null, now);
        return order;
    }

    /// <summary>Takes the next step or cancels. The caller puts the stock of a cancelled order back.</summary>
    /// <param name="reason">Needed for cancelling, from the actor's own list, and ignored otherwise.</param>
    /// <param name="note">For the staff.</param>
    public Result ChangeStatus(
        OrderStatus to, OrderActor actor, DateTime now, CancelReason? reason = null, string? note = null)
    {
        ArgumentNullException.ThrowIfNull(actor);
        if (!OrderTransitions.IsAllowed(Status, to, actor.Type))
        {
            return actor.Type is OrderActorType.Customer ? OrderErrors.NotCancellable : OrderErrors.StatusInvalid;
        }

        var isCancelled = to is OrderStatus.Cancelled;
        if (isCancelled && (reason is not { } why || !CancelReasons.For(actor.Type).Contains(why)))
        {
            return OrderErrors.Invalid("cancelReason", "Pick one of the reasons.");
        }

        var noted = OrderNote.Create("note", note, OrderHistoryEntry.MaxNoteLength);
        if (noted.IsFailure)
        {
            return noted.Error;
        }

        var from = Status;
        Status = to;
        switch (to)
        {
            case OrderStatus.Confirmed:
                ConfirmedAt = now;
                break;
            case OrderStatus.Shipped:
                ShippedAt = now;
                break;
            case OrderStatus.Delivered:
                DeliveredAt = now;
                break;
            case OrderStatus.Cancelled:
                CancelledAt = now;
                CancelReason = reason;
                AmountToCollect = 0;
                break;
        }

        Record(OrderEventKind.StatusChanged, from, actor, noted.Value, now);
        return Result.Success();
    }

    /// <summary>Waiting for the shop's answer for too long (FR-009b).</summary>
    public bool IsLate(DateTime now) => Status is OrderStatus.Pending && PlacedAt < OrderPolicy.LateBefore(now);

    private void DeliverTo(DeliveryDetails delivery, Customer customer)
    {
        ArgumentNullException.ThrowIfNull(delivery);
        var address = delivery.Address;
        RecipientName = delivery.RecipientName;
        RecipientPhone = delivery.RecipientPhone;
        HasOtherRecipient = delivery.HasOtherRecipient;
        GovernorateId = address.GovernorateId;
        GovernorateName = delivery.GovernorateName;
        City = address.City;
        Area = address.Area;
        Street = address.Street;
        Building = address.Building;
        Floor = address.Floor;
        Apartment = address.Apartment;
        Landmark = address.Landmark;
        ExtraPhone = address.ExtraPhone;
        SearchName = SearchNameOf(delivery.RecipientName, customer.FullName);
    }

    /// <summary>Folding can make a name longer, and one that does not fit is still found by its beginning.</summary>
    private static string SearchNameOf(params string?[] names)
    {
        var folded = string.Join(' ', names.Select(ArabicTextNormalizer.Normalize).Distinct());
        return folded.Length > MaxSearchNameLength ? folded[..MaxSearchNameLength] : folded;
    }

    private void Record(OrderEventKind kind, OrderStatus? from, OrderActor actor, string? note, DateTime now) =>
        _history.Add(new OrderHistoryEntry(kind, from, Status, actor, note, now));
}
