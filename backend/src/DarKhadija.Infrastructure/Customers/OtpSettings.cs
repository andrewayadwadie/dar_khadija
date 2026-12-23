using DarKhadija.Domain.Auth;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Infrastructure.Customers;

/// <summary>The Otp section, checked when the API starts.</summary>
internal sealed class OtpSettings
{
    /// <param name="environment">Missing in tools and tests that run without a host.</param>
    public OtpSettings(IConfiguration configuration, IHostEnvironment? environment = null)
    {
        var settings = configuration.GetSection("Otp");
        SendsPerShop = Read(settings, "SendsPerHour", OtpPolicy.SendsPerShop);
        SendsPerPhone = Read(settings, "SendsPerPhone", OtpPolicy.SendsPerPhone);
        SendsPerAddress = Read(settings, "SendsPerAddress", OtpPolicy.SendsPerAddress);

        if (settings["FixedCode"] is not { Length: > 0 } code)
        {
            return;
        }

        if (environment is not null && !environment.IsDevelopment())
        {
            throw new InvalidOperationException("Otp:FixedCode works only in development. With it anyone could sign in to any account.");
        }

        FixedCode = OtpPolicy.IsCode(code)
            ? code
            : throw new InvalidOperationException($"Otp:FixedCode must be {OtpPolicy.CodeLength} digits.");
    }

    public int SendsPerShop { get; }

    /// <summary>Raised only for browser tests, like <see cref="SendsPerAddress"/>.</summary>
    public int SendsPerPhone { get; }

    public int SendsPerAddress { get; }

    /// <summary>A code that browser tests know. Null means a random one.</summary>
    public string? FixedCode { get; }

    private static int Read(IConfigurationSection settings, string name, int usual) =>
        settings.GetValue(name, usual) is var number and > 0
            ? number
            : throw new InvalidOperationException($"Otp:{name} must be more than 0.");
}
