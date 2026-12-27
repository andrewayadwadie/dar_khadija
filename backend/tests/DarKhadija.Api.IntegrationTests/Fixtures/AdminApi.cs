using System.Net;
using System.Text.Json;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.StackExchangeRedis;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using OtpNet;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

public sealed class FakeClock : IClock
{
    public DateTime UtcNow { get; set; } = new(2026, 12, 15, 8, 30, 0, DateTimeKind.Utc);

    public void Advance(TimeSpan time) => UtcNow += time;
}

/// <summary>The API as in production, with its own migrated database, a clock to move, and admins to sign in.</summary>
public sealed class AdminApi : IAsyncDisposable
{
    public const string Password = "Quiet-Lantern-42";

    public const string OwnerEmail = "owner@example.com";

    public const string ImagesAddress = "https://images.example.com";

    private readonly TestDatabase _database;
    private readonly ApiFactory _factory;
    private int _browsers;

    private AdminApi(
        TestDatabase database, string redis, Action<IServiceCollection>? services, Dictionary<string, string>? settings)
    {
        _database = database;
        _factory = new ApiFactory(database.ConnectionString, redis)
        {
            EnvironmentName = Environments.Production,
            Settings = new Dictionary<string, string>(settings ?? [])
            {
                ["Storage:LocalFolder"] = UploadsFolder,
                ["Storage:PublicAddress"] = ImagesAddress,
            },
            TestServices = all =>
            {
                all.AddSingleton<IClock>(Clock);
                all.AddSingleton<IHumanVerifier>(Humans);
                all.AddSingleton<IStartupFilter, CallerAddress>();
                WhatsApp.Use(all);

                // Tests share one Redis, but each has its own database and so its own answers.
                all.PostConfigure<RedisCacheOptions>(options => options.InstanceName = $"dk:{Guid.NewGuid():N}:");
                services?.Invoke(all);
            },
        };
    }

    public FakeClock Clock { get; } = new();

    internal FakeHumanVerifier Humans { get; } = new();

    /// <summary>Every code and message, unless a test puts another <see cref="IOtpSender"/> in place.</summary>
    internal FakeWhatsApp WhatsApp { get; } = new();

    public string UploadsFolder { get; } = Path.Combine(Path.GetTempPath(), $"dk-uploads-{Guid.NewGuid():N}");

    public string ConnectionString => _database.ConnectionString;

    public IServiceProvider Services => _factory.Services;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public static async Task<AdminApi> StartAsync(
        Backing backing, string? redis = null, Action<IServiceCollection>? services = null,
        Dictionary<string, string>? settings = null)
    {
        ArgumentNullException.ThrowIfNull(backing);
        var api = new AdminApi(backing.NewDatabase(), redis ?? backing.Redis, services, settings);
        await api.WithDbAsync(async db =>
        {
            await db.Database.MigrateAsync(Token);
            return true;
        });
        return api;
    }

    public async ValueTask DisposeAsync()
    {
        await _factory.DisposeAsync();
        await _database.DisposeAsync();
        if (Directory.Exists(UploadsFolder))
        {
            Directory.Delete(UploadsFolder, recursive: true);
        }
    }

    /// <summary>A caller with its own cookies and, unless given, its own address.</summary>
    public Browser NewBrowser(string? ip = null) =>
        new(_factory.Server.CreateClient(), ip ?? $"10.0.{Interlocked.Increment(ref _browsers)}.1");

    public HttpClient CreateShopperClient(string ip = "10.1.0.1")
    {
        var client = _factory.Server.CreateClient();
        client.DefaultRequestHeaders.Add(Browser.AddressHeader, ip);
        return client;
    }

    /// <summary>GET /api/v1… as a shopper, whom nobody knows.</summary>
    public async Task<JsonElement> ReadPublicAsync(string path, string? acceptLanguage = null)
    {
        using var client = _factory.Server.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/v1" + path);
        if (acceptLanguage is not null)
        {
            request.Headers.Add("Accept-Language", acceptLanguage);
        }

        using var response = await client.SendAsync(request, Token);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return JsonSerializer.Deserialize<JsonElement>(await response.Content.ReadAsStringAsync(Token));
    }

    /// <summary>The same, for an address that answers with an error.</summary>
    public async Task<(HttpStatusCode Status, string? Code)> ReadPublicFailureAsync(string path)
    {
        using var client = _factory.Server.CreateClient();
        using var response = await client.GetAsync(new Uri("/api/v1" + path, UriKind.Relative), Token);
        var problem = JsonSerializer.Deserialize<JsonElement>(await response.Content.ReadAsStringAsync(Token));
        return (response.StatusCode, problem.GetProperty("code").GetString());
    }

    public Task<int> AddOwnerAsync() => AddAdminAsync(OwnerEmail, AdminRole.Owner);

    /// <summary>Straight into the database, with <see cref="Password"/>.</summary>
    public Task<int> AddAdminAsync(string email, AdminRole role, bool mustChangePassword = false) =>
        SaveAsync(async db =>
        {
            var hash = Services.GetRequiredService<IPasswordHasher>().Hash(Password);
            var admin = new AdminUser(email, $"Name of {email}", role, hash, mustChangePassword, Clock.UtcNow);
            db.AdminUsers.Add(admin);
            await db.SaveChangesAsync(Token);
            return admin.Id;
        });

