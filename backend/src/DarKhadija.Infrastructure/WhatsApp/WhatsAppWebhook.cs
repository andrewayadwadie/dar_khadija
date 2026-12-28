using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Notifications;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Infrastructure.WhatsApp;

/// <summary>
/// Reads the webhook "messages" of Meta's WhatsApp Business account (016). In the mode Mailbox there is no account, so
/// nobody's calls are believed.
/// </summary>
internal sealed partial class WhatsAppWebhook(WhatsAppSettings settings, ILogger<WhatsAppWebhook> logger) : IWhatsAppWebhook
{
    private const string Prefix = "sha256=";

    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower };

    public bool IsOurToken(string? token) => settings.Meta is { } account && token is not null
        && CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(token), Encoding.UTF8.GetBytes(account.VerifyToken));

    public IReadOnlyList<DeliveryReport>? Read(ReadOnlySpan<byte> body, string? signature)
    {
        if (settings.Meta is not { } account || !IsSigned(body, signature, account.AppSecret))
        {
            return null;
        }

        try
        {
            var call = JsonSerializer.Deserialize<Call>(body, Json);
            return
            [
                .. (call?.Entry ?? []).SelectMany(entry => entry?.Changes ?? []).SelectMany(change => change?.Value?.Statuses ?? [])
                    .Select(ReportOf).OfType<DeliveryReport>(),
            ];
        }
        catch (JsonException)
        {
            // Signed, so it is Meta's, only not what its documentation says. An error would bring it back for seven days.
            // The exception can repeat a part of the body, so it is not logged.
            LogUnreadable(logger, body.Length);
            return [];
        }
    }

    private static bool IsSigned(ReadOnlySpan<byte> body, string? signature, string secret)
    {
        if (signature is null || !signature.StartsWith(Prefix, StringComparison.Ordinal))
        {
            return false;
        }

        Span<byte> theirs = stackalloc byte[HMACSHA256.HashSizeInBytes];
        Span<byte> ours = stackalloc byte[HMACSHA256.HashSizeInBytes];
        var hex = signature.AsSpan(Prefix.Length);
        if (hex.Length != 2 * theirs.Length
            || Convert.FromHexString(hex, theirs, out _, out var written) != System.Buffers.OperationStatus.Done
            || written != theirs.Length)
        {
            return false;
        }

        HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), body, ours);
        return CryptographicOperations.FixedTimeEquals(theirs, ours);
    }

    private static DeliveryReport? ReportOf(Status? status)
    {
        DeliveryReportKind? kind = status?.Value switch
        {
            "sent" => DeliveryReportKind.Sent,
            "delivered" or "read" or "played" => DeliveryReportKind.Arrived,
            "failed" => DeliveryReportKind.Failed,
            _ => null,
        };
        if (kind is null || MessageMark.Read(status!.BizOpaqueCallbackData) is not { } mark
            || !long.TryParse(status.Timestamp, NumberStyles.None, CultureInfo.InvariantCulture, out var seconds)
            || seconds > DateTimeOffset.MaxValue.ToUnixTimeSeconds())
        {
            return null;
        }

        if (mark.Kind is MarkKind.Code && status.Value is "read")
        {
            return null; // It would be taken for a code that took as long as she did.
        }

        var code = kind is DeliveryReportKind.Failed ? status.Errors?.FirstOrDefault()?.Code : null;
        return new DeliveryReport(
            mark, kind.Value, DateTimeOffset.FromUnixTimeSeconds(seconds).UtcDateTime, status.Id, code, MetaCodes.HasNoWhatsApp(code));
    }

    [LoggerMessage(LogLevel.Warning, "A signed call of WhatsApp with {Length} bytes could not be read")]
    private static partial void LogUnreadable(ILogger logger, int length);

    private sealed record Call(Entry?[]? Entry);

    private sealed record Entry(Change?[]? Changes);

    private sealed record Change(ChangeValue? Value);

    private sealed record ChangeValue(Status?[]? Statuses);

    /// <summary>The number of who got it (recipient_id) is left out on purpose.</summary>
    /// <param name="Timestamp">Seconds since 1970, as text.</param>
    private sealed record Status(
        string? Id, [property: JsonPropertyName("status")] string? Value, string? Timestamp,
        string? BizOpaqueCallbackData, StatusError?[]? Errors);

    private sealed record StatusError(int? Code);
}
