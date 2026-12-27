using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using static DarKhadija.Domain.Tests.Catalog.ProductTests;

namespace DarKhadija.Domain.Tests.Orders;

/// <summary>A customer with a bag of two lines, delivered to Giza for 60.</summary>
internal static class OrderSamples
{
    public const int Dress = 11;

    public const int Scarf = 12;

    public static readonly DateTime Noon = new(2026, 12, 23, 10, 0, 0, DateTimeKind.Utc);

    public static readonly OrderActor Admin = OrderActor.Admin(7);

    public static Customer Mona() => WithId(
        Customer.Register(
            PhoneNumber.CreateEgyptianMobile("01012345678").Value,
            CustomerDetails.Create("منى أحمد", new DateOnly(1995, 5, 1), Gender.Female, null, new DateOnly(2026, 12, 23)).Value,
            Language.Ar, new Agreement(IsNeeded: false, IsGiven: false), Noon).Value,
        3);

    public static AddressDetails Address(string? landmark = "بجوار المسجد") => AddressDetails.Create(
        "البيت", 2, "الجيزة", "الدقي", "شارع التحرير", "12", "3", "5", landmark, "01198765432").Value;

    public static LocalizedText Giza { get; } = LocalizedText.Create("الجيزة", "Giza", Governorate.MaxNameLength).Value;

    public static Governorate Served(decimal fee = 60)
    {
        var governorate = new Governorate(Giza, 2);
        Assert.True(governorate.Change(Egp(fee), 1, 3, isActive: true).IsSuccess);
        return governorate;
    }

    public static CartOffer Offer(int stock, decimal price, bool shown = true)
    {
        var product = Draft();
        product.SetVariants(
            new Dictionary<int, string>(), new Dictionary<int, string>(), [new VariantRow(null, null, null, stock, true)], 7);
        return new CartOffer(product.Variants[0], price, shown, new LineProduct(1, 10, null, IsOnSale: false));
    }

    public static CartLine Line(int variantId, int quantity) => new(variantId, quantity, 1, Noon);

    public static CheckoutQuote Quote(Governorate? governorate = null, CouponCheck? coupon = null) => CheckoutQuote.For(
        CartPricing.Price(
            [Line(Dress, 1), Line(Scarf, 2)],
            new Dictionary<int, CartOffer> { [Dress] = Offer(20, 1200), [Scarf] = Offer(20, 99.50m) },
            threshold: 5),
        governorate ?? Served(), freeShippingThreshold: null, coupon).Value;

    /// <summary>Two dresses for 600 each in two sizes, so two lines (012).</summary>
    public static CheckoutQuote TwoDresses(CouponCheck? coupon, decimal fee = 60, Money? freeFrom = null) => CheckoutQuote.For(
        CartPricing.Price(
            [Line(Dress, 1), Line(Scarf, 1)],
            new Dictionary<int, CartOffer> { [Dress] = Offer(20, 600), [Scarf] = Offer(20, 600) },
            threshold: 5),
        Served(fee), freeFrom, coupon).Value;

    public static IReadOnlyDictionary<int, OrderedProduct> Products { get; } = new Dictionary<int, OrderedProduct>
    {
        [Dress] = new(
            1, "DK-1-RED-M", LocalizedText.Create("فستان سهرة", "Evening dress", 200).Value,
            LocalizedText.Create("أحمر", "Red", 50).Value, "M", "https://cdn.test/1-1600.webp", 1500, 430.50m),
        [Scarf] = new(2, "DK-2", LocalizedText.Create("وشاح", "Scarf", 200).Value, null, null, null, null, null),
    };

    public static DeliveryDetails ToHerself() =>
        DeliveryDetails.Create("منى أحمد", "01012345678", Mona(), Address(), Giza).Value;

    public static Order Placed(DeliveryDetails? delivery = null, string? note = null, CheckoutQuote? quote = null) => Order.Place(
        new OrderRequest("DK-261223-0042", Guid.Parse("7f1c1a52-0a4e-4b43-9a35-3f7f0f2f8f11"), note, Language.Ar),
        Mona(), delivery ?? ToHerself(), quote ?? Quote(), Products, Noon).Value;

    /// <summary>An order that got there step by step, one hour each.</summary>
    public static Order In(OrderStatus status, CheckoutQuote? quote = null)
    {
        var order = Placed(quote: quote);
        OrderStatus[] steps = status is OrderStatus.Cancelled
            ? [OrderStatus.Cancelled]
            : [.. new[] { OrderStatus.Confirmed, OrderStatus.Preparing, OrderStatus.Shipped, OrderStatus.Delivered }
                .TakeWhile(step => step <= status)];
        foreach (var (step, index) in steps.Select((step, index) => (step, index)))
        {
            CancelReason? reason = step is OrderStatus.Cancelled ? CancelReason.NoAnswer : null;
            Assert.True(order.ChangeStatus(step, Admin, Noon.AddHours(index + 1), reason).IsSuccess);
        }

        Assert.Equal(status, order.Status);
        return order;
    }
}
