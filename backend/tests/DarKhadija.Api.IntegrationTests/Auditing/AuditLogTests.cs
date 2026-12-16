using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;

namespace DarKhadija.Api.IntegrationTests.Auditing;

public sealed class AuditLogTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private int _staffId;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
        _staffId = await _api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Role_change_shows_who_what_and_both_values()
    {
        (await _owner.PutAsync($"/users/{_staffId}", new { fullName = "Name of staff@example.com", role = "Manager" })).Ok();

        var entry = (await ListAsync("?category=Change&entityType=AdminUser"))[0];

        Assert.Equal("Updated", entry.GetProperty("action").GetString());
        Assert.Equal("Name of owner@example.com", entry.GetProperty("adminName").GetString());
        Assert.Equal($"{_staffId}", entry.GetProperty("entityId").GetString());
        var role = entry.GetProperty("changes").GetProperty("role");
        Assert.Equal(("OrdersStaff", "Manager"), (role.GetProperty("old").GetString(), role.GetProperty("new").GetString()));
        Assert.Equal(_owner.Ip, entry.GetProperty("ip").GetString());
    }

    [Fact]
    public async Task Filters_narrow_the_list()
    {
        await _api.SignInAsync("staff@example.com");
        await _api.NewBrowser().LoginAsync("staff@example.com", "Wrong-Password-1");

        Assert.All(await ListAsync($"?adminId={_staffId}"), entry => Assert.Equal(_staffId, entry.GetProperty("adminId").GetInt32()));
        Assert.Equal(2, (await ListAsync($"?adminId={_staffId}&category=SignIn")).Count);
        Assert.Equal(["SignInFailed", "SignedIn"], (await ListAsync($"?adminId={_staffId}")).Select(entry => entry.GetProperty("action").GetString()));
        Assert.Empty(await ListAsync("?entityType=Product"));
        Assert.Empty(await ListAsync("?category=Security"));
    }

    /// <summary>Cairo is two hours ahead in December, so its day begins at 22:00 UTC.</summary>
    [Fact]
    public async Task Days_are_days_in_cairo()
    {
        foreach (var time in new[] { "2026-01-09T21:59:59", "2026-01-09T22:00:00", "2026-01-10T21:59:59", "2026-01-10T22:00:00" })
        {
            await AddEntryAsync("Mark", DateTime.SpecifyKind(
                DateTime.Parse(time, System.Globalization.CultureInfo.InvariantCulture), DateTimeKind.Utc));
        }

        var day = await ListAsync("?entityType=Mark&from=2026-01-10&to=2026-01-10");

        Assert.Equal(["2026-01-10T21:59:59Z", "2026-01-09T22:00:00Z"], day.Select(entry => entry.GetProperty("createdAt").GetString()));
        Assert.Equal(3, (await ListAsync("?entityType=Mark&from=2026-01-10")).Count);
        Assert.Equal(3, (await ListAsync("?entityType=Mark&to=2026-01-10")).Count);
    }

    [Fact]
    public async Task Pages_do_not_overlap_even_at_the_same_moment()
    {
        for (var index = 0; index < 5; index++)
        {
            await AddEntryAsync("Mark", _api.Clock.UtcNow);
        }

        var ids = new List<long>();
        for (var page = 1; page <= 3; page++)
        {
            ids.AddRange((await ListAsync($"?entityType=Mark&pageSize=2&page={page}")).Select(entry => entry.GetProperty("id").GetInt64()));
        }

        Assert.Equal(5, ids.Distinct().Count());
        Assert.Equal(ids.OrderDescending(), ids);
    }

    [Theory]
    [InlineData("?from=0001-01-01")]
    [InlineData("?to=9999-12-31")]
    [InlineData("?category=99")]
    [InlineData("?pageSize=1000")]
    [InlineData("?from=yesterday")]
    public async Task Impossible_filters_are_refused(string query) =>
        (await _owner.GetAsync("/audit-log" + query)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

    [Fact]
    public async Task Deactivated_admin_keeps_her_name()
    {
        await _api.SignInAsync("staff@example.com");
        (await _owner.PatchAsync($"/users/{_staffId}/active", new { isActive = false })).Ok();

        Assert.All(await ListAsync($"?adminId={_staffId}"),
            entry => Assert.Equal("Name of staff@example.com", entry.GetProperty("adminName").GetString()));
    }

    [Fact]
    public void Can_only_be_read() =>
        Assert.Equal(["GET /audit-log"], AdminRoutes.Of(_api).Where(route => route.Contains("audit", StringComparison.Ordinal)));

    private Task<int> AddEntryAsync(string entityType, DateTime at) => _api.SaveAsync(db =>
    {
        db.AuditLogs.Add(new AuditLog(AuditCategory.Change, AuditActions.Updated, entityType, "1", null, null, at));
        return db.SaveChangesAsync(TestContext.Current.CancellationToken);
    });

    private async Task<List<System.Text.Json.JsonElement>> ListAsync(string query) =>
        [.. (await _owner.GetAsync("/audit-log" + query)).Ok().Json.GetProperty("items").EnumerateArray()];
}
