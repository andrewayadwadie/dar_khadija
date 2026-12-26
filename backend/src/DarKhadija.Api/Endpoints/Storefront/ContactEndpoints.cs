using System.ComponentModel;
using DarKhadija.Api.Middleware;
using DarKhadija.Api.Shopping;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Contact;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

/// <summary>What a shopper sends to the shop from the contact page (014).</summary>
internal sealed class ContactEndpoints : IEndpointGroup
{
    /// <summary>Everything in the form at its longest, even when each character is written as an escape.</summary>
    private const int MaxBodyBytes = 32 * 1024;

    public void Map(IEndpointRouteBuilder api) =>
        api.MapPost("/contact", async (
                    SendContactMessageBody body,
                    [FromQuery, Description("ar or en, the page she writes on: she is answered in it. Without it, Accept-Language decides.")] string? lang,
                    HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body.ToCommand(context.Language()), token)).ToHttpResult())
            .ForShopper()
            .StartsGuests()
            .WithMetadata(new RequestSizeLimitAttribute(MaxBodyBytes))
            .WithName("sendContactMessage")
            .WithTags("Storefront")
            .WithSummary("Sends a message to the shop, which reads it in the dashboard and by email")
            .WithDescription("Repeating it with the same sendKey is fine and makes no second message. 400 PHONE_INVALID for a number without its country code that is no Egyptian mobile, 400 CAPTCHA_FAILED when the check ran and refused, so a new token is needed, 429 RATE_LIMITED with Retry-After. Without a token the message is taken, marked as not checked, and has a stricter limit. A refusal saves nothing.")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .Produces<Problem>(StatusCodes.Status413PayloadTooLarge, "application/problem+json");
}
