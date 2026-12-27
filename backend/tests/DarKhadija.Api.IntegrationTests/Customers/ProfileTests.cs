using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>
/// T035 (US3, FR-006): her details, and a new phone that she has to prove. T034 (016, FR-002): what she waits for goes with her
/// to that phone.
/// </summary>
public sealed class ProfileTests(Backing backing) : IAsyncLifetime
{
    private const string NewMobile = "01198765432";

    private readonly FakeOtpSender _messages = new();

    private readonly LogCapture _logs = new();

    private AdminApi _api = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => _api = await AdminApi.StartAsync(
        backing, services: services => services.AddSingleton<IOtpSender>(_messages).AddSingleton<ILogEventSink>(_logs));

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task She_reads_what_she_registered_with()
    {
        var shopper = await SignedInAsync();

        var profile = (await shopper.ProfileAsync()).Ok();

        Assert.Equal("no-store", profile.CacheControl);
        AssertProfile(profile, CustomerSignIn.Name, "+201012345678", CustomerSignIn.Birthday, "Female", CustomerSignIn.Email, "Ar");
    }

    [Fact]
    public async Task She_changes_her_details_but_not_her_phone()
    {
        var shopper = await SignedInAsync();

        var changed = await shopper.SendAsync(HttpMethod.Put, "/me", new
        {
            fullName = "  منى علي ", dateOfBirth = "1990-12-31", gender = "Male", email = " ", preferredLocale = "En", phone = NewMobile,
        });

        foreach (var profile in new[] { changed.Ok(), (await shopper.ProfileAsync()).Ok() })
        {
            AssertProfile(profile, "منى علي", "+201012345678", "1990-12-31", "Male", null, "En");
        }

        Assert.Empty(await _api.AuditAsync()); // The audit log is for admins.
    }

    [Theory]
    [InlineData("", "1990-12-31", "Female", "", "En", "fullName")]
    [InlineData("Mona", "2030-01-01", "Female", "", "En", "dateOfBirth")]
    [InlineData("Mona", "1990-12-31", "Female", "mona@", "En", "email")]
    public async Task What_is_wrong_is_named_and_nothing_changes(
        string fullName, string dateOfBirth, string gender, string email, string preferredLocale, string field)
    {
        var shopper = await SignedInAsync();

        var refused = await shopper.SendAsync(HttpMethod.Put, "/me", new { fullName, dateOfBirth, gender, email, preferredLocale });

        refused.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.Equal([field], refused.Json.GetProperty("errors").EnumerateObject().Select(error => error.Name));
        Assert.Equal(CustomerSignIn.Name, (await shopper.ProfileAsync()).Text("fullName"));
    }

    [Fact]
    public async Task She_stays_13_or_older()
    {
        var shopper = await SignedInAsync();

        (await shopper.SendAsync(HttpMethod.Put, "/me", new
        {
            fullName = "Mona", dateOfBirth = "2013-12-17", gender = "Female", preferredLocale = "Ar",
        })).Refused(HttpStatusCode.BadRequest, "AGE_TOO_YOUNG");
    }

    [Fact]
    public async Task Her_pages_are_closed_to_everybody_else()
    {
        await SignedInAsync();
        var admin = await _api.SignInAsOwnerAsync();
        var expired = await SignedInAsync();
        _api.Clock.Advance(TimeSpan.FromMinutes(16));
        Shopper[] others =
        [
            new(_api), expired, new(_api) { SessionCookies = { ["dk_access"] = admin.AccessToken!, ["dk_session"] = "1" } },
        ];
        (HttpMethod, string, object?)[] calls =
        [
            (HttpMethod.Get, "/me", null),
            (HttpMethod.Put, "/me", new { fullName = "Mona", dateOfBirth = CustomerSignIn.Birthday, gender = "Female", preferredLocale = "Ar" }),
            (HttpMethod.Post, "/me/phone/code", new { newPhone = NewMobile }),
            (HttpMethod.Post, "/me/phone", new { challengeId = "x", code = "123456" }),
            (HttpMethod.Post, "/me/deletion/code", null),
            (HttpMethod.Post, "/me/deletion", new { challengeId = "x", code = "123456" }),
        ];

        foreach (var shopper in others)
        {
            foreach (var (method, path, body) in calls)
            {
                var answer = await shopper.SendAsync(method, path, body);
                answer.Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
                Assert.Equal("no-store", answer.CacheControl);
            }
        }
    }

