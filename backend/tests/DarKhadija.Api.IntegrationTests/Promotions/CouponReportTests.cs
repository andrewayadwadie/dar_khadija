using System.Globalization;
using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Promotions;

/// <summary>T043 (012, US4, FR-006, SC-005): the report says what the orders say.</summary>
public sealed class CouponReportTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;

    /// <summary>40 pieces at 600.</summary>
    private int _dress;

    /// <summary>40 pieces at 600.</summary>
    private int _scarf;

    private int _phones;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private CouponTerms Terms => _shop.Api.Terms();

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing);
        (var dress, _dress) = await _shop.Catalog.StockedAsync(40);
        (var scarf, _scarf) = await _shop.Catalog.StockedAsync(40, "Silk scarf");
        await _shop.SetPriceAsync(dress, 600);
        await _shop.SetPriceAsync(scarf, 600);
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task The_figures_are_what_the_orders_kept()
    {
        var eid = await _shop.Api.SaveCouponAsync(Terms, "EID20");
        var ship = await _shop.Api.SaveCouponAsync(Terms with { Type = CouponType.FreeShipping, Value = null }, "SHIP");
        var unused = await _shop.Api.SaveCouponAsync(Terms, "UNUSED");
        var mona = await BuyerAsync("EID20");
        await mona.OrderAsync(_shop);
        await FillAsync(mona, "EID20");
        await mona.OrderAsync(_shop);
        await ReturnAsync(await OrderAsync("EID20"), _dress);
        await ReturnAsync(await OrderAsync("EID20"), _dress, _scarf);
        await CancelAsync(await OrderAsync("EID20"));
        await OrderAsync("SHIP");
        await ReturnAsync(await OrderAsync("SHIP"), _dress, _scarf);
        await CancelAsync(await OrderAsync("SHIP"));

        var report = await ReportAsync(eid);
        Assert.Equal((4, 3, 1, 1), Counts(report));
        Assert.Equal((600m, 0m, 2400m, 800m), Amounts(report)); // 240, 240 and 120 off; 960, 960 and 480 kept.
        var shipped = await ReportAsync(ship);
        Assert.Equal((2, 2, 1, 1), Counts(shipped));
        Assert.Equal((50m, 50m, 1200m, 1200m), Amounts(shipped));
        var nothing = await ReportAsync(unused);
        Assert.Equal((0, 0, 0, 0), Counts(nothing));
        Assert.Equal((0m, 0m, 0m, null), Amounts(nothing));

        // SC-005: added up from the orders themselves, and the list says the same.
        var orders = await _shop.OrdersAsync();
        var rows = (await _shop.Owner.GetAsync("/coupons")).Ok().Json.GetProperty("items").EnumerateArray().ToDictionary(CatalogSetup.Id);
        foreach (var (id, shown) in new[] { (eid, report), (ship, shipped), (unused, nothing) })
        {
            var used = orders.Where(order => order.CouponId == id && order.Status != OrderStatus.Cancelled).ToList();
            var kept = used.SelectMany(order => order.Items).Where(item => item.ReturnedAt is null).ToList();
            var discount = kept.Sum(item => item.Discount)
                + used.Where(order => order.Status != OrderStatus.Returned).Sum(order => order.ShippingDiscount);
            Assert.Equal(discount, Number(shown.Json, "discountTotal"));
            Assert.Equal(kept.Sum(item => item.LineTotal - item.Discount), Number(shown.Json, "revenue"));
            Assert.Equal(
                (used.Count, Number(shown.Json, "discountTotal"), Number(shown.Json, "revenue")),
                (rows[id].GetProperty("uses").GetInt32(), Number(rows[id], "discountTotal"), Number(rows[id], "revenue")));
        }

        (await _shop.Owner.GetAsync("/coupons/999/report")).Refused(HttpStatusCode.NotFound, "COUPON_NOT_FOUND");
    }

    [Fact]
    public async Task A_day_begins_at_midnight_in_Cairo()
    {
        var id = await _shop.Api.SaveCouponAsync(Terms, "EID20");
        await AtAsync("2026-12-15T21:59:59Z"); // A second before midnight in winter.
        await OrderAsync("EID20");
        await AtAsync("2026-12-15T22:00:00Z");
        await OrderAsync("EID20");
        await OrderAsync("EID20");
        await CancelAsync(await OrderAsync("EID20"));
        (await _shop.Owner.RefreshAsync()).Ok();

        Assert.Equal([("2026-12-14", 0), ("2026-12-15", 1), ("2026-12-16", 2)], Days(await ReportAsync(id, "?from=2026-12-14&to=2026-12-16")));
        Assert.Equal([("2026-12-16", 2)], Days(await ReportAsync(id, "?from=2026-12-16&to=2026-12-16")));

        // Without a period: the last 30 days, and for a coupon that is over its own last ones.
        var recent = Days(await ReportAsync(id));
        Assert.Equal((30, ("2026-11-17", 0), ("2026-12-16", 2)), (recent.Count, recent[0], recent[^1]));
        var over = await _shop.Api.SaveCouponAsync(
            Terms with { StartsAt = Utc("2026-10-01T00:00:00Z"), EndsAt = Utc("2026-11-30T22:00:00Z") }, "OVER");
        Assert.Equal("2026-11-30", Days(await ReportAsync(over))[^1].Date);

        Assert.Equal(92, Days(await ReportAsync(id, "?from=2026-09-16&to=2026-12-16")).Count);
        foreach (var wrong in new[] { "?from=2026-09-15&to=2026-12-16", "?from=2026-12-17&to=2026-12-16", "?from=2026-12-16", "?to=2026-12-16", "?from=x&to=y" })
        {
            (await _shop.Owner.GetAsync($"/coupons/{id}/report{wrong}")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        }
    }

    [Fact]
    public async Task The_uses_and_their_file_name_the_customer_but_never_her_phone()
    {
        var id = await _shop.Api.SaveCouponAsync(Terms, "EID20");
        await _shop.Api.SaveCouponAsync(Terms, "OTHER");
        var first = await OrderAsync("EID20", "Mona, Registers");
        await OrderAsync("OTHER");
        await ReturnAsync(first, _dress, _scarf);
        await _shop.EraseAsync(first);
        var second = await OrderAsync("EID20", "Sara Hassan");
        await CancelAsync(second);

        var uses = (await _shop.Owner.GetAsync($"/coupons/{id}/uses")).Ok();

        Assert.Equal(2, uses.Json.GetProperty("total").GetInt32());
        var rows = uses.Json.GetProperty("items").EnumerateArray().ToList();
        Assert.Equal(
            [(second, "Sara Hassan", "Cancelled", 240m), (first, null, "Returned", 240m)],
            rows.Select(row => (Text(row, "orderNumber"), Text(row, "customerName"), Text(row, "orderStatus"), Number(row, "discount"))));
        Assert.All(rows, row => Assert.Equal(("EID20", 0m), (Text(row, "code"), Number(row, "shippingDiscount"))));
        Assert.Contains(rows[0].GetProperty("orderId").GetInt32(), (await _shop.OrdersAsync()).Select(order => order.Id));
        Assert.Equal(first, Text((await _shop.Owner.GetAsync($"/coupons/{id}/uses?page=2&pageSize=1")).Ok().Json.GetProperty("items")[0], "orderNumber"));
        Assert.DoesNotContain("+20", uses.Body, StringComparison.Ordinal);
        Assert.Equal("no-store", uses.CacheControl);

        var file = (await _shop.Owner.PostAsync($"/coupons/{id}/uses/export")).Ok();
        var lines = file.Body.TrimEnd().Split("\r\n").Select(line => line.Split(',')).ToList();
        Assert.Equal(["رقم الطلب", "الحالة", "تاريخ الطلب", "العميلة", "الكود", "الخصم (EGP)", "الشحن المجاني (EGP)"], lines[0].Select(Bare));
        Assert.Equal([second, "Cancelled", "2026-12-15", "Sara Hassan", "EID20", "240.00", "0.00"], lines[1].Select(Bare));
        Assert.Equal([first, "Returned", "2026-12-15", "عميلة محذوفة", "EID20", "240.00", "0.00"], lines[2].Select(Bare));
        Assert.Equal(3, lines.Count);
        Assert.DoesNotContain("010", file.Body, StringComparison.Ordinal);
        Assert.Equal("no-store", file.CacheControl);

        var entry = Assert.Single(await _shop.Api.AuditAsync("CouponUsesExported"));
        Assert.Equal((nameof(Coupon), $"{id}"), (entry.EntityType, entry.EntityId));
        Assert.NotNull(entry.AdminUserId);
        Assert.Equal("""{"count":{"new":2},"code":{"new":"EID20"}}""", entry.ChangesJson);

        (await _shop.Owner.GetAsync("/coupons/999/uses")).Refused(HttpStatusCode.NotFound, "COUPON_NOT_FOUND");
        (await _shop.Owner.PostAsync("/coupons/999/uses/export")).Refused(HttpStatusCode.NotFound, "COUPON_NOT_FOUND");
    }

    [Fact]
    public async Task A_file_has_at_most_ten_thousand_uses()
    {
        var id = await _shop.Api.SaveCouponAsync(Terms, "EID20");
        await OrderAsync("EID20");
        await _shop.Api.SaveAsync(db => db.Database.ExecuteSqlAsync($"""
            INSERT INTO Orders
                (Number, CustomerId, Status, PaymentMethod, Subtotal, ShippingFee, Total, AmountToCollect,
                 CouponId, CouponCode, CouponType, CouponValue, Discount, ShippingDiscount,
                 HasOtherRecipient, GovernorateId, Locale, IdempotencyKey, PlacedAt, ErasedAt,
                 GovernorateNameAr, GovernorateNameEn, CreatedAt, UpdatedAt)
            SELECT 'DK-260101-' + RIGHT('0000' + CONVERT(varchar(4), numbers.value), 4),
                o.CustomerId, o.Status, o.PaymentMethod, o.Subtotal, o.ShippingFee, o.Total, o.AmountToCollect,
                o.CouponId, o.CouponCode, o.CouponType, o.CouponValue, o.Discount, o.ShippingDiscount,
                0, o.GovernorateId, o.Locale, NEWID(), o.PlacedAt, o.PlacedAt,
                o.GovernorateNameAr, o.GovernorateNameEn, o.CreatedAt, o.UpdatedAt
            FROM Orders o CROSS JOIN GENERATE_SERIES(0, 9999) numbers
            """, Token));

        (await _shop.Owner.PostAsync($"/coupons/{id}/uses/export")).Refused(HttpStatusCode.Conflict, "EXPORT_TOO_LARGE");
        Assert.Empty(await _shop.Api.AuditAsync("CouponUsesExported"));
    }

    private static (int Uses, int Customers, int Cancelled, int Returned) Counts(Answer report) => (
        report.Json.GetProperty("uses").GetInt32(), report.Json.GetProperty("customers").GetInt32(),
        report.Json.GetProperty("cancelledOrders").GetInt32(), report.Json.GetProperty("returnedOrders").GetInt32());

    private static (decimal Discount, decimal Shipping, decimal Revenue, decimal? Average) Amounts(Answer report) => (
        Number(report.Json, "discountTotal"), Number(report.Json, "shippingDiscountTotal"), Number(report.Json, "revenue"),
        report.Json.GetProperty("averageOrder") is { ValueKind: JsonValueKind.Number } average ? average.GetDecimal() : null);

    private static List<(string? Date, int Uses)> Days(Answer report) => [.. report.Json.GetProperty("usesPerDay").EnumerateArray()
        .Select(day => (Text(day, "date"), day.GetProperty("uses").GetInt32()))];

    private static decimal Number(JsonElement item, string name) => item.GetProperty(name).GetDecimal();

    private static string? Text(JsonElement item, string name) => item.GetProperty(name).GetString();

    /// <summary>The first cell of a file begins with a mark that Excel needs.</summary>
    private static string Bare(string cell) => cell.Trim('\uFEFF', '"');

    private static DateTime Utc(string time) => DateTime.Parse(time, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal);

    private async Task<Answer> ReportAsync(int id, string query = "") => (await _shop.Owner.GetAsync($"/coupons/{id}/report{query}")).Ok();

    private async Task AtAsync(string time)
    {
        _shop.Api.Clock.UtcNow = Utc(time);
        (await _shop.Owner.RefreshAsync()).Ok(); // Her access token lasts minutes only.
    }

    /// <summary>A new customer with both products in her bag, 1200 in all, and this code on it.</summary>
    private async Task<Buyer> BuyerAsync(string code, string name = CustomerSignIn.Name)
    {
        var shopper = await _shop.SignedInAsync($"010{++_phones:00000000}", name: name);
        var buyer = new Buyer(shopper, await _shop.AddressAsync(shopper));
        await FillAsync(buyer, code);
        return buyer;
    }

    private async Task FillAsync(Buyer buyer, string code)
    {
        (await buyer.Shopper.AddAsync(_dress)).Ok();
        (await buyer.Shopper.AddAsync(_scarf)).Ok();
        (await buyer.Shopper.ApplyCouponAsync(code)).Ok();
    }

    private async Task<string> OrderAsync(string code, string name = CustomerSignIn.Name) =>
        await (await BuyerAsync(code, name)).OrderAsync(_shop);

    private async Task CancelAsync(string number) =>
        (await (await OrderDesk.OpenAsync(_shop, number)).MoveAsync(OrderStatus.Cancelled, CancelReason.CustomerAsked)).Ok();

    /// <summary>Sends the order and takes these pieces back.</summary>
    private async Task ReturnAsync(string number, params int[] variants)
    {
        var desk = await OrderDesk.OpenAsync(_shop, number);
        await desk.ReachAsync(OrderStatus.Shipped);
        List<(int, bool)> lines = [];
        foreach (var variant in variants)
        {
            lines.Add((await desk.ItemAsync(_shop, variant), true));
        }

        (await desk.ReturnAsync([.. lines])).Ok();
    }
}
