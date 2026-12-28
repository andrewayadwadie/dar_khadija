using System.Security.Cryptography;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>The real API with its own connection strings. Settings here win over user secrets.</summary>
public sealed class ApiFactory(string sql, string redis) : WebApplicationFactory<Program>
{
    private static readonly string SigningKey = NewKey();

    private static readonly string TwoFactorKey = NewKey();

    private static readonly string OtpKey = NewKey();

    public string EnvironmentName { get; init; } = Environments.Development;

    /// <summary>Configuration of one test, such as "Storefront:Address".</summary>
    public IReadOnlyDictionary<string, string> Settings { get; init; } = new Dictionary<string, string>();

    public Action<IServiceCollection> TestServices { get; init; } = _ => { };

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(EnvironmentName);
        builder.UseSetting("ConnectionStrings:Database", sql);
        builder.UseSetting("ConnectionStrings:Redis", redis);
        builder.UseSetting("Auth:SigningKey", SigningKey);
        builder.UseSetting("Auth:TwoFactorKey", TwoFactorKey);
        builder.UseSetting("Auth:OtpKey", OtpKey);

        // Enough to start. Nothing goes out: AdminApi puts FakeWhatsApp in Meta's place, and so does a test without it.
        if (EnvironmentName != Environments.Development)
        {
            builder.UseSetting("WhatsApp:Mode", "Meta");
            foreach (var name in (string[])
                ["PhoneNumberId", "AccessToken", "ApiVersion", "OtpTemplate", "PhoneChangedTemplate", "AppSecret", "VerifyToken"])
            {
                builder.UseSetting($"WhatsApp:{name}", "test");
            }

            builder.UseSetting("Storefront:PublicAddress", "https://shop.example.com");
        }

        // The same for emails: nothing listens on this port, so what a test promises waits in the outbox.
        builder.UseSetting("Email:Host", "127.0.0.1");
        builder.UseSetting("Email:Port", "1");
        builder.UseSetting("Email:Security", "StartTls");
        builder.UseSetting("Email:UserName", "test");
        builder.UseSetting("Email:Password", "test");
        builder.UseSetting("Email:From", "Dar Khadija <shop@example.com>");
        builder.UseSetting("Dashboard:Address", "https://dashboard.example.com");
        builder.UseSetting("Turnstile:SecretKey", "0x-test");

        // Empty, so an Owner from a developer's own secrets never appears in a test database.
        builder.UseSetting("Seed:OwnerEmail", "");
        foreach (var (name, value) in Settings)
        {
            builder.UseSetting(name, value);
        }

        builder.ConfigureTestServices(TestServices);
    }

    private static string NewKey() => Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
}
