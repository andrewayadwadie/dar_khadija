using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using static DarKhadija.Domain.Tests.Catalog.ProductTests;
using static DarKhadija.Domain.Tests.Orders.OrderSamples;
using static DarKhadija.Domain.Tests.Promotions.CouponSamples;

namespace DarKhadija.Domain.Tests.Orders;

/// <summary>T002: what an order keeps, its statuses and what is left to collect (011, FR-005 to FR-007).</summary>
public sealed class OrderTests
{
    [Fact]
    public void Placing_keeps_every_line_as_it_was_ordered()
    {
        var order = Placed();

        Assert.Equal(("DK-261223-0042", 3, OrderStatus.Pending, PaymentMethod.CashOnDelivery, Language.Ar, Noon),
            (order.Number, order.CustomerId, order.Status, order.PaymentMethod, order.Locale, order.PlacedAt));
        var dress = Assert.Single(order.Items, item => item.VariantId == Dress);
        Assert.Equal((1, "DK-1-RED-M", "فستان سهرة", "Evening dress", "أحمر", "Red", "M"),
            (dress.ProductId, dress.Sku, dress.ProductName.Ar, dress.ProductName.En, dress.ColorNameAr, dress.ColorNameEn, dress.SizeCode));
        Assert.Equal(("https://cdn.test/1-1600.webp", 1200m, 1500m, 1, 1200m),
            (dress.ImageUrl, dress.UnitPrice, dress.CompareAtPrice, dress.Quantity, dress.LineTotal));
        var scarf = Assert.Single(order.Items, item => item.VariantId == Scarf);
        Assert.Equal((null, null, null, null, null, 2, 199m),
            (scarf.ColorNameAr, scarf.ColorNameEn, scarf.SizeCode, scarf.ImageUrl, scarf.CompareAtPrice, scarf.Quantity, scarf.LineTotal));
        Assert.All(order.Items, item => Assert.Equal((null, false), (item.ReturnedAt, item.Restocked)));
    }

    [Fact]
    public void Placing_sets_the_totals_and_all_of_it_is_to_be_collected()
    {
        var order = Placed();

        Assert.Equal((1399m, 60m, 1459m, 1459m), (order.Subtotal, order.ShippingFee, order.Total, order.AmountToCollect));
    }

    [Fact]
    public void Placing_copies_the_address_and_her_own_name_and_phone()
    {
        var order = Placed();

        Assert.Equal(("منى أحمد", "+201012345678", false), (order.RecipientName, order.RecipientPhone?.Value, order.HasOtherRecipient));
        Assert.Equal((2, "الجيزة", "Giza"), (order.GovernorateId, order.GovernorateName.Ar, order.GovernorateName.En));
        Assert.Equal(("الجيزة", "الدقي", "شارع التحرير", "12", "3", "5", "بجوار المسجد", "+201198765432"),
            (order.City, order.Area, order.Street, order.Building, order.Floor, order.Apartment, order.Landmark, order.ExtraPhone?.Value));
        Assert.Equal("مني احمد", order.SearchName);
    }

    [Fact]
    public void An_order_for_somebody_else_is_found_by_both_names()
    {
        var order = Placed(DeliveryDetails.Create("سارة إبراهيم", "01234567890", Mona(), Address(), Giza).Value);

        Assert.Equal(("سارة إبراهيم", "+201234567890", true), (order.RecipientName, order.RecipientPhone?.Value, order.HasOtherRecipient));
        Assert.Equal("ساره ابراهيم مني احمد", order.SearchName);
    }

    [Fact]
    public void Placing_is_the_first_entry_of_the_history()
    {
        var entry = Assert.Single(Placed().History);

        Assert.Equal((OrderEventKind.Placed, null, OrderStatus.Pending, OrderActorType.Customer, null, null, Noon),
            (entry.Kind, entry.FromStatus, entry.ToStatus, entry.ActorType, entry.AdminUserId, entry.Note, entry.CreatedAt));
    }

    [Theory]
    [InlineData(null, null)]
    [InlineData("  ", null)]
    [InlineData("  الاتصال قبل الوصول\r\nبعد العصر ", "الاتصال قبل الوصول\nبعد العصر")]
    public void Her_note_is_trimmed_and_may_have_several_lines(string? typed, string? kept) =>
        Assert.Equal(kept, Placed(note: typed).CustomerNote);

