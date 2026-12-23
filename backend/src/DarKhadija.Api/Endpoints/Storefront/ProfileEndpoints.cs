using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Customers.Auth;
using DarKhadija.Application.Customers.Profile;

namespace DarKhadija.Api.Endpoints.Storefront;

/// <summary>A signed-in customer's own details (010). Everybody else gets SESSION_ENDED.</summary>
internal sealed class ProfileEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var me = api.MapCustomerGroup("/me").WithTags("Customer account");

        me.MapGet("", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetProfile(), token)).ToHttpResult())
            .WithName("getProfile")
            .WithSummary("What she registered with and changed since")
            .Produces<CustomerProfile>();

        me.MapPut("", async (UpdateProfile body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .WithName("updateProfile")
            .WithSummary("Changes her details; a new phone needs a code first")
            .Produces<CustomerProfile>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        me.MapPost("/phone/code", async (SendPhoneCode body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .WithName("sendPhoneCode")
            .WithSummary("Sends a code to the phone she wants to change to")
            .ProducesSentCode();

        me.MapPost("/phone", async (ConfirmPhone body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .RequireRateLimiting(CustomerRateLimits.Verify)
            .WithName("confirmPhone")
            .WithSummary("Changes her phone with the code, ends her other sessions and tells the old number")
            .Produces<CustomerProfile>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .ProducesProblem(StatusCodes.Status410Gone)
            .ProducesProblem(StatusCodes.Status429TooManyRequests);

        me.MapPost("/deletion/code", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new SendDeletionCode(), token)).ToHttpResult())
            .WithName("sendDeletionCode")
            .WithSummary("Sends a code to her own phone, to delete the account with")
            .ProducesSentCode();

        me.MapPost("/deletion", async (DeleteAccount body, HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
            {
                var deleted = await dispatcher.SendAsync(body, token);
                if (deleted.IsSuccess)
                {
                    context.ClearCustomerSession();
                }

                return deleted.ToHttpResult();
            })
            .RequireRateLimiting(CustomerRateLimits.Verify)
            .WithName("deleteAccount")
            .WithSummary("Erases her account at once and for good, and clears the cookies")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status410Gone)
            .ProducesProblem(StatusCodes.Status429TooManyRequests);
    }
}

file static class SentCode
{
    /// <summary>What every endpoint that sends a code answers.</summary>
    public static RouteHandlerBuilder ProducesSentCode(this RouteHandlerBuilder endpoint) => endpoint
        .Produces<CodeSent>()
        .ProducesProblem(StatusCodes.Status400BadRequest)
        .ProducesProblem(StatusCodes.Status429TooManyRequests)
        .ProducesProblem(StatusCodes.Status502BadGateway)
        .ProducesProblem(StatusCodes.Status503ServiceUnavailable);
}
