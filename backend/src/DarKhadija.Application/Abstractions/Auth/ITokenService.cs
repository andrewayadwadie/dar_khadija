namespace DarKhadija.Application.Abstractions.Auth;

public interface ITokenService
{
    /// <summary>A short-lived token that names the admin and the session, and nothing else.</summary>
    AccessToken CreateAccessToken(int adminId, Guid sessionId);

    /// <summary>The same for a customer. Neither opens what the other does.</summary>
    AccessToken CreateCustomerToken(int customerId, Guid sessionId);

    RawRefreshToken CreateRefreshToken();

    string HashRefreshToken(string value);
}

/// <param name="ExpiresIn">Seconds.</param>
public sealed record AccessToken(string Value, int ExpiresIn);

/// <summary>Only the hash is ever stored.</summary>
public sealed record RawRefreshToken(string Value, string Hash);

/// <summary>Names that the issuer and the validator of admin tokens share.</summary>
public static class AdminTokens
{
    /// <summary>Customer tokens use another audience, so they never open the dashboard (FR-009).</summary>
    public const string Audience = "dk-dashboard";

    public const string Issuer = "dar-khadija";

    public const string AdminIdClaim = "sub";

    public const string AudienceClaim = "aud";

    public const string SessionIdClaim = "sid";
}

/// <summary>The same for customer tokens. Issuer and claims are those of <see cref="AdminTokens"/>.</summary>
public static class CustomerTokens
{
    public const string Audience = "dk-storefront";
}
