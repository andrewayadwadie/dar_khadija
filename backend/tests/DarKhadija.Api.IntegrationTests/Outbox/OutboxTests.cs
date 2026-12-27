using System.Collections.Concurrent;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Infrastructure.Auth;
using DarKhadija.Infrastructure.Outbox;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Outbox;

/// <summary>T006 (014, plan.md, Outbox and email): what is promised with a change is done, once if nothing dies on the way.</summary>
public sealed class OutboxTests(Backing backing) : IAsyncLifetime
{
    private readonly BellHandler _bell = new();
    private readonly LampHandler _lamp = new();
    private readonly PressHandler _press = new();
    private readonly LogCapture _logs = new();
    private AdminApi _api = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => _api = await AdminApi.StartAsync(backing, services: services => services
        .WithoutOutboxJob()
        .AddSingleton<ILogEventSink>(_logs)
        .AddSingleton<IOutboxHandler>(_bell)
        .AddSingleton<IOutboxHandler>(_lamp)
        .AddSingleton<IOutboxHandler>(_press));

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task A_promise_is_saved_with_its_change_or_not_at_all()
    {
        foreach (var isSaved in new[] { false, true })
        {
            await using var scope = _api.Services.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.ExecuteInTransactionAsync<Unit>(
                async token =>
                {
                    scope.ServiceProvider.GetRequiredService<IOutbox>().Add(new BellRang(7));
                    await db.SaveChangesAsync(token);
                    return isSaved ? new Unit() : new Error("TOO_LATE", "Refused after saving.", ErrorType.Conflict);
                },
                Token);

            Assert.Equal(isSaved ? 1 : 0, (await _api.OutboxAsync()).Count);
        }

        var row = Assert.Single(await _api.OutboxAsync());
        Assert.Equal(("test.bell-rang", """{"id":7}""", 0), (row.Type, row.Payload, row.Attempts));
        Assert.Equal((_api.Clock.UtcNow, _api.Clock.UtcNow, null, null), (row.CreatedAt, row.NextTryAt, row.ProcessedAt, row.FailedAt));
        Assert.Empty(_bell.Rung);
    }

    [Fact]
    public async Task It_is_done_once()
    {
        await _api.PromiseAsync(new BellRang(1), new BellRang(2));

        Assert.Equal(2, await _api.RunOutboxAsync());
        Assert.Equal(0, await _api.RunOutboxAsync());
        _api.Clock.Advance(TimeSpan.FromDays(2));
        Assert.Equal(0, await _api.RunOutboxAsync());

        Assert.Equal([1, 2], _bell.Rung);
        Assert.All(await _api.OutboxAsync(), row => Assert.Equal((1, true, null), (row.Attempts, row.ProcessedAt is not null, row.FailedAt)));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task A_failure_is_tried_again_later_and_later_until_a_day_is_over(bool throws)
    {
        (_bell.Fails, _bell.Throws) = (!throws, throws);
        await _api.PromiseAsync(new BellRang(1));
        var start = _api.Clock.UtcNow;

        List<int> tries = [];
        for (var minute = 0; minute <= 25 * 60; minute++)
        {
            _api.Clock.UtcNow = start.AddMinutes(minute);
            if (await _api.RunOutboxAsync() > 0)
            {
                tries.Add(minute);
            }
        }

        Assert.Equal([0, 1, 3, 8, 23, 53, 113, 173], tries.Take(8));
        Assert.Equal([23 * 60 + 53, 24 * 60 + 53], tries.TakeLast(2));
        Assert.Equal(tries.Count, _bell.Rung.Count);
        Assert.Equal([1], _bell.GivenUp);

        var row = Assert.Single(await _api.OutboxAsync());
        Assert.Equal((tries.Count, null, start.AddMinutes(tries[^1])), (row.Attempts, row.ProcessedAt, row.FailedAt));
        _api.Clock.Advance(TimeSpan.FromDays(1));
        Assert.Equal(0, await _api.RunOutboxAsync());
    }

    [Fact]
    public async Task What_works_again_is_done_at_the_next_try()
    {
        _bell.Fails = true;
        await _api.PromiseAsync(new BellRang(1));
        await _api.RunOutboxAsync();
        _bell.Fails = false;

        _api.Clock.Advance(TimeSpan.FromSeconds(59));
        Assert.Equal(0, await _api.RunOutboxAsync());
        _api.Clock.Advance(TimeSpan.FromSeconds(1));
        Assert.Equal(1, await _api.RunOutboxAsync());

        var row = Assert.Single(await _api.OutboxAsync());
        Assert.Equal((2, _api.Clock.UtcNow, null), (row.Attempts, row.ProcessedAt, row.FailedAt));
        Assert.Empty(_bell.GivenUp);
    }

    [Fact]
    public async Task A_row_whose_server_died_comes_back_after_two_minutes()
    {
        await _api.PromiseAsync(new BellRang(1));
        using (var server = new CancellationTokenSource())
        using (var job = _api.NewOutboxJob())
        {
            _bell.WhenRung = server.Cancel;
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() => job.ProcessDueAsync(OutboxLane.Prompt, server.Token));
            _bell.WhenRung = null;
        }

        Assert.Null(Assert.Single(await _api.OutboxAsync()).ProcessedAt);
        _api.Clock.Advance(TimeSpan.FromSeconds(119));
        Assert.Equal(0, await _api.RunOutboxAsync());
        _api.Clock.Advance(TimeSpan.FromSeconds(1));
        Assert.Equal(1, await _api.RunOutboxAsync());

        Assert.Equal([1, 1], _bell.Rung); // At least once, not exactly once.
        Assert.Equal((2, _api.Clock.UtcNow), (Assert.Single(await _api.OutboxAsync()).Attempts, Assert.Single(await _api.OutboxAsync()).ProcessedAt));
    }

