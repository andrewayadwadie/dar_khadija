using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Orders;

/// <param name="Number">Free at the moment, see <see cref="OrderNumber"/>.</param>
/// <param name="IdempotencyKey">Made by her browser. The same key never makes a second order of hers.</param>
/// <param name="Note">What she wants the shop to know.</param>
/// <param name="Locale">The language she ordered in.</param>
public sealed record OrderRequest(string Number, Guid IdempotencyKey, string? Note, Language Locale);

/// <summary>A line that came back.</summary>
/// <param name="Restock">Its pieces can be sold again.</param>
public sealed record ReturnedLine(int ItemId, bool Restock);

/// <summary>What the order would cost with this delivery.</summary>
public sealed record DeliveryQuote(decimal ShippingFee, decimal Total)
{
    /// <summary>The fee she would not pay because of a free-shipping coupon. Only the order itself needs it.</summary>
    internal decimal ShippingDiscount { get; init; }
}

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

    /// <summary>The coupon that took something off (012), or null. This and what follows are copies, like everything here.</summary>
    public int? CouponId { get; private set; }

    /// <summary>The code she typed. Of a batch it is one of many.</summary>
    public string? CouponCode { get; private set; }

    public CouponType? CouponType { get; private set; }

    /// <summary>The percentage or the pounds. Free shipping has none.</summary>
    public decimal? CouponValue { get; private set; }

    /// <summary>What the coupon took off the lines, split over them in <see cref="OrderItem.Discount"/>.</summary>
    public decimal Discount { get; private set; }

    /// <summary>The fee she does not pay because of a free-shipping coupon.</summary>
    public decimal ShippingDiscount { get; private set; }

    /// <summary>What was ordered, with shipping and less the discount.</summary>
    public decimal Total { get; private set; }

    /// <summary>What the courier takes: the total less what she would have paid for each returned line, and 0 once cancelled or returned (FR-007a).</summary>
    public decimal AmountToCollect { get; private set; }

    /// <summary>
    /// What she pays for the lines she keeps, after the discount and without the delivery (015, FR-001a). Nothing before
    /// the shop confirmed the order, and nothing once it was cancelled or came back. It counts on the day of the delivery,
    /// or on the day of the order as long as it is one of <see cref="OrderPolicy.ExpectedStatuses"/>.
    /// </summary>
    /// <remarks>Queries ask OrderRevenue; a test compares the two.</remarks>
    public decimal Revenue =>
        Status is OrderStatus.Delivered || OrderPolicy.ExpectedStatuses.Contains(Status) ? AmountToCollect - ShippingFee : 0;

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
            Discount = quote.Discount,
            ShippingDiscount = quote.ShippingDiscount,
            Total = total,
            AmountToCollect = total,
            CustomerNote = note.Value,
            Locale = request.Locale,
            IdempotencyKey = request.IdempotencyKey,
            PlacedAt = now,
        };
        if (quote.Coupon is { Result.IsApplied: true, Coupon: { } coupon } applied)
        {
            order.CouponId = coupon.Id;
            order.CouponCode = applied.Code;
            order.CouponType = coupon.Type;
            order.CouponValue = coupon.Value;
        }

        order.DeliverTo(delivery, customer);
        foreach (var line in quote.Lines)
        {
            var product = products.GetValueOrDefault(line.VariantId)
                ?? throw new InvalidOperationException($"Variant {line.VariantId} was ordered without its product.");
            order._items.Add(new OrderItem(line, product, quote.Coupon?.Result.Shares.GetValueOrDefault(line.VariantId) ?? 0));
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

    /// <summary>
    /// Takes whole lines back from a parcel that was sent, all of them or none (FR-007a). This is the only way to
    /// <see cref="OrderStatus.Returned"/>. The caller puts the pieces that can be sold again back into stock.
    /// </summary>
    /// <param name="note">For the staff.</param>
    public Result ReturnLines(IReadOnlyCollection<ReturnedLine> lines, OrderActor actor, DateTime now, string? note = null)
    {
        ArgumentNullException.ThrowIfNull(lines);
        ArgumentNullException.ThrowIfNull(actor);
        if (lines.Count == 0 || lines.DistinctBy(line => line.ItemId).Count() < lines.Count)
        {
            return OrderErrors.Invalid("lines", "Pick at least one line, each of them once.");
        }

        if (Status is not (OrderStatus.Shipped or OrderStatus.Delivered))
        {
            return OrderErrors.StatusInvalid;
        }

        var noted = OrderNote.Create("note", note, OrderHistoryEntry.MaxNoteLength);
        if (noted.IsFailure)
        {
            return noted.Error;
        }

        var held = _items.Where(item => item.ReturnedAt is null).ToDictionary(item => item.Id);
        if (!lines.All(line => held.ContainsKey(line.ItemId)))
        {
            return OrderErrors.LineNotReturnable;
        }

        foreach (var line in lines)
        {
            var item = held[line.ItemId];
            item.Return(line.Restock, now);
            AmountToCollect -= item.LineTotal - item.Discount;
        }

        var from = Status;
        if (lines.Count == held.Count)
        {
            Status = OrderStatus.Returned;
            ReturnedAt = now;
            AmountToCollect = 0; // Nor does she pay for the delivery.
        }
        else if (from is OrderStatus.Shipped)
        {
            Status = OrderStatus.Delivered; // She kept the rest.
            DeliveredAt = now;
        }

        Record(OrderEventKind.LinesReturned, from, actor, noted.Value, now);
        return Result.Success();
    }

    /// <summary>Until the parcel leaves (FR-009a).</summary>
    public bool CanCorrectDelivery => Status is OrderStatus.Pending or OrderStatus.Confirmed or OrderStatus.Preparing;

    /// <summary>
    /// What the order costs when it goes to this governorate. The order's own one keeps its fee, also when the shop
    /// no longer delivers there; another one gets today's. The discount stays, and with a free-shipping coupon the
    /// delivery stays free everywhere (012).
    /// </summary>
    /// <param name="freeShippingThreshold">The shop's setting.</param>
    public Result<DeliveryQuote> QuoteDelivery(Governorate governorate, Money? freeShippingThreshold)
    {
        ArgumentNullException.ThrowIfNull(governorate);
        if (!CanCorrectDelivery)
        {
            return OrderErrors.DeliveryLocked;
        }

        if (governorate.Id == GovernorateId)
        {
            return new DeliveryQuote(ShippingFee, Total) { ShippingDiscount = ShippingDiscount };
        }

        var fee = governorate.ShippingFor(Money.Create(Subtotal).Value, freeShippingThreshold);
        if (fee.IsFailure)
        {
            return fee.Error;
        }

        var waived = CouponType is Promotions.CouponType.FreeShipping ? fee.Value.Amount : 0;
        var paid = fee.Value.Amount - waived;
        return new DeliveryQuote(paid, Subtotal - Discount + paid) { ShippingDiscount = waived };
    }

    /// <summary>
    /// Replaces who gets the parcel and where, with a new fee for another governorate (FR-009a). History names the
    /// fields that changed. The most that is paid on delivery is not checked again: she has ordered already.
    /// </summary>
    /// <param name="governorate">The one of <paramref name="delivery"/>.</param>
    /// <param name="freeShippingThreshold">The shop's setting.</param>
    /// <param name="seenTotal">What the admin was shown before saving.</param>
    public Result CorrectDelivery(
        DeliveryDetails delivery, Customer customer, Governorate governorate, Money? freeShippingThreshold, decimal seenTotal,
        OrderActor actor, DateTime now)
    {
        ArgumentNullException.ThrowIfNull(delivery);
        ArgumentNullException.ThrowIfNull(customer);
        ArgumentNullException.ThrowIfNull(actor);
        var quote = QuoteDelivery(governorate, freeShippingThreshold);
        if (quote.IsFailure)
        {
            return quote.Error;
        }

        if (quote.Value.Total != seenTotal)
        {
            return OrderErrors.PriceChanged;
        }

        var changed = ChangedFields(delivery);
        if (changed.Count == 0)
        {
            return Result.Success();
        }

        DeliverTo(delivery, customer);
        ShippingFee = quote.Value.ShippingFee;
        ShippingDiscount = quote.Value.ShippingDiscount;
        Total = quote.Value.Total;
        AmountToCollect = Total; // Nothing can have come back yet.
        Record(OrderEventKind.DeliveryCorrected, Status, actor, note: null, now, string.Join(',', changed));
        return Result.Success();
    }

    /// <summary>What the staff tell each other about the order, at any time. She never sees it.</summary>
    /// <param name="note">Replaces the one there was; empty takes it away.</param>
    public Result KeepAdminNote(string? note)
    {
        var kept = OrderNote.Create("note", note, MaxAdminNoteLength);
        if (kept.IsFailure)
        {
            return kept.Error;
        }

        AdminNote = kept.Value;
        return Result.Success();
    }

    /// <summary>Waiting for the shop's answer for too long (FR-009b).</summary>
    public bool IsLate(DateTime now) => OrderPolicy.IsLate(Status, PlacedAt, now);

    /// <summary>Refused when the order changed since <paramref name="version"/> was read.</summary>
    public Result CheckVersion(IReadOnlyList<byte> version) =>
        version.SequenceEqual(RowVersion) ? Result.Success() : OrderErrors.OldVersion;

    /// <summary>
    /// Empties everything about her once she deletes her account (FR-014). What was sold, for how much and to which
    /// governorate stays.
    /// </summary>
    /// <remarks>Load the whole history first: names and numbers end up in its notes.</remarks>
    public Result Erase(DateTime now)
    {
        if (OrderPolicy.OpenStatuses.Contains(Status))
        {
            return OrderErrors.Open;
        }

        RecipientName = null;
        RecipientPhone = null;
        City = null;
        Area = null;
        Street = null;
        Building = null;
        Floor = null;
        Apartment = null;
        Landmark = null;
        ExtraPhone = null;
        SearchName = null;
        CustomerNote = null;
        AdminNote = null;
        _history.ForEach(entry => entry.EraseNote());
        ErasedAt = now;
        return Result.Success();
    }

    private void DeliverTo(DeliveryDetails delivery, Customer customer)
    {
        ArgumentNullException.ThrowIfNull(delivery);
        var address = delivery.Address;
        if (RecipientName != delivery.RecipientName || RecipientPhone != delivery.RecipientPhone)
        {
            // Compared only for a new recipient: she may have changed her own name since the order.
            HasOtherRecipient = delivery.HasOtherRecipient;
        }

        RecipientName = delivery.RecipientName;
        RecipientPhone = delivery.RecipientPhone;
        if (GovernorateId != address.GovernorateId)
        {
            GovernorateName = delivery.GovernorateName;
        }

        GovernorateId = address.GovernorateId;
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

    /// <summary>Under the names the API has for them. The dashboard shows them in its own words.</summary>
    private List<string> ChangedFields(DeliveryDetails delivery)
    {
        var address = delivery.Address;
        (string Name, bool IsChanged)[] fields =
        [
            ("recipientName", RecipientName != delivery.RecipientName),
            ("recipientPhone", RecipientPhone != delivery.RecipientPhone),
            ("governorateId", GovernorateId != address.GovernorateId),
            ("city", City != address.City),
            ("area", Area != address.Area),
            ("street", Street != address.Street),
            ("building", Building != address.Building),
            ("floor", Floor != address.Floor),
            ("apartment", Apartment != address.Apartment),
            ("landmark", Landmark != address.Landmark),
            ("extraPhone", ExtraPhone != address.ExtraPhone),
        ];
        return [.. fields.Where(field => field.IsChanged).Select(field => field.Name)];
    }

    /// <summary>Folding can make a name longer, and one that does not fit is still found by its beginning.</summary>
    private static string SearchNameOf(params string?[] names)
    {
        var folded = string.Join(' ', names.Select(ArabicTextNormalizer.Normalize).Distinct());
        return folded.Length > MaxSearchNameLength ? folded[..MaxSearchNameLength] : folded;
    }

    private void Record(
        OrderEventKind kind, OrderStatus? from, OrderActor actor, string? note, DateTime now, string? changedFields = null) =>
        _history.Add(new OrderHistoryEntry(kind, from, Status, actor, note, now, changedFields));
}