    [Fact]
    public async Task A_code_to_the_new_number_changes_it_and_ends_her_other_sessions()
    {
        var shopper = await SignedInAsync();
        var other = await SignedInAsync();
        _api.Clock.Advance(TimeSpan.FromMinutes(1));

        var challenge = await SendAsync(shopper, "٠١١٩٨٧٦٥٤٣٢");
        Assert.Equal(("+201198765432", Language.Ar), (_messages.Phone, _messages.Language));
        Assert.Empty(_messages.Alerts); // Nothing has changed yet.
        var changed = (await ConfirmAsync(shopper, challenge)).Ok();

        AssertProfile(changed, CustomerSignIn.Name, "+201198765432", CustomerSignIn.Birthday, "Female", CustomerSignIn.Email, "Ar");
        Assert.Equal([("+201012345678", Language.Ar)], _messages.Alerts);
        Assert.Equal(_api.Clock.UtcNow, (await CustomerAsync()).PhoneVerifiedAt);

        // This device stays signed in, and so does its next renewal.
        (await shopper.ProfileAsync()).Ok();
        (await shopper.RenewAsync()).Ok();
        (await other.ProfileAsync()).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        (await other.RenewAsync()).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");

        // The new number is her account now, and the old one is nobody's.
        Assert.Equal("signedIn", (await new Shopper(_api).SignInAsync(_api, _messages, NewMobile)).Text("status"));
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        Assert.Equal("registrationRequired", (await new Shopper(_api).ProveAsync(_messages)).Text("status"));
        AssertNothingPersonalInTheLogs();
    }

    [Fact]
    public async Task What_she_waits_for_goes_to_the_new_number()
    {
        var variants = await (await CatalogSetup.StartAsync(await _api.SignInAsOwnerAsync())).ThirtyOneVariantsAsync();
        await _api.SellOutAsync([.. variants]);
        var (dress, scarf, bag, told) = (variants[0], variants[1], variants[2], variants[3]);
        var shopper = await SignedInAsync();
        await _api.WaitAsync(CustomerSignIn.Mobile, [dress, scarf, told]);
        await _api.SetAlertsAsync(AlertState.Sent, _api.Clock.UtcNow, told);
        await _api.WaitAsync(NewMobile, [scarf, bag], Language.En); // She asked with this number as a guest.
        await _api.WaitAsync("01234567890", [dress]);

        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        (await ConfirmAsync(shopper, await SendAsync(shopper, NewMobile))).Ok();

        const string New = "+201198765432";
        Assert.Equal(
            [(dress, New, Language.Ar), (told, New, Language.Ar), (scarf, New, Language.En), (bag, New, Language.En), (dress, "+201234567890", Language.Ar)],
            (await _api.AlertsAsync()).Select(alert => (alert.VariantId, alert.Phone.Value, alert.Locale)));
        var product = await _api.WithDbAsync(db => db.ProductVariants.Where(variant => variant.Id == dress).Select(variant => variant.ProductId).SingleAsync(Token));
        Assert.Equal([dress, scarf, bag], (await shopper.WaitsForAsync(product)).Variants);
    }

    [Fact]
    public async Task That_a_number_is_taken_is_said_only_after_its_code()
    {
        await new Shopper(_api).SignInAsync(_api, _messages, NewMobile);
        var shopper = await SignedInAsync();
        var other = await SignedInAsync();
        _api.Clock.Advance(TimeSpan.FromMinutes(1));

        var challenge = await SendAsync(shopper, NewMobile);
        (await ConfirmAsync(shopper, challenge, _messages.WrongCode)).Refused(HttpStatusCode.BadRequest, "OTP_INVALID");
        (await ConfirmAsync(shopper, challenge)).Refused(HttpStatusCode.Conflict, "PHONE_TAKEN");

        Assert.Equal("+201012345678", (await shopper.ProfileAsync()).Ok().Text("phone"));
        (await other.ProfileAsync()).Ok();
        Assert.Empty(_messages.Alerts);
    }

