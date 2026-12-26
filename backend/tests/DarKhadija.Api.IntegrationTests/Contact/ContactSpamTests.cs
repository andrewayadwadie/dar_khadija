using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Contact;
using Microsoft.Extensions.DependencyInjection;
using StackExchange.Redis;

namespace DarKhadija.Api.IntegrationTests.Contact;

/// <summary>T040 (014 US3): what keeps bots out, and what a shopper whose check cannot run may still send.</summary>
public sealed class ContactSpamTests(Backing backing) : IAsyncLifetime
{
    private const int Sends = 3;
    private const int UncheckedPerAddress = 5;

    private static readonly TimeSpan Hour = TimeSpan.FromHours(1);

    private OrderSetup _shop = null!;
    private int _phones;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private AdminApi Api => _shop.Api;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, services: services => services.WithoutOutboxJob());
        await Api.SetBrandEmailAsync();
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task A_filled_hidden_field_gets_the_usual_answer_and_nothing_happens()
    {
        var bot = new Shopper(Api);
        for (var time = 0; time < 2 * Sends; time++)
        {
            var answer = await WriteAsync(bot, subject: "Cheap watches");
            Assert.Equal((HttpStatusCode.NoContent, "", "no-store"), (answer.Status, answer.Body, answer.CacheControl));
        }

        // It is not told what was wrong with the rest either.
        (await bot.WriteAsync(name: "", phone: "0155", message: "Buy", subject: "Cheap watches")).Ok();
        Assert.Empty(await Api.MessagesAsync());
        Assert.Equal(0, Api.Humans.Asked);

        // None of them cost a try.
        for (var time = 0; time < Sends; time++)
        {
            (await WriteAsync(bot, subject: "")).Ok();
        }

        AssertWaits(await WriteAsync(bot), Hour);
    }

    [Fact]
    public async Task A_failed_check_is_refused_and_costs_a_try()
    {
        var bot = new Shopper(Api);
        for (var time = 0; time < Sends; time++)
        {
            (await WriteAsync(bot, FakeHumanVerifier.Bot)).Refused(HttpStatusCode.BadRequest, "CAPTCHA_FAILED");
        }

        // The limit stands before the check, so nobody makes us ask Cloudflare without end.
        AssertWaits(await WriteAsync(bot, FakeHumanVerifier.Bot), Hour);
        AssertWaits(await WriteAsync(bot), Hour);
        Assert.Equal(Sends, Api.Humans.Asked);
        Assert.Empty(await Api.MessagesAsync());
    }

    [Fact]
    public async Task She_sends_the_same_text_again_after_a_failed_check()
    {
        var guest = new Shopper(Api);
        var key = Guid.NewGuid();
        (await guest.WriteAsync(sendKey: key, token: FakeHumanVerifier.Bot)).Refused(HttpStatusCode.BadRequest, "CAPTCHA_FAILED");
        (await guest.WriteAsync(sendKey: key)).Ok();

        // Its answer was lost: it is saved already, so a used token is no matter.
        (await guest.WriteAsync(sendKey: key, token: FakeHumanVerifier.Bot)).Ok();

        Assert.True(Assert.Single(await Api.MessagesAsync()).IsChecked);
        Assert.Equal(2, Api.Humans.Asked);
    }

    [Fact]
    public async Task Without_a_check_her_first_message_is_kept_and_marked_and_a_second_one_has_to_wait()
    {
        var guest = new Shopper(Api);
        (await WriteAsync(guest, token: null)).Ok();
        var message = Assert.Single(await Api.MessagesAsync());
        Assert.False(message.IsChecked);
        Assert.Equal((ContactMessageStatus.New, ContactEmailState.Waiting), (message.Status, message.Email.State));

        Api.Clock.Advance(TimeSpan.FromMinutes(20));
        AssertWaits(await WriteAsync(guest, token: null), TimeSpan.FromMinutes(40));
        (await WriteAsync(guest)).Ok(); // With a check she still may.
        Assert.Equal([false, true], (await Api.MessagesAsync()).Select(row => row.IsChecked));

        Api.Clock.Advance(TimeSpan.FromMinutes(40));
        (await WriteAsync(guest, token: null)).Ok();
    }

    [Fact]
    public async Task An_address_sends_five_unchecked_messages_an_hour_over_many_guests()
    {
        for (var time = 0; time < UncheckedPerAddress; time++)
        {
            (await WriteAsync(new Shopper(Api), token: null)).Ok();
        }

        AssertWaits(await WriteAsync(new Shopper(Api), token: null), Hour);
        (await WriteAsync(new Shopper(Api))).Ok();
        (await WriteAsync(new Shopper(Api, "10.1.0.2"), token: null)).Ok();

        Api.Clock.Advance(Hour);
        (await WriteAsync(new Shopper(Api), token: null)).Ok();
    }

    [Fact]
    public async Task Checked_messages_have_the_usual_limit()
    {
        var guest = new Shopper(Api);
        for (var time = 0; time < Sends; time++)
        {
            (await WriteAsync(guest)).Ok();
        }

        AssertWaits(await WriteAsync(guest), Hour);
        Assert.Equal([true, true, true], (await Api.MessagesAsync()).Select(message => message.IsChecked));
    }

    [Fact]
    public async Task What_is_refused_for_its_text_is_not_checked()
    {
        var guest = new Shopper(Api);
        (await guest.WriteAsync(message: "Too short")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await guest.WriteAsync(phone: "0155")).Refused(HttpStatusCode.BadRequest, "PHONE_INVALID");

        Assert.Equal(0, Api.Humans.Asked);
    }

    [Fact]
    public async Task Nobody_is_readable_in_redis_and_no_token_in_the_log()
    {
        var guest = new Shopper(Api);
        (await WriteAsync(guest, token: null)).Ok();
        (await WriteAsync(guest, FakeHumanVerifier.Bot, subject: "")).Refused(HttpStatusCode.BadRequest, "CAPTCHA_FAILED");
        (await WriteAsync(guest)).Ok();

        var lifetimes = new Dictionary<string, TimeSpan>();
        await foreach (var key in Api.Services.GetRequiredService<IConnectionMultiplexer>().GetServers()[0]
            .KeysAsync(pattern: Shopper.Key(Api, "contact-unchecked*").ToString()).WithCancellation(Token))
        {
            lifetimes[key.ToString()] = (await Shopper.Redis(Api).KeyTimeToLiveAsync(key))!.Value;
        }

        Assert.Equal(2, lifetimes.Count); // The guest and the address.
        Assert.All(lifetimes, entry =>
        {
            Assert.DoesNotContain("10.1.0.1", entry.Key, StringComparison.Ordinal);
            Assert.DoesNotContain(guest.GuestId!, entry.Key, StringComparison.OrdinalIgnoreCase);
            Assert.Matches("^dk:[0-9a-f]{32}:contact-unchecked(-ip)?:[0-9A-F]{64}$", entry.Key);
            Assert.InRange(entry.Value, TimeSpan.FromMinutes(55), Hour);
        });
        Assert.All(_shop.Logs.Everything(), line => Assert.DoesNotContain("token-of-a", line, StringComparison.Ordinal));
    }

    private static void AssertWaits(Answer answer, TimeSpan wait)
    {
        answer.Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");
        Assert.Equal(wait, answer.RetryAfter);
    }

    /// <summary>From a phone nobody typed before, so that its own limit is not in the way.</summary>
    private Task<Answer> WriteAsync(Shopper shopper, string? token = FakeHumanVerifier.Person, string? subject = null) =>
        shopper.WriteAsync(phone: $"0111{Interlocked.Increment(ref _phones):0000000}", token: token, subject: subject);
}
