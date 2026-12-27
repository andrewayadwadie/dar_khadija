using System.Globalization;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>An order that was placed at some time and became <paramref name="Status"/>, an hour for each step.</summary>
/// <param name="PlacedAt">In UTC.</param>
/// <param name="Lines">Variants, pieces and the price of one.</param>
internal sealed record Sale(
    int Customer, int Governorate, DateTime PlacedAt, OrderStatus Status, params (int Variant, int Quantity, decimal Price)[] Lines)
{
    /// <summary>Of a coupon that is saved.</summary>
    public string? Coupon { get; init; }

    /// <summary>Four hours after the order, unless it says otherwise.</summary>
    public DateTime? DeliveredAt { get; init; }

    /// <summary>Variants that came back: at the door from an order that is <see cref="OrderStatus.Shipped"/>, else later.</summary>
    public int[] Returned { get; init; } = [];

    public DateTime? ReturnedAt { get; init; }

    public CancelReason CancelReason { get; init; } = CancelReason.NoAnswer;
}

/// <summary>
/// Orders of any day, made with the domain classes and saved through the database (015). Through the API the clock would
/// have to move by months, which ends every session.
/// </summary>
internal static class Sales
{
    private static int _numbers;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>A customer without a session.</summary>
    public static Task<int> CustomerAsync(this AdminApi api, string phone, string name = "Mona Ahmed", DateTime? registeredAt = null) =>
        api.SaveAsync(async db =>
        {
            var now = registeredAt ?? api.Clock.UtcNow;
            var details = CustomerDetails.Create(name, new DateOnly(1995, 5, 1), Gender.Female, null, CairoTime.DateAt(now)).Value;
            var customer = Customer.Register(
                PhoneNumber.CreateEgyptianMobile(phone).Value, details, Language.Ar, new Agreement(IsNeeded: false, IsGiven: false), now).Value;
            db.Customers.Add(customer);
            await db.SaveChangesAsync(Token);
            await db.Customers.Where(saved => saved.Id == customer.Id)
                .ExecuteUpdateAsync(set => set.SetProperty(saved => saved.CreatedAt, now), Token);
            return customer.Id;
        });

    /// <summary>Gives the order's id back. The stock does not move.</summary>
    public static Task<int> SellAsync(this AdminApi api, Sale sale) => api.SaveAsync(async db =>
    {
        var customer = await db.Customers.SingleAsync(found => found.Id == sale.Customer, Token);
        var governorate = await db.Governorates.SingleAsync(found => found.Id == sale.Governorate, Token);
        int[] ids = [.. sale.Lines.Select(line => line.Variant)];
        var sold = await db.ProductVariants.Where(variant => ids.Contains(variant.Id))
            .Join(db.Products.IgnoreQueryFilters(), variant => variant.ProductId, product => product.Id, (variant, product) => new { variant, product })
            .ToDictionaryAsync(found => found.variant.Id, Token);
        var bag = CartPricing.Price(
            [.. sale.Lines.Select(line => new CartLine(line.Variant, line.Quantity, line.Price, sale.PlacedAt))],
            sale.Lines.ToDictionary(
                line => line.Variant,
                line => new CartOffer(sold[line.Variant].variant, line.Price, true,
                    new LineProduct(sold[line.Variant].product.Id, sold[line.Variant].product.CategoryId, null, IsOnSale: false))),
            threshold: 5);
        CouponCheck? check = null;
        if (sale.Coupon is { } code)
        {
            var coupon = await db.Coupons.Include(found => found.Codes).SingleAsync(found => found.Codes.Any(one => one.Code == code), Token);
            check = new CouponCheck(code, coupon, new CouponUsage(0), sale.PlacedAt);
        }

        var address = AddressDetails.Create(null, governorate.Id, "Cairo", null, "Tahrir", "12", null, null, null, null).Value;
        var number = string.Create(
            CultureInfo.InvariantCulture, $"DK-{CairoTime.DateAt(sale.PlacedAt):yyMMdd}-{Interlocked.Increment(ref _numbers) % 10_000:0000}");
        var order = Order.Place(
            new OrderRequest(number, Guid.NewGuid(), null, Language.Ar), customer,
            DeliveryDetails.Create(customer.FullName, customer.Phone!.Value, customer, address, governorate.Name).Value,
            CheckoutQuote.For(bag, governorate, null, check).Value,
            sold.ToDictionary(
                one => one.Key,
                one => new OrderedProduct(
                    one.Value.product.Id, one.Value.variant.Sku!, LocalizedText.Create("فستان", "Dress", Product.MaxNameLength).Value,
                    null, null, null, null, one.Value.product.CostPrice?.Amount)),
            sale.PlacedAt).Value;
        Assert.True(check is null || order.CouponId is not null, "The coupon took nothing off.");
        db.Orders.Add(order);
        await db.SaveChangesAsync(Token); // Its lines get their ids.

        var staff = OrderActor.Admin(await db.AdminUsers.Select(admin => admin.Id).FirstAsync(Token));
        Finish(order, sale, staff);
        await db.SaveChangesAsync(Token);
        return order.Id;
    });

    private static void Finish(Order order, Sale sale, OrderActor staff)
    {
        if (sale.Status is OrderStatus.Cancelled)
        {
            var actor = CancelReasons.For(OrderActorType.Customer).Contains(sale.CancelReason) ? OrderActor.Customer : staff;
            Assert.True(order.ChangeStatus(OrderStatus.Cancelled, actor, sale.PlacedAt.AddHours(1), sale.CancelReason).IsSuccess);
            return;
        }

        for (var step = OrderStatus.Confirmed; step <= sale.Status; step++)
        {
            var at = step is OrderStatus.Delivered && sale.DeliveredAt is { } delivered ? delivered : sale.PlacedAt.AddHours((int)step - 1);
            Assert.True(order.ChangeStatus(step, staff, at).IsSuccess);
        }

        if (sale.Returned.Length > 0)
        {
            var back = order.Items.Where(item => sale.Returned.Contains(item.VariantId)).Select(item => new ReturnedLine(item.Id, Restock: true));
            Assert.True(order.ReturnLines([.. back], staff, sale.ReturnedAt ?? sale.PlacedAt.AddDays(7)).IsSuccess);
        }
    }
}
