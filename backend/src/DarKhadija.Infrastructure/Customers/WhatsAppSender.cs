using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Http.Resilience;
using Microsoft.Extensions.Logging;
using Polly;
using Polly.Timeout;

namespace DarKhadija.Infrastructure.Customers;

/// <summary>
/// Sends templates with Meta's WhatsApp Cloud API. The answer comes before the delivery, so a number without
/// WhatsApp is often not known here. Phones, codes and Meta's error texts, which may repeat a phone, are never logged.
/// </summary>
internal sealed partial class WhatsAppSender(
    WhatsAppSettings settings, IHttpClientFactory clients, ILogger<WhatsAppSender> logger) : IOtpSender
{
    public const string HttpClientName = "whatsapp";

    private static readonly TimeSpan AnswerTime = TimeSpan.FromSeconds(5);

    private static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    private readonly Uri _address = new($"https://graph.facebook.com/{settings.ApiVersion}/{settings.PhoneNumberId}/messages");

    /// <summary>One more try when Meta does not answer in time or answers with a server error. A refusal is final.</summary>
    public static void AddHttpClient(IServiceCollection services) => services.AddHttpClient(HttpClientName)
        .AddResilienceHandler(HttpClientName, pipeline => pipeline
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

    /// <summary>Meta wants the code twice: for the text and for the copy button, whose type is "url" when sending.</summary>
    public Task<Result<Unit>> SendCodeAsync(
        PhoneNumber phone, string code, Language language, CancellationToken cancellationToken)
    {
        Parameter[] parameters = [new("text", code)];
        return SendAsync(
            phone,
            settings.OtpTemplate,
            language,
            [new Component("body", parameters), new Component("button", parameters, SubType: "url", Index: "0")],
            cancellationToken);
    }

    public Task<Result<Unit>> SendPhoneChangedAsync(
        PhoneNumber oldPhone, Language language, CancellationToken cancellationToken) =>
        SendAsync(oldPhone, settings.PhoneChangedTemplate, language, components: null, cancellationToken);

    private async Task<Result<Unit>> SendAsync(
        PhoneNumber phone, string template, Language language, Component[]? components, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, _address)
        {
            Content = JsonContent.Create(
                new Message(
                    "whatsapp",
                    "individual",
                    phone.Value[1..], // Meta's examples have no plus.
                    "template",
                    new Template(template, new TemplateLanguage(language == Language.En ? "en" : "ar"), components)),
                options: Json),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.AccessToken);

        try
        {
            using var response = await clients.CreateClient(HttpClientName).SendAsync(request, cancellationToken);
            if (response.IsSuccessStatusCode)
            {
                return new Unit();
            }

            LogRefused(logger, template, (int)response.StatusCode, await ReadErrorCodeAsync(response, cancellationToken));
        }
        catch (Exception exception) when (exception is HttpRequestException or TimeoutRejectedException)
        {
            LogUnreachable(logger, exception, template);
        }

        return CustomerErrors.OtpProviderFailed;
    }

    /// <summary>Meta's number for what went wrong, listed in its documentation. Null when the answer has none.</summary>
    private static async Task<int?> ReadErrorCodeAsync(HttpResponseMessage response, CancellationToken cancellationToken)
    {
        try
        {
            var body = await response.Content.ReadFromJsonAsync<Failure>(Json, cancellationToken);
            return body?.Error?.Code;
        }
        catch (JsonException)
        {
            return null; // A page of a proxy, for example.
        }
    }

    [LoggerMessage(LogLevel.Error, "WhatsApp refused the template {Template} with status {Status} and error code {ErrorCode}")]
    private static partial void LogRefused(ILogger logger, string template, int status, int? errorCode);

    [LoggerMessage(LogLevel.Error, "WhatsApp did not answer for the template {Template}")]
    private static partial void LogUnreachable(ILogger logger, Exception exception, string template);

    private sealed record Message(string MessagingProduct, string RecipientType, string To, string Type, Template Template);

    private sealed record Template(string Name, TemplateLanguage Language, Component[]? Components);

    private sealed record TemplateLanguage(string Code);

    private sealed record Component(string Type, Parameter[] Parameters, string? SubType = null, string? Index = null);

    private sealed record Parameter(string Type, string Text);

    private sealed record Failure(FailureDetails? Error);

    private sealed record FailureDetails(int? Code);
}
