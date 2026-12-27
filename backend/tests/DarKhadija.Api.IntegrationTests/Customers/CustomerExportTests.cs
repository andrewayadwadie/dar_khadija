using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>T031 (015, US2, FR-005): the file of customers for the Owner.</summary>
public sealed class CustomerExportTests(Backing backing) : IAsyncLifetime
{
    private const string Heading =
        "الاسم,الهاتف,البريد الإلكتروني,عدد الطلبات,إجمالي المشتريات (EGP),آخر طلب,تاريخ التسجيل,محظورة";

    private readonly LogCapture _logs = new();
    private AdminApi _api = null!;
    private Browser _owner = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing, services: services => services.AddSingleton<ILogEventSink>(_logs));
        _owner = await _api.SignInAsOwnerAsync();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task These_columns_and_no_other_the_newest_first()
    {
        var mona = await _api.CustomerAsync("01012345678", "منى أحمد", SalesShop.Cairo("2026-11-02 00:30"));
        await _api.SaveAsync(db => db.BlockAsync(_api.Clock.UtcNow));
        await _api.CustomerAsync("01112345678", "Sara Hassan", SalesShop.Cairo("2026-12-01 10:00"));
        var (_, dress) = await (await CatalogSetup.StartAsync(_owner)).StockedAsync(10);
        var cairo = (await _owner.DeliverToAsync(0))[0];
        await _api.SellAsync(new Sale(mona, cairo, SalesShop.Cairo("2026-12-03 23:30"), OrderStatus.Delivered, (dress, 2, 450)));
        await _api.SaveAsync(db => db.Customers.Where(customer => customer.Id == mona).ExecuteUpdateAsync(
            set => set.SetProperty(customer => customer.Email, EmailAddress.Create("mona@example.com").Value), Token));

        var file = (await _owner.PostAsync("/customers/export", new { })).Ok();

        Assert.Equal(
            [Heading, "Sara Hassan,0111 234 5678,,0,0.00,,2026-12-01,لا", "منى أحمد,0101 234 5678,mona@example.com,1,900.00,2026-12-03,2026-11-02,نعم"],
            Lines(file));
        Assert.Equal("no-store", file.CacheControl);
    }

    [Fact]
    public async Task Only_who_the_list_shows_and_no_word_of_what_was_searched()
    {
        await _api.CustomerAsync("01012345678", "Mona Ahmed", SalesShop.Cairo("2026-11-02 12:00"));
        await _api.CustomerAsync("01112345678", "Mona Fouad", SalesShop.Cairo("2026-12-02 12:00"));
        await _api.CustomerAsync("01212345678", "Sara Hassan", SalesShop.Cairo("2026-11-02 12:00"));
        var filter = new { q = "MONA", registeredTo = "2026-11-30", hasOrders = false };

        var file = (await _owner.PostAsync("/customers/export", filter)).Ok();

        Assert.StartsWith("Mona Ahmed,", Assert.Single(Lines(file).Skip(1)), StringComparison.Ordinal);
        Assert.Equal(1, (await _owner.PostAsync("/customers/list", filter)).Ok().Json.GetProperty("total").GetInt32());
        var entry = Assert.Single(await _api.AuditAsync(), row => row.Action == "CustomersExported");
        Assert.Equal(("Customer", null, """{"count":{"new":1}}"""), (entry.EntityType, entry.EntityId, entry.ChangesJson));
        Assert.NotNull(entry.AdminUserId);
        Assert.DoesNotContain(_logs.Everything(), line => line.Contains("MONA", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task A_name_never_becomes_a_formula_or_a_cell_of_its_own()
    {
        await _api.CustomerAsync("01012345678", "=HYPERLINK(\"http://x\",\"y\")", SalesShop.Cairo("2026-12-01 12:00"));
        await _api.CustomerAsync("01112345678", "Mona; Sara", SalesShop.Cairo("2026-12-02 12:00"));

        var lines = Lines((await _owner.PostAsync("/customers/export", new { })).Ok());

        Assert.StartsWith("Mona  Sara,", lines[1], StringComparison.Ordinal);
        Assert.StartsWith("\"'=HYPERLINK(\"\"http://x\"\",\"\"y\"\")\",", lines[2], StringComparison.Ordinal);
    }

    [Fact]
    public async Task More_than_ten_thousand_are_refused()
    {
        await _api.CustomerAsync("01012345678", "Mona Ahmed", SalesShop.Cairo("2026-12-01 12:00"));
        await _api.SaveAsync(db => db.Database.ExecuteSqlAsync($"""
            INSERT INTO Customers
                (FullName, SearchName, PhoneE164, PhoneVerifiedAt, DateOfBirth, Gender, PreferredLocale, IsBlocked, LastLoginAt, CreatedAt, UpdatedAt)
            SELECT 'Row', 'row', '+2011' + RIGHT('0000000' + CONVERT(varchar(8), numbers.value), 8), c.PhoneVerifiedAt, c.DateOfBirth, c.Gender,
                c.PreferredLocale, 0, c.LastLoginAt, c.CreatedAt, c.UpdatedAt
            FROM Customers c CROSS JOIN GENERATE_SERIES(1, 10000) numbers
            """, Token));

        (await _owner.PostAsync("/customers/export", new { })).Refused(HttpStatusCode.Conflict, "EXPORT_TOO_LARGE");
        Assert.DoesNotContain(await _api.AuditAsync(), row => row.Action == "CustomersExported");

        // Exactly ten thousand are still a file.
        Assert.Equal(10_001, Lines((await _owner.PostAsync("/customers/export", new { q = "row" })).Ok()).Length);
    }

    [Fact]
    public async Task Nobody_but_the_owner_gets_it()
    {
        foreach (var role in new[] { AdminRole.Manager, AdminRole.OrdersStaff })
        {
            await _api.AddAdminAsync($"{role}@example.com", role);
            (await (await _api.SignInAsync($"{role}@example.com")).PostAsync("/customers/export", new { }))
                .Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
        }

        (await _owner.PostAsync("/customers/export", new { ageFrom = -1 })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.DoesNotContain(await _api.AuditAsync(), row => row.Action == "CustomersExported");
    }

    private static string[] Lines(Answer file) => file.Body.TrimStart('\uFEFF').TrimEnd().Split("\r\n");
}