    public async Task<Browser> SignInAsync(string email, string password = Password)
    {
        var browser = NewBrowser();
        var answer = await browser.LoginAsync(email, password);
        Assert.True(answer.Text("step") == "SignedIn", $"{(int)answer.Status} {answer.Body}");
        return browser;
    }

    public async Task<Browser> SignInAsOwnerAsync()
    {
        await AddOwnerAsync();
        return await SignInAsync(OwnerEmail);
    }

    /// <summary>Turns two-factor sign-in on through the API.</summary>
    public async Task<Authenticator> TurnOnTwoFactorAsync(Browser browser)
    {
        ArgumentNullException.ThrowIfNull(browser);
        var setup = (await browser.PostAsync("/auth/2fa/setup", new { })).Ok();
        var app = new Authenticator(setup.Text("key")!, Clock);
        var confirmed = (await browser.PostAsync("/auth/2fa/confirm", new { code = app.Code() })).Ok();
        app.RecoveryCodes = [.. confirmed.Json.GetProperty("recoveryCodes").EnumerateArray().Select(code => code.GetString()!)];
        Clock.Advance(TimeSpan.FromSeconds(30)); // The same code never works twice.
        return app;
    }

    public async Task<T> WithDbAsync<T>(Func<AppDbContext, Task<T>> use)
    {
        ArgumentNullException.ThrowIfNull(use);
        await using var scope = Services.CreateAsyncScope();
        return await use(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    public Task<T> SaveAsync<T>(Func<AppDbContext, Task<T>> write) => WithDbAsync(async db =>
        (await db.ExecuteInTransactionAsync<T>(async _ => await write(db), Token)).Value);

    public Task<AdminUser> FindAdminAsync(string email) =>
        WithDbAsync(db => db.AdminUsers.AsNoTracking().SingleAsync(admin => admin.Email == email, Token));

    public Task<List<AuditLog>> AuditAsync(string? action = null) => WithDbAsync(db => db.AuditLogs.AsNoTracking()
        .Where(entry => action == null || entry.Action == action).OrderBy(entry => entry.Id).ToListAsync(Token));

    /// <summary>The security entries already tell when, so no entry repeats the dates of the profile.</summary>
    public async Task AssertNoProfileDatesInAuditAsync() => Assert.All(await AuditAsync(), entry =>
    {
        Assert.DoesNotContain("passwordChangedAt", entry.ChangesJson ?? "", StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("twoFactorEnabledAt", entry.ChangesJson ?? "", StringComparison.OrdinalIgnoreCase);
    });

    /// <summary>The test server has no network, so the address comes from a header.</summary>
    private sealed class CallerAddress : IStartupFilter
    {
        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
        {
            app.Use((context, rest) =>
            {
                if (IPAddress.TryParse(context.Request.Headers[Browser.AddressHeader].ToString(), out var address))
                {
                    context.Connection.RemoteIpAddress = address;
                }

                return rest(context);
            });
            next(app);
        };
    }
}

/// <summary>An authenticator app on a phone whose clock can be wrong.</summary>
public sealed class Authenticator(string key, FakeClock clock)
{
    private readonly Totp _totp = new(Base32Encoding.ToBytes(key));

    public IReadOnlyList<string> RecoveryCodes { get; set; } = [];

    public string Code(int stepsAway = 0) => _totp.ComputeTotp(clock.UtcNow.AddSeconds(30 * stepsAway));

    /// <summary>Six digits that are wrong now and one step either side.</summary>
    public string WrongCode()
    {
        string[] right = [Code(-1), Code(), Code(1)];
        return Enumerable.Range(0, 10).Select(digit => new string((char)('0' + digit), 6)).First(code => !right.Contains(code));
    }
}

public sealed record Answer(
    HttpStatusCode Status, JsonElement Json, string Body, IReadOnlyList<string> SetCookies, string? CacheControl, TimeSpan? RetryAfter = null)
{
    public string? Code => Text("code");

    public string? Text(string name) =>
        Json.ValueKind == JsonValueKind.Object && Json.TryGetProperty(name, out var value) ? value.ToString() : null;

    public Answer Ok()
    {
        Assert.True((int)Status is 200 or 204, $"{(int)Status} {Body}");
        return this;
    }

    public Answer Created()
    {
        Assert.True(Status == HttpStatusCode.Created, $"{(int)Status} {Body}");
        return this;
    }

    public void Refused(HttpStatusCode status, string code)
    {
        Assert.Equal(code, Code);
        Assert.Equal(status, Status);
        Assert.Equal(code == "AUTH_LOCKED", Text("lockoutEndsAt") is not null); // Only this one says when it ends.
    }

    public void Locked(string endsAt)
    {
        Refused(HttpStatusCode.TooManyRequests, "AUTH_LOCKED");
        Assert.Equal(endsAt, Text("lockoutEndsAt"));
    }
}
