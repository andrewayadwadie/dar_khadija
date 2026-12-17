using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading.Channels;
using DarKhadija.Application.Abstractions;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Infrastructure.Revalidation;

/// <summary>
/// Sends POST {storefront}/api/revalidate with { "tags": [...] }. The storefront checks the signature, an
/// HMAC-SHA256 of "timestamp.body" with a secret both know, and refuses an old timestamp, so nobody else can
/// empty its cache and a recorded call cannot be repeated later.
/// </summary>
internal sealed partial class StorefrontRevalidator(
    IConfiguration configuration, IHttpClientFactory clients, ILogger<StorefrontRevalidator> logger)
    : BackgroundService, IStorefrontRevalidator
{
    public const string HttpClientName = "storefront";

    public const string TimestampHeader = "X-Dk-Timestamp";

    public const string SignatureHeader = "X-Dk-Signature";

    private readonly Channel<IReadOnlyCollection<string>> _waiting =
        Channel.CreateUnbounded<IReadOnlyCollection<string>>(new UnboundedChannelOptions { SingleReader = true });

    private readonly (Uri Address, byte[] Secret)? _target = TargetIn(configuration.GetSection("Storefront"));

    public void Queue(IReadOnlyCollection<string> tags)
    {
        if (_target is not null)
        {
            _waiting.Writer.TryWrite(tags);
        }
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (_target is not { } target)
        {
            LogOff(logger);
            return;
        }

        while (await _waiting.Reader.WaitToReadAsync(stoppingToken))
        {
            // Several quick saves, such as dragging two links, become one call.
            var tags = new SortedSet<string>(StringComparer.Ordinal);
            while (_waiting.Reader.TryRead(out var more))
            {
                tags.UnionWith(more);
            }

            try
            {
                await SendAsync(target.Address, target.Secret, tags, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
#pragma warning disable CA1031 // The storefront reads again within a minute; the next change must still be sent.
            catch (Exception exception)
#pragma warning restore CA1031
            {
                LogFailed(logger, exception, string.Join(", ", tags));
            }
        }
    }

    /// <summary>Null when the storefront is not set up. The API must run without it, as in most tests.</summary>
    private static (Uri, byte[])? TargetIn(IConfiguration settings) =>
        settings["Address"] is { Length: > 0 } address && settings["RevalidationSecret"] is { Length: > 0 } secret
            ? (new Uri(new Uri(address), "/api/revalidate"), Encoding.UTF8.GetBytes(secret))
            : null;

    private async Task SendAsync(Uri address, byte[] secret, SortedSet<string> tags, CancellationToken cancellationToken)
    {
        var body = JsonSerializer.Serialize(new { tags });

        // The real time, not IClock: the storefront compares it with its own clock.
        var timestamp = DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString(CultureInfo.InvariantCulture);
        var signature = HMACSHA256.HashData(secret, Encoding.UTF8.GetBytes($"{timestamp}.{body}"));

        using var request = new HttpRequestMessage(HttpMethod.Post, address)
        {
            Content = new StringContent(body, Encoding.UTF8, "application/json"),
        };
        request.Headers.Add(TimestampHeader, timestamp);
        request.Headers.Add(SignatureHeader, Convert.ToHexStringLower(signature));

        // The client repeats the call when the storefront does not answer or answers with a server error.
        using var response = await clients.CreateClient(HttpClientName).SendAsync(request, cancellationToken);
        response.EnsureSuccessStatusCode();
    }

    [LoggerMessage(LogLevel.Warning,
        "Storefront:Address or Storefront:RevalidationSecret is not set, so the storefront notices changes only after a minute")]
    private static partial void LogOff(ILogger logger);

    [LoggerMessage(LogLevel.Error, "The storefront could not be told about {Tags}")]
    private static partial void LogFailed(ILogger logger, Exception exception, string tags);
}