    [Fact]
    public void A_note_that_is_too_long_or_has_control_characters_is_refused()
    {
        foreach (var note in new[] { new string('أ', Order.MaxCustomerNoteLength + 1), "a\u0007b" })
        {
            var refused = Order.Place(
                new OrderRequest("DK-261223-0042", Guid.NewGuid(), note, Language.Ar), Mona(), ToHerself(), Quote(), Products, Noon);

            Assert.Equal("VALIDATION_FAILED", refused.Error.Code);
            Assert.Equal(["note"], refused.Error.Fields!.Keys);
        }
    }

    [Fact]
    public void A_quote_without_a_governorate_cannot_become_an_order() =>
        Assert.Throws<InvalidOperationException>(() => Order.Place(
            new OrderRequest("DK-261223-0042", Guid.NewGuid(), null, Language.Ar), Mona(), ToHerself(),
            CheckoutQuote.For(CartPricing.Price([Line(Dress, 1)], new Dictionary<int, CartOffer> { [Dress] = Offer(9, 10) }, 5), null, null).Value,
            Products, Noon));

    /// <summary>Pending, Confirmed and Preparing go forward or are cancelled, Shipped arrives, and nothing leads back.</summary>
    private static readonly HashSet<(OrderStatus From, OrderStatus To)> ByAdmin =
    [
        (OrderStatus.Pending, OrderStatus.Confirmed), (OrderStatus.Pending, OrderStatus.Cancelled),
        (OrderStatus.Confirmed, OrderStatus.Preparing), (OrderStatus.Confirmed, OrderStatus.Cancelled),
        (OrderStatus.Preparing, OrderStatus.Shipped), (OrderStatus.Preparing, OrderStatus.Cancelled),
        (OrderStatus.Shipped, OrderStatus.Delivered),
    ];

    [Fact]
    public void Every_pair_of_statuses_is_allowed_or_not()
    {
        var all = Enum.GetValues<OrderStatus>();
        foreach (var (from, to) in all.SelectMany(from => all.Select(to => (from, to))))
        {
            Assert.True(ByAdmin.Contains((from, to)) == OrderTransitions.IsAllowed(from, to, OrderActorType.Admin), $"admin {from} → {to}");
            Assert.True(
                (from, to) == (OrderStatus.Pending, OrderStatus.Cancelled) == OrderTransitions.IsAllowed(from, to, OrderActorType.Customer),
                $"customer {from} → {to}");
        }
    }

    [Theory]
    [InlineData(OrderStatus.Pending, OrderStatus.Shipped)]
    [InlineData(OrderStatus.Confirmed, OrderStatus.Pending)]
    [InlineData(OrderStatus.Shipped, OrderStatus.Cancelled)]
    [InlineData(OrderStatus.Shipped, OrderStatus.Returned)] // Only by returning lines.
    [InlineData(OrderStatus.Delivered, OrderStatus.Returned)]
    [InlineData(OrderStatus.Cancelled, OrderStatus.Confirmed)]
    public void An_admin_cannot_skip_steps_or_go_back(OrderStatus from, OrderStatus to)
    {
        var order = In(from);
        var before = order.History.Count;

        var refused = order.ChangeStatus(to, Admin, Noon.AddDays(1), CancelReason.NoAnswer);

        Assert.Equal("ORDER_STATUS_INVALID", refused.Error.Code);
        Assert.Equal((from, before), (order.Status, order.History.Count));
    }

    [Fact]
    public void Each_step_has_its_time_and_its_entry()
    {
        var order = In(OrderStatus.Delivered);

        Assert.Equal((Noon.AddHours(1), Noon.AddHours(3), Noon.AddHours(4), null, null),
            (order.ConfirmedAt, order.ShippedAt, order.DeliveredAt, order.CancelledAt, order.ReturnedAt));
        Assert.Equal(
            [OrderStatus.Pending, OrderStatus.Confirmed, OrderStatus.Preparing, OrderStatus.Shipped, OrderStatus.Delivered],
            order.History.Select(entry => entry.ToStatus));
        Assert.Equal([null, OrderStatus.Pending, OrderStatus.Confirmed, OrderStatus.Preparing, OrderStatus.Shipped],
            order.History.Select(entry => entry.FromStatus));
        Assert.All(order.History.Skip(1), entry =>
            Assert.Equal((OrderEventKind.StatusChanged, OrderActorType.Admin, 7), (entry.Kind, entry.ActorType, entry.AdminUserId)));
        Assert.Equal(1459m, order.AmountToCollect);
    }

