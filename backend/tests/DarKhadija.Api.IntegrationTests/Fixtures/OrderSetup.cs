using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>
/// A shop that delivers to Cairo for 50 and to Giza for 70, and customers who order from it as the storefront does (011).
/// </summary>
internal sealed class OrderSetup : IAsyncDisposable
{
    public const string Street = "Tahrir Street";

    private int[] _governorates = null!;

    private OrderSetup()
    {
    }

    public AdminApi Api { get; private set; } = null!;

    public Browser Owner { get; private set; } = null!;

    public CatalogSetup Catalog { get; private set; } = null!;

    public FakeOtpSender Messages { get; } = new();

    public StorefrontSpy Storefront { get; } = new();

    public LogCapture Logs { get; } = new();

    public int Cairo => _governorates[0];

    public int Giza => _governorates[1];

    /// <summary>The shop does not deliver here.</summary>
    public int Alexandria => _governorates[2];

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <param name="services">What one test class puts in the place of the real thing.</param>
    public static async Task<OrderSetup> StartAsync(
        Backing backing, Dictionary<string, string>? settings = null, Action<IServiceCollection>? services = null)
    {
        var shop = new OrderSetup();
        shop.Api = await AdminApi.StartAsync(
            backing,
            services: all =>
            {
                all.AddSingleton<IOtpSender>(shop.Messages).AddSingleton<ILogEventSink>(shop.Logs);
                shop.Storefront.Use(all);
                services?.Invoke(all);
            },
            settings: new(settings ?? []) { ["Otp:SendsPerAddress"] = "1000", ["Otp:SendsPerHour"] = "1000" });
        shop.Owner = await shop.Api.SignInAsOwnerAsync();
        shop.Catalog = await CatalogSetup.StartAsync(shop.Owner);
        shop._governorates = await shop.Owner.DeliverToAsync(0, 1);
        await shop.ChangeSettingsAsync();
        return shop;
    }

    public ValueTask DisposeAsync() => Api.DisposeAsync();

    /// <summary>Saves the shipping tab: Giza always costs 20 more than Cairo and takes a day longer.</summary>
    public async Task ChangeSettingsAsync(
        decimal fee = 50, decimal? freeFrom = null, decimal? maxOrderTotal = null, int maxOpenOrders = 3, bool toGiza = true)
    {
        var version = (await Owner.GetAsync("/settings")).Ok().Json.GetProperty("shipping").GetProperty("version").GetInt32();
        (await Owner.PutAsync("/settings/shipping", new ShippingBody(
            freeFrom, Version: version, MaxOrderTotal: maxOrderTotal, MaxOpenOrders: maxOpenOrders)
        {
            Governorates = [.. _governorates.Select((id, place) => place == 1
                ? new GovernorateBody(id, fee + 20, 2, 4, toGiza)
                : new GovernorateBody(id, fee, 1, 3, place == 0))],
        })).Ok();
    }

    public Task SetPriceAsync(int product, decimal price) => Api.SaveAsync(db =>
        db.Database.ExecuteSqlAsync($"UPDATE Products SET Price = {price} WHERE Id = {product}", Token));

    /// <summary>A new customer with an account and nothing else. Each phone waits a minute for its next code, others do not.</summary>
    public async Task<Shopper> SignedInAsync(
        string phone = CustomerSignIn.Mobile, string ip = "10.1.0.1", string name = CustomerSignIn.Name)
    {
        var shopper = new Shopper(Api, ip);
        var proven = await shopper.ProveAsync(Messages, phone);
        (await shopper.RegisterAsync(proven.Text("registrationToken"), fullName: name)).Ok();
        return shopper;
    }

    /// <summary>A new customer with an address in Cairo and these variants in her bag.</summary>
    public async Task<Buyer> BuyerAsync(string phone, params (int Variant, int Quantity)[] bag)
    {
        var shopper = await SignedInAsync(phone);
        foreach (var (variant, quantity) in bag)
        {
            (await shopper.AddAsync(variant, quantity)).Ok();
        }

        return new Buyer(shopper, await AddressAsync(shopper));
    }

    public async Task<int> AddressAsync(Shopper shopper, int? governorateId = null)
    {
        var all = (await shopper.SendAsync(HttpMethod.Post, "/me/addresses", TypedAddress(governorateId))).Ok().Json;
        return all.EnumerateArray().Max(CatalogSetup.Id);
    }

    public object TypedAddress(int? governorateId = null) => new
    {
        governorateId = governorateId ?? Cairo,
        city = "Downtown",
        area = "Garden City",
        street = Street,
        building = "12",
        floor = "4",
        apartment = "9",
        landmark = "By the mosque",
        extraPhone = "01198765432",
    };

    public async Task<int> StockAsync(int variant) =>
        await Api.WithDbAsync(db => db.ProductVariants.Where(found => found.Id == variant).Select(found => found.StockQuantity).SingleAsync(Token));

    /// <summary>What an admin does to an order, without its stock: that is up to the use case.</summary>
    public Task MoveAsync(string number, OrderStatus to, CancelReason? reason = null, string? note = null) => Api.SaveAsync(async db =>
    {
        var admin = await db.AdminUsers.Select(found => found.Id).FirstAsync(Token);
        var order = await db.Orders.SingleAsync(found => found.Number == number, Token);
        Assert.True(order.ChangeStatus(to, OrderActor.Admin(admin), Api.Clock.UtcNow, reason, note).IsSuccess);
        return await db.SaveChangesAsync(Token);
    });

