using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using DarKhadija.Application.Abstractions;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Infrastructure.Contact;

/// <summary>
/// Asks Cloudflare Turnstile about the token of the contact page. A token works once and for five minutes. Her network
/// address, which Cloudflare takes but does not need, is not sent, and the token is never logged.
/// </summary>
internal sealed partial class TurnstileVerifier(
    TurnstileSettings settings, IHttpClientFactory clients, ILogger<TurnstileVerifier> logger) : IHumanVerifier
{
    public const string HttpClientName = "turnstile";

    /// <summary>What the widget of the contact form is told, so a token of another form does not count here.</summary>
    private const string Action = "contact";

    /// <summary>Cloudflare never makes a longer one.</summary>
    private const int MaxTokenLength = 2048;

    private static readonly TimeSpan AnswerTime = TimeSpan.FromSeconds(5);

    private static readonly Uri Address = new("https://challenges.cloudflare.com/turnstile/v0/siteverify");

    private static readonly string[] HerToken = ["invalid-input-response", "timeout-or-duplicate"];

    private static readonly string[] OurSetting = ["missing-input-secret", "invalid-input-secret", "bad-request"];

    /// <summary>Asked once: she is waiting, and without an answer her message is taken all the same.</summary>
    public static void AddHttpClient(IServiceCollection services) =>
        services.AddHttpClient(HttpClientName, client => client.Timeout = AnswerTime);

    public async Task<HumanCheck> CheckAsync(string? token, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(token))
        {
            return HumanCheck.Unavailable;
        }

        if (token.Length > MaxTokenLength)
        {
            return HumanCheck.Failed;
        }

        try
        {
            using var response = await clients.CreateClient(HttpClientName)
                .PostAsJsonAsync(Address, new Question(settings.SecretKey, token), cancellationToken);
            var answer = response.StatusCode < HttpStatusCode.InternalServerError
                ? await response.Content.ReadFromJsonAsync<Answer>(cancellationToken)
                : null;
            return Judge(answer ?? new Answer(Success: false, Action: null, Errors: null), (int)response.StatusCode);
        }
        catch (Exception exception) when (exception is HttpRequestException or JsonException
            || (exception is OperationCanceledException && !cancellationToken.IsCancellationRequested))
        {
            LogNoAnswer(logger, exception);
            return HumanCheck.Unavailable;
        }
    }

    private HumanCheck Judge(Answer answer, int status)
    {
        if (answer.Success)
        {
            return answer.Action == Action ? HumanCheck.Passed : HumanCheck.Failed;
        }

        var errors = answer.Errors ?? [];
        if (errors.Intersect(OurSetting).Any())
        {
            LogRefused(logger, string.Join(", ", errors));
            return HumanCheck.Unavailable;
        }

        if (errors.Intersect(HerToken).Any())
        {
            return HumanCheck.Failed;
        }

        LogUnclear(logger, status, string.Join(", ", errors));
        return HumanCheck.Unavailable;
    }

    [LoggerMessage(LogLevel.Error,
        "Turnstile refused our question with {Errors}. Turnstile:SecretKey is probably wrong, and no contact message is checked until it is right")]
    private static partial void LogRefused(ILogger logger, string errors);

    [LoggerMessage(LogLevel.Warning, "Turnstile could not say who sent a contact message. Status {Status}, errors {Errors}")]
    private static partial void LogUnclear(ILogger logger, int status, string errors);

    [LoggerMessage(LogLevel.Warning, "Turnstile did not answer about a contact message")]
    private static partial void LogNoAnswer(ILogger logger, Exception exception);

    private sealed record Question(string? Secret, string Response);

    private sealed record Answer(bool Success, string? Action, [property: JsonPropertyName("error-codes")] string[]? Errors);
}
