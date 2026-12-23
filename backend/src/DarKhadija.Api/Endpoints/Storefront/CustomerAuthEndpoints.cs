using System.Text.Json.Serialization;
using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Api.Shopping;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Customers.Auth;
using DarKhadija.Domain.Common;

namespace DarKhadija.Api.Endpoints.Storefront;

/// <summary>Signing in and registering with a code sent on WhatsApp (010). The session travels only in cookies.</summary>
internal sealed class CustomerAuthEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var auth = api.MapGroup("/auth").WithTags("Customer auth");

        auth.MapPost("/otp/send", async (SendCode body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .NoStore()
            .WithName("sendCustomerCode")
            .WithSummary("Sends a sign-in code on WhatsApp; the answer does not say whether the phone has an account")
            .Produces<CodeSent>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status429TooManyRequests)
            .ProducesProblem(StatusCodes.Status502BadGateway)
            .ProducesProblem(StatusCodes.Status503ServiceUnavailable);

        auth.MapPost("/otp/verify", async (VerifyCode body, HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                Answer(context, await dispatcher.SendAsync(body, token)))
            .NoStore()
            .RequireRateLimiting(CustomerRateLimits.Verify)
            .WithName("verifyCustomerCode")
            .WithSummary("Signs her in with the code, or answers a token with which a phone without an account can register")
            .Produces<AuthReply>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status410Gone)
            .ProducesProblem(StatusCodes.Status429TooManyRequests);

        auth.MapPost("/register", async (Register body, HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                Answer(context, await dispatcher.SendAsync(body, token)))
            .NoStore()
            .RequireRateLimiting(CustomerRateLimits.Verify)
            .WithName("registerCustomer")
            .WithSummary("Makes an account for the phone she has just proven, and signs her in")
            .Produces<AuthReply>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .ProducesProblem(StatusCodes.Status410Gone)
            .ProducesProblem(StatusCodes.Status429TooManyRequests);

        auth.MapPost("/refresh", RefreshAsync)
            .NoStore()
            .WithName("refreshCustomer")
            .WithSummary("Renews her session from its cookie; a refusal clears the cookies, and she is a guest")
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status401Unauthorized);

        auth.MapPost("/logout", async (HttpContext context, IDispatcher dispatcher, CancellationToken token) =>
                SignOut(context, await dispatcher.SendAsync(
                    new LogoutCustomer(context.Request.Cookies[CustomerCookies.Refresh]), token)))
            .NoStore()
            .WithName("logoutCustomer")
            .WithSummary("Ends her session on this device; fine also without one")
            .Produces(StatusCodes.Status204NoContent);
    }

    private static async Task<IResult> RefreshAsync(HttpContext context, IDispatcher dispatcher, CancellationToken token)
    {
        var renewed = await dispatcher.SendAsync(
            new RefreshCustomerSession(context.Request.Cookies[CustomerCookies.Refresh]), token);
        if (renewed.IsSuccess)
        {
            context.SetCustomerSession(renewed.Value);
            return Results.NoContent();
        }

        if (renewed.Error.Type == ErrorType.Unauthorized)
        {
            context.ClearCustomerSession(); // Only when the session is over, not while the database is down.
        }

        return renewed.ToHttpResult();
    }

    private static IResult SignOut(HttpContext context, Result<Unit> result)
    {
        if (result.IsSuccess)
        {
            context.ClearCustomerSession();
        }

        return result.ToHttpResult();
    }

    private static IResult Answer(HttpContext context, Result<CustomerSignInResult> result) => result.ToHttpResult(signIn =>
    {
        if (signIn.Session is null)
        {
            return new AuthReply(AuthStatus.RegistrationRequired, signIn.RegistrationToken, null);
        }

        context.SetCustomerSession(signIn.Session);
        return new AuthReply(AuthStatus.SignedIn, null, signIn.ListsFull);
    });

    private enum AuthStatus
    {
        [JsonStringEnumMemberName("signedIn")]
        SignedIn,

        [JsonStringEnumMemberName("registrationRequired")]
        RegistrationRequired,
    }

    /// <param name="RegistrationToken">Only when she has to register.</param>
    /// <param name="ListsFull">Only when she is signed in: some of what she saved as a guest did not fit.</param>
    private sealed record AuthReply(
        AuthStatus Status,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? RegistrationToken,
        [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] bool? ListsFull);
}
