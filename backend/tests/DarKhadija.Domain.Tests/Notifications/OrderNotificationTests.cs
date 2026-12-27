using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Tests.Orders;
using static DarKhadija.Domain.Notifications.NotificationEvent;
using static DarKhadija.Domain.Notifications.NotificationState;

namespace DarKhadija.Domain.Tests.Notifications;

/// <summary>T003 (016, plan.md, Rules): which change sends a message, and what can happen to one.</summary>
public sealed class OrderNotificationTests
{
    private static readonly DateTime Noon = OrderSamples.Noon;

    /// <summary>The table of states in plan.md, whole: what is not here changes nothing.</summary>
    private static readonly Dictionary<(NotificationState From, NotificationEvent Happened), NotificationState> Table = new()
    {
        [(Waiting, Started)] = Sending,
        [(Waiting, Taken)] = Sent, // WhatsApp said no, and took it all the same.
        [(Waiting, ReachedHer)] = Arrived,
        [(Waiting, Refused)] = Failed,
        [(Waiting, GivenUp)] = Failed,
        [(Waiting, Overtaken)] = Outdated,
        [(Sending, Started)] = Sending, // Once more, after ten minutes without a report.
        [(Sending, Taken)] = Sent,
        [(Sending, ReachedHer)] = Arrived,
        [(Sending, Refused)] = Failed,
        [(Sending, PutBack)] = Waiting,
        [(Sending, GivenUp)] = Failed,
        [(Sending, Overtaken)] = Outdated,
        [(Sent, ReachedHer)] = Arrived,
        [(Sent, Refused)] = Failed,
        [(Failed, ReachedHer)] = Arrived, // Given up, or a report that came before this one.
        [(Failed, Overtaken)] = Outdated,
        [(Failed, SentAgain)] = Waiting,
    };

    public static TheoryData<OrderStatus, OrderNotificationType?> EveryStatus => new()
    {
        { OrderStatus.Confirmed, OrderNotificationType.Confirmed },
        { OrderStatus.Preparing, null },
        { OrderStatus.Shipped, OrderNotificationType.Shipped },
        { OrderStatus.Delivered, OrderNotificationType.Delivered },
        { OrderStatus.Cancelled, OrderNotificationType.Cancelled },
    };

    [Fact]
    public void A_placed_order_is_told() =>
        Assert.Equal(OrderNotificationType.Placed, OrderNotification.TypeFor(OrderSamples.Placed().History[^1]));

    [Theory]
    [MemberData(nameof(EveryStatus))]
    public void A_status_set_by_an_admin_is_told_unless_it_is_preparing(OrderStatus status, OrderNotificationType? type) =>
        Assert.Equal(type, OrderNotification.TypeFor(OrderSamples.In(status).History[^1]));

    [Fact]
    public void Her_own_cancelling_is_told_too()
    {
        var order = OrderSamples.Placed();
        Assert.True(order.ChangeStatus(OrderStatus.Cancelled, OrderActor.Customer, Noon, CancelReason.ChangedMind).IsSuccess);

        Assert.Equal(OrderNotificationType.Cancelled, OrderNotification.TypeFor(order.History[^1]));
    }

    [Theory]
    [InlineData(OrderStatus.Shipped, false, OrderStatus.Delivered)] // At the door: she kept the rest.
    [InlineData(OrderStatus.Shipped, true, OrderStatus.Returned)]
    [InlineData(OrderStatus.Delivered, false, OrderStatus.Delivered)]
    [InlineData(OrderStatus.Delivered, true, OrderStatus.Returned)]
    public void A_return_is_never_told_whatever_the_order_becomes(OrderStatus from, bool all, OrderStatus to)
    {
        var order = OrderSamples.In(from);
        foreach (var (item, id) in order.Items.Select((item, index) => (item, index + 1)))
        {
            Catalog.ProductTests.WithId(item, id);
        }

        Assert.True(order.ReturnLines(
            [.. order.Items.Take(all ? 2 : 1).Select(item => new ReturnedLine(item.Id, Restock: true))], OrderSamples.Admin, Noon).IsSuccess);

        Assert.Equal(to, order.Status);
        Assert.Null(OrderNotification.TypeFor(order.History[^1]));
    }

    [Fact]
    public void A_corrected_delivery_is_not_told()
    {
        var order = OrderSamples.Placed();
        var delivery = DeliveryDetails.Create(
            "Sara", "01012345679", OrderSamples.Mona(), OrderSamples.Address(), OrderSamples.Giza).Value;
        Assert.True(order.CorrectDelivery(
            delivery, OrderSamples.Mona(), Governorate(order), null, order.Total, OrderSamples.Admin, Noon).IsSuccess);

        Assert.Equal(OrderEventKind.DeliveryCorrected, order.History[^1].Kind);
        Assert.Null(OrderNotification.TypeFor(order.History[^1]));
    }