    [Fact]
    public void A_note_goes_with_the_step_and_has_a_limit()
    {
        var order = Placed();

        var refused = order.ChangeStatus(
            OrderStatus.Confirmed, Admin, Noon, note: new string('a', OrderHistoryEntry.MaxNoteLength + 1));
        Assert.Equal(["note"], refused.Error.Fields!.Keys);
        Assert.Equal(OrderStatus.Pending, order.Status);

        Assert.True(order.ChangeStatus(OrderStatus.Confirmed, Admin, Noon, note: " اتصلت بها ").IsSuccess);
        Assert.Equal("اتصلت بها", order.History[^1].Note);
    }

    [Theory]
    [InlineData(OrderStatus.Pending)]
    [InlineData(OrderStatus.Confirmed)]
    [InlineData(OrderStatus.Preparing)]
    public void Cancelling_leaves_nothing_to_collect_and_keeps_the_reason(OrderStatus from)
    {
        var order = In(from);

        Assert.True(order.ChangeStatus(OrderStatus.Cancelled, Admin, Noon.AddDays(1), CancelReason.OutOfStock).IsSuccess);

        Assert.Equal((OrderStatus.Cancelled, CancelReason.OutOfStock, Noon.AddDays(1)), (order.Status, order.CancelReason, order.CancelledAt));
        Assert.Equal((0m, 1459m), (order.AmountToCollect, order.Total));
    }

    [Fact]
    public void She_cancels_only_while_it_is_pending()
    {
        var pending = Placed();
        Assert.True(pending.ChangeStatus(OrderStatus.Cancelled, OrderActor.Customer, Noon, CancelReason.ChangedMind).IsSuccess);
        Assert.Equal((OrderActorType.Customer, null), (pending.History[^1].ActorType, pending.History[^1].AdminUserId));

        foreach (var later in new[] { OrderStatus.Confirmed, OrderStatus.Shipped, OrderStatus.Delivered, OrderStatus.Cancelled })
        {
            Assert.Equal("ORDER_NOT_CANCELLABLE",
                In(later).ChangeStatus(OrderStatus.Cancelled, OrderActor.Customer, Noon, CancelReason.ChangedMind).Error.Code);
        }
    }

    [Fact]
    public void Cancelling_needs_a_reason_from_that_actors_own_list()
    {
        CancelReason[] hers = [CancelReason.ChangedMind, CancelReason.WrongItems, CancelReason.WrongAddress, CancelReason.TakesTooLong, CancelReason.CustomerOther];
        CancelReason[] staff = [CancelReason.NoAnswer, CancelReason.CustomerAsked, CancelReason.OutOfStock, CancelReason.Suspicious, CancelReason.StaffOther];
        Assert.Equal(Enum.GetValues<CancelReason>().Order(), hers.Concat(staff).Order());

        foreach (var (actor, own, others) in new[] { (OrderActor.Customer, hers, staff), (Admin, staff, hers) })
        {
            Assert.All(own, reason => Assert.True(Placed().ChangeStatus(OrderStatus.Cancelled, actor, Noon, reason).IsSuccess));
            Assert.All(others.Cast<CancelReason?>().Append(null), reason =>
            {
                var order = Placed();
                var refused = order.ChangeStatus(OrderStatus.Cancelled, actor, Noon, reason);
                Assert.Equal(["cancelReason"], refused.Error.Fields!.Keys);
                Assert.Equal((OrderStatus.Pending, 1459m), (order.Status, order.AmountToCollect));
            });
        }
    }

    [Fact]
    public void An_order_is_late_after_more_than_a_day_and_only_while_pending()
    {
        var order = Placed();
        Assert.False(order.IsLate(Noon.AddHours(24)));
        Assert.True(order.IsLate(Noon.AddHours(24).AddSeconds(1)));

        Assert.False(In(OrderStatus.Confirmed).IsLate(Noon.AddDays(9)));
        Assert.False(In(OrderStatus.Cancelled).IsLate(Noon.AddDays(9)));
    }

