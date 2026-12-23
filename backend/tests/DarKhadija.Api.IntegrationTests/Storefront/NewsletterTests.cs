using System.Collections.Concurrent;
using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Serilog.Core;
using Serilog.Events;

namespace DarKhadija.Api.IntegrationTests.Storefront;

public sealed class NewsletterTests(Backing backing) : IAsyncLifetime
{
    private const string Local = "01234567890";
    private const string International = "+201234567890";
    private const string Arabic = "٠١٢٣٤٥٦٧٨٩٠";

    private AdminApi _api = null!;
    private readonly LogCapture _logs = new();

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() =>
        _api = await AdminApi.StartAsync(backing, services: services => services.AddSingleton<ILogEventSink>(_logs));

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Equivalent_numbers_return_the_same_empty_response_and_preserve_the_first_consent()
    {
        using var client = _api.CreateShopperClient();
        var firstConsent = _api.Clock.UtcNow;
        await JoinedAsync(client, Local, "en");
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        await JoinedAsync(client, International, "ar");
        await JoinedAsync(client, Arabic, "ar");

        var row = await _api.WithDbAsync(db => db.Database.SqlQueryRaw<Subscription>(
            "SELECT Phone, Locale, ConsentedAt FROM NewsletterSubscribers").SingleAsync(Token));
        Assert.Equal(International, row.Phone);
        Assert.Equal("en", row.Locale);
        Assert.Equal(firstConsent, row.ConsentedAt);
    }

    [Theory]
    [InlineData("+447911123456")]
    [InlineData("+20223456789")]
    [InlineData(null)]
    public async Task Non_mobile_or_foreign_numbers_are_refused(string? phone)
    {
        using var client = _api.CreateShopperClient();
        using var response = await JoinAsync(client, phone);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("PHONE_INVALID", (await response.Content.ReadFromJsonAsync<JsonElement>(Token)).GetProperty("code").GetString());
        Assert.Equal(0, await SubscriberCountAsync());
    }

    [Fact]
    public async Task Simultaneous_calls_both_succeed_with_one_row_and_keep_numbers_out_of_logs()
    {
        using var first = _api.CreateShopperClient("10.1.1.1");
        using var second = _api.CreateShopperClient("10.1.1.2");
        await Task.WhenAll(JoinedAsync(first, Local), JoinedAsync(second, Arabic));
        Assert.Equal(1, await SubscriberCountAsync());

        await Eventually.TrueAsync(() => Task.FromResult(_logs.Events.Count(entry =>
            entry.RenderMessage(CultureInfo.InvariantCulture).Contains("/api/v1/newsletter", StringComparison.Ordinal)) == 2),
            TimeSpan.FromSeconds(10));
        Assert.All(_logs.Events, entry =>
        {
            var logged = entry.RenderMessage(CultureInfo.InvariantCulture) + entry.Exception
                + string.Join(" ", entry.Properties.Values);
            foreach (var phone in new[] { Local, International, Arabic })
            {
                Assert.DoesNotContain(phone, logged);
            }
        });
    }

    [Fact]
    public async Task The_sixth_attempt_from_one_address_is_limited_but_other_addresses_can_join()
    {
        using var client = _api.CreateShopperClient("10.1.1.1");
        for (var i = 0; i < 5; i++)
        {
            using var invalid = await JoinAsync(client, "123");
            Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        }

        using var blocked = await JoinAsync(client, Local);
        Assert.Equal(HttpStatusCode.TooManyRequests, blocked.StatusCode);
        Assert.NotNull(blocked.Headers.RetryAfter);
        var problem = await blocked.Content.ReadFromJsonAsync<JsonElement>(Token);
        Assert.Equal("RATE_LIMITED", problem.GetProperty("code").GetString());
        Assert.InRange(problem.GetProperty("retryAfterSeconds").GetInt32(), 1, 60);

        using var other = _api.CreateShopperClient("10.1.1.2");
        await JoinedAsync(other, Local);
    }

    private static async Task JoinedAsync(HttpClient client, string phone, string locale = "ar")
    {
        using var response = await JoinAsync(client, phone, locale);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Empty(await response.Content.ReadAsStringAsync(Token));
    }

    private static Task<HttpResponseMessage> JoinAsync(HttpClient client, string? phone, string locale = "ar") =>
        client.PostAsJsonAsync(new Uri("/api/v1/newsletter", UriKind.Relative), new { phone, locale }, Token);

    private Task<int> SubscriberCountAsync() => _api.WithDbAsync(db => db.Database.SqlQueryRaw<int>(
        "SELECT COUNT(*) AS Value FROM NewsletterSubscribers").SingleAsync(Token));

    private sealed record Subscription(string Phone, string Locale, DateTime ConsentedAt);

    private sealed class LogCapture : ILogEventSink
    {
        public ConcurrentQueue<LogEvent> Events { get; } = new();

        public void Emit(LogEvent logEvent) => Events.Enqueue(logEvent);
    }
}