    [Fact]
    public async Task Two_servers_never_take_the_same_row()
    {
        await _api.PromiseAsync([.. Enumerable.Range(1, 10).Select(id => new BellRang(id))]);
        _bell.Takes = TimeSpan.FromMilliseconds(30);
        using var first = _api.NewOutboxJob();
        using var second = _api.NewOutboxJob();

        var taken = await Task.WhenAll(
            first.ProcessDueAsync(OutboxLane.Prompt, Token), second.ProcessDueAsync(OutboxLane.Prompt, Token));

        Assert.Equal(10, taken.Sum());
        Assert.All(taken, count => Assert.InRange(count, 1, 9)); // Neither waited for the other.
        Assert.Equal(Enumerable.Range(1, 10), _bell.Rung.Order());
        Assert.All(await _api.OutboxAsync(), row => Assert.Equal((1, true), (row.Attempts, row.ProcessedAt is not null)));
    }

    [Fact]
    public async Task One_that_fails_does_not_hold_up_the_next()
    {
        _bell.Throws = true;
        await _api.PromiseAsync(new BellRang(1));
        await _api.PromiseAsync(new Forgotten(1)); // Nothing handles it, as after going back to an older version.
        await _api.PromiseAsync(new LampLit(1));

        Assert.Equal(3, await _api.RunOutboxAsync());

        Assert.Equal([1], _lamp.Lit);
        Assert.Equal([false, false, true], (await _api.OutboxAsync()).Select(row => row.ProcessedAt is not null));
        Assert.Contains(_logs.Everything(), line => line.Contains("test.forgotten", StringComparison.Ordinal));
    }

    [Fact]
    public async Task A_slow_try_does_not_undo_what_another_server_did_meanwhile()
    {
        // This server stood still for longer than the two minutes, and another one took the row and rang the bell.
        await _api.PromiseAsync(new BellRang(1));
        _bell.Fails = true;
        _bell.WhenRung = () =>
        {
            (_bell.WhenRung, _bell.Fails) = (null, false);
            _api.Clock.Advance(TimeSpan.FromMinutes(3));
            _api.RunOutboxAsync().GetAwaiter().GetResult();
            _bell.Fails = true;
        };

        await _api.RunOutboxAsync();

        var row = Assert.Single(await _api.OutboxAsync());
        Assert.Equal((2, _api.Clock.UtcNow, null), (row.Attempts, row.ProcessedAt, row.FailedAt));
        _api.Clock.Advance(TimeSpan.FromDays(2));
        Assert.Equal(0, await _api.RunOutboxAsync());
    }

    [Fact]
    public async Task A_database_that_is_away_is_logged_once_and_asked_every_minute()
    {
        var logs = new LogCapture();
        await using var api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis)
        {
            EnvironmentName = Environments.Production,
            TestServices = services => services.WithoutOutboxJob().AddSingleton<ILogEventSink>(logs),
        };
        using var job = new OutboxProcessor(
            api.Services.GetRequiredService<IServiceScopeFactory>(), new FakeClock(),
            api.Services.GetRequiredService<ILogger<OutboxProcessor>>());

        Assert.Equal(TimeSpan.FromMinutes(1), await job.LookAsync(OutboxLane.Prompt, Token));
        Assert.Equal(TimeSpan.FromMinutes(1), await job.LookAsync(OutboxLane.Bulk, Token));