    [Theory]
    [InlineData(0, 3, true)]
    [InlineData(2, 3, true)]
    [InlineData(3, 3, false)]
    [InlineData(4, 3, false)] // The Owner lowered the limit since.
    public void Only_so_many_orders_are_open_at_once(int open, byte most, bool another)
    {
        var checkedLimit = OrderPolicy.CheckOpenOrders(open, most);

        Assert.Equal(another ? null : "TOO_MANY_OPEN_ORDERS", checkedLimit.IsSuccess ? null : checkedLimit.Error.Code);
        Assert.Equal([OrderStatus.Pending, OrderStatus.Confirmed, OrderStatus.Preparing, OrderStatus.Shipped], OrderPolicy.OpenStatuses);
    }

    [Theory]
    [InlineData(OrderStatus.Pending)]
    [InlineData(OrderStatus.Confirmed)]
    [InlineData(OrderStatus.Preparing)]
    [InlineData(OrderStatus.Shipped)]
    public void An_open_order_is_not_erased(OrderStatus open)
    {
        var order = In(open);

        Assert.Equal("ORDER_OPEN", order.Erase(Noon.AddDays(1)).Error.Code);
        Assert.Equal((null, "منى أحمد"), (order.ErasedAt, order.RecipientName));
    }

    [Theory]
    [InlineData(OrderStatus.Delivered)]
    [InlineData(OrderStatus.Cancelled)]
    public void Erasing_keeps_what_was_sold_and_where_it_went(OrderStatus closed)
    {
        var order = Placed(note: "الاتصال قبل الوصول");
        OrderStatus[] steps = closed is OrderStatus.Cancelled
            ? [closed]
            : [OrderStatus.Confirmed, OrderStatus.Preparing, OrderStatus.Shipped, closed];
        Assert.All(steps, step => Assert.True(order.ChangeStatus(step, Admin, Noon, CancelReason.NoAnswer, "ردت سارة").IsSuccess));

        Assert.True(order.Erase(Noon.AddDays(1)).IsSuccess);

        Assert.Equal(Noon.AddDays(1), order.ErasedAt);
        Assert.Equal((null, null, null, null, null), (order.RecipientName, order.RecipientPhone, order.SearchName, order.CustomerNote, order.AdminNote));
        Assert.Equal((null, null, null, null), (order.City, order.Area, order.Street, order.Building));
        Assert.Equal((null, null, null, null), (order.Floor, order.Apartment, order.Landmark, order.ExtraPhone));
        Assert.All(order.History, entry => Assert.Null(entry.Note));
        Assert.Equal((closed, 1399m, 1459m, 2, "Giza"), (order.Status, order.Subtotal, order.Total, order.Items.Count, order.GovernorateName.En));
        Assert.Equal(steps.Length + 1, order.History.Count);
    }

    /// <summary>An order whose lines have ids: 1 is the dress for 1200, 2 the two scarves for 199.</summary>
    private static Order Sent(OrderStatus status)
    {
        var order = In(status);
        WithId(order.Items.Single(item => item.VariantId == Dress), 1);
        WithId(order.Items.Single(item => item.VariantId == Scarf), 2);
        return order;
    }

    private static Result Return(Order order, params int[] items) =>
        order.ReturnLines([.. items.Select(item => new ReturnedLine(item, Restock: item == 1))], Admin, Noon.AddDays(2), "العلبة مفتوحة");

    [Theory] // plan.md, Statuses and returns. The fee of 60 never changes.
    [InlineData(OrderStatus.Shipped, new[] { 1 }, OrderStatus.Delivered, 259)]
    [InlineData(OrderStatus.Shipped, new[] { 2 }, OrderStatus.Delivered, 1260)]
    [InlineData(OrderStatus.Shipped, new[] { 1, 2 }, OrderStatus.Returned, 0)]
    [InlineData(OrderStatus.Delivered, new[] { 1 }, OrderStatus.Delivered, 259)]
    [InlineData(OrderStatus.Delivered, new[] { 2, 1 }, OrderStatus.Returned, 0)]
    public void Returning_lines_moves_the_order_and_lowers_what_is_collected(
        OrderStatus before, int[] lines, OrderStatus after, int amountToCollect)
    {
        var order = Sent(before);
        var steps = order.History.Count;

        Assert.True(Return(order, lines).IsSuccess);

        Assert.Equal((after, (decimal)amountToCollect), (order.Status, order.AmountToCollect));
        Assert.Equal((1399m, 60m, 1459m), (order.Subtotal, order.ShippingFee, order.Total));
        Assert.All(order.Items, item => Assert.Equal(lines.Contains(item.Id) ? Noon.AddDays(2) : null, item.ReturnedAt));
        Assert.All(order.Items, item => Assert.Equal(item.Id == 1 && lines.Contains(1), item.Restocked));
        Assert.Equal(after is OrderStatus.Returned ? Noon.AddDays(2) : null, order.ReturnedAt);
        Assert.Equal(
            (before, after) switch
            {
                (OrderStatus.Shipped, OrderStatus.Delivered) => Noon.AddDays(2), // The courier brought back only a part.
                (OrderStatus.Shipped, _) => null, // It never reached her.
                _ => Noon.AddHours(4),
            },
            order.DeliveredAt);

        var entry = order.History[^1];
        Assert.Equal(steps + 1, order.History.Count);
        Assert.Equal(
            (OrderEventKind.LinesReturned, before, after, 7, "العلبة مفتوحة"),
            (entry.Kind, entry.FromStatus, entry.ToStatus, entry.AdminUserId, entry.Note));
    }

