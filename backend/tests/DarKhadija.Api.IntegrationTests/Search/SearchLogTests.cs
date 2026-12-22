using System.Net;
using System.Net.Http.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Auth;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Search;

/// <summary>T045: POST /search/log keeps what was searched and nothing about who searched (008 FR-009, FR-010).</summary>
public sealed class SearchLogTests(Backing backing) : IAsyncLifetime
{
    private const string Shopper = "41.12.34.56";

    private readonly LogCapture _written = new();
    private AdminApi _api = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => _api = await AdminApi.StartAsync(
        backing, services: services => services.AddSingleton<ILogEventSink>(_written),
        settings: new() { ["Search:LogsPer10Seconds"] = "12" });

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task The_server_counts_the_direct_matches_itself()
    {
        var shop = await FilterShop.StartAsync(_api);
        await shop.AddAsync("Chiffon gown");
        await shop.AddAsync("Chiffon scarf");

        await LogAsync("  Chiffon ", "en");
        await LogAsync("chifon"); // Only found after a correction.
        await LogAsync("zzzzzz");

        var logs = await LogsAsync();
        Assert.Equal(
            [("Chiffon", "chiffon", 2, Language.En), ("chifon", "chifon", 0, Language.Ar), ("zzzzzz", "zzzzzz", 0, Language.Ar)],
            logs.Select(log => (log.Query, log.NormalizedQuery, log.ResultCount, log.Locale)));
        Assert.All(logs, log => Assert.Equal(_api.Clock.UtcNow, log.CreatedAt));
    }

    [Fact]
    public async Task What_says_nothing_or_may_be_personal_is_answered_the_same_and_not_kept()
    {
        foreach (var text in new[] { null, "", "   ", "!!", "ف", "0101 234 5678", "٠١٠١٢٣٤٥٦٧٨", "فستان nada@example.com" })
        {
            Assert.Equal(HttpStatusCode.NoContent, await LogAsync(text));
        }

        Assert.Empty(await LogsAsync());
    }

    [Fact]
    public async Task Neither_the_row_nor_the_application_log_says_who_searched_or_what()
    {
        await LogAsync("قفطان", correlationId: "search-log-test");
        await LogAsync("0101 234 5678", correlationId: "search-log-test");
        await Eventually.TrueAsync(() => Task.FromResult(
            _written.For("search-log-test").Count(line => line.Contains("/api/v1/search/log", StringComparison.Ordinal)) == 2), TimeSpan.FromSeconds(10));

        Assert.Equal(
            ["CreatedAt", "Id", "Locale", "NormalizedQuery", "Query", "ResultCount"],
            await _api.WithDbAsync(db => Task.FromResult(
                db.Model.FindEntityType(typeof(SearchLog))!.GetProperties().Select(property => property.Name).Order(StringComparer.Ordinal).ToList())));
        Assert.All(_written.Everything(), line => Assert.All(
            [Shopper, "قفطان", "234 5678"], secret => Assert.DoesNotContain(secret, line, StringComparison.Ordinal)));
    }

    [Fact]
    public async Task Logs_go_after_12_months()
    {
        var now = _api.Clock.UtcNow;
        await _api.SaveAsync(async db =>
        {
            // More than one batch.
            db.SearchLogs.AddRange(Enumerable.Range(0, 1200).Select(_ => SearchLog.Create("old", 1, Language.En, now.AddMonths(-12).AddSeconds(-1))!));
            db.SearchLogs.Add(SearchLog.Create("recent", 1, Language.En, now.AddMonths(-12))!);
            return await db.SaveChangesAsync(Token);
        });

        await _api.Services.GetServices<IHostedService>().OfType<AuditCleanupService>().Single().CleanAsync(Token);

        Assert.Equal("recent", Assert.Single(await LogsAsync()).Query);
    }

    [Fact]
    public async Task One_shopper_can_log_only_so_much()
    {
        for (var number = 1; number <= 12; number++)
        {
            Assert.Equal(HttpStatusCode.NoContent, await LogAsync($"abaya {number}"));
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, await LogAsync("abaya"));
        Assert.Equal(12, (await LogsAsync()).Count);
    }

    private async Task<HttpStatusCode> LogAsync(string? text, string lang = "ar", string? correlationId = null)
    {
        using var client = _api.CreateShopperClient(Shopper);
        using var request = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/search/log?lang={lang}") { Content = JsonContent.Create(new { q = text }) };
        if (correlationId is not null)
        {
            request.Headers.Add("X-Correlation-Id", correlationId);
        }

        using var response = await client.SendAsync(request, Token);
        return response.StatusCode;
    }

    private Task<List<SearchLog>> LogsAsync() =>
        _api.WithDbAsync(db => db.SearchLogs.AsNoTracking().OrderBy(log => log.Id).ToListAsync(Token));
}
