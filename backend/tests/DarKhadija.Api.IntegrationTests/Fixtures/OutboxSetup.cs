using DarKhadija.Application.Abstractions;
using DarKhadija.Infrastructure.Outbox;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>The outbox without its clock on the wall: a test says when the job looks for due rows.</summary>
internal static class OutboxSetup
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>Takes the running job out. Otherwise it would take rows between two lines of a test.</summary>
    public static IServiceCollection WithoutOutboxJob(this IServiceCollection services)
    {
        services.Remove(services.Single(service =>
            service.ServiceType == typeof(IHostedService) && service.ImplementationType == typeof(OutboxProcessor)));
        return services;
    }

    /// <summary>The job of another server, for races.</summary>
    public static OutboxProcessor NewOutboxJob(this AdminApi api) => new(
        api.Services.GetRequiredService<IServiceScopeFactory>(), api.Clock,
        api.Services.GetRequiredService<ILogger<OutboxProcessor>>());

    /// <summary>One look of the job at each lane: everything that is due now, once.</summary>
    /// <returns>How many rows it took.</returns>
    public static async Task<int> RunOutboxAsync(this AdminApi api)
    {
        using var job = api.NewOutboxJob();
        return await job.ProcessDueAsync(OutboxLane.Prompt, Token) + await job.ProcessDueAsync(OutboxLane.Bulk, Token);
    }

    /// <summary>Every row, the oldest first.</summary>
    public static Task<List<OutboxMessage>> OutboxAsync(this AdminApi api) =>
        api.WithDbAsync(db => db.Set<OutboxMessage>().AsNoTracking().OrderBy(row => row.Id).ToListAsync(Token));

    /// <summary>Promises these in one transaction that is committed.</summary>
    public static async Task PromiseAsync<TEvent>(this AdminApi api, params TEvent[] events)
        where TEvent : IOutboxEvent
    {
        await using var scope = api.Services.CreateAsyncScope();
        var outbox = scope.ServiceProvider.GetRequiredService<IOutbox>();
        foreach (var happened in events)
        {
            outbox.Add(happened);
        }

        await scope.ServiceProvider.GetRequiredService<AppDbContext>().SaveChangesAsync(Token);
    }
}