    [Fact]
    public void The_last_lines_make_a_delivered_order_returned()
    {
        var order = Sent(OrderStatus.Shipped);

        Assert.True(Return(order, 2).IsSuccess);
        Assert.Equal((OrderStatus.Delivered, 1260m), (order.Status, order.AmountToCollect));

        Assert.True(Return(order, 1).IsSuccess);
        Assert.Equal((OrderStatus.Returned, 0m), (order.Status, order.AmountToCollect));
    }

    [Fact]
    public void A_line_comes_back_once_and_only_from_its_own_order()
    {
        var order = Sent(OrderStatus.Delivered);
        Assert.True(Return(order, 1).IsSuccess);

        // One line that cannot come back refuses them all.
        Assert.Equal("ORDER_LINE_NOT_RETURNABLE", Return(order, 2, 1).Error.Code);
        Assert.Equal("ORDER_LINE_NOT_RETURNABLE", Return(order, 2, 99).Error.Code);
        Assert.Equal(["lines"], Return(order).Error.Fields!.Keys);
        Assert.Equal(["lines"], Return(order, 2, 2).Error.Fields!.Keys);
        Assert.Equal((OrderStatus.Delivered, 259m, null), (order.Status, order.AmountToCollect, order.Items.Single(item => item.Id == 2).ReturnedAt));
    }

    [Theory]
    [InlineData(OrderStatus.Pending)]
    [InlineData(OrderStatus.Confirmed)]
    [InlineData(OrderStatus.Preparing)]
    [InlineData(OrderStatus.Cancelled)]
    public void Nothing_comes_back_that_was_not_sent(OrderStatus status) =>
        Assert.Equal("ORDER_STATUS_INVALID", Return(Sent(status), 1).Error.Code);

    [Fact]
    public void A_line_still_comes_back_after_she_deleted_her_account()
    {
        var order = Sent(OrderStatus.Delivered);
        Assert.True(order.Erase(Noon.AddDays(1)).IsSuccess);

        Assert.True(Return(order, 1).IsSuccess);

        Assert.Equal((259m, null, "العلبة مفتوحة"), (order.AmountToCollect, order.RecipientName, order.History[^1].Note));
    }

    private static Governorate Area(int id, decimal fee = 60, bool isActive = true)
    {
        var governorate = WithId(new Governorate(LocalizedText.Create($"محافظة {id}", $"Governorate {id}", 50).Value, id), id);
        Assert.True(governorate.Change(Egp(fee), 1, 3, isActive).IsSuccess);
        return governorate;
    }

    private static DeliveryDetails To(
        int governorateId, string name = "منى أحمد", string phone = "01012345678", string street = "شارع التحرير", string? floor = "3") =>
        DeliveryDetails.Create(
            name, phone, Mona(),
            AddressDetails.Create(null, governorateId, "الجيزة", "الدقي", street, "12", floor, "5", "بجوار المسجد", "01198765432").Value,
            LocalizedText.Create($"محافظة {governorateId}", $"Governorate {governorateId}", 50).Value).Value;

