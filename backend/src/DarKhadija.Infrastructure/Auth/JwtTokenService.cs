using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace DarKhadija.Infrastructure.Auth;

internal sealed class JwtTokenService(AuthKeys keys, IClock clock) : ITokenService
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(15);

    private readonly JsonWebTokenHandler _handler = new();

    private readonly SigningCredentials _credentials =
        new(new SymmetricSecurityKey(keys.Signing), SecurityAlgorithms.HmacSha256);

    public AccessToken CreateAccessToken(int adminId, Guid sessionId)
    {
        var now = clock.UtcNow;
        var token = _handler.CreateToken(new SecurityTokenDescriptor
        {
            Issuer = AdminTokens.Issuer,
            Audience = AdminTokens.Audience,
            IssuedAt = now,
            NotBefore = now,
            Expires = now + Lifetime,
            Claims = new Dictionary<string, object>
            {
                [AdminTokens.AdminIdClaim] = adminId.ToString(CultureInfo.InvariantCulture),
                [AdminTokens.SessionIdClaim] = sessionId.ToString(),
            },
            SigningCredentials = _credentials,
        });
        return new AccessToken(token, (int)Lifetime.TotalSeconds);
    }

    public RawRefreshToken CreateRefreshToken()
    {
        var value = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
        return new RawRefreshToken(value, HashRefreshToken(value));
    }

    /// <summary>The token is random, so a plain hash cannot be guessed back.</summary>
    public string HashRefreshToken(string value) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));
}

/// <summary>How the scheme named after the audience checks what <see cref="JwtTokenService"/> issues.</summary>
internal sealed class AdminTokenValidation(AuthKeys keys, IClock clock) : IConfigureNamedOptions<JwtBearerOptions>
{
    public void Configure(string? name, JwtBearerOptions options)
    {
        if (name != AdminTokens.Audience)
        {
            return;
        }

        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidIssuer = AdminTokens.Issuer,
            ValidAudience = AdminTokens.Audience,
            IssuerSigningKey = new SymmetricSecurityKey(keys.Signing),
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            RequireExpirationTime = true,
            LifetimeValidator = (_, expires, _, _) => expires > clock.UtcNow,
        };
    }

    public void Configure(JwtBearerOptions options) => Configure(Options.DefaultName, options);
}
