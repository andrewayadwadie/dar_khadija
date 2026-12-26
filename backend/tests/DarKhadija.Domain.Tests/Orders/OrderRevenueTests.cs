using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.Tests.Promotions;
using DarKhadija.Domain.ValueObjects;
using static DarKhadija.Domain.Tests.Catalog.ProductTests;
using static DarKhadija.Domain.Tests.Orders.OrderSamples;

namespace DarKhadija.Domain.Tests.Orders;

/// <summary>T002 (015): what an order counts for in the overview and the reports (FR-001a).</summary>
public class OrderRevenueTests
{
    [Theory]
    [InlineData(OrderStatus.Pending, 0)]
    [InlineData(OrderStatus.Confirmed, 1399)]
    [InlineData(OrderStatus.Preparing, 1399)]
    [InlineData(OrderStatus.Shipped, 1399)]
    [InlineData(OrderStatus.Delivered, 1399)]
    [InlineData(OrderStatus.Cancelled, 0)]
    public void An_order_counts_from_its_confirmation_on_without_the_delivery_fee(OrderStatus status, int revenue)
    {
        var order = In(status);

        Assert.Equal((revenue, 60m), (order.Revenue, order.ShippingFee));
        Assert.Equal(status is OrderStatus.Confirmed or OrderStatus.Preparing or OrderStatus.Shipped,
            OrderPolicy.ExpectedStatuses.Contains(status));
    }

    [Theory]
    [InlineData(OrderStatus.Shipped)] // At the door.
    [InlineData(OrderStatus.Delivered)] // A week later.
    public void A_line_that_came_back_counts_no_more(OrderStatus before)
    {
        var order = Sent(before);

        Return(order, 2);

        Assert.Equal((OrderStatus.Delivered, 1200m, 1260m), (order.Status, order.Revenue, order.AmountToCollect));
        AssertAddsUp(order);
    }

    [Theory]
    [InlineData(OrderStatus.Shipped)]
    [InlineData(OrderStatus.Delivered)]
    public void An_order_that_came_back_as_a_whole_counts_nothing(OrderStatus before)
    {
        var order = Sent(before);

        Return(order, 1, 2);

        Assert.Equal((OrderStatus.Returned, 0m, 0m), (order.Status, order.Revenue, order.AmountToCollect));
    }

    public static TheoryData<string, decimal, decimal> Coupons => new()
    {
        // Coupon, what both dresses count for, and what one does.
        { "percentage", 960, 480 },
        { "fixed", 1100, 550 },
        { "free shipping", 1200, 600 },
    };

    [Theory]
    [MemberData(nameof(Coupons))]
    public void A_discount_counts_no_more_and_a_waived_delivery_changes_nothing(string coupon, decimal both, decimal one)
    {
        var terms = coupon switch
        {
            "percentage" => CouponSamples.Terms,
            "fixed" => CouponSamples.Fixed(100),
            _ => CouponSamples.FreeShipping,
        };
        var order = Sent(OrderStatus.Delivered, TwoDresses(CouponSamples.Check(terms)));
        Assert.Equal(both, order.Revenue);
        AssertAddsUp(order);

        Return(order, 1);

        Assert.Equal(one, order.Revenue);
        AssertAddsUp(order);
    }

    [Fact]
    public void Another_governorate_changes_the_fee_and_not_what_the_order_counts_for()
    {
        var order = Sent(OrderStatus.Confirmed);
        var far = WithId(new Governorate(LocalizedText.Create("أسوان", "Aswan", 50).Value, 5), 5);
        Assert.True(far.Change(Egp(85), 1, 3, isActive: true).IsSuccess);
        var there = DeliveryDetails.Create(
            "منى أحمد", "01012345678", Mona(),
            AddressDetails.Create(null, 5, "أسوان", null, "كورنيش النيل", "12", null, null, null, null).Value, far.Name).Value;

        Assert.True(order.CorrectDelivery(there, Mona(), far, null, 1484, Admin, Noon).IsSuccess);

        Assert.Equal((1399m, 85m), (order.Revenue, order.ShippingFee));
        AssertAddsUp(order);
    }

    /// <summary>The kept lines after their discounts, and together with the fee what the courier takes.</summary>
    private static void AssertAddsUp(Order order)
    {
        Assert.Equal(order.Items.Where(item => item.ReturnedAt is null).Sum(item => item.LineTotal - item.Discount), order.Revenue);
        Assert.Equal(order.AmountToCollect, order.Revenue + order.ShippingFee);
    }

    private static Order Sent(OrderStatus status, CheckoutQuote? quote = null)
    {
        var order = In(status, quote);
        WithId(order.Items.Single(item => item.VariantId == Dress), 1);
        WithId(order.Items.Single(item => item.VariantId == Scarf), 2);
        return order;
    }

    private static void Return(Order order, params int[] items) => Assert.True(
        order.ReturnLines([.. items.Select(item => new ReturnedLine(item, Restock: true))], Admin, Noon.AddDays(7)).IsSuccess);
}
