using System.Collections.Concurrent;
using System.Net;
using System.Text;
using System.Text.Json;
using DarKhadija.Infrastructure.WhatsApp;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>What the fake WhatsApp does instead of taking a message.</summary>
/// <param name="Status">Null when no answer comes back.</param>
internal sealed record MetaAnswer(HttpStatusCode? Status, string Body = "", HttpRequestError? Broken = null)
{
    /// <summary>A number without WhatsApp, as in Meta's list of error codes.</summary>
    public const int NoWhatsApp = 131026;

    /// <summary>Too many messages at once: it passes.</summary>
    public const int TooMany = 130429;

    /// <summary>It took the request and never answers.</summary>
    public static MetaAnswer Silence { get; } = new((HttpStatusCode?)null);

    /// <summary>The connection was never made.</summary>
    public static MetaAnswer Away { get; } = new(null, Broken: HttpRequestError.ConnectionError);

    /// <summary>The connection ended before the answer.</summary>
    public static MetaAnswer HungUp { get; } = new(null, Broken: HttpRequestError.ResponseEnded);

    /// <summary>Meta repeats the number in some of its messages, so none of them may reach the log.</summary>
    public static MetaAnswer Refuses(int code, HttpStatusCode status = HttpStatusCode.BadRequest) => new(
        status, $$$"""{ "error": { "message": "Undeliverable to 201012345678", "code": {{{code}}} } }""");
}

/// <summary>A message as WhatsApp got it.</summary>
/// <param name="To">Without a plus, as Meta wants it.</param>
/// <param name="Mark">Comes back in the reports about it.</param>
internal sealed record SentMessage(
    string To, string Template, string Language, IReadOnlyList<string> Values, string? Button, string? Mark, string ProviderId);

internal sealed record MetaCall(string Address, string? Authorization, string Body);

/// <summary>In place of Meta's servers: takes every message, unless another answer waits. No test ever calls the real ones.</summary>
internal sealed class FakeWhatsApp : HttpMessageHandler
{
    private readonly ConcurrentQueue<SentMessage> _taken = new();
    private int _count;

    /// <summary>For the next calls, one each.</summary>
    public ConcurrentQueue<MetaAnswer> Answers { get; } = new();

    public ConcurrentQueue<MetaCall> Calls { get; } = new();

    /// <summary>For every call, while no other answer waits.</summary>
    public MetaAnswer? Always { get; set; }

    /// <summary>What happens elsewhere between a message's arrival and the answer.</summary>
    public Func<SentMessage, Task>? Meanwhile { get; set; }

    /// <summary>What WhatsApp said yes to, the oldest first.</summary>
    public IReadOnlyList<SentMessage> Taken => [.. _taken];

    public void Use(IServiceCollection services)
    {
        foreach (var name in (string[])[WhatsAppClient.PatientHttpClient, WhatsAppClient.OnceHttpClient])
        {
            services.AddHttpClient(name).ConfigurePrimaryHttpMessageHandler(() => this);
        }
    }

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        var body = await request.Content!.ReadAsStringAsync(cancellationToken);
        Calls.Enqueue(new MetaCall($"{request.Method} {request.RequestUri}", request.Headers.Authorization?.ToString(), body));
        var message = Read(body, $"wamid.{Interlocked.Increment(ref _count)}");
        var answer = Answers.TryDequeue(out var waiting) ? waiting : Always;
        if (Meanwhile is { } happen)
        {
            await happen(message);
        }

        if (answer is null)
        {
            _taken.Enqueue(message);
            answer = new(HttpStatusCode.OK, $$"""{ "messaging_product": "whatsapp", "messages": [{ "id": "{{message.ProviderId}}" }] }""");
        }

        if (answer.Broken is { } broken)
        {
            throw new HttpRequestException(broken);
        }

        if (answer.Status is null)
        {
            await Task.Delay(Timeout.Infinite, cancellationToken);
        }

        return new HttpResponseMessage(answer.Status!.Value) { Content = new StringContent(answer.Body, Encoding.UTF8, "application/json") };
    }

    private static SentMessage Read(string body, string providerId)
    {
        var json = JsonSerializer.Deserialize<JsonElement>(body);
        var template = json.GetProperty("template");
        var parts = template.TryGetProperty("components", out var components) ? [.. components.EnumerateArray()] : Array.Empty<JsonElement>();
        return new SentMessage(
            json.GetProperty("to").GetString()!,
            template.GetProperty("name").GetString()!,
            template.GetProperty("language").GetProperty("code").GetString()!,
            ValuesOf("body"),
            ValuesOf("button").SingleOrDefault(),
            json.TryGetProperty("biz_opaque_callback_data", out var mark) ? mark.GetString() : null,
            providerId);

        List<string> ValuesOf(string type) => [.. parts.Where(part => part.GetProperty("type").GetString() == type)
            .SelectMany(part => part.GetProperty("parameters").EnumerateArray()).Select(value => value.GetProperty("text").GetString()!)];
    }
}
