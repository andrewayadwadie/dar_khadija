using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Search;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Problems;

/// <summary>T054: problems of the API and of both websites reach the error tracker, and nobody is named in them (016 FR-006).</summary>
public sealed class ProblemTests(Backing backing) : IAsyncLifetime
{
    private const string Visitor = "41.12.34.56";

    private const string Secret = "a-secret-that-both-servers-know-1234";

    /// <summary>What a report must never hold. The same words are in everything the tests send.</summary>
    private static readonly string[] Hers =
        ["سارة", "Sara", "المعادي", "1012345678", "٠١٠١٢٣٤٥٦٧٨", "nada@example.com", "قفطان", "kaftan", "DK-261227", Visitor];

    private readonly LogCapture _log = new();
    private readonly ThrowingSearch _search = new();
    private FakeGlitchTip _tracker = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => _tracker = await FakeGlitchTip.StartAsync();

    public ValueTask DisposeAsync() => _tracker.DisposeAsync();

    [Fact]
    public async Task An_error_of_a_page_arrives_cleaned()
    {
        await using var api = await StartAsync();

        Assert.Equal(HttpStatusCode.NoContent, await ReportAsync(api, Problem()));

        var report = Assert.Single(await _tracker.ReportsAsync(1));
        Assert.Equal(("javascript", "/ar/account/orders/[number]", "abc123", "storefront"), (
            Text(report, "platform"), Text(report, "transaction"), Text(report, "release"), Text(report.GetProperty("tags"), "website")));
        var thrown = Assert.Single(report.GetProperty("exception").GetProperty("values").EnumerateArray());
        Assert.Equal(("Page", "No price for [text], [number] at /ar/search"), (Text(thrown, "type"), Text(thrown, "value")));
        var places = thrown.GetProperty("stacktrace").GetProperty("frames").EnumerateArray().ToList();
        Assert.Equal(["onClick", "PriceBlock"], places.Select(place => Text(place, "function")));
        Assert.Equal(("/_next/static/chunks/a.js", 1, 45678), (
            Text(places[1], "filename"), places[1].GetProperty("lineno").GetInt32(), places[1].GetProperty("colno").GetInt32()));
        AssertNobody();
    }

    [Fact]
    public async Task One_address_reports_20_an_hour_and_the_websites_themselves_more()
    {
        await using var api = await StartAsync();

        for (var number = 0; number < 20; number++)
        {
            Assert.Equal(HttpStatusCode.NoContent, await ReportAsync(api, Problem()));
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, await ReportAsync(api, Problem()));
        Assert.Equal(HttpStatusCode.TooManyRequests, await ReportAsync(api, Problem(), secret: "guessed"));
        Assert.Equal(HttpStatusCode.NoContent, await ReportAsync(api, Problem(), from: "41.99.0.1"));
        for (var number = 0; number < 21; number++)
        {
            Assert.Equal(HttpStatusCode.NoContent, await ReportAsync(api, Problem(), secret: Secret));
        }
    }

    /// <summary>On a real server, because the test server does not enforce the limit.</summary>
    [Fact]
    public async Task A_body_over_16_KB_is_refused()
    {
        await using var api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis) { EnvironmentName = Environments.Production };
        api.UseKestrel(0);
        using var client = api.CreateClient();

        using var small = await client.PostAsJsonAsync("/api/v1/problems", Problem(), Token);
        using var big = await client.PostAsJsonAsync("/api/v1/problems", Problem(stack: new string('x', 16 * 1024)), Token);

