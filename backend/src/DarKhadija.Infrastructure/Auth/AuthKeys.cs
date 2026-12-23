using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Infrastructure.Auth;

/// <summary>
/// The secrets of signing in, each 32 random bytes as base64. They are separate so that replacing one, such as
/// the signing key, which only ends the open access tokens, never touches what the others protect.
/// </summary>
internal sealed class AuthKeys
{
    private const int KeyLength = 32;

    /// <param name="environment">Missing in tools and tests that run without a host.</param>
    public AuthKeys(IConfiguration configuration, IHostEnvironment? environment = null)
    {
        var mayUseDefaults = environment is null || environment.IsDevelopment();

        Signing = Read(configuration, "Auth:SigningKey")
            ?? (mayUseDefaults ? RandomNumberGenerator.GetBytes(KeyLength) : throw Missing("Auth:SigningKey"));

        // Always the same on development machines, or two-factor sign-in would break at every restart.
        TwoFactor = Read(configuration, "Auth:TwoFactorKey")
            ?? (mayUseDefaults
                ? SHA256.HashData(Encoding.UTF8.GetBytes("Dar Khadija development only"))
                : throw Missing("Auth:TwoFactorKey"));

        Otp = Read(configuration, "Auth:OtpKey")
            ?? (mayUseDefaults ? RandomNumberGenerator.GetBytes(KeyLength) : throw Missing("Auth:OtpKey"));
    }

    /// <summary>Signs access tokens.</summary>
    public byte[] Signing { get; }

    /// <summary>Encrypts two-factor secrets. Losing it means every admin must set up two-factor sign-in again.</summary>
    public byte[] TwoFactor { get; }

    /// <summary>
    /// Hashes customers' codes, and the phones in names of Redis keys. Replacing it ends the codes that are on
    /// their way and starts the counts of sent codes again.
    /// </summary>
    public byte[] Otp { get; }

    private static byte[]? Read(IConfiguration configuration, string name)
    {
        if (configuration[name] is not { Length: > 0 } text)
        {
            return null;
        }

        var key = new byte[KeyLength];
        return Convert.TryFromBase64String(text, key, out var length) && length == KeyLength
            ? key
            : throw new InvalidOperationException($"{name} must be {KeyLength} bytes as base64: openssl rand -base64 32");
    }

    private static InvalidOperationException Missing(string name) =>
        new($"{name} is not set. Create one with: openssl rand -base64 32");
}
