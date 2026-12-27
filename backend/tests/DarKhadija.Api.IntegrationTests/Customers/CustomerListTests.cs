using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>T028 (015, US2, FR-002): how the Owner and Managers find customers. "Today" is 15 December 2026.</summary>
public sealed class CustomerListTests(Backing backing) : IAsyncLifetime
{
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
    public async Task By_a_whole_phone_a_whole_email_or_the_words_of_the_name()
    {
        await AddAsync("منى أحمد الشافعي", "01012345678", email: "mona.shafei@example.com");
        await AddAsync("مُنى فؤاد", "01112345678");
        await AddAsync("Sara Hassan", "01212345678", email: "sara@example.com");

        foreach (var typed in new[] { "01012345678", "0101 234 5678", "+201012345678", "٠١٠١٢٣٤٥٦٧٨", " mona.shafei@example.com ", "احمد مني" })
        {
            Assert.Equal(["منى أحمد الشافعي"], await NamesAsync(new { q = typed }));
        }

        Assert.Equal(["Sara Hassan"], await NamesAsync(new { q = "SARA@example.com" }));
        Assert.Equal(["مُنى فؤاد", "منى أحمد الشافعي"], await NamesAsync(new { q = "منى" }));

        // Only as a whole, and nobody is found by nothing.
        Assert.Empty(await NamesAsync(new { q = "0101234" }));
        Assert.Empty(await NamesAsync(new { q = "mona.shafei" }));
        Assert.Empty(await NamesAsync(new { q = "!" }));
        Assert.Equal(3, (await NamesAsync(new { q = "  " })).Count);
        Assert.DoesNotContain(_logs.Everything(), line =>
            line.Contains("1012345678", StringComparison.Ordinal) || line.Contains("shafei", StringComparison.OrdinalIgnoreCase)
            || line.Contains("احمد", StringComparison.Ordinal));
    }

    [Fact]
    public async Task By_age_from_one_birthday_to_the_day_before_another()
    {
        await AddAsync("Turns 25 today", "01000000001", birthday: "2001-12-15");
        await AddAsync("Turns 25 tomorrow", "01000000002", birthday: "2001-12-16");
        await AddAsync("Turned 30 yesterday", "01000000003", birthday: "1996-12-14");
        await AddAsync("Turns 31 today", "01000000004", birthday: "1995-12-15");
        await AddAsync("Turns 31 tomorrow", "01000000005", birthday: "1995-12-16");

        Assert.Equal(
            ["Turned 30 yesterday", "Turns 25 today", "Turns 31 tomorrow"], await NamesAsync(new { ageFrom = 25, ageTo = 30, sort = "Name" }));
        Assert.Equal(["Turns 25 tomorrow"], await NamesAsync(new { ageTo = 24 }));
        Assert.Equal(["Turns 31 today"], await NamesAsync(new { ageFrom = 31 }));
        Assert.Equal(["Turns 25 today"], await NamesAsync(new { ageFrom = 25, ageTo = 25 }));
        Assert.Empty(await NamesAsync(new { ageFrom = 30, ageTo = 25 }));
    }

    [Fact]
    public async Task By_gender_block_day_of_registration_and_all_of_them_together()
    {
        await AddAsync("Blocked", "01000000001", registeredAt: SalesShop.Cairo("2026-12-10 12:00"));
        await _api.SaveAsync(db => db.BlockAsync(_api.Clock.UtcNow));
        await AddAsync("Hani", "01000000002", gender: Gender.Male, registeredAt: SalesShop.Cairo("2026-12-10 12:00"));
        await AddAsync("Last moment of the 9th", "01000000003", registeredAt: SalesShop.Cairo("2026-12-09 23:59"));
        await AddAsync("First moment of the 10th", "01000000004", registeredAt: SalesShop.Cairo("2026-12-10 00:00"));
        await AddAsync("Last moment of the 11th", "01000000005", registeredAt: SalesShop.Cairo("2026-12-11 23:59"));
        await AddAsync("First moment of the 12th", "01000000006", registeredAt: SalesShop.Cairo("2026-12-12 00:00"));

        Assert.Equal(["Hani"], await NamesAsync(new { gender = "Male" }));
        Assert.Equal(["Blocked"], await NamesAsync(new { isBlocked = true }));
        Assert.Equal(5, (await NamesAsync(new { isBlocked = false })).Count);
        Assert.Equal(
            ["Last moment of the 11th", "Hani", "Blocked", "First moment of the 10th"],
            await NamesAsync(new { registeredFrom = "2026-12-10", registeredTo = "2026-12-11" }));
        Assert.Equal(
            ["Last moment of the 11th", "First moment of the 10th"],
            await NamesAsync(new
            {
                q = "moment", gender = "Female", isBlocked = false, hasOrders = false, ageFrom = 20, ageTo = 40, registeredFrom = "2026-12-10",
                registeredTo = "2026-12-11",
            }));
    }

