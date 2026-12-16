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

    public string EnvironmentName { get; init; } = Environments.Development;

    public Action<IServiceCollection> TestServices { get; init; } = _ => { };

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(EnvironmentName);
        builder.UseSetting("ConnectionStrings:Database", sql);
        builder.UseSetting("ConnectionStrings:Redis", redis);
        builder.UseSetting("Auth:SigningKey", SigningKey);
        builder.UseSetting("Auth:TwoFactorKey", TwoFactorKey);

        // Empty, so an Owner from a developer's own secrets never appears in a test database.
        builder.UseSetting("Seed:OwnerEmail", "");
        builder.ConfigureTestServices(TestServices);
    }

    private static string NewKey() => Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
}
