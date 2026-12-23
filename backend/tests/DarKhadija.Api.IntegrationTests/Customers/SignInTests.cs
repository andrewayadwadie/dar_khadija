using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>T014 (US1): a code, then the profile of a new customer. The limits are in SignInLimitTests.</summary>
public sealed class SignInTests(Backing backing) : IAsyncLifetime
{
    private readonly FakeOtpSender _messages = new();

    private readonly LogCapture _logs = new();

    private AdminApi _api = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => _api = await AdminApi.StartAsync(
        backing, services: services => services.AddSingleton<IOtpSender>(_messages).AddSingleton<ILogEventSink>(_logs));

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task A_new_number_registers_and_is_signed_in()
    {
        var shopper = new Shopper(_api);

        var proven = await shopper.ProveAsync(_messages);
        Assert.Equal(["registrationToken", "status"], Names(proven));
        Assert.Equal("registrationRequired", proven.Text("status"));
        Assert.Empty(proven.SetCookies);

        AssertSignedIn((await shopper.RegisterAsync(proven.Text("registrationToken"))).Ok());
        var state = (await shopper.SendAsync(HttpMethod.Get, "/shopper")).Ok();
        Assert.True(state.Json.GetProperty("isCustomer").GetBoolean());

        var customer = await CustomerAsync();
        Assert.Equal((CustomerSignIn.Name, "+201012345678"), (customer.FullName, customer.Phone?.Value));
        Assert.Equal(CustomerSignIn.Birthday, $"{customer.DateOfBirth:yyyy-MM-dd}");
        Assert.Equal((Gender.Female, CustomerSignIn.Email), (customer.Gender, customer.Email?.Value));
        Assert.Equal((Language.Ar, Language.Ar), (customer.PreferredLocale, _messages.Language));
        Assert.Null(customer.TermsAgreedAt); // Neither page is published.
    }

    [Fact]
    public async Task A_number_with_an_account_signs_in_directly_and_gets_the_same_answer_to_a_send()
    {
        var unknown = (await new Shopper(_api).SendCodeAsync()).Ok();
        Assert.Equal(["challengeId", "expiresInSeconds", "resendAfterSeconds"], Names(unknown));
        Assert.Equal(("60", "300"), (unknown.Text("resendAfterSeconds"), unknown.Text("expiresInSeconds")));
        await new Shopper(_api).SignInAsync(_api, _messages);
        _api.Clock.Advance(TimeSpan.FromDays(3));

        var shopper = new Shopper(_api);
        var known = (await shopper.SendCodeAsync()).Ok();
        Assert.Equal(Names(unknown), Names(known));
        Assert.Equal(
            (unknown.Text("resendAfterSeconds"), unknown.Text("expiresInSeconds")),
            (known.Text("resendAfterSeconds"), known.Text("expiresInSeconds")));

        AssertSignedIn((await shopper.VerifyAsync(known.Text("challengeId"), _messages.Code)).Ok());
        Assert.Equal(_api.Clock.UtcNow, (await CustomerAsync()).LastLoginAt);
    }

    [Fact]
    public async Task A_refused_profile_leaves_the_token_which_then_works_once()
    {
        var shopper = new Shopper(_api);
        var token = (await shopper.ProveAsync(_messages)).Text("registrationToken");

        (await shopper.RegisterAsync(token, dateOfBirth: "2020-01-12")).Refused(HttpStatusCode.BadRequest, "AGE_TOO_YOUNG");
        var nameless = await shopper.RegisterAsync(token, fullName: " ");
        nameless.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.True(nameless.Json.GetProperty("errors").TryGetProperty("fullName", out _));
        Assert.Empty(shopper.SessionCookies);

        (await shopper.RegisterAsync(token)).Ok();
        (await new Shopper(_api).RegisterAsync(token)).Refused(HttpStatusCode.Gone, "REGISTRATION_EXPIRED");
    }

    [Fact]
    public async Task A_registration_has_to_follow_within_15_minutes()
    {
        var shopper = new Shopper(_api);
        var token = (await shopper.ProveAsync(_messages)).Text("registrationToken");
        _api.Clock.Advance(TimeSpan.FromMinutes(15));

        (await shopper.RegisterAsync(token)).Refused(HttpStatusCode.Gone, "REGISTRATION_EXPIRED");
    }

    [Theory]
    [InlineData("terms")]
    [InlineData("privacy")]
    public async Task She_has_to_agree_once_one_of_the_pages_is_published(string page)
    {
        var shopper = new Shopper(_api);
        var token = (await shopper.ProveAsync(_messages)).Text("registrationToken");
        await _api.WithDbAsync(db => db.ContentPages.Where(content => content.Key == page)
            .ExecuteUpdateAsync(set => set.SetProperty(content => content.PublishedAt, _api.Clock.UtcNow), Token));

        (await shopper.RegisterAsync(token)).Refused(HttpStatusCode.BadRequest, "TERMS_REQUIRED");
        (await shopper.RegisterAsync(token, agreedToTerms: true)).Ok();
        Assert.Equal(_api.Clock.UtcNow, (await CustomerAsync()).TermsAgreedAt);
    }

