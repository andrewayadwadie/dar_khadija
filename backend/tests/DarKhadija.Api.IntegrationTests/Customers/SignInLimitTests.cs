using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions.Auth;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>T014 (FR-002, FR-002a, FR-010): how often codes are sent and tried, and that she is told how long to wait.</summary>
public sealed class SignInLimitTests(Backing backing) : IAsyncLifetime
{
    private readonly FakeOtpSender _messages = new();

    private AdminApi _api = null!;

    public async ValueTask InitializeAsync() => _api = await AdminApi.StartAsync(
        backing,
        services: services => services.AddSingleton<IOtpSender>(_messages),
        settings: new() { ["Otp:AttemptsPer10Minutes"] = "5", ["Otp:SendsPerAddress"] = "7", ["Otp:SendsPerHour"] = "9" });

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task A_phone_waits_a_minute_and_gets_five_codes_an_hour()
    {
        for (var sent = 0; sent < 5; sent++)
        {
            (await new Shopper(_api).SendCodeAsync()).Ok();
            Refused(await new Shopper(_api).SendCodeAsync(), "OTP_COOLDOWN", TimeSpan.FromMinutes(1));
            _api.Clock.Advance(TimeSpan.FromMinutes(1));
        }

        Refused(await new Shopper(_api).SendCodeAsync(), "OTP_RATE_LIMITED", TimeSpan.FromMinutes(55));
        _api.Clock.Advance(TimeSpan.FromMinutes(55));
        (await new Shopper(_api).SendCodeAsync()).Ok();
    }

    [Fact]
    public async Task An_address_gets_a_limited_number_of_codes_an_hour()
    {
        await new Shopper(_api).SignInAsync(_api, _messages); // Customers may use all of the shop's codes.
        for (var sent = 1; sent < 6; sent++)
        {
            (await new Shopper(_api).SendCodeAsync($"0100000000{sent}")).Ok();
        }

        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        (await new Shopper(_api).SendCodeAsync()).Ok();
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        Refused(await new Shopper(_api).SendCodeAsync(), "OTP_RATE_LIMITED", TimeSpan.FromMinutes(58));
        (await new Shopper(_api, "10.1.0.2").SendCodeAsync()).Ok();
    }

    [Fact]
    public async Task The_last_third_of_the_shops_codes_is_for_customers()
    {
        await new Shopper(_api).SignInAsync(_api, _messages);
        for (var sent = 1; sent < 6; sent++)
        {
            (await new Shopper(_api, $"10.1.0.{sent}").SendCodeAsync($"0100000000{sent}")).Ok();
        }

        (await new Shopper(_api).SendCodeAsync("01000000009")).Refused(HttpStatusCode.ServiceUnavailable, "OTP_BUSY");
        for (var sent = 0; sent < 3; sent++)
        {
            _api.Clock.Advance(TimeSpan.FromMinutes(1));
            (await new Shopper(_api).SendCodeAsync()).Ok();
        }

        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        (await new Shopper(_api, "10.1.0.9").SendCodeAsync()).Refused(HttpStatusCode.ServiceUnavailable, "OTP_BUSY");
    }

    [Fact]
    public async Task Codes_and_registrations_of_one_address_are_counted_together()
    {
        for (var tried = 0; tried < 4; tried++)
        {
            (await new Shopper(_api).VerifyAsync("unknown", "123456")).Refused(HttpStatusCode.Gone, "OTP_EXPIRED");
        }

        (await new Shopper(_api).RegisterAsync("unknown")).Refused(HttpStatusCode.Gone, "REGISTRATION_EXPIRED");
        foreach (var refused in new[] { await new Shopper(_api).VerifyAsync("unknown", "123456"), await new Shopper(_api).RegisterAsync("unknown") })
        {
            refused.Refused(HttpStatusCode.TooManyRequests, "RATE_LIMITED");
            Assert.InRange(refused.RetryAfter!.Value, TimeSpan.FromSeconds(1), TimeSpan.FromMinutes(10));
            Assert.Equal($"{refused.RetryAfter.Value.TotalSeconds}", refused.Text("retryAfterSeconds"));
        }

        (await new Shopper(_api, "10.1.0.2").VerifyAsync("unknown", "123456")).Refused(HttpStatusCode.Gone, "OTP_EXPIRED");
    }

    private static void Refused(Answer answer, string code, TimeSpan wait)
    {
        answer.Refused(HttpStatusCode.TooManyRequests, code);
        Assert.Equal(wait, answer.RetryAfter);
        Assert.Equal($"{wait.TotalSeconds}", answer.Text("retryAfterSeconds"));
    }
}
