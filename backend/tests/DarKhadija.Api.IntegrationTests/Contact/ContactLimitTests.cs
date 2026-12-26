using System.Net;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.Extensions.DependencyInjection;
using StackExchange.Redis;

namespace DarKhadija.Api.IntegrationTests.Contact;

/// <summary>T016 (014, FR-005): how many messages a visitor, a phone number and an address may send in an hour.</summary>
public sealed class ContactLimitTests(Backing backing) : IAsyncLifetime
{
    private const int PerVisitor = 3;
    private const int PerPhone = 3;
    private const int PerAddress = 30;

    private static readonly TimeSpan Hour = TimeSpan.FromHours(1);

    private OrderSetup _shop = null!;
    private int _phones;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private AdminApi Api => _shop.Api;

    public async ValueTask InitializeAsync() =>
        _shop = await OrderSetup.StartAsync(backing, services: services => services.WithoutOutboxJob());

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task A_guest_sends_three_an_hour_whatever_phone_she_types()
    {
        var guest = new Shopper(Api);
        await SendAsync(guest, 1);
        Api.Clock.Advance(TimeSpan.FromMinutes(20));
        await SendAsync(guest, PerVisitor - 1);

        var refused = await WriteAsync(guest);
        AssertWaits(refused, TimeSpan.FromMinutes(40));
        Assert.Equal("2400", refused.Text("retryAfterSeconds"));
        AssertWaits(await WriteAsync(guest), TimeSpan.FromMinutes(40));
        Assert.Equal(PerVisitor, (await Api.MessagesAsync()).Count);
        await SendAsync(new Shopper(Api), 1); // Another phone behind the same address.

        Api.Clock.Advance(TimeSpan.FromMinutes(40));
        await SendAsync(guest, PerVisitor);
        AssertWaits(await WriteAsync(guest), Hour);
    }

    [Fact]
    public async Task A_customer_has_one_limit_on_all_her_devices()
    {
        var phone = await _shop.SignedInAsync();
        await SendAsync(phone, PerVisitor - 1);
        var laptop = new Shopper(Api, "10.1.0.2");
        await laptop.SignInAsync(Api, _shop.Messages); // A minute later.
        await SendAsync(laptop, 1);

        AssertWaits(await WriteAsync(phone), Hour - TimeSpan.FromMinutes(1));
        AssertWaits(await WriteAsync(laptop), Hour - TimeSpan.FromMinutes(1));
    }

    [Fact]
    public async Task One_phone_number_is_used_three_times_an_hour_by_many_guests()
    {
        string[] typed = ["01555555555", "+20 155 555 5555", "٠١٥٥٥٥٥٥٥٥٥"];
        for (var time = 0; time < PerPhone; time++)
        {
            (await new Shopper(Api, $"10.2.0.{time}").WriteAsync(phone: typed[time])).Ok();
        }

        AssertWaits(await new Shopper(Api, "10.2.0.9").WriteAsync(phone: "01555555555"), Hour);
        (await new Shopper(Api, "10.2.0.9").WriteAsync(phone: "01555555556")).Ok();

        Api.Clock.Advance(Hour);
        (await new Shopper(Api, "10.2.0.9").WriteAsync(phone: "01555555555")).Ok();
    }

    [Fact]
    public async Task An_address_sends_thirty_an_hour_over_many_guests_and_phones()
    {
        await Task.WhenAll(Enumerable.Range(0, PerAddress / PerVisitor).Select(_ => SendAsync(new Shopper(Api), PerVisitor)));

        AssertWaits(await WriteAsync(new Shopper(Api)), Hour);
        AssertWaits(await WriteAsync(await _shop.SignedInAsync()), Hour);
        await SendAsync(new Shopper(Api, "10.1.0.2"), 1);

        Api.Clock.Advance(Hour);
        await SendAsync(new Shopper(Api), 1);
    }

    [Fact]
    public async Task Another_address_of_the_same_ipv6_network_has_no_tries_of_its_own()
    {
        await Task.WhenAll(Enumerable.Range(1, PerAddress / PerVisitor)
            .Select(host => SendAsync(new Shopper(Api, $"2001:db8:1:2::{host:x}"), PerVisitor)));

        AssertWaits(await WriteAsync(new Shopper(Api, "2001:db8:1:2:ffff:ffff:ffff:ffff")), Hour);
        await SendAsync(new Shopper(Api, "2001:db8:1:3::1"), 1);
    }