        Assert.Equal((HttpStatusCode.NoContent, HttpStatusCode.RequestEntityTooLarge), (small.StatusCode, big.StatusCode));
    }

    [Fact]
    public async Task What_is_not_a_report_is_refused()
    {
        await using var api = await StartAsync();

        Assert.Equal(HttpStatusCode.BadRequest, await ReportAsync(api, new { app = "Somewhere", kind = "Page", message = "x", page = "/", release = "x" }));
        Assert.Equal(HttpStatusCode.NoContent, await ReportAsync(api, Problem(release: "<script>")));

        Assert.Equal("unknown", Text(Assert.Single(await _tracker.ReportsAsync(1)), "release"));
    }

    [Fact]
    public async Task A_message_and_an_email_that_were_given_up_are_reported()
    {
        await using var shop = await OrderSetup.StartAsync(backing, services: Services, settings: Settings(ContactSetup.NoLimits));
        await shop.Api.SetBrandEmailAsync();
        var (_, dress) = await shop.Catalog.StockedAsync(5);
        await (await shop.BuyerAsync("01012345678", (dress, 1))).OrderAsync(shop);
        (await new Shopper(shop.Api).WriteAsync("سارة محمود", message: "قفطان للمعادي")).Ok();
        shop.Api.WhatsApp.Always = MetaAnswer.Refuses(MetaAnswer.TooMany);

        // A day later nothing has worked. The row is tried a last time and then given up.
        await shop.Api.RunOutboxAsync();
        shop.Api.Clock.Advance(TimeSpan.FromDays(1));
        await shop.Api.RunOutboxAsync();
        Assert.All(await shop.Api.OutboxAsync(), row => Assert.NotNull(row.FailedAt));

        await Eventually.TrueAsync(() => Task.FromResult(GivenUp().Count == 2), TimeSpan.FromSeconds(10));
        // Two kinds of problem, so two emails to the shop's own people: not one for every row.
        Assert.Equal(2, GivenUp().Select(report => report.GetProperty("fingerprint").ToString()).Distinct().Count());
        AssertNobody();

        List<JsonElement> GivenUp() => [.. _tracker.Reports.Where(report =>
            Text(report.GetProperty("logentry"), "message")!.Contains("was given up", StringComparison.Ordinal))];
    }

    [Fact]
    public async Task An_exception_nobody_expected_arrives_without_the_text_of_the_database()
    {
        await using var api = await StartAsync();
        _search.Throw = async db => await db.Database.ExecuteSqlRawAsync(
            "THROW 50001, N'The value of سارة Sara is kaftan, nada@example.com, +201012345678', 1", Token);

        Assert.Equal(HttpStatusCode.InternalServerError, await SearchAsync(api, "problem-test"));

        var report = Assert.Single(await _tracker.ReportsAsync(1));
        var thrown = report.GetProperty("exception").GetProperty("values").EnumerateArray().Single(each => Text(each, "type")!.EndsWith("SqlException", StringComparison.Ordinal));
        Assert.Equal("Error 50001, state 1, in a query", Text(thrown, "value"));
        Assert.Contains(thrown.GetProperty("stacktrace").GetProperty("frames").EnumerateArray(), place =>
            Text(place, "package")?.StartsWith("DarKhadija.", StringComparison.Ordinal) == true);
        Assert.Equal(("api", "problem-test"), (Text(report.GetProperty("tags"), "website"), Text(report.GetProperty("tags"), "request")));
        AssertNobody();
    }

    [Fact]
    public async Task A_report_holds_nothing_the_client_adds_by_itself()
    {
        await using var api = await StartAsync();
        _search.Throw = _ => throw new InvalidOperationException("No price for سارة, nada@example.com or \"Sara\" at /ar/search?q=kaftan");

        await SearchAsync(api);

        var report = Assert.Single(await _tracker.ReportsAsync(1));
        Assert.Contains("No price for [text], [email] or [text] at /ar/search", report.GetProperty("exception").ToString());
        foreach (var name in (string[])["user", "request", "breadcrumbs", "server_name", "modules", "extra", "threads"])
        {
            Assert.False(report.TryGetProperty(name, out var value) && value.EnumerateObject().Any(), $"{name}: {value}");
        }

        Assert.DoesNotContain(Environment.MachineName, _tracker.Everything, StringComparison.OrdinalIgnoreCase);
        AssertNobody();
    }

    [Fact]
    public async Task What_the_caller_did_wrong_is_no_problem()
    {
        await using var api = await StartAsync();
        _search.Throw = _ => throw new DbUpdateConcurrencyException("Somebody else was faster.");
        Assert.Equal(HttpStatusCode.Conflict, await SearchAsync(api));

        // The next one comes alone.
        _search.Throw = _ => throw new InvalidOperationException("This one matters.");
        await SearchAsync(api);
        Assert.Contains("This one matters.", Assert.Single(await _tracker.ReportsAsync(1)).ToString());
    }

    [Fact]
    public async Task The_shop_works_the_same_without_the_tracker()
    {
        // Nothing listens there.
        await using var away = await StartAsync("http://key@127.0.0.1:1/7");
        Assert.Equal(HttpStatusCode.NoContent, await ReportAsync(away, Problem()));
        _search.Throw = _ => throw new InvalidOperationException("Away.");
        Assert.Equal(HttpStatusCode.InternalServerError, await SearchAsync(away));

        // Without an address the log is all there is, and it names nobody either.
        await using var none = await StartAsync("");
        Assert.Equal(HttpStatusCode.NoContent, await ReportAsync(none, Problem()));
        Assert.Equal(2, _log.Everything().Count(line => line.StartsWith(
            "Storefront reports a problem (Page) on \"/ar/account/orders/[number]\": \"No price for [text], [number] at /ar/search\" at ", StringComparison.Ordinal)));
        Assert.All(_log.Everything(), line => Assert.All(Hers, word => Assert.DoesNotContain(word, line, StringComparison.Ordinal)));
        Assert.Empty(_tracker.Everything);
    }

    [Theory]
    [InlineData("errors.example.com/1")]
    [InlineData("https://errors.example.com/1")]
    [InlineData("https://key@errors.example.com")]
    public async Task A_wrong_address_stops_the_start(string dsn)
    {
        var failure = await Assert.ThrowsAnyAsync<Exception>(async () =>
        {
            await using var api = await StartAsync(dsn);
            await ReportAsync(api, Problem());
        });
        Assert.Contains("Problems:Dsn", failure.ToString(), StringComparison.Ordinal);
    }

    private static object Problem(string? stack = null, string release = "abc123") => new
    {
        app = "Storefront",
        kind = "Page",
        message = "No price for سارة محمود المعادي, 0101 234 5678 at /ar/search?q=kaftan",
        stack = stack ?? """
            Error: No price for Sara
                at PriceBlock (https://shop.example/_next/static/chunks/a.js:1:45678)
                at onClick (https://shop.example/_next/static/chunks/b.js:2:3)
                at https://shop.example/ar/account/orders/DK-261227-0007:1:1
            """,
        page = "/ar/account/orders/[number]?back=Sara",
        release,
    };

    private static async Task<HttpStatusCode> ReportAsync(AdminApi api, object problem, string from = Visitor, string? secret = null)
    {
        using var client = api.CreateShopperClient(from);
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/problems") { Content = JsonContent.Create(problem) };
        if (secret is not null)
        {
            request.Headers.Add(ShopperAddress.SecretHeader, secret);
        }

        return (await client.SendAsync(request, Token)).StatusCode;
    }

    private static async Task<HttpStatusCode> SearchAsync(AdminApi api, string? correlationId = null)
    {
        using var client = api.CreateShopperClient(Visitor);
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/v1/search/suggest?lang=ar&q=kaftan");
        if (correlationId is not null)
        {
            request.Headers.Add(CorrelationId.HeaderName, correlationId);
        }

        return (await client.SendAsync(request, Token)).StatusCode;
    }

    private static string? Text(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) && value.ValueKind is JsonValueKind.String ? value.GetString() : null;

    private Task<AdminApi> StartAsync(string? dsn = null) => AdminApi.StartAsync(backing, services: Services, settings: Settings(dsn: dsn));

    private void Services(IServiceCollection services) => services.WithoutOutboxJob()
        .AddSingleton<ILogEventSink>(_log)
        .AddSingleton<IEmailSender>(new FakeEmailSender { Fails = true })
        .AddScoped<ISearchService>(provider => _search.With(provider));

    private Dictionary<string, string> Settings(Dictionary<string, string>? more = null, string? dsn = null) => new(more ?? [])
    {
        ["Problems:Dsn"] = dsn ?? _tracker.Dsn,
        ["Storefront:RevalidationSecret"] = Secret,
    };

    private void AssertNobody() =>
        Assert.All(Hers, word => Assert.DoesNotContain(word, _tracker.Everything, StringComparison.OrdinalIgnoreCase));

    /// <summary>A search that fails the way a test wants, with the database at hand.</summary>
    private sealed class ThrowingSearch
    {
        public Func<AppDbContext, Task> Throw { get; set; } = _ => Task.CompletedTask;

        public ISearchService With(IServiceProvider services) => new Service(this, services.GetRequiredService<AppDbContext>());

        private sealed class Service(ThrowingSearch test, AppDbContext db) : ISearchService
        {
            public async Task<SearchMatches> FindAsync(SearchPhrase phrase, CancellationToken cancellationToken)
            {
                await test.Throw(db);
                return new SearchMatches([], 0, null);
            }

            public Task<IReadOnlyList<int>> FindCategoriesAsync(SearchPhrase phrase, CancellationToken cancellationToken) =>
                Task.FromResult<IReadOnlyList<int>>([]);
        }
    }
}