    [Fact]
    public void Another_governorate_changes_the_fee_the_total_and_the_amount()
    {
        var order = In(OrderStatus.Preparing);

        var quoted = order.QuoteDelivery(Area(5, fee: 85), Egp(5000)).Value;
        Assert.Equal((85m, 1484m), (quoted.ShippingFee, quoted.Total));
        Assert.True(order.CorrectDelivery(To(5), Mona(), Area(5, fee: 85), Egp(5000), 1484, Admin, Noon).IsSuccess);

        Assert.Equal((1399m, 85m, 1484m, 1484m), (order.Subtotal, order.ShippingFee, order.Total, order.AmountToCollect));
        Assert.Equal((5, "Governorate 5"), (order.GovernorateId, order.GovernorateName.En));

        // Today's threshold decides, not the one of the day she ordered.
        Assert.Equal((0m, 1399m), (order.QuoteDelivery(Area(6), Egp(1399)).Value.ShippingFee, order.QuoteDelivery(Area(6), Egp(1399)).Value.Total));
    }

    [Fact]
    public void The_same_governorate_keeps_its_fee_and_name_also_when_it_was_switched_off()
    {
        var order = In(OrderStatus.Confirmed);
        var now = Area(2, fee: 200, isActive: false);

        Assert.Equal((60m, 1459m), (order.QuoteDelivery(now, Egp(100)).Value.ShippingFee, order.QuoteDelivery(now, Egp(100)).Value.Total));
        Assert.True(order.CorrectDelivery(To(2, street: "شارع مصدق"), Mona(), now, Egp(100), 1459, Admin, Noon).IsSuccess);

        Assert.Equal((60m, 1459m, "شارع مصدق", "Giza"), (order.ShippingFee, order.Total, order.Street, order.GovernorateName.En));
    }

    [Fact]
    public void A_correction_is_refused_when_the_total_is_not_the_one_shown_or_the_governorate_is_not_served()
    {
        var order = In(OrderStatus.Pending);

        Assert.Equal("PRICE_CHANGED", order.CorrectDelivery(To(5), Mona(), Area(5, fee: 85), null, 1459, Admin, Noon).Error.Code);
        Assert.Equal("GOVERNORATE_NOT_SERVED", order.QuoteDelivery(Area(5, isActive: false), null).Error.Code);
        Assert.Equal("GOVERNORATE_NOT_SERVED", order.CorrectDelivery(To(5), Mona(), Area(5, isActive: false), null, 1459, Admin, Noon).Error.Code);
        Assert.Equal((2, 60m, 1459m), (order.GovernorateId, order.ShippingFee, order.Total));
        Assert.Single(order.History);
    }

    [Theory]
    [InlineData(OrderStatus.Pending, true)]
    [InlineData(OrderStatus.Confirmed, true)]
    [InlineData(OrderStatus.Preparing, true)]
    [InlineData(OrderStatus.Shipped, false)]
    [InlineData(OrderStatus.Delivered, false)]
    [InlineData(OrderStatus.Cancelled, false)]
    public void The_delivery_is_corrected_until_the_parcel_leaves(OrderStatus status, bool allowed)
    {
        var order = In(status);

        Assert.Equal(allowed, order.CanCorrectDelivery);
        foreach (var answer in new Result[]
                 {
                     order.QuoteDelivery(Area(2), null),
                     order.CorrectDelivery(To(2, street: "شارع مصدق"), Mona(), Area(2), null, 1459, Admin, Noon),
                 })
        {
            Assert.Equal(allowed ? null : "ORDER_DELIVERY_LOCKED", answer.IsSuccess ? null : answer.Error.Code);
        }
    }

    [Fact]
    public void History_says_which_fields_were_corrected_and_never_what_they_said()
    {
        var order = In(OrderStatus.Confirmed);

        Assert.True(order.CorrectDelivery(
            To(5, "هبة إبراهيم", "01155555555", "شارع مصدق", floor: null), Mona(), Area(5), null, 1459, Admin, Noon.AddDays(1)).IsSuccess);

        var entry = order.History[^1];
        Assert.Equal(
            (OrderEventKind.DeliveryCorrected, OrderStatus.Confirmed, OrderStatus.Confirmed, 7, Noon.AddDays(1), null),
            (entry.Kind, entry.FromStatus, entry.ToStatus, entry.AdminUserId, entry.CreatedAt, entry.Note));
        Assert.Equal("recipientName,recipientPhone,governorateId,street,floor", entry.ChangedFields);
        Assert.Equal((true, "+201155555555", null), (order.HasOtherRecipient, order.RecipientPhone!.Value, order.Floor));

        // The new recipient is found, and the customer herself too. The old recipient was the customer.
        Assert.Equal("هبه ابراهيم مني احمد", order.SearchName);
    }

