using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Infrastructure.Contact;

/// <summary>The Turnstile section, checked when the API starts (014).</summary>
internal sealed class TurnstileSettings
{
    /// <param name="environment">Missing in tools and tests that run without a host.</param>
    public TurnstileSettings(IConfiguration configuration, IHostEnvironment? environment = null)
    {
        SecretKey = configuration["Turnstile:SecretKey"] switch
        {
            null or "" when environment?.IsDevelopment() == true => null,
            null or "" => throw new InvalidOperationException("Turnstile:SecretKey is not set. Without it nobody checks who fills in the contact form."),

            // Theirs begin with 1x, 2x or 3x, a real one with 0x.
            ['1' or '2' or '3', 'x', ..] => throw new InvalidOperationException(
                "Turnstile:SecretKey is one of Cloudflare's test keys, which know no real visitor. In development leave it empty."),
            var key => key,
        };
    }

    /// <summary>Null only in development, where nothing is asked of Cloudflare.</summary>
    public string? SecretKey { get; }
}
