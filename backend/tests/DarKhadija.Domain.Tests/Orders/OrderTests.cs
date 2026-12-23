using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using static DarKhadija.Domain.Tests.Orders.OrderSamples;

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

    [Fact]
    public void A_line_without_its_product_is_a_mistake_in_the_code() =>
        Assert.Throws<InvalidOperationException>(() => Order.Place(
            new OrderRequest("DK-261223-0042", Guid.NewGuid(), null, Language.Ar), Mona(), ToHerself(), Quote(),
            new Dictionary<int, OrderedProduct>(), Noon));
}
