using System.Net;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.BackInStock;

/// <summary>
/// T032 (016, US2, FR-002): who may wait for a sold-out size. Only a proven number: the one of her account, or a guest's
/// after a code of its own.
/// </summary>
public sealed class AskTests(Backing backing) : IAsyncLifetime
{
    private const string Mona = "+201012345678";

    private const string OtherMobile = "01198765432";

    private OrderSetup _shop = null!;

    private int _product;

    /// <summary>Sold out, like <see cref="_second"/>.</summary>
    private int _first;

    private int _second;

    /// <summary>31 choices of one product, all of them sold out.</summary>
    private int[] _variants = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private AdminApi Api => _shop.Api;

    private FakeOtpSender Messages => _shop.Messages;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, services: services => services.WithoutOutboxJob());
        _variants = [.. await _shop.Catalog.ThirtyOneVariantsAsync()];
        await Api.SellOutAsync(_variants);
        (_first, _second) = (_variants[0], _variants[1]);
        _product = await Api.WithDbAsync(db => db.ProductVariants.Where(variant => variant.Id == _first).Select(variant => variant.ProductId).SingleAsync(Token));
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task A_customer_needs_one_tap_and_no_code()
    {
        var shopper = await _shop.SignedInAsync();
        var code = Messages.Code;
        await AssertWaitsAsync(shopper, _product, true);

        var asked = await shopper.AskAlertAsync(_first, "En");

        Assert.Equal((HttpStatusCode.NoContent, "no-store", ""), (asked.Status, asked.CacheControl, asked.Body));
        Assert.Equal(code, Messages.Code);
        var alert = Assert.Single(await Api.AlertsAsync());
        Assert.Equal(
            (_first, Mona, Language.En, AlertState.Open, Api.Clock.UtcNow),
            (alert.VariantId, alert.Phone.Value, alert.Locale, alert.State, alert.AskedAt));
        await AssertWaitsAsync(shopper, _product, true, _first);
        Assert.Empty(await Api.OutboxAsync()); // Nothing is back yet.
    }

    [Fact]
    public async Task A_guest_confirms_her_number_once_a_day()
    {
        var guest = new Shopper(Api);
        await AssertWaitsAsync(guest, _product, false);
        (await guest.AskAlertAsync(_first)).Refused(HttpStatusCode.Forbidden, "PHONE_NOT_PROVEN");
        Assert.Null(guest.GuestId); // Neither a question nor a refusal makes a guest.

        var sent = (await guest.SendAlertCodeAsync(locale: "En")).Ok();
        Assert.Equal((Mona, Language.En), (Messages.Phone, Messages.Language));
        Assert.Equal(("60", "300", "no-store"), (sent.Text("resendAfterSeconds"), sent.Text("expiresInSeconds"), sent.CacheControl));
        Assert.NotNull(guest.GuestId);
        Assert.Empty(await Api.AlertsAsync());
        await AssertWaitsAsync(guest, _product, false);

        var confirmed = await guest.ConfirmAlertAsync(_first, sent.Text("challengeId"), Messages.Code, "En");
        Assert.Equal((HttpStatusCode.NoContent, "no-store", ""), (confirmed.Status, confirmed.CacheControl, confirmed.Body));
        var alert = Assert.Single(await Api.AlertsAsync());
        Assert.Equal((_first, Mona, Language.En, AlertState.Open), (alert.VariantId, alert.Phone.Value, alert.Locale, alert.State));
        await AssertWaitsAsync(guest, _product, true, _first);

        // The next size on the same day takes one tap, and no code.
        var code = Messages.Code;
        Api.Clock.Advance(TimeSpan.FromHours(24) - TimeSpan.FromSeconds(1));
        (await guest.AskAlertAsync(_second)).Ok();
        Assert.Equal(code, Messages.Code);
        await AssertWaitsAsync(guest, _product, true, _first, _second);

        // A day later this browser has to prove the number again. What she waits for stays.
        Api.Clock.Advance(TimeSpan.FromSeconds(1));
        await AssertWaitsAsync(guest, _product, false);
        (await guest.AskAlertAsync(_variants[2])).Refused(HttpStatusCode.Forbidden, "PHONE_NOT_PROVEN");
        Assert.Equal(2, (await Api.AlertsAsync()).Count);
        await guest.ProveAndAskAsync(Messages, _variants[2]);
        await AssertWaitsAsync(guest, _product, true, _variants[..3]);

        Assert.Equal(0, await Api.WithDbAsync(db => db.Customers.CountAsync(Token))); // No account was made.
    }

    [Fact]
    public async Task What_a_guest_proved_is_known_to_her_browser_only()
    {
        var guest = new Shopper(Api);
        await guest.ProveAndAskAsync(Messages, _first);

        var stranger = new Shopper(Api);
        await stranger.ProveAndAskAsync(Messages, _second, OtherMobile);
        await AssertWaitsAsync(stranger, _product, true, _second);
        (await new Shopper(Api).AskAlertAsync(_second)).Refused(HttpStatusCode.Forbidden, "PHONE_NOT_PROVEN");

        // With an account she sees what she asked for before, because it belongs to her number.
        var shopper = new Shopper(Api);
        await shopper.SignInAsync(Api, Messages);
        await AssertWaitsAsync(shopper, _product, true, _first);
    }

    [Fact]
    public async Task A_wrong_an_old_or_a_foreign_code_asks_for_nothing()
    {
        var guest = new Shopper(Api);
        var challenge = (await guest.SendAlertCodeAsync()).Ok().Text("challengeId");
        var wrong = await guest.ConfirmAlertAsync(_first, challenge, Messages.WrongCode);
        wrong.Refused(HttpStatusCode.BadRequest, "OTP_INVALID");
        Assert.Equal("4", wrong.Text("attemptsLeft"));
        (await guest.ConfirmAlertAsync(_first, "unknown", Messages.Code)).Refused(HttpStatusCode.Gone, "OTP_EXPIRED");
        (await guest.ConfirmAlertAsync(_first, challenge, "12")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

        // It is good for this alone, not for signing in.
        (await guest.VerifyAsync(challenge, Messages.Code)).Refused(HttpStatusCode.Gone, "OTP_EXPIRED");
        Api.Clock.Advance(TimeSpan.FromMinutes(5));
        (await guest.ConfirmAlertAsync(_first, challenge, Messages.Code)).Refused(HttpStatusCode.Gone, "OTP_EXPIRED");

        // Nor is one for signing in good for an alert.
        var signIn = (await guest.SendCodeAsync()).Ok().Text("challengeId");
        (await guest.ConfirmAlertAsync(_first, signIn, Messages.Code)).Refused(HttpStatusCode.Gone, "OTP_EXPIRED");

        Api.Clock.Advance(TimeSpan.FromMinutes(1));
        var locked = (await guest.SendAlertCodeAsync()).Ok().Text("challengeId");
        for (var tried = 0; tried < 4; tried++)
        {
            (await guest.ConfirmAlertAsync(_first, locked, Messages.WrongCode)).Refused(HttpStatusCode.BadRequest, "OTP_INVALID");
        }

        Assert.Equal("OTP_LOCKED", (await guest.ConfirmAlertAsync(_first, locked, Messages.WrongCode)).Code);
        (await guest.ConfirmAlertAsync(_first, locked, Messages.Code)).Refused(HttpStatusCode.Gone, "OTP_EXPIRED");

        Assert.Empty(await Api.AlertsAsync());
        (await guest.AskAlertAsync(_first)).Refused(HttpStatusCode.Forbidden, "PHONE_NOT_PROVEN");
        await AssertWaitsAsync(guest, _product, false);
    }

    [Fact]
    public async Task A_code_works_once_and_proves_the_number_even_when_the_size_is_refused()
    {
        var guest = new Shopper(Api);
        var challenge = (await guest.SendAlertCodeAsync()).Ok().Text("challengeId");
        await Api.SetStockAsync(3, _first); // It came back while she typed.

        (await guest.ConfirmAlertAsync(_first, challenge, Messages.Code)).Refused(HttpStatusCode.Conflict, "VARIANT_IN_STOCK");
        (await guest.ConfirmAlertAsync(_first, challenge, Messages.Code)).Refused(HttpStatusCode.Gone, "OTP_EXPIRED");

        (await guest.AskAlertAsync(_second)).Ok();
        Assert.Equal(_second, Assert.Single(await Api.AlertsAsync()).VariantId);
    }

    [Fact]
    public async Task A_number_with_an_account_and_one_without_get_the_same_answers()
    {
        await _shop.SignedInAsync();
        Api.Clock.Advance(TimeSpan.FromMinutes(1));

        List<string> seen = [];
        foreach (var phone in new[] { CustomerSignIn.Mobile, OtherMobile })
        {
            var guest = new Shopper(Api);
            var sent = await guest.SendAlertCodeAsync(phone);
            var again = await guest.SendAlertCodeAsync(phone);
            var wrong = await guest.ConfirmAlertAsync(_first, sent.Text("challengeId"), Messages.WrongCode);
            var right = await guest.ConfirmAlertAsync(_first, sent.Text("challengeId"), Messages.Code);
            seen.Add(string.Join('\n', new[] { sent, again, wrong, right }.Select(Shape)) + "\n" + (await guest.ReadAlertsAsync(_product)).Body);
        }

        Assert.Equal(seen[0], seen[1]);

        // Nor does a blocked account show: her alert is taken, and never sent.
        await Api.WithDbAsync(db => db.BlockAsync(Api.Clock.UtcNow));
        Api.Clock.Advance(TimeSpan.FromMinutes(1));
        await new Shopper(Api).ProveAndAskAsync(Messages, _second);
        Assert.Equal(3, (await Api.AlertsAsync()).Count);

        static string Shape(Answer answer) => string.Join(' ',
            (int)answer.Status, answer.Code, answer.Text("resendAfterSeconds"), answer.Text("retryAfterSeconds"), answer.Text("attemptsLeft"),
            answer.RetryAfter, answer.SetCookies.Count);
    }

    [Fact]
    public async Task Asking_again_is_answered_as_the_first_time_and_changes_nothing()
    {
        var shopper = await _shop.SignedInAsync();
        var before = Api.Clock.UtcNow;
        (await shopper.AskAlertAsync(_first)).Ok();
        Api.Clock.Advance(TimeSpan.FromMinutes(5));

        Assert.Equal(HttpStatusCode.NoContent, (await shopper.AskAlertAsync(_first, "En")).Status);
        await Task.WhenAll(Enumerable.Range(0, 6).Select(async _ => (await shopper.AskAlertAsync(_first)).Ok()));

        // Also as a guest with the same number.
        await new Shopper(Api).ProveAndAskAsync(Messages, _first);
        var alert = Assert.Single(await Api.AlertsAsync());
        Assert.Equal((Language.Ar, before), (alert.Locale, alert.AskedAt));

        // She was told once, and it is sold out again: that is a new alert.
        await Api.SetAlertsAsync(AlertState.Sent, Api.Clock.UtcNow, _first);
        await AssertWaitsAsync(shopper, _product, true);
        (await shopper.AskAlertAsync(_first)).Ok();
        Assert.Equal([AlertState.Sent, AlertState.Open], (await Api.AlertsAsync()).Select(row => row.State));
    }

    [Fact]
    public async Task A_number_waits_for_20_sizes_at_most()
    {
        var shopper = await _shop.SignedInAsync();
        await Api.WaitAsync(CustomerSignIn.Mobile, _variants[..19]);
        await Api.WaitAsync(OtherMobile, _variants[..5]);
        await Api.WaitAsync(CustomerSignIn.Mobile, [_variants[30]]);
        await Api.SetAlertsAsync(AlertState.Sent, Api.Clock.UtcNow, _variants[30]); // Over, so it does not count.

        // Several at the same moment, from her account and as a guest: one of them is the 20th.
        Api.Clock.Advance(TimeSpan.FromMinutes(1));
        var guest = new Shopper(Api);
        await guest.ProveAndAskAsync(Messages, _variants[0]);
        var answers = await Task.WhenAll(_variants[19..27].Select((variant, index) => (index % 2 == 0 ? shopper : guest).AskAlertAsync(variant)));

        Assert.Single(answers, answer => answer.Status is HttpStatusCode.NoContent);
        Assert.All(answers.Where(answer => answer.Status is not HttpStatusCode.NoContent), answer => answer.Refused(HttpStatusCode.Conflict, "ALERT_LIMIT"));
        Assert.Equal(20, (await shopper.WaitsForAsync(_product)).Variants.Length);

        // Asking for one of them again is fine, and taking one back makes room.
        (await shopper.AskAlertAsync(_variants[3])).Ok();
        (await shopper.CancelAlertAsync(_variants[3])).Ok();
        (await shopper.AskAlertAsync(_variants[28])).Ok();
        (await shopper.AskAlertAsync(_variants[3])).Refused(HttpStatusCode.Conflict, "ALERT_LIMIT");
    }

    [Fact]
    public async Task Only_a_size_that_shoppers_see_sold_out_can_be_waited_for()
    {
        var shopper = await _shop.SignedInAsync();
        await Api.SetStockAsync(1, _first);
        (await shopper.AskAlertAsync(_first)).Refused(HttpStatusCode.Conflict, "VARIANT_IN_STOCK");

        var (product, onSale, off, retired) = await _shop.Catalog.MixedAsync();
        await Api.SellOutAsync(onSale, off, retired);
        foreach (var variant in new[] { 987654, off, retired })
        {
            (await shopper.AskAlertAsync(variant)).Refused(HttpStatusCode.NotFound, "VARIANT_NOT_FOUND");
        }

        (await shopper.AskAlertAsync(0)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await shopper.AskAlertAsync(onSale)).Ok();
        (await _shop.Owner.PostAsync($"/products/{product}/archive")).Ok();
        (await shopper.AskAlertAsync(onSale)).Refused(HttpStatusCode.NotFound, "VARIANT_NOT_FOUND");
        Assert.Equal(onSale, Assert.Single(await Api.AlertsAsync()).VariantId);
    }

    [Fact]
    public async Task She_can_take_it_back()
    {
        var shopper = await _shop.SignedInAsync();
        await Api.WaitAsync(OtherMobile, [_first]);
        (await shopper.AskAlertAsync(_first)).Ok();
        (await shopper.AskAlertAsync(_second)).Ok();

        for (var tried = 0; tried < 2; tried++)
        {
            Assert.Equal(HttpStatusCode.NoContent, (await shopper.CancelAlertAsync(_first)).Status);
        }

        await AssertWaitsAsync(shopper, _product, true, _second);
        Assert.Equal([(_first, "+201198765432"), (_second, Mona)], (await Api.AlertsAsync()).Select(alert => (alert.VariantId, alert.Phone.Value)));

        // Nobody knows this visitor, and she takes nothing back.
        var stranger = new Shopper(Api);
        (await stranger.CancelAlertAsync(_second)).Ok();
        Assert.Null(stranger.GuestId);
        Assert.Equal(2, (await Api.AlertsAsync()).Count);
    }

    [Fact]
    public async Task She_reads_what_she_waits_for_product_by_product()
    {
        var (product, variant) = await _shop.Catalog.StockedAsync(0, "Silk scarf");
        var shopper = await _shop.SignedInAsync();
        (await shopper.AskAlertAsync(variant)).Ok();
        (await shopper.AskAlertAsync(_first)).Ok();
        await Api.WaitAsync(OtherMobile, [_second]);

        await AssertWaitsAsync(shopper, product, true, variant);
        await AssertWaitsAsync(shopper, _product, true, _first);
        await AssertWaitsAsync(shopper, 987654, true);
        (await shopper.ReadAlertsAsync(0)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

        // On its way is still waiting.
        await Api.SetAlertsAsync(AlertState.Sending, Api.Clock.UtcNow, _first);
        await AssertWaitsAsync(shopper, _product, true, _first);

        // With a session that ended she is told so, and not taken for a guest.
        Api.Clock.Advance(TimeSpan.FromMinutes(16));
        foreach (var answer in new[]
        {
            await shopper.ReadAlertsAsync(_product), await shopper.AskAlertAsync(_second), await shopper.CancelAlertAsync(_first),
            await shopper.SendAlertCodeAsync(), await shopper.ConfirmAlertAsync(_second, "any", "123456"),
        })
        {
            answer.Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        }
    }

    private static async Task AssertWaitsAsync(Shopper shopper, int product, bool hasProvenPhone, params int[] variants)
    {
        var (waiting, isProven) = await shopper.WaitsForAsync(product);
        Assert.Equal(variants, waiting);
        Assert.Equal(hasProvenPhone, isProven);
    }
}

/// <summary>T032: codes for alerts count with those for signing in (010, FR-002a).</summary>
public sealed class AlertCodeLimitTests(Backing backing) : IAsyncLifetime
{
    private readonly FakeOtpSender _messages = new();

    private AdminApi _api = null!;

    public async ValueTask InitializeAsync() => _api = await AdminApi.StartAsync(
        backing,
        services: services => services.AddSingleton<IOtpSender>(_messages),
        settings: new() { ["Otp:AttemptsPer10Minutes"] = "5", ["Otp:SendsPerAddress"] = "7", ["Otp:SendsPerHour"] = "9" });

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task All_codes_share_their_limits()
    {
        await new Shopper(_api).SignInAsync(_api, _messages);

        // The number: a minute between two codes, whatever they are for.
        (await new Shopper(_api).SendAlertCodeAsync()).Refused(HttpStatusCode.TooManyRequests, "OTP_COOLDOWN");
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        (await new Shopper(_api).SendAlertCodeAsync()).Ok();
        (await new Shopper(_api).SendCodeAsync()).Refused(HttpStatusCode.TooManyRequests, "OTP_COOLDOWN");

        // A refused number costs nothing.
        (await new Shopper(_api).SendAlertCodeAsync("0223456789")).Refused(HttpStatusCode.BadRequest, "PHONE_NOT_EGYPTIAN");
        (await new Shopper(_api).SendAlertCodeAsync("")).Refused(HttpStatusCode.BadRequest, "PHONE_INVALID");

        // The shop: the last third stays for signing in. An alert never uses it, also not for a number with an account.
        for (var sent = 1; sent < 5; sent++)
        {
            (await new Shopper(_api, $"10.1.0.{sent}").SendAlertCodeAsync($"0100000000{sent}")).Ok();
        }

        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        (await new Shopper(_api).SendAlertCodeAsync()).Refused(HttpStatusCode.ServiceUnavailable, "OTP_BUSY");
        (await new Shopper(_api).SendAlertCodeAsync("01000000009")).Refused(HttpStatusCode.ServiceUnavailable, "OTP_BUSY");
        (await new Shopper(_api).SendCodeAsync()).Ok();
    }

    [Fact]
    public async Task Tries_of_one_address_are_counted_together()
    {
        for (var tried = 0; tried < 5; tried++)
        {
            var refused = tried % 2 == 0
                ? await new Shopper(_api).VerifyAsync("unknown", "123456")
                : await new Shopper(_api).ConfirmAlertAsync(1, "unknown", "123456");
            refused.Refused(HttpStatusCode.Gone, "OTP_EXPIRED");
        }

        (await new Shopper(_api).ConfirmAlertAsync(1, "unknown", "123456")).Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");
    }

    [Fact]
    public async Task A_code_that_could_not_be_sent_makes_no_guest_and_no_waiting()
    {
        var guest = new Shopper(_api);
        _messages.Fails = true;
        (await guest.SendAlertCodeAsync()).Refused(HttpStatusCode.BadGateway, "OTP_PROVIDER_FAILED");
        Assert.Null(guest.GuestId);

        _messages.Fails = false;
        (await guest.SendAlertCodeAsync()).Ok();
        Assert.NotNull(guest.GuestId);
    }
}
