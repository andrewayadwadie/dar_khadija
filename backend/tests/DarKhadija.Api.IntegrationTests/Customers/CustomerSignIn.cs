using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>In place of WhatsApp: remembers the last code.</summary>
internal sealed class FakeOtpSender : IOtpSender
{
    public string Code { get; private set; } = "";

    public string WrongCode => Code == "000000" ? "000001" : "000000";

    /// <summary>Where the last code went.</summary>
    public string? Phone { get; private set; }

    public Language? Language { get; private set; }

    public bool Fails { get; set; }

    /// <summary>The old numbers that were told about a change, and in which language.</summary>
    public List<(string Phone, Language Language)> Alerts { get; } = [];

    public bool AlertFails { get; set; }

    public Task<Result<Unit>> SendCodeAsync(PhoneNumber phone, string code, Language language, CancellationToken cancellationToken)
    {
        (Phone, Code, Language) = (phone.Value, code, language);
        return Task.FromResult<Result<Unit>>(Fails ? CustomerErrors.OtpProviderFailed : new Unit());
    }

    public Task<Result<Unit>> SendPhoneChangedAsync(PhoneNumber oldPhone, Language language, CancellationToken cancellationToken)
    {
        Alerts.Add((oldPhone.Value, language));
        return Task.FromResult<Result<Unit>>(AlertFails ? CustomerErrors.OtpProviderFailed : new Unit());
    }
}

/// <summary>The steps of signing in, as the storefront calls them.</summary>
internal static class CustomerSignIn
{
    public const string Mobile = "01012345678";

    public const string Name = "Mona Registers";

    public const string Email = "mona.registers@example.com";

    public const string Birthday = "1998-04-02";

    public static Task<Answer> SendCodeAsync(this Shopper shopper, string phone = Mobile) =>
        shopper.SendAsync(HttpMethod.Post, "/auth/otp/send", new { phone, locale = "Ar" });

    public static Task<Answer> VerifyAsync(this Shopper shopper, string? challengeId, string code) =>
        shopper.SendAsync(HttpMethod.Post, "/auth/otp/verify", new { challengeId, code });

    public static Task<Answer> RegisterAsync(
        this Shopper shopper, string? registrationToken, bool agreedToTerms = false, string dateOfBirth = Birthday, string fullName = Name) =>
        shopper.SendAsync(HttpMethod.Post, "/auth/register", new
        {
            registrationToken, fullName, dateOfBirth, gender = "Female", email = Email, locale = "Ar", agreedToTerms,
        });

    /// <summary>What her browser does by itself when it is told SESSION_ENDED.</summary>
    public static Task<Answer> RenewAsync(this Shopper shopper) => shopper.SendAsync(HttpMethod.Post, "/auth/refresh");

    public static Task<Answer> LogOutAsync(this Shopper shopper) => shopper.SendAsync(HttpMethod.Post, "/auth/logout");

    public static Task<Answer> ProfileAsync(this Shopper shopper) => shopper.SendAsync(HttpMethod.Get, "/me");

    /// <summary>Sends a code and gives the right one back. The answer is the one to the code.</summary>
    public static async Task<Answer> ProveAsync(this Shopper shopper, FakeOtpSender messages, string phone = Mobile)
    {
        var challenge = (await shopper.SendCodeAsync(phone)).Ok().Text("challengeId");
        return (await shopper.VerifyAsync(challenge, messages.Code)).Ok();
    }

    /// <summary>
    /// Signs her in, and registers her when the phone has no account. A minute passes first, because a phone gets a
    /// code only once a minute.
    /// </summary>
    public static async Task<Answer> SignInAsync(this Shopper shopper, AdminApi api, FakeOtpSender messages, string phone = Mobile)
    {
        api.Clock.Advance(TimeSpan.FromMinutes(1));
        var answer = await shopper.ProveAsync(messages, phone);
        if (answer.Text("status") == "registrationRequired")
        {
            answer = (await shopper.RegisterAsync(answer.Text("registrationToken"))).Ok();
        }

        Assert.Equal("signedIn", answer.Text("status"));
        return answer;
    }
}
