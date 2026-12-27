using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>
/// T053 (012, US6): the staff find a customer by her name or her phone. T028 (015, FR-002a): and see whether she is blocked.
/// </summary>
public sealed class FindCustomersTests(Backing backing) : IAsyncLifetime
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
    public async Task By_any_words_of_her_name_however_they_are_written()
    {
        await AddAsync("منى أحمد الشافعي", "01012345678");
        await AddAsync("مُنى فؤاد", "01112345678");
        await AddAsync("Sara Hassan", "01212345678");
        await AddAsync("100% Cotton_Lover", "01512345678");

        Assert.Equal(["منى أحمد الشافعي"], await NamesAsync("احمد مني"));
        Assert.Equal(2, (await NamesAsync("منى")).Count);
        Assert.Equal(["مُنى فؤاد"], await NamesAsync("فواد"));
        Assert.Equal(["Sara Hassan"], await NamesAsync("  hass SARA "));
        Assert.Equal([], await NamesAsync("سارة"));
        Assert.Equal(["100% Cotton_Lover"], await NamesAsync("cotton_LOVER 100%"));
        Assert.Equal([], await NamesAsync("!"));
        (await _owner.PostAsync("/customers/search", new { q = " " })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _owner.PostAsync("/customers/search", new { q = new string('a', 101) })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _owner.PostAsync("/customers/search", new { })).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    [Theory]
    [InlineData("01012345678")]
    [InlineData("0101 234 5678")]
    [InlineData("+201012345678")]
    [InlineData("٠١٠١٢٣٤٥٦٧٨")]
    public async Task By_her_whole_phone(string typed)
    {
        var id = await AddAsync("Mona Registers", "01012345678");
        await AddAsync("Sara Hassan", "01212345678");

        var found = await _owner.PostAsync("/customers/search", new { q = typed });

        var row = Assert.Single(found.Ok().Json.EnumerateArray());
        Assert.Equal((id, "Mona Registers", "+201012345678"), (
            CatalogSetup.Id(row), row.GetProperty("name").GetString(), row.GetProperty("phone").GetString()));
        Assert.Equal("no-store", found.CacheControl);
        Assert.DoesNotContain(_logs.Everything(), line => line.Contains("1012345678", StringComparison.Ordinal) || line.Contains(typed, StringComparison.Ordinal));
    }

    [Fact]
    public async Task Ten_at_most_and_nobody_who_deleted_her_account()
    {
        for (var index = 0; index < 12; index++)
        {
            await AddAsync($"Mona Number {index}", $"010000000{index:00}");
        }

        await _api.SaveAsync(async db =>
        {
            (await db.Customers.SingleAsync(customer => customer.FullName == "Mona Number 3", Token)).Delete(_api.Clock.UtcNow);
            return await db.SaveChangesAsync(Token);
        });

        Assert.Equal(10, (await NamesAsync("mona")).Count);
        Assert.Equal([], await NamesAsync("mona 3"));
        Assert.Equal([], await NamesAsync("01000000003"));
    }

    [Fact]
    public async Task It_says_who_is_blocked_and_finds_nobody_by_her_email()
    {
        await AddAsync("Mona Blocked", "01012345678");
        await _api.SaveAsync(db => db.BlockAsync(_api.Clock.UtcNow));
        await AddAsync("Mona Free", "01112345678");

        var found = (await _owner.PostAsync("/customers/search", new { q = "mona" })).Ok().Json.EnumerateArray().ToList();

        Assert.Equal(["id", "name", "phone", "isBlocked"], found[0].EnumerateObject().Select(field => field.Name));
        Assert.Equal(
            [("Mona Blocked", true), ("Mona Free", false)],
            found.Select(row => (row.GetProperty("name").GetString()!, row.GetProperty("isBlocked").GetBoolean())));
        await _api.SaveAsync(db => db.Customers.ExecuteUpdateAsync(
            set => set.SetProperty(customer => customer.Email, EmailAddress.Create("mona@example.com").Value), Token));
        Assert.Equal([], await NamesAsync("mona@example.com"));
    }

    [Fact]
    public async Task Only_who_may_read_customers_finds_them()
    {
        await using var api = await AdminApi.StartAsync(backing, services: services =>
            OnlyPermissions.Use(services, Permissions.CouponsRead, Permissions.CouponsWrite));

        (await api.NewBrowser().PostAsync("/customers/search", new { q = "mona" })).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
    }

    private async Task<List<string>> NamesAsync(string typed) =>
        [.. (await _owner.PostAsync("/customers/search", new { q = typed })).Ok().Json.EnumerateArray().Select(row => row.GetProperty("name").GetString()!)];

    private Task<int> AddAsync(string name, string phone) => _api.SaveAsync(async db =>
    {
        var now = _api.Clock.UtcNow;
        var details = CustomerDetails.Create(name, new DateOnly(1995, 5, 1), Gender.Female, null, DateOnly.FromDateTime(now)).Value;
        var customer = Customer.Register(
            PhoneNumber.CreateEgyptianMobile(phone).Value, details, Language.Ar, new Agreement(IsNeeded: false, IsGiven: false), now).Value;
        db.Customers.Add(customer);
        await db.SaveChangesAsync(Token);
        return customer.Id;
    });
}
