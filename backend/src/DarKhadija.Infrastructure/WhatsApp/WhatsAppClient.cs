using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Notifications;
using DarKhadija.Domain.ValueObjects;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Http.Resilience;
using Microsoft.Extensions.Logging;
using Polly;
using Polly.Timeout;

namespace DarKhadija.Infrastructure.WhatsApp;

/// <summary>
/// Sends templates with Meta's WhatsApp Cloud API. The answer comes before the delivery, so a number without WhatsApp is
/// often not known here. Phones, codes and Meta's error texts, which may repeat a phone, are never logged.
/// </summary>
internal sealed partial class WhatsAppClient(WhatsAppSettings settings, IHttpClientFactory clients, ILogger<WhatsAppClient> logger)
{
    /// <summary>For codes: once more when Meta does not answer in time or answers with a server error.</summary>
    public const string PatientHttpClient = "whatsapp-codes";

    /// <summary>For everything else: asks once, because Meta knows no key against doubles.</summary>
    public const string OnceHttpClient = "whatsapp-messages";

    private static readonly TimeSpan AnswerTime = TimeSpan.FromSeconds(5);

    private static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    private readonly MetaAccount _account = settings.Meta
        ?? throw new InvalidOperationException("Without an account at Meta nothing is sent there.");

    public static void AddHttpClients(IServiceCollection services)
    {
        services.AddHttpClient(PatientHttpClient).AddResilienceHandler(PatientHttpClient, pipeline => pipeline
            .AddRetry(new HttpRetryStrategyOptions
            {
                MaxRetryAttempts = 1,
                Delay = TimeSpan.FromMilliseconds(300),
                ShouldRetryAfterHeader = false, // She is waiting.
                ShouldHandle = attempt => ValueTask.FromResult(attempt.Outcome switch
                {
                    { Exception: HttpRequestException or TimeoutRejectedException } => true,
                    { Result.StatusCode: >= HttpStatusCode.InternalServerError } => true,
                    _ => false,
                }),
            })
            .AddTimeout(AnswerTime));
        services.AddHttpClient(OnceHttpClient).AddResilienceHandler(OnceHttpClient, pipeline => pipeline.AddTimeout(AnswerTime));
    }

    /// <param name="httpClient"><see cref="PatientHttpClient"/> or <see cref="OnceHttpClient"/>.</param>
    /// <param name="body">The values of the text, in their order.</param>
    /// <param name="button">What stands at the end of its address, or the code to copy. Null without a button.</param>
    /// <param name="mark">Null when nobody wants to know what became of it.</param>
    public async Task<SendingAnswer> SendAsync(
        string httpClient, PhoneNumber phone, string template, Language language, IReadOnlyList<string> body, string? button,
        MessageMark? mark, CancellationToken cancellationToken)
    {
        // The type of a button that copies a code is "url" too when it is sent.
        Component[] components =
        [
            .. body.Count > 0 ? [new Component("body", [.. body.Select(value => new Parameter("text", value))])] : Array.Empty<Component>(),
            .. button is not null
                ? [new Component("button", [new Parameter("text", button)], SubType: "url", Index: "0")]
                : Array.Empty<Component>(),
        ];
        using var request = new HttpRequestMessage(
            HttpMethod.Post, new Uri($"https://graph.facebook.com/{_account.ApiVersion}/{_account.PhoneNumberId}/messages"))
        {
            Content = JsonContent.Create(
                new Message(
                    "whatsapp",
                    "individual",
                    phone.Value[1..], // Meta's examples have no plus.
                    "template",
                    new Template(
                        template, new TemplateLanguage(language == Language.En ? "en" : "ar"), components.Length > 0 ? components : null),
                    mark?.ToString()),
                options: Json),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _account.AccessToken);

        try
        {
            using var response = await clients.CreateClient(httpClient).SendAsync(
                request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
            if (response.IsSuccessStatusCode)
            {
                return SendingAnswer.Taken(await ReadAsync(response, (Taken answer) => answer.Messages?.FirstOrDefault()?.Id));
            }

            var code = await ReadAsync(response, (Failure answer) => answer.Error?.Code);
            var hasNoWhatsApp = MetaCodes.HasNoWhatsApp(code);
            LogRefused(logger, hasNoWhatsApp ? LogLevel.Warning : LogLevel.Error, template, (int)response.StatusCode, code);
            return SendingAnswer.Refused(code, hasNoWhatsApp);
        }
        catch (HttpRequestException exception) when (exception.HttpRequestError
            is HttpRequestError.NameResolutionError or HttpRequestError.ConnectionError or HttpRequestError.SecureConnectionError
            or HttpRequestError.ProxyTunnelError)
        {
            LogUnreachable(logger, exception, template);
            return SendingAnswer.NotReached;
        }
        catch (Exception exception) when (exception is HttpRequestException or TimeoutRejectedException)
        {
            LogUnanswered(logger, exception, template);
            return SendingAnswer.Unsure;
        }
    }

    /// <summary>
    /// What the body says, or nothing when it cannot be read: a page of a proxy, for example. What Meta decided is in the
    /// status, so a body that breaks off changes nothing.
    /// </summary>
    private static async Task<TValue?> ReadAsync<TBody, TValue>(HttpResponseMessage response, Func<TBody, TValue?> read)
        where TBody : class
    {
        try
        {
            using var limit = new CancellationTokenSource(AnswerTime);
            return await response.Content.ReadFromJsonAsync<TBody>(Json, limit.Token) is { } body ? read(body) : default;
        }
        catch (Exception exception) when (exception is JsonException or HttpRequestException or IOException or OperationCanceledException)
        {
            return default;
        }
    }

    /// <summary>A number without WhatsApp is no fault of ours, everything else is worth a look.</summary>
    [LoggerMessage(Message = "WhatsApp refused the template {Template} with status {Status} and error code {ErrorCode}")]
    private static partial void LogRefused(ILogger logger, LogLevel level, string template, int status, int? errorCode);

    [LoggerMessage(LogLevel.Error, "WhatsApp could not be reached for the template {Template}")]
    private static partial void LogUnreachable(ILogger logger, Exception exception, string template);

    [LoggerMessage(LogLevel.Error, "WhatsApp did not answer for the template {Template}")]
    private static partial void LogUnanswered(ILogger logger, Exception exception, string template);

    /// <param name="BizOpaqueCallbackData">Comes back in every report about this message.</param>
    private sealed record Message(
        string MessagingProduct, string RecipientType, string To, string Type, Template Template, string? BizOpaqueCallbackData);

    private sealed record Template(string Name, TemplateLanguage Language, Component[]? Components);

    private sealed record TemplateLanguage(string Code);

    private sealed record Component(string Type, Parameter[] Parameters, string? SubType = null, string? Index = null);

    private sealed record Parameter(string Type, string Text);

    private sealed record Taken(TakenMessage[]? Messages);

    private sealed record TakenMessage(string? Id);

    private sealed record Failure(FailureDetails? Error);

    private sealed record FailureDetails(int? Code);
}
