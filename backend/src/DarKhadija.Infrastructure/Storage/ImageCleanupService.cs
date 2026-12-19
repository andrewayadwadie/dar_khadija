using System.Threading.Channels;
using DarKhadija.Application.Abstractions;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Infrastructure.Storage;

/// <summary>Deletes the files of removed product pictures one by one, in the background (T030).</summary>
/// <remarks>Storage is resolved at the first file, so starting the service needs no storage settings.</remarks>
internal sealed partial class ImageCleanupService(IServiceProvider services, ILogger<ImageCleanupService> logger)
    : BackgroundService, IImageCleanup
{
    private readonly Channel<string> _waiting =
        Channel.CreateUnbounded<string>(new UnboundedChannelOptions { SingleReader = true });

    public void Queue(IReadOnlyCollection<string> paths)
    {
        ArgumentNullException.ThrowIfNull(paths);
        foreach (var path in paths)
        {
            _waiting.Writer.TryWrite(path);
        }
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var path in _waiting.Reader.ReadAllAsync(stoppingToken))
        {
            try
            {
                await services.GetRequiredService<IFileStorage>().DeleteAsync(path, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
#pragma warning disable CA1031 // A file left behind costs storage only; the next ones must still go.
            catch (Exception exception)
#pragma warning restore CA1031
            {
                LogFailed(logger, exception, path);
            }
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Could not delete the stored file {Path}")]
    private static partial void LogFailed(ILogger logger, Exception exception, string path);
}
