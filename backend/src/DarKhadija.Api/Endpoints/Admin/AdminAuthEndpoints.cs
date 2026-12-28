using DarKhadija.Api.Auth;
using DarKhadija.Api.Middleware;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Admins.Auth;
using DarKhadija.Application.Admins.Profile;
using DarKhadija.Application.Admins.TwoFactor;
using DarKhadija.Domain.Common;

namespace DarKhadija.Api.Endpoints.Admin;

internal sealed class AdminAuthEndpoints : IEndpointGroup
{
    public void Map(IEndpointRouteBuilder api)
    {
        var auth = api.MapAdminGroup("/auth").WithTags("Admin sign-in");
        MapSignIn(auth);
        MapProfile(auth);
        MapTwoFactor(auth);
    }

    private static void MapSignIn(RouteGroupBuilder auth)
    {
        auth.MapPost("/login", async (Login body, IDispatcher dispatcher, HttpContext http, CancellationToken token) =>
                SignIn(http, await dispatcher.SendAsync(body, token)))
            .WithName("adminLogin")
            .WithSummary("Starts signing in; the answer holds a session or the next step")
            .Produces<SignInResponse>()
            .RequireRateLimiting(AdminRateLimits.Login)
            .AllowAnonymous();

        auth.MapPost("/2fa", async (VerifyTwoFactor body, IDispatcher dispatcher, HttpContext http, CancellationToken token) =>
                SignIn(http, await dispatcher.SendAsync(body, token)))
            .WithName("adminVerifyTwoFactor")
            .WithSummary("Continues signing in with a code or a recovery code")
            .Produces<SignInResponse>()
            .RequireRateLimiting(AdminRateLimits.TwoFactor)
            .AllowAnonymous();

        auth.MapPost("/password/first", async (ChangeFirstPassword body, IDispatcher dispatcher, HttpContext http, CancellationToken token) =>
                SignIn(http, await dispatcher.SendAsync(body, token)))
            .WithName("adminChangeFirstPassword")
            .WithSummary("Continues signing in by replacing a temporary password")
            .Produces<SignInResponse>()
            .RequireRateLimiting(AdminRateLimits.Login)
            .AllowAnonymous();

        auth.MapPost("/refresh", RefreshAsync)
            .WithName("adminRefresh")
            .WithSummary("New access token from the refresh cookie")
            .Produces<AccessTokenResponse>()
            .AllowAnonymous();

        // Anonymous, so that signing out also works after the access token has expired.
        auth.MapPost("/logout", async (IDispatcher dispatcher, HttpContext http, CancellationToken token) =>
                SignOut(http, await dispatcher.SendAsync(new Logout(http.Request.Cookies[AdminCookies.Refresh]), token)))
            .WithName("adminLogout")
            .WithSummary("Ends this session")
            .Produces(StatusCodes.Status204NoContent)
            .AllowAnonymous();

        auth.MapPost("/logout-all", async (IDispatcher dispatcher, HttpContext http, CancellationToken token) =>
                SignOut(http, await dispatcher.SendAsync(new LogoutAll(), token)))
            .WithName("adminLogoutAll")
            .WithSummary("Ends every session of the signed-in admin")
            .Produces(StatusCodes.Status204NoContent);

        auth.MapGet("/sessions", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new ListSessions(), token)).ToHttpResult())
            .WithName("adminSessions")
            .WithSummary("Where the signed-in admin is signed in, this session first")
            .Produces<IReadOnlyList<AdminSessionView>>();

        auth.MapDelete("/sessions/{id:guid}", async (Guid id, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(new EndSession(id), token)).ToHttpResult())
            .WithName("adminEndSession")
            .WithSummary("Ends one of her own sessions, also when it is over already (404 SESSION_NOT_FOUND)")
            .Produces(StatusCodes.Status204NoContent);
    }

    private static void MapProfile(RouteGroupBuilder auth)
    {
        auth.MapGet("/me", async (IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.QueryAsync(new GetMe(), token)).ToHttpResult())
            .WithName("adminMe")
            .WithSummary("The signed-in admin and what she may do")
            .Produces<AdminProfile>();

        auth.MapPut("/me", async (UpdateMe body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .WithName("adminUpdateMe")
            .WithSummary("Changes her own name, language and theme")
            .Produces<AdminProfile>();

        auth.MapPut("/password", async (ChangePassword body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .WithName("adminChangePassword")
            .WithSummary("Changes her own password and ends her other sessions")
            .Produces(StatusCodes.Status204NoContent)
            .RequireRateLimiting(AdminRateLimits.Login);
    }

    private static void MapTwoFactor(RouteGroupBuilder auth)
    {
        // Setup is open to a signed-in admin, or to one whose sign-in is waiting for it (challengeToken).
        auth.MapPost("/2fa/setup", async (BeginTwoFactorSetup body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .WithName("adminBeginTwoFactorSetup")
            .WithSummary("New key for an authenticator app")
            .Produces<TwoFactorKey>()
            .RequireRateLimiting(AdminRateLimits.TwoFactor)
            .AllowAnonymous();

        auth.MapPost("/2fa/confirm", async (ConfirmTwoFactorSetup body, IDispatcher dispatcher, HttpContext http, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult(done => new TwoFactorTurnedOnResponse(
                    done.RecoveryCodes, done.SignIn is { } next ? Respond(http, next) : null)))
            .WithName("adminConfirmTwoFactorSetup")
            .WithSummary("Turns two-factor sign-in on with the first code")
            .Produces<TwoFactorTurnedOnResponse>()
            .RequireRateLimiting(AdminRateLimits.TwoFactor)
            .AllowAnonymous();

        auth.MapPost("/2fa/disable", async (DisableTwoFactor body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .WithName("adminDisableTwoFactor")
            .WithSummary("Turns off her own two-factor sign-in, with a code as proof")
            .Produces(StatusCodes.Status204NoContent)
            .RequireRateLimiting(AdminRateLimits.TwoFactor);

        auth.MapPost("/2fa/recovery-codes", async (RegenerateRecoveryCodes body, IDispatcher dispatcher, CancellationToken token) =>
                (await dispatcher.SendAsync(body, token)).ToHttpResult())
            .WithName("adminRegenerateRecoveryCodes")
            .WithSummary("Ten new recovery codes; the old ones stop working")
            .Produces<NewRecoveryCodes>()
            .RequireRateLimiting(AdminRateLimits.TwoFactor);
    }

    private static async Task<IResult> RefreshAsync(IDispatcher dispatcher, HttpContext http, CancellationToken token)
    {
        var result = await dispatcher.SendAsync(new RefreshSession(http.Request.Cookies[AdminCookies.Refresh]), token);
        if (result.IsSuccess)
        {
            http.SetSession(result.Value);
        }
        else if (result.Error.Type == ErrorType.Unauthorized)
        {
            http.ClearSession(); // Only when the session is over, not while the database is down.
        }

        return result.ToHttpResult(session => new AccessTokenResponse(session.AccessToken, session.ExpiresIn));
    }

    private static IResult SignOut(HttpContext http, Result<Unit> result)
    {
        if (result.IsSuccess)
        {
            http.ClearSession();
        }

        return result.ToHttpResult();
    }

    private static IResult SignIn(HttpContext http, Result<SignInResult> result) =>
        result.ToHttpResult(value => Respond(http, value));

    private static SignInResponse Respond(HttpContext http, SignInResult result)
    {
        if (result.Session is { } session)
        {
            http.SetSession(session);
        }

        return new SignInResponse(
            result.Step, result.ChallengeToken, result.Session?.AccessToken, result.Session?.ExpiresIn, result.Session?.Admin);
    }
}

/// <param name="ChallengeToken">Opens the next step for 5 minutes. Null once signed in.</param>
/// <param name="AccessToken">Null until signed in, like the two after it.</param>
/// <param name="ExpiresIn">Seconds.</param>
internal sealed record SignInResponse(
    SignInStep Step, string? ChallengeToken, string? AccessToken, int? ExpiresIn, AdminProfile? Admin);

/// <param name="ExpiresIn">Seconds.</param>
internal sealed record AccessTokenResponse(string AccessToken, int ExpiresIn);

/// <param name="RecoveryCodes">Shown once and never again.</param>
/// <param name="SignIn">Only when setup was the last step of signing in.</param>
internal sealed record TwoFactorTurnedOnResponse(IReadOnlyList<string> RecoveryCodes, SignInResponse? SignIn);