    [Fact]
    public async Task Pages_do_not_repeat_anybody_and_nobody_who_deleted_her_account_is_there()
    {
        for (var index = 0; index < 7; index++)
        {
            await AddAsync("Same Name", $"0100000000{index}");
        }

        await _api.SaveAsync(async db =>
        {
            (await db.Customers.OrderBy(customer => customer.Id).FirstAsync(Token)).Delete(_api.Clock.UtcNow);
            return await db.SaveChangesAsync(Token);
        });

        foreach (var sort in Enum.GetNames<Application.Customers.Admin.CustomerSort>())
        {
            var first = (await ListAsync(new { sort, page = 1, pageSize = 4 })).Json;
            var second = (await ListAsync(new { sort, page = 2, pageSize = 4 })).Json;

            Assert.Equal((6, 4, 2), (
                first.GetProperty("total").GetInt32(), first.GetProperty("items").GetArrayLength(), second.GetProperty("items").GetArrayLength()));
            Assert.Equal(6, first.GetProperty("items").EnumerateArray().Concat(second.GetProperty("items").EnumerateArray())
                .Select(CatalogSetup.Id).Distinct().Count());
        }
    }

    [Theory]
    [InlineData("""{ "ageFrom": -1 }""")]
    [InlineData("""{ "ageTo": 121 }""")]
    [InlineData("""{ "page": 0 }""")]
    [InlineData("""{ "pageSize": 101 }""")]
    [InlineData("""{ "registeredFrom": "1999-12-31" }""")]
    [InlineData("""{ "registeredTo": "9999-12-31" }""")]
    public async Task What_makes_no_sense_is_refused(string filter) =>
        (await _owner.PostAsync("/customers/list", JsonSerializer.Deserialize<JsonElement>(filter)))
            .Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

    [Fact]
    public async Task Order_staff_get_no_list()
    {
        await AddAsync("Mona Ahmed", "01012345678", email: "mona@example.com");
        await _api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
        await _api.AddAdminAsync("manager@example.com", AdminRole.Manager);
        var staff = await _api.SignInAsync("staff@example.com");

        (await staff.PostAsync("/customers/list", new { })).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
        (await (await _api.SignInAsync("manager@example.com")).PostAsync("/customers/list", new { })).Ok();

        // Nor do they learn whether an email is hers.
        Assert.Equal(0, (await staff.PostAsync("/customers/search", new { q = "mona@example.com" })).Ok().Json.GetArrayLength());
        Assert.Equal(1, (await staff.PostAsync("/customers/search", new { q = "mona" })).Ok().Json.GetArrayLength());
    }

    private async Task<Answer> ListAsync(object filter) => (await _owner.PostAsync("/customers/list", filter)).Ok();

    private async Task<List<string>> NamesAsync(object filter) =>
        [.. (await ListAsync(filter)).Json.GetProperty("items").EnumerateArray().Select(row => row.GetProperty("name").GetString()!)];

    /// <summary>Each is newer than the one before.</summary>
    private Task<int> AddAsync(
        string name, string phone, string birthday = "1995-05-01", Gender gender = Gender.Female, string? email = null,
        DateTime? registeredAt = null) => _api.SaveAsync(async db =>
    {
        var now = _api.Clock.UtcNow;
        var details = CustomerDetails.Create(name, DateOnly.Parse(birthday, null), gender, email, CairoTime.DateAt(now)).Value;
        var customer = Customer.Register(
            PhoneNumber.CreateEgyptianMobile(phone).Value, details, Language.Ar, new Agreement(IsNeeded: false, IsGiven: false), now).Value;
        db.Customers.Add(customer);
        await db.SaveChangesAsync(Token);
        if (registeredAt is { } at)
        {
            await db.Customers.Where(saved => saved.Id == customer.Id)
                .ExecuteUpdateAsync(set => set.SetProperty(saved => saved.CreatedAt, at), Token);
        }

        return customer.Id;
    });
}

