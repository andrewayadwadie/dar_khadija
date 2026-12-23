using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using Microsoft.Extensions.Caching.StackExchangeRedis;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Serilog.Core;
using StackExchange.Redis;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>T005: codes, how often one may be sent, and registration tokens (010, FR-002, FR-002a, FR-010, SC-003).</summary>
public sealed class OtpStoreTests(Backing backing) : IAsyncLifetime
{
    private const string Address = "41.0.0.1";

    private static readonly PhoneNumber Phone = Mobile(1);

    private readonly LogCapture _logs = new();
    private AdminApi _api = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private IOtpStore Codes => _api.Services.GetRequiredService<IOtpStore>();

    private IRegistrationStore Registrations => _api.Services.GetRequiredService<IRegistrationStore>();

    public async ValueTask InitializeAsync() => _api = await StartAsync();

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task The_right_code_works_once()
    {
        var issued = await IssueAsync();
        Assert.True(OtpPolicy.IsCode(issued.Code));

        Assert.Equal(Phone, (await CheckAsync(issued.ChallengeId, issued.Code)).Value);

        AssertExpired(await CheckAsync(issued.ChallengeId, issued.Code));
    }

    [Fact]
    public async Task Two_checks_at_once_let_one_through()
    {
        var issued = await IssueAsync();

        var results = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => CheckAsync(issued.ChallengeId, issued.Code)));

        Assert.Single(results, result => result.IsSuccess);
    }

    [Fact]
    public async Task The_fifth_wrong_try_ends_the_code()
    {
        var issued = await IssueAsync();
        var wrong = WrongFor(issued.Code);

        for (var left = 4; left > 0; left--)
        {
            var refused = await CheckAsync(issued.ChallengeId, wrong);
            Assert.Equal(("OTP_INVALID", ErrorType.Validation, left), (refused.Error.Code, refused.Error.Type, refused.Error.AttemptsLeft));
        }

        var last = await CheckAsync(issued.ChallengeId, wrong);
        Assert.Equal(("OTP_LOCKED", ErrorType.Gone), (last.Error.Code, last.Error.Type));
        AssertExpired(await CheckAsync(issued.ChallengeId, issued.Code));
    }

    [Fact]
    public async Task Many_wrong_tries_at_once_get_no_more_than_five()
    {
        var issued = await IssueAsync();

        var results = await Task.WhenAll(Enumerable.Range(0, 20).Select(_ => CheckAsync(issued.ChallengeId, WrongFor(issued.Code))));

        Assert.Equal(4, results.Count(result => result.Error.Code == "OTP_INVALID"));
        Assert.Single(results, result => result.Error.Code == "OTP_LOCKED");
    }

    [Fact]
    public async Task A_code_lives_five_minutes()
    {
        var issued = await IssueAsync();
        var second = await IssueAsync();

        _api.Clock.Advance(TimeSpan.FromMinutes(5) - TimeSpan.FromSeconds(1));
        Assert.True((await CheckAsync(issued.ChallengeId, issued.Code)).IsSuccess);

        _api.Clock.Advance(TimeSpan.FromSeconds(1));
        AssertExpired(await CheckAsync(second.ChallengeId, second.Code));
    }

    [Fact]
    public async Task A_code_works_only_for_its_purpose_and_its_customer()
    {
        var issued = await Codes.IssueAsync(new OtpChallenge(Phone, OtpPurpose.ChangePhone, 7), Token);

        AssertExpired(await Codes.CheckAsync(issued.ChallengeId, issued.Code, OtpPurpose.SignIn, null, Token));
        AssertExpired(await Codes.CheckAsync(issued.ChallengeId, issued.Code, OtpPurpose.DeleteAccount, 7, Token));
        AssertExpired(await Codes.CheckAsync(issued.ChallengeId, issued.Code, OtpPurpose.ChangePhone, 8, Token));

        Assert.Equal(Phone, (await Codes.CheckAsync(issued.ChallengeId, issued.Code, OtpPurpose.ChangePhone, 7, Token)).Value);
    }

    [Fact]
    public async Task A_code_of_one_challenge_does_not_open_another()
    {
        var first = await IssueAsync();
        var second = await IssueAsync();
        Assert.SkipWhen(first.Code == second.Code, "One time in a million both codes are the same.");

        Assert.Equal("OTP_INVALID", (await CheckAsync(second.ChallengeId, first.Code)).Error.Code);
    }

    [Fact]
    public async Task Redis_holds_nothing_readable_but_the_phone_inside_the_challenge()
    {
        var issued = await IssueAsync();
        Assert.True((await CountAsync(Phone)).IsSuccess);
        var registration = await Registrations.IssueAsync(Phone, Token);

        var redis = Shopper.Redis(_api);
        var keys = await KeysAsync();
        Assert.Equal(6, keys.Count); // The challenge, the cooldown, three counters and the registration.
        foreach (var key in keys)
        {
            var fields = await redis.KeyTypeAsync(key) == RedisType.Hash ? await redis.HashGetAllAsync(key) : [];
            var values = fields.Length > 0
                ? fields.Select(field => field.Value.ToString())
                : [(await redis.StringGetAsync(key)).ToString()];
            var text = string.Join(' ', values);
            var name = key.ToString();

            Assert.DoesNotContain(issued.Code, text.Split(' '));
            Assert.DoesNotContain(Phone.Value[3..], name, StringComparison.Ordinal);
            Assert.DoesNotContain(Address, name + text, StringComparison.Ordinal);
            Assert.DoesNotContain(issued.ChallengeId, name + text, StringComparison.Ordinal);
            Assert.DoesNotContain(registration, name + text, StringComparison.Ordinal);
            var mayNamePhone = name.Contains("register:", StringComparison.Ordinal) || fields.Any(field => field.Name == "phone");
            Assert.Equal(mayNamePhone, text.Contains(Phone.Value[3..], StringComparison.Ordinal));
            Assert.InRange((await redis.KeyTimeToLiveAsync(key))!.Value, TimeSpan.FromSeconds(50), TimeSpan.FromHours(1));
        }
    }

    [Fact]
    public async Task A_phone_waits_60_seconds_between_codes()
    {
        Assert.True((await CountAsync(Phone)).IsSuccess);

        _api.Clock.Advance(TimeSpan.FromSeconds(20));
        AssertWait("OTP_COOLDOWN", TimeSpan.FromSeconds(40), await CountAsync(Phone, "41.0.0.2"));
        Assert.True((await CountAsync(Mobile(2))).IsSuccess);

        _api.Clock.Advance(TimeSpan.FromSeconds(40));
        Assert.True((await CountAsync(Phone)).IsSuccess);
    }

    [Fact]
    public async Task A_phone_gets_five_codes_an_hour()
    {
        for (var send = 0; send < 5; send++)
        {
            Assert.True((await CountAsync(Phone, $"41.0.1.{send}")).IsSuccess);
            _api.Clock.Advance(TimeSpan.FromMinutes(1));
        }

        AssertWait("OTP_RATE_LIMITED", TimeSpan.FromMinutes(55), await CountAsync(Phone));

        _api.Clock.Advance(TimeSpan.FromMinutes(55));
        Assert.True((await CountAsync(Phone)).IsSuccess);
    }

    [Fact]
    public async Task An_address_gets_thirty_codes_an_hour()
    {
        for (var send = 0; send < 30; send++)
        {
            Assert.True((await CountAsync(Mobile(send))).IsSuccess);
        }

        AssertWait("OTP_RATE_LIMITED", TimeSpan.FromHours(1), await CountAsync(Mobile(30)));
        Assert.True((await CountAsync(Mobile(30), "41.0.0.2")).IsSuccess); // The refusal counted nothing for the phone.
    }

    [Fact]
    public async Task Sends_at_once_never_pass_a_limit()
    {
        var results = await Task.WhenAll(Enumerable.Range(0, 60).Select(send => CountAsync(Mobile(send))));

        Assert.Equal(30, results.Count(result => result.IsSuccess));
    }

    [Fact]
    public async Task The_last_third_of_the_shops_codes_is_kept_for_customers()
    {
        await using var api = await StartAsync(new() { ["Otp:SendsPerHour"] = "9" });
        for (var send = 0; send < 6; send++)
        {
            Assert.Equal(0, ErrorsLogged());
            Assert.True((await CountAsync(Mobile(send), $"41.0.2.{send}", api: api)).IsSuccess);
        }

        Assert.Equal(1, ErrorsLogged());
        AssertBusy(await CountAsync(Mobile(50), "41.0.3.1", api: api));

        for (var send = 6; send < 9; send++)
        {
            Assert.True((await CountAsync(Mobile(send), $"41.0.2.{send}", forCustomer: true, api)).IsSuccess);
        }

        Assert.Equal(2, ErrorsLogged());
        AssertBusy(await CountAsync(Mobile(51), "41.0.3.2", forCustomer: true, api));
        Assert.Equal(2, ErrorsLogged());

        api.Clock.Advance(TimeSpan.FromHours(1));
        Assert.True((await CountAsync(Mobile(50), "41.0.3.1", api: api)).IsSuccess);
    }

    [Fact]
    public async Task A_code_that_could_not_be_sent_is_given_back_to_the_phone_only()
    {
        await using var api = await StartAsync(new() { ["Otp:SendsPerHour"] = "9" });
        var limits = api.Services.GetRequiredService<IOtpLimits>();

        for (var send = 0; send < 9; send++)
        {
            // Never a cooldown and never the fifth of the phone, but each one counts for the shop.
            Assert.True((await CountAsync(Phone, forCustomer: true, api: api)).IsSuccess);
            await limits.GiveBackAsync(Phone, Token);
        }

        AssertBusy(await CountAsync(Phone, forCustomer: true, api: api));
        api.Clock.Advance(TimeSpan.FromHours(1));
        await limits.GiveBackAsync(Phone, Token); // Nothing left to give back, so no extra send.
        for (var send = 0; send < 5; send++)
        {
            Assert.True((await CountAsync(Phone, forCustomer: true, api: api)).IsSuccess);
            api.Clock.Advance(TimeSpan.FromMinutes(1));
        }

        Assert.Equal("OTP_RATE_LIMITED", (await CountAsync(Phone, forCustomer: true, api: api)).Error.Code);
    }

    [Fact]
    public async Task A_registration_token_works_once_and_for_15_minutes()
    {
        var token = await Registrations.IssueAsync(Phone, Token);
        var late = await Registrations.IssueAsync(Phone, Token);

        _api.Clock.Advance(TimeSpan.FromMinutes(15) - TimeSpan.FromSeconds(1));
        var results = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => Registrations.TakeAsync(token, Token)));
        Assert.Equal(Phone, Assert.Single(results, result => result.IsSuccess).Value);
        Assert.All(results.Where(result => result.IsFailure), AssertRegistrationExpired);

        _api.Clock.Advance(TimeSpan.FromSeconds(1));
        AssertRegistrationExpired(await Registrations.TakeAsync(late, Token));
        AssertRegistrationExpired(await Registrations.TakeAsync("made-up", Token));
    }

    private static PhoneNumber Mobile(int number) => PhoneNumber.CreateEgyptianMobile($"010{number:D8}").Value;

    private static string WrongFor(string code) => (code[0] == '9' ? '0' : (char)(code[0] + 1)) + code[1..];

    private static void AssertExpired(Result<PhoneNumber> result) =>
        Assert.Equal(("OTP_EXPIRED", ErrorType.Gone), (result.Error.Code, result.Error.Type));

    private static void AssertRegistrationExpired(Result<PhoneNumber> result) =>
        Assert.Equal(("REGISTRATION_EXPIRED", ErrorType.Gone), (result.Error.Code, result.Error.Type));

    private static void AssertBusy(Result result) =>
        Assert.Equal(("OTP_BUSY", ErrorType.Unavailable), (result.Error.Code, result.Error.Type));

    private static void AssertWait(string code, TimeSpan wait, Result result) =>
        Assert.Equal((code, ErrorType.RateLimited, wait), (result.Error.Code, result.Error.Type, result.Error.RetryAfter));

    private async Task<AdminApi> StartAsync(Dictionary<string, string>? settings = null) => await AdminApi.StartAsync(
        backing, services: services => services.AddSingleton<ILogEventSink>(_logs), settings: settings);

    private Task<IssuedOtp> IssueAsync() => Codes.IssueAsync(new OtpChallenge(Phone, OtpPurpose.SignIn, null), Token);

    private Task<Result<PhoneNumber>> CheckAsync(string challengeId, string code) =>
        Codes.CheckAsync(challengeId, code, OtpPurpose.SignIn, null, Token);

    private async Task<Result> CountAsync(
        PhoneNumber phone, string address = Address, bool forCustomer = false, AdminApi? api = null) =>
        await (api ?? _api).Services.GetRequiredService<IOtpLimits>().CountSendAsync(phone, address, forCustomer, Token);

    private int ErrorsLogged() => _logs.Everything().Count(line => line.Contains("sign-in codes", StringComparison.Ordinal));

    private async Task<List<RedisKey>> KeysAsync()
    {
        var multiplexer = _api.Services.GetRequiredService<IConnectionMultiplexer>();
        var prefix = _api.Services.GetRequiredService<IOptions<RedisCacheOptions>>().Value.InstanceName;
        var keys = new List<RedisKey>();
        await foreach (var key in multiplexer.GetServers()[0].KeysAsync(pattern: prefix + "*").WithCancellation(Token))
        {
            keys.Add(key);
        }

        return keys;
    }
}