    [Fact]
    public async Task A_code_works_only_for_who_asked_and_for_what_it_was_sent()
    {
        var stranger = new Shopper(_api);
        await stranger.SignInAsync(_api, _messages, "01234567890");
        var shopper = await SignedInAsync();
        var challenge = await SendAsync(shopper, NewMobile);

        (await ConfirmAsync(stranger, challenge)).Refused(HttpStatusCode.Gone, "OTP_EXPIRED");
        (await stranger.SendAsync(HttpMethod.Post, "/me/deletion", new { challengeId = challenge, code = _messages.Code }))
            .Refused(HttpStatusCode.Gone, "OTP_EXPIRED");
        (await shopper.SendAsync(HttpMethod.Post, "/me/deletion", new { challengeId = challenge, code = _messages.Code }))
            .Refused(HttpStatusCode.Gone, "OTP_EXPIRED");
        (await new Shopper(_api).VerifyAsync(challenge, _messages.Code)).Refused(HttpStatusCode.Gone, "OTP_EXPIRED");

        // A code to sign in with changes no phone either.
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var signIn = (await new Shopper(_api).SendCodeAsync("01555555555")).Ok().Text("challengeId");
        (await ConfirmAsync(shopper, signIn)).Refused(HttpStatusCode.Gone, "OTP_EXPIRED");

        Assert.Equal(2, await _api.WithDbAsync(db => db.Customers.CountAsync(customer => customer.DeletedAt == null, Token)));
        (await ConfirmAsync(shopper, "")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    [Theory]
    [InlineData("", "PHONE_INVALID")]
    [InlineData("0223456789", "PHONE_NOT_EGYPTIAN")]
    [InlineData("+201012345678", "VALIDATION_FAILED")] // Her own number.
    public async Task No_code_goes_to_a_number_she_cannot_change_to(string phone, string code)
    {
        var shopper = await SignedInAsync();
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var before = _messages.Code;

        (await shopper.SendAsync(HttpMethod.Post, "/me/phone/code", new { newPhone = phone })).Refused(HttpStatusCode.BadRequest, code);

        Assert.Equal(before, _messages.Code);
    }

    [Fact]
    public async Task Her_codes_count_with_all_others()
    {
        var shopper = await SignedInAsync();
        await SendAsync(shopper, NewMobile);

        var again = await shopper.SendAsync(HttpMethod.Post, "/me/phone/code", new { newPhone = NewMobile });
        again.Refused(HttpStatusCode.TooManyRequests, "OTP_COOLDOWN");
        Assert.Equal("60", again.Text("retryAfterSeconds"));

        // A message that could not be sent does not make her wait.
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        _messages.Fails = true;
        (await shopper.SendAsync(HttpMethod.Post, "/me/phone/code", new { newPhone = NewMobile }))
            .Refused(HttpStatusCode.BadGateway, "OTP_PROVIDER_FAILED");
        _messages.Fails = false;
        await SendAsync(shopper, NewMobile);
    }

    [Fact]
    public async Task The_change_stays_when_the_old_number_cannot_be_told()
    {
        var shopper = await SignedInAsync();
        var challenge = await SendAsync(shopper, NewMobile);
        _messages.AlertFails = true;

        (await ConfirmAsync(shopper, challenge)).Ok();

        Assert.Single(_messages.Alerts);
        Assert.Equal("+201198765432", (await shopper.ProfileAsync()).Ok().Text("phone"));
    }

    private async Task<Shopper> SignedInAsync()
    {
        var shopper = new Shopper(_api);
        await shopper.SignInAsync(_api, _messages);
        return shopper;
    }

    private static async Task<string?> SendAsync(Shopper shopper, string newPhone)
    {
        var sent = (await shopper.SendAsync(HttpMethod.Post, "/me/phone/code", new { newPhone })).Ok();
        Assert.Equal(("60", "300"), (sent.Text("resendAfterSeconds"), sent.Text("expiresInSeconds")));
        return sent.Text("challengeId");
    }

    private Task<Answer> ConfirmAsync(Shopper shopper, string? challengeId, string? code = null) =>
        shopper.SendAsync(HttpMethod.Post, "/me/phone", new { challengeId, code = code ?? _messages.Code });

    private static void AssertProfile(
        Answer profile, string fullName, string phone, string dateOfBirth, string gender, string? email, string preferredLocale)
    {
        Assert.Equal(
            ["dateOfBirth", "email", "fullName", "gender", "phone", "preferredLocale"],
            profile.Json.EnumerateObject().Select(property => property.Name).Order(StringComparer.Ordinal));
        Assert.Equal((fullName, phone, dateOfBirth), (profile.Text("fullName"), profile.Text("phone"), profile.Text("dateOfBirth")));
        Assert.Equal((gender, preferredLocale), (profile.Text("gender"), profile.Text("preferredLocale")));
        Assert.Equal(email, profile.Json.GetProperty("email").GetString());
    }

    private void AssertNothingPersonalInTheLogs()
    {
        var logs = string.Join('\n', _logs.Everything());
        Assert.Contains("/api/v1/me/phone", logs, StringComparison.Ordinal); // They were captured.
        string[] personal = [CustomerSignIn.Mobile[1..], NewMobile[1..], _messages.Code, CustomerSignIn.Name, CustomerSignIn.Email];
        Assert.All(personal, value => Assert.DoesNotContain(value, logs, StringComparison.OrdinalIgnoreCase));
    }

    private Task<Customer> CustomerAsync() => _api.WithDbAsync(db => db.Customers.AsNoTracking().SingleAsync(Token));
}