    [Fact]
    public async Task Two_registrations_of_one_phone_at_once_make_one_account()
    {
        var first = (await new Shopper(_api).ProveAsync(_messages)).Text("registrationToken");
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var second = (await new Shopper(_api).ProveAsync(_messages)).Text("registrationToken");

        var answers = await Task.WhenAll(new Shopper(_api).RegisterAsync(first), new Shopper(_api).RegisterAsync(second));

        Assert.Single(answers, answer => answer.Status == HttpStatusCode.OK);
        Assert.Single(answers, answer => answer.Code == "PHONE_TAKEN").Refused(HttpStatusCode.Conflict, "PHONE_TAKEN");
        await CustomerAsync(); // There is one.
        AssertNothingPersonalInTheLogs(); // The database's own message about a double names the phone.
    }

    [Fact]
    public async Task A_blocked_customer_is_told_only_after_the_right_code()
    {
        await new Shopper(_api).SignInAsync(_api, _messages);
        await _api.WithDbAsync(db => db.Customers.ExecuteUpdateAsync(set => set.SetProperty(customer => customer.IsBlocked, true), Token));
        _api.Clock.Advance(TimeSpan.FromMinutes(1));

        var shopper = new Shopper(_api);
        var challenge = (await shopper.SendCodeAsync()).Ok().Text("challengeId");
        (await shopper.VerifyAsync(challenge, _messages.WrongCode)).Refused(HttpStatusCode.BadRequest, "OTP_INVALID");
        (await shopper.VerifyAsync(challenge, _messages.Code)).Refused(HttpStatusCode.Forbidden, "CUSTOMER_BLOCKED");
        Assert.Empty(shopper.SessionCookies);
    }

    [Theory]
    [InlineData("", "PHONE_INVALID")]
    [InlineData("0101234", "PHONE_NOT_EGYPTIAN")]
    [InlineData("+441234567890", "PHONE_NOT_EGYPTIAN")]
    public async Task A_code_goes_only_to_an_egyptian_mobile(string phone, string code)
    {
        (await new Shopper(_api).SendCodeAsync(phone)).Refused(HttpStatusCode.BadRequest, code);
        Assert.Empty(_messages.Code);
    }

    [Fact]
    public async Task When_the_message_cannot_be_sent_she_may_try_again_at_once()
    {
        _messages.Fails = true;
        (await new Shopper(_api).SendCodeAsync()).Refused(HttpStatusCode.BadGateway, "OTP_PROVIDER_FAILED");

        _messages.Fails = false;
        (await new Shopper(_api).SendCodeAsync()).Ok();
    }

    [Fact]
    public async Task Wrong_codes_count_down_to_a_locked_one()
    {
        var shopper = new Shopper(_api);
        var challenge = (await shopper.SendCodeAsync()).Ok().Text("challengeId");
        foreach (var left in new[] { "4", "3", "2", "1" })
        {
            var wrong = await shopper.VerifyAsync(challenge, _messages.WrongCode);
            wrong.Refused(HttpStatusCode.BadRequest, "OTP_INVALID");
            Assert.Equal(left, wrong.Text("attemptsLeft"));
        }

        (await shopper.VerifyAsync(challenge, _messages.WrongCode)).Refused(HttpStatusCode.Gone, "OTP_LOCKED");
        (await shopper.VerifyAsync(challenge, _messages.Code)).Refused(HttpStatusCode.Gone, "OTP_EXPIRED");
        (await shopper.VerifyAsync(challenge, "12345")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    [Fact]
    public async Task Nothing_personal_reaches_the_logs()
    {
        await new Shopper(_api).SignInAsync(_api, _messages);
        await new Shopper(_api).SignInAsync(_api, _messages);

        AssertNothingPersonalInTheLogs();
    }

    private void AssertNothingPersonalInTheLogs()
    {
        var logs = string.Join('\n', _logs.Everything());
        Assert.Contains("/api/v1/auth/register", logs, StringComparison.Ordinal); // They were captured.
        string[] personal = [CustomerSignIn.Mobile[1..], _messages.Code, CustomerSignIn.Name, CustomerSignIn.Email, CustomerSignIn.Birthday];
        Assert.All(personal, value => Assert.DoesNotContain(value, logs, StringComparison.OrdinalIgnoreCase));
    }

    private Task<Customer> CustomerAsync() => _api.WithDbAsync(db => db.Customers.AsNoTracking().SingleAsync(Token));

    private static IEnumerable<string> Names(Answer answer) =>
        answer.Json.EnumerateObject().Select(property => property.Name).Order(StringComparer.Ordinal);

    private static void AssertSignedIn(Answer answer)
    {
        Assert.Equal(["listsFull", "status"], Names(answer));
        Assert.Equal(("signedIn", JsonValueKind.False), (answer.Text("status"), answer.Json.GetProperty("listsFull").ValueKind));
        Assert.Equal("no-store", answer.CacheControl);
        foreach (var (name, path) in new[] { ("dk_access", "/api/v1"), ("dk_refresh", "/api/v1/auth"), ("dk_session", "/") })
        {
            var cookie = Assert.Single(answer.SetCookies, cookie => cookie.StartsWith(name + "=", StringComparison.Ordinal));
            var flags = cookie.ToLowerInvariant().Split("; ")[1..];
            Assert.All(["httponly", "secure", "samesite=lax", $"path={path}"], flag => Assert.Contains(flag, flags));
            Assert.DoesNotContain(flags, flag => flag.StartsWith("domain=", StringComparison.Ordinal));
        }
    }
}