    [Fact]
    public async Task A_refusal_by_one_limit_costs_nothing_of_the_others()
    {
        for (var time = 0; time < PerPhone; time++)
        {
            (await new Shopper(Api).WriteAsync(phone: "01555555555")).Ok();
        }

        var guest = new Shopper(Api);
        await SendAsync(guest, 1);
        for (var time = 0; time < PerAddress; time++)
        {
            AssertWaits(await guest.WriteAsync(phone: "01555555555"), Hour);
        }

        await SendAsync(guest, PerVisitor - 1);
        AssertWaits(await WriteAsync(guest), Hour);
    }

    [Fact]
    public async Task What_is_refused_for_its_text_and_a_repeated_sending_cost_no_try()
    {
        var guest = new Shopper(Api);
        var key = Guid.NewGuid();
        (await guest.WriteAsync(phone: NextPhone(), sendKey: key)).Ok();
        for (var time = 0; time < 2 * PerVisitor; time++)
        {
            (await guest.WriteAsync(message: "Too short")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
            (await guest.WriteAsync(phone: "0155")).Refused(HttpStatusCode.BadRequest, "PHONE_INVALID");
            (await guest.WriteAsync(sendKey: key)).Ok();
        }

        await SendAsync(guest, PerVisitor - 1);
        AssertWaits(await WriteAsync(guest), Hour);
        (await guest.WriteAsync(sendKey: key)).Ok(); // It was saved long ago, so she is not told to wait.
    }

    [Fact]
    public async Task Many_at_once_are_no_way_around_it()
    {
        var guest = new Shopper(Api);
        await SendAsync(guest, 1);

        var answers = await Task.WhenAll(Enumerable.Range(0, 4 * PerVisitor).Select(_ => WriteAsync(guest)));

        Assert.Equal(PerVisitor - 1, answers.Count(answer => answer.Status == HttpStatusCode.NoContent));
        Assert.All(answers.Where(answer => answer.Status != HttpStatusCode.NoContent), answer => AssertWaits(answer, Hour));
    }

    [Fact]
    public async Task Nobody_is_readable_in_redis_and_every_counter_ends_by_itself()
    {
        var guest = new Shopper(Api);
        (await guest.WriteAsync(phone: "01555555555")).Ok();

        var lifetimes = new Dictionary<string, TimeSpan>();
        await foreach (var key in Api.Services.GetRequiredService<IConnectionMultiplexer>().GetServers()[0]
            .KeysAsync(pattern: Shopper.Key(Api, "contact-sends*").ToString()).WithCancellation(Token))
        {
            lifetimes[key.ToString()] = (await Shopper.Redis(Api).KeyTimeToLiveAsync(key))!.Value;
        }

        Assert.Equal(3, lifetimes.Count); // The guest, the phone and the address.
        Assert.All(lifetimes, entry =>
        {
            Assert.DoesNotContain("555555", entry.Key, StringComparison.Ordinal);
            Assert.DoesNotContain("10.1.0.1", entry.Key, StringComparison.Ordinal);
            Assert.DoesNotContain(guest.GuestId!, entry.Key, StringComparison.OrdinalIgnoreCase);
            Assert.Matches("^dk:[0-9a-f]{32}:contact-sends(-phone|-ip)?:[0-9A-F]{64}$", entry.Key);
            Assert.InRange(entry.Value, TimeSpan.FromMinutes(55), Hour);
        });
    }

    [Theory]
    [InlineData("SendsPerVisitorPerHour")]
    [InlineData("SendsPerPhonePerHour")]
    [InlineData("SendsPerAddressPerHour")]
    [InlineData("UncheckedPerVisitorPerHour")]
    [InlineData("UncheckedPerAddressPerHour")]
    public async Task The_api_does_not_start_with_a_limit_of_nothing(string setting)
    {
        await using var api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis)
        {
            Settings = new Dictionary<string, string> { [$"Contact:{setting}"] = "0" },
        };

        Assert.Contains($"Contact:{setting}", Assert.Throws<InvalidOperationException>(() => api.Server).Message, StringComparison.Ordinal);
    }

    private static void AssertWaits(Answer answer, TimeSpan wait)
    {
        answer.Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");
        Assert.Equal(wait, answer.RetryAfter);
    }

    /// <summary>A number nobody typed before, so that only the other two limits count.</summary>
    private string NextPhone() => $"0111{Interlocked.Increment(ref _phones):0000000}";

    private Task<Answer> WriteAsync(Shopper shopper) => shopper.WriteAsync(phone: NextPhone());

    private async Task SendAsync(Shopper shopper, int times)
    {
        for (var time = 0; time < times; time++)
        {
            (await WriteAsync(shopper)).Ok();
        }
    }
}