/// <summary>T028: what the list says about the orders of a customer, against sums over the orders of the shop.</summary>
public sealed class CustomerFiguresTests(SalesShop shop) : IClassFixture<SalesShop>
{
    [Fact]
    public async Task Orders_what_she_spent_and_her_last_order()
    {
        var rows = await RowsAsync(new { pageSize = 100 });

        Assert.Equal(shop.Customers.Where(customer => customer.DeletedAt is null).Select(customer => customer.Id).Order(), rows.Select(CatalogSetup.Id).Order());
        Assert.All(rows, row =>
        {
            var hers = Of(CatalogSetup.Id(row));
            Assert.Equal((hers.Count, Spent(hers), LastAt(hers)), Figures(row));
        });
        Assert.True(Figures(rows.Single(row => CatalogSetup.Id(row) == shop.Mona)).Spent > 10_000);
        Assert.Equal("+201012345678", rows.Single(row => CatalogSetup.Id(row) == shop.Mona).GetProperty("phone").GetString());
    }

    [Theory]
    [InlineData("Newest")]
    [InlineData("Name")]
    [InlineData("MostOrders")]
    [InlineData("MostSpent")]
    [InlineData("LastOrder")]
    public async Task In_every_order_and_of_equals_the_newer_first(string sort)
    {
        var all = shop.Customers.Where(customer => customer.DeletedAt is null).OrderByDescending(customer => customer.Id).ToList();
        IEnumerable<Customer> expected = sort switch
        {
            "Name" => all.OrderBy(customer => customer.FullName, StringComparer.Ordinal),
            "MostOrders" => all.OrderByDescending(customer => Of(customer.Id).Count),
            "MostSpent" => all.OrderByDescending(customer => Spent(Of(customer.Id))),
            "LastOrder" => all.OrderByDescending(customer => LastAt(Of(customer.Id)) ?? DateTime.MinValue),
            _ => all.OrderByDescending(customer => customer.CreatedAt),
        };

        Assert.Equal(expected.Select(customer => customer.Id), (await RowsAsync(new { sort, pageSize = 100 })).Select(CatalogSetup.Id));
    }

    [Fact]
    public async Task With_and_without_orders()
    {
        var buyers = shop.Orders.Select(order => order.CustomerId).Distinct().Where(id => id != shop.Nour).Order().ToList();

        Assert.Equal(buyers, (await RowsAsync(new { hasOrders = true, pageSize = 100 })).Select(CatalogSetup.Id).Order());
        Assert.Equal(
            shop.Customers.Where(customer => customer.DeletedAt is null).Select(customer => customer.Id).Except(buyers).Order(),
            (await RowsAsync(new { hasOrders = false, pageSize = 100 })).Select(CatalogSetup.Id).Order());
    }

    private static (int Orders, decimal Spent, DateTime? LastAt) Figures(JsonElement row) => (
        row.GetProperty("orders").GetInt32(), row.GetProperty("totalSpent").GetDecimal(),
        row.GetProperty("lastOrderAt") is { ValueKind: JsonValueKind.String } at ? at.GetDateTime() : null);

    private static decimal Spent(IEnumerable<Order> orders) => SalesShop.Kept(orders.Where(order => order.Status is OrderStatus.Delivered));

    private static DateTime? LastAt(List<Order> orders) => orders.Count == 0 ? null : orders.Max(order => order.PlacedAt);

    private List<Order> Of(int customer) => [.. shop.Orders.Where(order => order.CustomerId == customer)];

    private async Task<List<JsonElement>> RowsAsync(object filter) =>
        [.. (await shop.Owner.PostAsync("/customers/list", filter)).Ok().Json.GetProperty("items").EnumerateArray()];
}
