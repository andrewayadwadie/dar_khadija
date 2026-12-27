using System.ComponentModel;
using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Api.Shopping;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.BackInStock;
using DarKhadija.Application.Customers.Auth;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

/// <summary>Being told on WhatsApp when a sold-out size is back (016, FR-002).</summary>
internal sealed class BackInStockEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var alerts = api.MapGroup("/back-in-stock").WithTags("Storefront");

        alerts.MapGet("", async (
                    [FromQuery, Description("The product whose page she sees.")] int productId, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetAlerts(productId), token)).ToHttpResult())
            .ForShopper()
            .WithName("getAlerts")
            .WithSummary("The variants of a product she waits for, by the number of her account or the one she confirmed today")
            .WithDescription("Empty for everybody else, and then no guest is made. With hasProvenPhone, POST /back-in-stock is enough for another variant.")
            .Produces<AlertsView>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        alerts.MapPost("", async (AskAlert body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .ForShopper()
            .WithName("askAlert")
            .WithSummary("Tells her once, on WhatsApp, when a sold-out variant can be bought again")
            .WithDescription("For a customer, or a guest who confirmed a number in the last 24 hours; otherwise 403 PHONE_NOT_PROVEN. Asking twice is fine. 404 VARIANT_NOT_FOUND, 409 VARIANT_IN_STOCK, 409 ALERT_LIMIT when the number waits for 20 variants.")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict);

        alerts.MapPost("/code", async (AskCode body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .ForShopper()
            .StartsGuests()
            .WithName("askAlertCode")
            .WithSummary("Sends a guest a code that proves her number for alerts; the answer does not say whether the number has an account")
            .WithDescription("Counts with the codes for signing in, and is worth nothing for that.")
            .Produces<CodeSent>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status502BadGateway)
            .ProducesProblem(StatusCodes.Status503ServiceUnavailable);

        alerts.MapPost("/confirm", async (ConfirmAlert body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .ForShopper()
            .RequireRateLimiting(CustomerRateLimits.Verify)
            .WithName("confirmAlert")
            .WithSummary("Proves the number with the code and asks for the variant")
            .WithDescription("The number stays confirmed for this browser for 24 hours, also when the variant is refused as by POST /back-in-stock.")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .ProducesProblem(StatusCodes.Status410Gone)
            .ProducesProblem(StatusCodes.Status429TooManyRequests);

        alerts.MapDelete("/{variantId:int}", async (int variantId, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new CancelAlert(variantId), token)).ToHttpResult())
            .ForShopper()
            .WithName("cancelAlert")
            .WithSummary("Takes an alert back; one that is not there is fine")
            .Produces(StatusCodes.Status204NoContent);
    }
}