    [Fact]
    public void A_correction_that_changes_nothing_leaves_no_trace()
    {
        var order = In(OrderStatus.Confirmed);
        var steps = order.History.Count;

        Assert.True(order.CorrectDelivery(To(2), Mona(), Area(2), null, 1459, Admin, Noon).IsSuccess);

        Assert.Equal((steps, false, "Giza"), (order.History.Count, order.HasOtherRecipient, order.GovernorateName.En));
    }

    [Fact]
    public void The_name_of_every_delivery_field_fits_in_the_history()
    {
        var order = Placed();
        var everything = DeliveryDetails.Create(
            "هبة إبراهيم", "01155555555", Mona(), AddressDetails.Create(null, 5, "أ", "ب", "ج", "1", "2", "3", "د", null).Value, Giza).Value;

        Assert.True(order.CorrectDelivery(everything, Mona(), Area(5), null, 1459, Admin, Noon).IsSuccess);

        Assert.Equal(11, order.History[^1].ChangedFields!.Split(',').Length);
        Assert.True(order.History[^1].ChangedFields!.Length <= OrderHistoryEntry.MaxChangedFieldsLength);
    }

    [Fact]
    public void The_shops_note_is_replaced_or_taken_away()
    {
        var order = In(OrderStatus.Delivered);

        Assert.True(order.KeepAdminNote("  تتصل بنا بعد السادسة\r\nلا تنسي الهدية ").IsSuccess);
        Assert.Equal("تتصل بنا بعد السادسة\nلا تنسي الهدية", order.AdminNote);

        Assert.Equal(["note"], order.KeepAdminNote(new string('ن', Order.MaxAdminNoteLength + 1)).Error.Fields!.Keys);
        Assert.True(order.KeepAdminNote(" ").IsSuccess);
        Assert.Null(order.AdminNote);
    }

    [Fact]
    public void A_line_without_its_product_is_a_mistake_in_the_code() =>
        Assert.Throws<InvalidOperationException>(() => Order.Place(
            new OrderRequest("DK-261223-0042", Guid.NewGuid(), null, Language.Ar), Mona(), ToHerself(), Quote(),
            new Dictionary<int, OrderedProduct>(), Noon));

    /// <summary>Two dresses for 600 each: 1 is the first, 2 the second.</summary>
    private static Order WithCoupon(OrderStatus status, CouponCheck coupon, decimal fee = 60)
    {
        var order = In(status, TwoDresses(coupon, fee));
        WithId(order.Items.Single(item => item.VariantId == Dress), 1);
        WithId(order.Items.Single(item => item.VariantId == Scarf), 2);
        return order;
    }

    [Fact] // T032 (012, US3, FR-012a).
    public void Placing_copies_the_coupon_and_the_share_of_each_line()
    {
        var order = Placed(quote: Quote(coupon: Check())); // 1200 and 2 × 99.50.

        Assert.Equal((9, "EID20", CouponType.Percentage, 20m), (order.CouponId, order.CouponCode, order.CouponType, order.CouponValue));
        Assert.Equal((1399m, 280m, 60m, 0m, 1179m, 1179m), (
            order.Subtotal, order.Discount, order.ShippingFee, order.ShippingDiscount, order.Total, order.AmountToCollect));
        Assert.Equal(280m, order.Items.Sum(item => item.Discount));
        Assert.All(order.Items, item => Assert.InRange(item.Discount, 0.01m, item.LineTotal));
        Assert.Equal((1200m, 199m), (
            order.Items.Single(item => item.VariantId == Dress).LineTotal, order.Items.Single(item => item.VariantId == Scarf).LineTotal));
    }

    [Fact]
    public void Placing_with_free_shipping_keeps_the_fee_she_does_not_pay()
    {
        var order = Placed(quote: Quote(coupon: Check(FreeShipping)));

        Assert.Equal((9, "EID20", CouponType.FreeShipping, null), (order.CouponId, order.CouponCode, order.CouponType, order.CouponValue));
        Assert.Equal((0m, 0m, 60m, 1399m, 1399m), (
            order.Discount, order.ShippingFee, order.ShippingDiscount, order.Total, order.AmountToCollect));
        Assert.All(order.Items, item => Assert.Equal(0, item.Discount));
    }