    /// <summary>What is left of a closed order and its customer once she deleted her account.</summary>
    public Task EraseAsync(string number) => Api.SaveAsync(async db =>
    {
        var order = await db.Orders.Include(found => found.History).SingleAsync(found => found.Number == number, Token);
        Assert.True(order.Erase(Api.Clock.UtcNow).IsSuccess);
        (await db.Customers.SingleAsync(found => found.Id == order.CustomerId, Token)).Delete(Api.Clock.UtcNow);
        return await db.SaveChangesAsync(Token);
    });

    /// <summary>Every order with its lines and history, the oldest first.</summary>
    public Task<List<Order>> OrdersAsync() => Api.WithDbAsync(db => db.Orders.AsNoTracking()
        .Include(order => order.Items).Include(order => order.History).OrderBy(order => order.Id).ToListAsync(Token));

    /// <summary>Every WhatsApp message about an order, the oldest first (016).</summary>
    public Task<List<OrderNotification>> NotificationsAsync() =>
        Api.WithDbAsync(db => db.OrderNotifications.AsNoTracking().OrderBy(message => message.Id).ToListAsync(Token));

    /// <summary>Everything an order changes, to compare before and after a refusal.</summary>
    public async Task<string> StateAsync(Shopper shopper)
    {
        var stock = await Api.WithDbAsync(db => db.ProductVariants.OrderBy(variant => variant.Id)
            .Select(variant => variant.StockQuantity).ToListAsync(Token));
        var (orders, movements) = await Api.WithDbAsync(async db =>
            (await db.Orders.CountAsync(Token), await db.StockMovements.CountAsync(Token)));
        return $"stock {string.Join(',', stock)}; movements {movements}; orders {orders}; bag {string.Join(',', await shopper.CartAsync())}";
    }

    /// <summary>The stock of every variant is what its movements add up to, so nothing was sold twice or lost.</summary>
    public async Task AssertStockEqualsMovementsAsync() => Assert.Empty(await Api.WithDbAsync(db => db.ProductVariants
        .Where(variant => variant.StockQuantity
            != (db.StockMovements.Where(movement => movement.VariantId == variant.Id).Sum(movement => (int?)movement.Change) ?? 0))
        .Select(variant => variant.Id).ToListAsync(Token)));
}

/// <summary>A signed-in customer, and the address that her orders go to.</summary>
internal sealed record Buyer(Shopper Shopper, int AddressId)
{
    /// <summary>GET /checkout.</summary>
    public static Task<Answer> QuoteAsync(Shopper shopper, int? governorateId = null, string lang = "en") =>
        shopper.SendAsync(HttpMethod.Get, $"/checkout?lang={lang}" + (governorateId is { } id ? $"&governorateId={id}" : ""));

    /// <summary>What the checkout page sends back of the quote it showed. It names the coupon only when that was applied.</summary>
    public static object Seen(Answer quote)
    {
        var shown = quote.Ok().Json;
        return new
        {
            lines = shown.GetProperty("lines").EnumerateArray().Select(line => new
            {
                variantId = line.GetProperty("variantId").GetInt32(),
                quantity = line.GetProperty("quantity").GetInt32(),
                unitPrice = line.GetProperty("unitPrice").GetDecimal(),
            }).ToArray(),
            discount = shown.GetProperty("discount").GetDecimal(),
            couponCode = shown.GetProperty("coupon") is { ValueKind: JsonValueKind.Object } coupon
                && coupon.GetProperty("status").GetString() is "APPLIED" ? coupon.GetProperty("code").GetString() : null,
            shippingFee = shown.GetProperty("shipping") is { ValueKind: JsonValueKind.Object } shipping
                ? shipping.GetProperty("fee").GetDecimal()
                : 0,
            total = shown.GetProperty("total") is { ValueKind: JsonValueKind.Number } total ? total.GetDecimal() : 0,
        };
    }

    public async Task<object> SeenAsync(int governorateId) => Seen(await QuoteAsync(Shopper, governorateId));

    /// <summary>POST /checkout/place-order to her saved address, unless the body says otherwise.</summary>
    public Task<Answer> PlaceAsync(object seen, Guid? key = null, object? recipient = null, string? note = null, string lang = "en") =>
        SendAsync(new { addressId = AddressId, recipient, note, seen, idempotencyKey = key ?? Guid.NewGuid() }, lang);

    /// <summary>
    /// Confirms as the page does: once more with the same key when another order drew the same number at that moment.
    /// Of orders that arrive together, about one pair in 10,000 does.
    /// </summary>
    public async Task<Answer> ConfirmAsync(object seen, Guid? key = null)
    {
        var sent = key ?? Guid.NewGuid();
        var answer = await PlaceAsync(seen, sent);
        return answer.Code == "CONCURRENCY_CONFLICT" ? await PlaceAsync(seen, sent) : answer;
    }

    public Task<Answer> SendAsync(object body, string lang = "en") =>
        Shopper.SendAsync(HttpMethod.Post, $"/checkout/place-order?lang={lang}", body);

    /// <summary>Reads the quote and confirms it, as she does when nothing changes on the way. Gives the order's number back.</summary>
    public async Task<string> OrderAsync(OrderSetup shop) =>
        (await PlaceAsync(await SeenAsync(shop.Cairo))).Created().Text("orderNumber")!;
}
