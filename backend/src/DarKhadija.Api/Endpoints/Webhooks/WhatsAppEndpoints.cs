using System.Buffers;
using System.Net.Mime;
using System.Text;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Notifications;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Webhooks;

/// <summary>
/// Where Meta reports what became of the messages it took (016). No page of ours calls it, so it is not in the OpenAPI
/// document. It must also work while the shop is closed.
/// </summary>
internal sealed class WhatsAppEndpoints : IEndpointGroup
{
    private const string Path = "/webhooks/whatsapp";

    /// <summary>Meta never sends more at once.</summary>
    private const int MaxBodyBytes = 3 * 1024 * 1024;

    public void Map(IEndpointRouteBuilder api)
    {
        api.MapGet(Path, Confirm).ExcludeFromDescription();
        api.MapPost(Path, TakeAsync).WithMetadata(new RequestSizeLimitAttribute(MaxBodyBytes)).ExcludeFromDescription();
    }

    /// <summary>Asked once, when the webhook is set up at Meta: whoever knows our word gets the challenge back.</summary>
    private static IResult Confirm(
        IWhatsAppWebhook webhook, [FromQuery(Name = "hub.mode")] string? mode, [FromQuery(Name = "hub.verify_token")] string? token,
        [FromQuery(Name = "hub.challenge")] string? challenge) =>
        mode == "subscribe" && webhook.IsOurToken(token)
            ? Results.Text(challenge ?? "", MediaTypeNames.Text.Plain, Encoding.UTF8)
            : Results.StatusCode(StatusCodes.Status403Forbidden);

    /// <summary>
    /// 200 for everything Meta signed, also for what the shop does not know: any other answer brings it back for seven days.
    /// </summary>
    private static async Task<IResult> TakeAsync(
        HttpRequest request, IWhatsAppWebhook webhook, IDispatcher dispatcher, CancellationToken cancellationToken)
    {
        if (await ReadAsync(request, cancellationToken) is not { } body)
        {
            return Results.StatusCode(StatusCodes.Status413PayloadTooLarge);
        }

        if (webhook.Read(body, request.Headers["X-Hub-Signature-256"]) is not { } reports)
        {
            return Results.StatusCode(StatusCodes.Status401Unauthorized);
        }

        var taken = await dispatcher.SendAsync(new TakeDeliveryReports(reports), cancellationToken);
        return taken.IsSuccess ? Results.Ok() : taken.ToHttpResult();
    }

    /// <summary>The raw body, which is what was signed. Null when it is too big.</summary>
    private static async Task<byte[]?> ReadAsync(HttpRequest request, CancellationToken cancellationToken)
    {
        if (request.ContentLength > MaxBodyBytes)
        {
            return null;
        }

        while (true)
        {
            var read = await request.BodyReader.ReadAsync(cancellationToken);
            if (read.Buffer.Length > MaxBodyBytes)
            {
                request.BodyReader.AdvanceTo(read.Buffer.End);
                return null;
            }

            if (read.IsCompleted)
            {
                var body = read.Buffer.ToArray();
                request.BodyReader.AdvanceTo(read.Buffer.End);
                return body;
            }

            request.BodyReader.AdvanceTo(read.Buffer.Start, read.Buffer.End);
        }
    }
}
