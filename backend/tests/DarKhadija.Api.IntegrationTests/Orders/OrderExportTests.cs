using System.Globalization;
using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Orders;

public sealed class OrderExportTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;

    public async ValueTask InitializeAsync() => _shop = await OrderSetup.StartAsync(backing);

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task Searches_and_exports_the_same_orders_without_recording_the_search_text()
    {
        const string phone = "01012345678";
        var (wanted, _) = await PlaceAsync(phone);
        var (other, _) = await PlaceAsync("01123456789");
        var day = CairoTime.DateAt(_shop.Api.Clock.UtcNow).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var filter = new { status = "Pending", governorateId = _shop.Cairo, from = day, to = day, q = phone };
        var file = (await _shop.Owner.PostAsync("/orders/export", filter)).Ok();

        Assert.Contains(wanted, file.Body, StringComparison.Ordinal);
        Assert.DoesNotContain(other, file.Body, StringComparison.Ordinal);
        Assert.Contains("0101 234 5678", file.Body, StringComparison.Ordinal);
        Assert.Equal("no-store", file.CacheControl);
        var entry = Assert.Single(await _shop.Api.AuditAsync(), row => row.Action == "OrdersExported");
        Assert.NotNull(entry.AdminUserId);
        Assert.NotNull(entry.ChangesJson);
        Assert.DoesNotContain(phone, entry.ChangesJson, StringComparison.Ordinal);
        Assert.DoesNotContain("\"q\"", entry.ChangesJson, StringComparison.Ordinal);
        Assert.Contains("\"count\":{\"new\":1}", entry.ChangesJson, StringComparison.Ordinal);

        var search = (await _shop.Owner.PostAsync("/orders/search", filter)).Ok();
        Assert.Equal(1, search.Json.GetProperty("total").GetInt32());
        Assert.Contains(wanted, search.Json.GetProperty("items")[0].GetRawText(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Rejects_a_file_with_more_than_ten_thousand_orders()
    {
        var (_, id) = await PlaceAsync();
        await _shop.Api.SaveAsync(db => db.Database.ExecuteSqlAsync($"""
            INSERT INTO Orders
                (Number, CustomerId, Status, PaymentMethod, Subtotal, ShippingFee, Total, AmountToCollect,
                 HasOtherRecipient, GovernorateId, Locale, IdempotencyKey, PlacedAt, ErasedAt,
                 GovernorateNameAr, GovernorateNameEn, CreatedAt, UpdatedAt)
            SELECT 'DK-260101-' + RIGHT('0000' + CONVERT(varchar(4), numbers.value), 4),
                o.CustomerId, o.Status, o.PaymentMethod, o.Subtotal, o.ShippingFee, o.Total, o.AmountToCollect,
                0, o.GovernorateId, o.Locale, NEWID(), o.PlacedAt, o.PlacedAt,
                o.GovernorateNameAr, o.GovernorateNameEn, o.CreatedAt, o.UpdatedAt
            FROM Orders o CROSS JOIN GENERATE_SERIES(0, 9999) numbers WHERE o.Id = {id}
            """, TestContext.Current.CancellationToken));

        (await _shop.Owner.PostAsync("/orders/export", new { }))
            .Refused(HttpStatusCode.Conflict, "EXPORT_TOO_LARGE");
        Assert.DoesNotContain(await _shop.Api.AuditAsync(), row => row.Action == "OrdersExported");
    }

    [Fact]
    public async Task Prints_the_order_with_a_png_QR_code()
    {
        var (number, id) = await PlaceAsync();
        var print = (await _shop.Owner.GetAsync($"/orders/{id}/print")).Ok();
        Assert.Equal(number, print.Json.GetProperty("order").GetProperty("number").GetString());
        const string prefix = "data:image/png;base64,";
        var image = print.Text("qrCode")!;
        Assert.StartsWith(prefix, image, StringComparison.Ordinal);
        Assert.Equal(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }, Convert.FromBase64String(image[prefix.Length..])[..8]);
        Assert.Equal("no-store", print.CacheControl);
    }

    [Fact]
    public async Task Refuses_requests_without_an_admin_session()
    {
        var guest = _shop.Api.NewBrowser();
        Assert.Equal(HttpStatusCode.Unauthorized, (await guest.PostAsync("/orders/export", new { })).Status);
        Assert.Equal(HttpStatusCode.Unauthorized, (await guest.GetAsync("/orders/1/print")).Status);
    }

    [Fact]
    public async Task Refuses_a_signed_in_principal_without_orders_read()
    {
        await using var api = await AdminApi.StartAsync(backing, services: services =>
            OnlyPermissions.Use(services, Permissions.OverviewRead));
        var caller = api.NewBrowser();
        Assert.Equal(HttpStatusCode.Forbidden, (await caller.PostAsync("/orders/export", new { })).Status);
        Assert.Equal(HttpStatusCode.Forbidden, (await caller.GetAsync("/orders/1/print")).Status);
    }

    private async Task<(string Number, int Id)> PlaceAsync(string phone = "01012345678")
    {
        var (_, variant) = await _shop.Catalog.StockedAsync(4, $"Dress {Guid.NewGuid():N}");
        var shopper = await _shop.BuyerAsync(phone, (variant, 1));
        var number = await shopper.OrderAsync(_shop);
        return (number, (await _shop.OrdersAsync()).Single(order => order.Number == number).Id);
    }
}
