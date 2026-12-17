using System.Collections.Concurrent;
using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests.Settings;

/// <summary>What happens after a command that shoppers can see the result of, tried with a command of its own.</summary>
public sealed class PublicChangesTests(Backing backing) : IAsyncLifetime
{
    private const string Secret = "a-secret-for-this-test";

    private static readonly TimeSpan Patience = TimeSpan.FromSeconds(30);

    private readonly Storefront _storefront = new();
    private TestDatabase _database = null!;
    private ServiceProvider _provider = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private CacheSpy Cache => (CacheSpy)_provider.GetRequiredService<ICacheService>();

    public async ValueTask InitializeAsync()
    {
        _database = backing.NewDatabase();
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:Database"] = _database.ConnectionString,
                ["ConnectionStrings:Redis"] = backing.Redis,
                ["Storefront:Address"] = "http://storefront.test",
                ["Storefront:RevalidationSecret"] = Secret,
            })
            .Build();

        var services = new ServiceCollection()
            .AddSingleton<IConfiguration>(configuration)
            .AddLogging()
            .AddApplication(typeof(PublicChangesTests).Assembly)
            .AddInfrastructure()
            .AddDbContext<TestDbContext>((provider, options) => options.UseAppDatabase(provider)) // For other tests' handlers.
            .AddSingleton<ICacheService, CacheSpy>();
        services.AddHttpClient("storefront").ConfigurePrimaryHttpMessageHandler(() => _storefront);
        _provider = services.BuildServiceProvider();

        await using (var scope = _provider.CreateAsyncScope())
        {
            await scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.MigrateAsync(Token);
        }

        foreach (var service in _provider.GetServices<IHostedService>())
        {
            await service.StartAsync(Token);
        }
    }

    public async ValueTask DisposeAsync()
    {
        _storefront.Release();
        foreach (var service in _provider.GetServices<IHostedService>())
        {
            await service.StopAsync(CancellationToken.None);
        }

        await _provider.DisposeAsync();
        await _database.DisposeAsync();
        _storefront.Dispose();
    }

    [Fact]
    public async Task Tags_are_cleared_after_the_commit_and_before_the_answer()
    {
        Assert.True((await SendAsync(new ChangeBrandEmail("new@example.com", ["settings"]))).IsSuccess);

        // The spy reads with its own connection at the moment of clearing, so it sees only what is committed.
        Assert.Equal([("settings", "new@example.com")], Cache.Cleared);
    }

    [Fact]
    public async Task Rolled_back_command_clears_nothing_and_tells_nobody()
    {
        Assert.True((await SendAsync(new ChangeBrandEmail("new@example.com", ["refused"], FailAfterSaving: true))).IsFailure);
        Assert.True((await SendAsync(new ChangeBrandEmail("other@example.com", ["settings"]))).IsSuccess);

        await Eventually.TrueAsync(() => Task.FromResult(!_storefront.Calls.IsEmpty), Patience);
        Assert.Equal(["settings"], Cache.Cleared.Select(cleared => cleared.Tag));
        Assert.DoesNotContain(_storefront.Calls, call => call.Body.Contains("refused", StringComparison.Ordinal));
    }

    [Fact]
    public async Task Command_without_public_changes_clears_nothing()
    {
        Assert.True((await SendAsync(new ChangeBrandEmail("new@example.com", []))).IsSuccess);

        Assert.Empty(Cache.Cleared);
    }

    [Fact]
    public async Task Storefront_gets_a_signed_call_again_after_a_failure()
    {
        _storefront.Answers.Enqueue(HttpStatusCode.InternalServerError);

        Assert.True((await SendAsync(new ChangeBrandEmail("new@example.com", ["settings", "home"]))).IsSuccess);

        await Eventually.TrueAsync(() => Task.FromResult(_storefront.Calls.Count >= 2), Patience);
        Assert.All(_storefront.Calls, call =>
        {
            Assert.Equal("POST http://storefront.test/api/revalidate", call.Target);
            Assert.Equal(["home", "settings"], JsonSerializer.Deserialize<JsonElement>(call.Body).GetProperty("tags")
                .EnumerateArray().Select(tag => tag.GetString()));
            var signed = HMACSHA256.HashData(Encoding.UTF8.GetBytes(Secret), Encoding.UTF8.GetBytes($"{call.Timestamp}.{call.Body}"));
            Assert.Equal(Convert.ToHexStringLower(signed), call.Signature);
            var age = DateTimeOffset.UtcNow - DateTimeOffset.FromUnixTimeSeconds(
                long.Parse(call.Timestamp, CultureInfo.InvariantCulture));
            Assert.InRange(age, TimeSpan.FromSeconds(-5), TimeSpan.FromMinutes(1));
        });
    }

    [Fact]
    public async Task Slow_storefront_does_not_delay_the_save()
    {
        _storefront.Hold();

        Assert.True((await SendAsync(new ChangeBrandEmail("new@example.com", ["settings"]))).IsSuccess);

        // It is back although the storefront has not answered and will not until it is released.
        await Eventually.TrueAsync(() => Task.FromResult(!_storefront.Calls.IsEmpty), Patience);
        Assert.Equal(0, _storefront.Answered);
    }

    [Fact]
    public async Task Storefront_that_refuses_fails_no_save_and_still_hears_of_the_next_one()
    {
        _storefront.Answers.Enqueue(HttpStatusCode.Unauthorized);
        Assert.True((await SendAsync(new ChangeBrandEmail("new@example.com", ["settings"]))).IsSuccess);
        await Eventually.TrueAsync(() => Task.FromResult(_storefront.Answered == 1), Patience);

        Assert.True((await SendAsync(new ChangeBrandEmail("other@example.com", ["home"]))).IsSuccess);

        await Eventually.TrueAsync(
            () => Task.FromResult(_storefront.Calls.Any(call => call.Body.Contains("home", StringComparison.Ordinal))), Patience);
    }

    [Fact]
    public async Task Broken_cache_does_not_fail_the_save()
    {
        Cache.IsBroken = true;

        Assert.True((await SendAsync(new ChangeBrandEmail("new@example.com", ["settings"]))).IsSuccess);

        await Eventually.TrueAsync(() => Task.FromResult(!_storefront.Calls.IsEmpty), Patience);
    }

    private async Task<Result<int>> SendAsync(ChangeBrandEmail command)
    {
        await using var scope = _provider.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<IDispatcher>().SendAsync(command, Token);
    }

    public sealed record ChangeBrandEmail(string Email, IReadOnlyCollection<string> ChangedTags, bool FailAfterSaving = false)
        : ICommand<int>, IPublicChange;

    public sealed class ChangeBrandEmailHandler(AppDbContext db) : ICommandHandler<ChangeBrandEmail, int>
    {
        public async Task<Result<int>> HandleAsync(ChangeBrandEmail command, CancellationToken cancellationToken)
        {
            var settings = await db.SiteSettings.SingleAsync(cancellationToken);
            settings.UpdateContact(settings.ContactVersion, EmailAddress.Create(command.Email).Value, null, null, null, null, DateTime.UtcNow);
            await db.SaveChangesAsync(cancellationToken);
            return command.FailAfterSaving
                ? new Error("EMAIL_REFUSED", "Refused after saving.", ErrorType.Conflict)
                : settings.ContactVersion;
        }
    }

    /// <summary>Remembers what was cleared, and what every other reader saw at that moment.</summary>
    private sealed class CacheSpy(IServiceScopeFactory scopes) : ICacheService
    {
        public List<(string Tag, string? EmailSeen)> Cleared { get; } = [];

        public bool IsBroken { get; set; }

        public Task<T> GetOrCreateAsync<T>(
            string key, Func<CancellationToken, Task<T>> factory, IReadOnlyCollection<string> tags, TimeSpan? expiration,
            CancellationToken cancellationToken) => factory(cancellationToken);

        public async Task InvalidateTagsAsync(IReadOnlyCollection<string> tags, CancellationToken cancellationToken)
        {
            if (IsBroken)
            {
                throw new InvalidOperationException("The cache is broken.");
            }

            await using var scope = scopes.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var settings = await db.SiteSettings.AsNoTracking().SingleAsync(cancellationToken);
            Cleared.AddRange(tags.Select(tag => (tag, settings.BrandEmail?.Value)));
        }
    }

    private sealed record Call(string Target, string Body, string Timestamp, string Signature);

    /// <summary>Stands in for the storefront. Answers 200 unless told otherwise.</summary>
    private sealed class Storefront : HttpMessageHandler
    {
        private TaskCompletionSource _open = Opened();
        private int _answered;

        public ConcurrentQueue<HttpStatusCode> Answers { get; } = new();

        public ConcurrentQueue<Call> Calls { get; } = new();

        public int Answered => _answered;

        public void Hold() => _open = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);

        public void Release() => _open.TrySetResult();

        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Calls.Enqueue(new Call(
                $"{request.Method} {request.RequestUri}",
                await request.Content!.ReadAsStringAsync(cancellationToken),
                request.Headers.GetValues("X-Dk-Timestamp").Single(),
                request.Headers.GetValues("X-Dk-Signature").Single()));
            await _open.Task.WaitAsync(cancellationToken);
            Interlocked.Increment(ref _answered);
            return new HttpResponseMessage(Answers.TryDequeue(out var status) ? status : HttpStatusCode.OK);
        }

        private static TaskCompletionSource Opened()
        {
            var open = new TaskCompletionSource();
            open.SetResult();
            return open;
        }
    }
}