    [Fact]
    public void An_order_has_no_coupon_when_it_waited_or_there_was_none()
    {
        foreach (var order in new[] { Placed(), Placed(quote: Quote(coupon: Check(Terms with { MinItems = 50 }))) })
        {
            Assert.Equal((null, null, null, null), (order.CouponId, order.CouponCode, order.CouponType, order.CouponValue));
            Assert.Equal((0m, 0m, 1459m), (order.Discount, order.ShippingDiscount, order.Total));
            Assert.All(order.Items, item => Assert.Equal(0, item.Discount));
        }
    }

    [Fact]
    public void An_order_that_costs_nothing_goes_its_way_like_any_other()
    {
        var order = In(OrderStatus.Delivered, TwoDresses(Check(Fixed(5000)), freeFrom: Egp(1000)));

        Assert.Equal((1200m, 1200m, 0m, 0m), (order.Subtotal, order.Discount, order.Total, order.AmountToCollect));

        WithId(order.Items[0], 1);
        WithId(order.Items[1], 2);
        Assert.True(Return(order, 1).IsSuccess);
        Assert.Equal((OrderStatus.Delivered, 0m), (order.Status, order.AmountToCollect));
    }

    [Fact]
    public void A_returned_line_takes_off_what_she_would_have_paid_for_it()
    {
        var order = WithCoupon(OrderStatus.Shipped, Check()); // 1200 less 240, and 60 for the delivery.
        Assert.Equal((1020m, 120m, 120m), (order.AmountToCollect, order.Items[0].Discount, order.Items[1].Discount));

        Assert.True(Return(order, 1).IsSuccess);
        Assert.Equal((OrderStatus.Delivered, 1020m - 480), (order.Status, order.AmountToCollect));

        Assert.True(Return(order, 2).IsSuccess);
        Assert.Equal((OrderStatus.Returned, 0m), (order.Status, order.AmountToCollect));
        Assert.Equal((1200m, 240m, 1020m), (order.Subtotal, order.Discount, order.Total));
    }

    [Fact]
    public void Another_governorate_keeps_the_discount()
    {
        var order = WithCoupon(OrderStatus.Confirmed, Check());

        Assert.Equal((85m, 1045m), Quoted(order, Area(5, fee: 85), null));
        Assert.Equal((0m, 960m), Quoted(order, Area(5, fee: 85), Egp(1200))); // The threshold looks at the subtotal before it.
        Assert.True(order.CorrectDelivery(To(5), Mona(), Area(5, fee: 85), null, 1045, Admin, Noon).IsSuccess);

        Assert.Equal((240m, 85m, 0m, 1045m, 1045m), (
            order.Discount, order.ShippingFee, order.ShippingDiscount, order.Total, order.AmountToCollect));
    }

    [Fact]
    public void A_free_shipping_coupon_keeps_delivery_free_to_another_governorate()
    {
        var order = WithCoupon(OrderStatus.Confirmed, Check(FreeShipping));

        Assert.Equal((0m, 1200m), Quoted(order, Area(5, fee: 85), null));
        Assert.True(order.CorrectDelivery(To(5), Mona(), Area(5, fee: 85), null, 1200, Admin, Noon).IsSuccess);
        Assert.Equal((0m, 85m, 1200m, 1200m), (order.ShippingFee, order.ShippingDiscount, order.Total, order.AmountToCollect));

        // The same governorate changes nothing, whatever it costs today.
        Assert.Equal((0m, 1200m), Quoted(order, Area(5, fee: 200), null));
        Assert.True(order.CorrectDelivery(To(5, street: "شارع مصدق"), Mona(), Area(5, fee: 200), null, 1200, Admin, Noon).IsSuccess);
        Assert.Equal((0m, 85m, 1200m), (order.ShippingFee, order.ShippingDiscount, order.Total));

        // Where nobody pays for the delivery, the coupon waives nothing.
        Assert.True(order.CorrectDelivery(To(6), Mona(), Area(6, fee: 70), Egp(1200), 1200, Admin, Noon).IsSuccess);
        Assert.Equal((0m, 0m, 1200m), (order.ShippingFee, order.ShippingDiscount, order.Total));
    }

    private static (decimal Fee, decimal Total) Quoted(Order order, Governorate governorate, Money? freeFrom)
    {
        var quote = order.QuoteDelivery(governorate, freeFrom).Value;
        return (quote.ShippingFee, quote.Total);
    }
}