        Assert.Single(logs.Everything(), line => line.StartsWith("The outbox", StringComparison.Ordinal));
        using var other = _api.NewOutboxJob();
        Assert.Equal(TimeSpan.FromSeconds(5), await other.LookAsync(OutboxLane.Prompt, Token));
    }

    [Fact]
    public async Task Five_hundred_slow_alerts_do_not_hold_up_a_message_about_an_order()
    {
        await _api.PromiseAsync([.. Enumerable.Range(1, 500).Select(id => new FlyerPrinted(id))]);
        using var stop = CancellationTokenSource.CreateLinkedTokenSource(Token);
        using var job = _api.NewOutboxJob();
        var bulk = job.ProcessDueAsync(OutboxLane.Bulk, stop.Token);
        await Eventually.TrueAsync(() => Task.FromResult(_press.Printed.Count >= 4), TimeSpan.FromSeconds(20));
        await _api.PromiseAsync(new BellRang(1));

        Assert.Equal(1, await job.ProcessDueAsync(OutboxLane.Prompt, Token));

        Assert.Equal([1], _bell.Rung);
        Assert.False(bulk.IsCompleted);
        await stop.CancelAsync();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => bulk);
    }

    [Fact]
    public async Task Alerts_are_done_four_at_once_and_messages_one_after_the_other()
    {
        await _api.PromiseAsync([.. Enumerable.Range(1, 12).Select(id => new FlyerPrinted(id))]);
        await _api.PromiseAsync([.. Enumerable.Range(1, 4).Select(id => new BellRang(id))]);
        _bell.Takes = TimeSpan.FromMilliseconds(30);
        using var job = _api.NewOutboxJob();

        Assert.Equal(12, await job.ProcessDueAsync(OutboxLane.Bulk, Token));
        Assert.Equal(4, await job.ProcessDueAsync(OutboxLane.Prompt, Token));

        Assert.Equal(4, _press.AtOnce);
        Assert.Equal(Enumerable.Range(1, 12), _press.Printed.Order());
        Assert.Equal([1, 2, 3, 4], _bell.Rung); // In the order in which they were promised.
        Assert.All(await _api.OutboxAsync(), row => Assert.Equal((1, true), (row.Attempts, row.ProcessedAt is not null)));
    }

    /// <summary>As the version before 016 writes it, which still runs while the new one starts.</summary>
    [Fact]
    public async Task A_row_without_a_lane_is_prompt()
    {
        await _api.WithDbAsync(db => db.Database.ExecuteSqlAsync(
            $$"""
            INSERT INTO OutboxMessages (Type, Payload, CreatedAt, NextTryAt, Attempts)
            VALUES ('test.bell-rang', '{"id":9}', {{_api.Clock.UtcNow}}, {{_api.Clock.UtcNow}}, 0)
            """,
            Token));

        Assert.Equal(OutboxLane.Prompt, Assert.Single(await _api.OutboxAsync()).Lane);
        await _api.RunOutboxAsync();

        Assert.Equal([9], _bell.Rung);
    }

    [Fact]
    public async Task Who_knows_better_says_when_it_is_tried_again()
    {
        (_bell.Fails, _bell.Wants) = (true, TimeSpan.FromMinutes(10));
        await _api.PromiseAsync(new BellRang(1));
        await _api.RunOutboxAsync();

        _api.Clock.Advance(TimeSpan.FromMinutes(10) - TimeSpan.FromSeconds(1));
        Assert.Equal(0, await _api.RunOutboxAsync());
        _api.Clock.Advance(TimeSpan.FromSeconds(1));
        Assert.Equal(1, await _api.RunOutboxAsync());
    }

    [Fact]
    public async Task Rows_that_ended_go_after_30_days_and_waiting_ones_stay()
    {
        await _api.PromiseAsync(new BellRang(1));
        await _api.RunOutboxAsync();
        _bell.Fails = true;
        await _api.PromiseAsync(new BellRang(2));
        _api.Clock.Advance(TimeSpan.FromDays(1));
        await _api.RunOutboxAsync(); // Given up.
        await _api.PromiseAsync(new BellRang(3));
        var cleaning = _api.Services.GetServices<IHostedService>().OfType<AuditCleanupService>().Single();

        _api.Clock.Advance(TimeSpan.FromDays(29));
        await cleaning.CleanAsync(Token);
        Assert.Equal(3, (await _api.OutboxAsync()).Count);

        _api.Clock.Advance(TimeSpan.FromSeconds(1));
        await cleaning.CleanAsync(Token);
        Assert.Equal(["""{"id":2}""", """{"id":3}"""], (await _api.OutboxAsync()).Select(row => row.Payload));

        _api.Clock.Advance(TimeSpan.FromDays(300));
        await cleaning.CleanAsync(Token);
        Assert.Equal("""{"id":3}""", Assert.Single(await _api.OutboxAsync()).Payload);
    }

    [Fact]
    public async Task A_row_never_ends_twice()
    {
        await _api.PromiseAsync(new BellRang(1));

        var refused = await Assert.ThrowsAsync<SqlException>(() => _api.WithDbAsync(db => db.Database.ExecuteSqlAsync(
            $"UPDATE OutboxMessages SET ProcessedAt = SYSUTCDATETIME(), FailedAt = SYSUTCDATETIME()", Token)));

        Assert.Contains("CK_OutboxMessages_Ended", refused.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_row_has_room_for_ids_only() => await Assert.ThrowsAsync<InvalidOperationException>(
        () => _api.PromiseAsync(new Chatter(new string('x', 1000))));

    private sealed record BellRang(int Id) : IOutboxEvent
    {
        public static string Type => "test.bell-rang";
    }

    private sealed record LampLit(int Id) : IOutboxEvent
    {
        public static string Type => "test.lamp-lit";
    }

    private sealed record FlyerPrinted(int Id) : IOutboxEvent
    {
        public static string Type => "test.flyer-printed";

        public static OutboxLane Lane => OutboxLane.Bulk;
    }

    private sealed record Forgotten(int Id) : IOutboxEvent
    {
        public static string Type => "test.forgotten";
    }

    private sealed record Chatter(string Text) : IOutboxEvent
    {
        public static string Type => "test.chatter";
    }

    private sealed class BellHandler : OutboxHandler<BellRang>
    {
        private readonly ConcurrentQueue<int> _rung = new();

        public IReadOnlyCollection<int> Rung => [.. _rung];

        public List<int> GivenUp { get; } = [];

        public bool Fails { get; set; }

        public bool Throws { get; set; }

        public TimeSpan Takes { get; set; }

        public TimeSpan? Wants { get; set; }

        public Action? WhenRung { get; set; }

        protected override async Task<Result<Unit>> HandleAsync(BellRang happened, CancellationToken cancellationToken)
        {
            _rung.Enqueue(happened.Id);
            WhenRung?.Invoke();
            await Task.Delay(Takes, cancellationToken);
            return Throws ? throw new InvalidOperationException("The rope broke.") : Fails
                ? EmailErrors.NotSent with { RetryAfter = Wants }
                : new Unit();
        }

        protected override Task GiveUpAsync(BellRang happened, CancellationToken cancellationToken)
        {
            GivenUp.Add(happened.Id);
            return Task.CompletedTask;
        }
    }

    private sealed class LampHandler : OutboxHandler<LampLit>
    {
        public List<int> Lit { get; } = [];

        protected override Task<Result<Unit>> HandleAsync(LampLit happened, CancellationToken cancellationToken)
        {
            Lit.Add(happened.Id);
            return Task.FromResult<Result<Unit>>(new Unit());
        }

        protected override Task GiveUpAsync(LampLit happened, CancellationToken cancellationToken) => Task.CompletedTask;
    }

    /// <summary>Slow, and it counts how many it does at the same time.</summary>
    private sealed class PressHandler : OutboxHandler<FlyerPrinted>
    {
        private readonly ConcurrentQueue<int> _printed = new();
        private int _busy;
        private int _atOnce;

        public IReadOnlyCollection<int> Printed => [.. _printed];

        /// <summary>The most at any moment.</summary>
        public int AtOnce => _atOnce;

        protected override async Task<Result<Unit>> HandleAsync(FlyerPrinted happened, CancellationToken cancellationToken)
        {
            var busy = Interlocked.Increment(ref _busy);
            InterlockedMax(busy);
            _printed.Enqueue(happened.Id);
            await Task.Delay(TimeSpan.FromMilliseconds(250), cancellationToken);
            Interlocked.Decrement(ref _busy);
            return new Unit();
        }

        protected override Task GiveUpAsync(FlyerPrinted happened, CancellationToken cancellationToken) => Task.CompletedTask;

        private void InterlockedMax(int busy)
        {
            for (var seen = _atOnce; busy > seen; seen = _atOnce)
            {
                Interlocked.CompareExchange(ref _atOnce, busy, seen);
            }
        }
    }
}
