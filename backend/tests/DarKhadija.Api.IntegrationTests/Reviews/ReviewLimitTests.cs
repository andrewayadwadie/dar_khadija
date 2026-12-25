using System.Net;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.Extensions.DependencyInjection;
using StackExchange.Redis;

namespace DarKhadija.Api.IntegrationTests.Reviews;

/// <summary>T013 (013, FR-009): how many reviews a shopper and an address may send, and that she is told how long to wait.</summary>
public sealed class ReviewLimitTests(Backing backing) : IAsyncLifetime
{
    private const int PerGuest = 5;
    private const int PerCustomer = 20;
    private const int PerAddress = 30;

    private OrderSetup _shop = null!;
    private int _product;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing);
        (_product, _) = await _shop.Catalog.StockedAsync(9);
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task A_guest_sends_five_an_hour()
    {
        var guest = new Shopper(_shop.Api);
        await SendAsync(guest, 1);
        _shop.Api.Clock.Advance(TimeSpan.FromMinutes(20));
        await SendAsync(guest, PerGuest - 1);

        for (var time = 0; time < 2; time++)
        {
            var refused = await guest.RateAsync(_product, 1);
            AssertWaits(refused, TimeSpan.FromMinutes(40));
            Assert.Equal("2400", refused.Text("retryAfterSeconds"));
        }

        Assert.Equal(5, Assert.Single(await _shop.Api.ReviewsAsync()).Rating);
        await SendAsync(new Shopper(_shop.Api), 1); // Another phone behind the same address.
        (await guest.MyReviewAsync(_product)).Ok();
        (await guest.DeleteReviewAsync(_product)).Ok(); // Reading and taking back are never refused.

        _shop.Api.Clock.Advance(TimeSpan.FromMinutes(40));
        await SendAsync(guest, PerGuest);
        AssertWaits(await guest.RateAsync(_product, 1), TimeSpan.FromHours(1));
    }

    [Fact]
    public async Task A_customer_sends_twenty_a_day_on_all_her_devices()
    {
        var phone = await _shop.SignedInAsync();
        await SendAsync(phone, PerCustomer - 1);
        var laptop = new Shopper(_shop.Api, "10.1.0.2");
        await laptop.SignInAsync(_shop.Api, _shop.Messages); // A minute later.
        await SendAsync(laptop, 1);

        AssertWaits(await phone.RateAsync(_product, 1), TimeSpan.FromDays(1) - TimeSpan.FromMinutes(1));
        AssertWaits(await laptop.RateAsync(_product, 1), TimeSpan.FromDays(1) - TimeSpan.FromMinutes(1));

        _shop.Api.Clock.Advance(TimeSpan.FromDays(1) - TimeSpan.FromMinutes(2));
        await laptop.SignInAsync(_shop.Api, _shop.Messages);
        await SendAsync(laptop, PerCustomer);
    }

    [Fact]
    public async Task An_address_sends_thirty_an_hour_over_many_guests()
    {
        await Task.WhenAll(Enumerable.Range(0, PerAddress / PerGuest).Select(_ => SendAsync(new Shopper(_shop.Api), PerGuest)));

        AssertWaits(await new Shopper(_shop.Api).RateAsync(_product, 1), TimeSpan.FromHours(1));
        var customer = await _shop.SignedInAsync();
        AssertWaits(await customer.RateAsync(_product, 1), TimeSpan.FromHours(1));
        await SendAsync(new Shopper(_shop.Api, "10.1.0.2"), 1);

        _shop.Api.Clock.Advance(TimeSpan.FromHours(1));
        await SendAsync(new Shopper(_shop.Api), 1);
    }

    [Fact]
    public async Task A_refusal_of_the_address_costs_the_shopper_nothing()
    {
        var guest = new Shopper(_shop.Api);
        await SendAsync(guest, 1);
        var elsewhere = new Shopper(_shop.Api, "10.1.0.2") { GuestId = guest.GuestId };
        await Task.WhenAll(Enumerable.Range(0, PerAddress / PerGuest).Select(_ => SendAsync(new Shopper(_shop.Api, "10.1.0.2"), PerGuest)));

        for (var time = 0; time < PerGuest; time++)
        {
            AssertWaits(await elsewhere.RateAsync(_product, 1), TimeSpan.FromHours(1));
        }

        await SendAsync(guest, PerGuest - 1);
    }

    [Fact]
    public async Task Another_address_of_the_same_ipv6_network_has_no_tries_of_its_own()
    {
        // One line at home has all of a /64, so each guest has an address that nobody used before.
        await Task.WhenAll(Enumerable.Range(1, PerAddress / PerGuest)
            .Select(host => SendAsync(new Shopper(_shop.Api, $"2001:db8:1:2::{host:x}"), PerGuest)));

        AssertWaits(await new Shopper(_shop.Api, "2001:db8:1:2:ffff:ffff:ffff:ffff").RateAsync(_product, 1), TimeSpan.FromHours(1));
        await SendAsync(new Shopper(_shop.Api, "2001:db8:1:3::1"), 1);
    }

    [Fact]
    public async Task Many_at_once_are_no_way_around_it()
    {
        var guest = new Shopper(_shop.Api);
        await SendAsync(guest, 1);

        var answers = await Task.WhenAll(Enumerable.Range(0, 3 * PerGuest).Select(_ => guest.RateAsync(_product, 5)));

        Assert.Equal(PerGuest - 1, answers.Count(answer => answer.Status == HttpStatusCode.OK));
        Assert.All(answers.Where(answer => answer.Status != HttpStatusCode.OK), answer => AssertWaits(answer, TimeSpan.FromHours(1)));
    }

    [Fact]
    public async Task Nobody_is_readable_in_redis_and_every_counter_ends_by_itself()
    {
        var guest = new Shopper(_shop.Api);
        await SendAsync(guest, 1);
        await SendAsync(await _shop.SignedInAsync(), 1);

        var lifetimes = new Dictionary<string, TimeSpan>();
        await foreach (var key in _shop.Api.Services.GetRequiredService<IConnectionMultiplexer>().GetServers()[0]
            .KeysAsync(pattern: Shopper.Key(_shop.Api, "review-sends*").ToString()).WithCancellation(Token))
        {
            lifetimes[key.ToString()] = (await Shopper.Redis(_shop.Api).KeyTimeToLiveAsync(key))!.Value;
        }

        Assert.Equal(3, lifetimes.Count); // The guest, the customer and their one address.
        Assert.All(lifetimes, entry =>
        {
            Assert.DoesNotContain("10.1.0.1", entry.Key, StringComparison.Ordinal);
            Assert.DoesNotContain(guest.GuestId!, entry.Key, StringComparison.OrdinalIgnoreCase);
            Assert.Matches("^dk:[0-9a-f]{32}:review-sends(-ip)?:[0-9A-F]{64}$", entry.Key);
        });
        Assert.Single(lifetimes.Values, life => life > TimeSpan.FromHours(23) && life <= TimeSpan.FromDays(1));
        Assert.Equal(2, lifetimes.Values.Count(life => life > TimeSpan.FromMinutes(55) && life <= TimeSpan.FromHours(1)));
    }

    [Theory]
    [InlineData("SendsPerGuestPerHour")]
    [InlineData("SendsPerCustomerPerDay")]
    [InlineData("SendsPerAddressPerHour")]
    public async Task The_api_does_not_start_with_a_limit_of_nothing(string setting)
    {
        await using var api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis)
        {
            Settings = new Dictionary<string, string> { [$"Reviews:{setting}"] = "0" },
        };

        Assert.Contains($"Reviews:{setting}", Assert.Throws<InvalidOperationException>(() => api.Server).Message, StringComparison.Ordinal);
    }

    private static void AssertWaits(Answer answer, TimeSpan wait)
    {
        answer.Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");
        Assert.Equal(wait, answer.RetryAfter);
    }

    private async Task SendAsync(Shopper shopper, int times)
    {
        for (var time = 0; time < times; time++)
        {
            (await shopper.RateAsync(_product, 5)).Ok();
        }
    }
}