    [Fact]
    public void It_starts_waiting_at_its_first_try()
    {
        var message = OrderNotification.For(42, OrderNotificationType.Shipped, Noon);

        Assert.Equal((42, OrderNotificationType.Shipped, 1, Waiting), (message.OrderId, message.Type, message.Try, message.State));
        Assert.Equal((Noon, Noon, null), (message.CreatedAt, message.StateAt, message.SentAt));
        Assert.Equal((null, null, null), (message.ProviderId, message.Failure, message.FailureCode));
    }

    [Fact]
    public void Every_state_answers_every_event_as_the_table_says()
    {
        foreach (var from in Enum.GetValues<NotificationState>())
        {
            foreach (var happened in Enum.GetValues<NotificationEvent>())
            {
                NotificationState? expected = Table.TryGetValue((from, happened), out var to) ? to : null;
                Assert.True(expected == NotificationRules.Next(from, happened), $"{from}, {happened}");
                Assert.Equal(expected is not null, NotificationRules.StatesFor(happened).Contains(from));
            }
        }
    }

    [Theory]
    [InlineData(Sent, Sending, Taken)] // As it should be.
    [InlineData(Sent, Sending, Taken, Taken)] // The report and Meta's own answer, in any order.
    [InlineData(Arrived, Sending, Taken, ReachedHer)]
    [InlineData(Arrived, Sending, ReachedHer, Taken)] // The report was faster than the answer, or a late "sent".
    [InlineData(Arrived, Sending, Taken, ReachedHer, ReachedHer, Taken)] // Twice, and "read" after "delivered".
    [InlineData(Failed, Sending, Taken, Refused)]
    [InlineData(Failed, Sending, Refused, Taken)]
    [InlineData(Failed, Sending, Taken, Refused, Refused, Taken)]
    [InlineData(Arrived, Sending, ReachedHer, Refused)] // Whatever the order, it is on her phone.
    [InlineData(Arrived, Sending, Refused, ReachedHer)]
    [InlineData(Outdated, Failed, Overtaken, ReachedHer, Refused, Taken)]
    public void Reports_may_come_late_twice_and_in_any_order(
        NotificationState end, NotificationState start, params NotificationEvent[] events) =>
        Assert.Equal(end, events.Aggregate(start, (state, happened) => NotificationRules.Next(state, happened) ?? state));

    /// <summary>So one statement can note it, whichever of these states it finds.</summary>
    [Fact]
    public void An_event_leads_to_one_state_wherever_it_counts() => Assert.All(Enum.GetValues<NotificationEvent>(), happened =>
        Assert.Single(NotificationRules.StatesFor(happened).Select(from => NotificationRules.Next(from, happened)).Distinct()));

    [Fact]
    public void One_that_was_asked_about_waits_ten_minutes_for_a_report()
    {
        Assert.Equal(TimeSpan.FromMinutes(10), NotificationRules.ReportWithin);
        Assert.Equal(TimeSpan.FromMinutes(10), NotificationRules.WaitForReport(Sending, Noon, Noon));
        Assert.Equal(TimeSpan.FromSeconds(1), NotificationRules.WaitForReport(Sending, Noon, Noon.AddSeconds(599)));
        Assert.Null(NotificationRules.WaitForReport(Sending, Noon, Noon.AddMinutes(10)));
        Assert.All(
            Enum.GetValues<NotificationState>().Where(state => state != Sending),
            state => Assert.Null(NotificationRules.WaitForReport(state, Noon, Noon)));
    }

    [Theory]
    [InlineData(Failed, true, null)]
    [InlineData(Failed, false, "NOTIFICATION_OUTDATED")]
    [InlineData(Outdated, true, "NOTIFICATION_OUTDATED")]
    [InlineData(Outdated, false, "NOTIFICATION_OUTDATED")]
    [InlineData(Waiting, true, "NOTIFICATION_NOT_FAILED")]
    [InlineData(Sending, true, "NOTIFICATION_NOT_FAILED")]
    [InlineData(Sent, true, "NOTIFICATION_NOT_FAILED")]
    [InlineData(Arrived, true, "NOTIFICATION_NOT_FAILED")]
    [InlineData(Arrived, false, "NOTIFICATION_NOT_FAILED")]
    public void Only_the_newest_one_that_failed_is_sent_again(NotificationState state, bool isNewest, string? refusal)
    {
        var checkedAgain = OrderNotification.CheckSendingAgain(state, isNewest);

        Assert.Equal(refusal, checkedAgain.IsFailure ? checkedAgain.Error.Code : null);
    }

    private static Domain.Settings.Governorate Governorate(Order order)
    {
        var governorate = OrderSamples.Served();
        Catalog.ProductTests.WithId(governorate, order.GovernorateId);
        return governorate;
    }
}
