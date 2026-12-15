using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>The real API with its own connection strings. Settings here win over user secrets.</summary>
public sealed class ApiFactory(string sql, string redis) : WebApplicationFactory<Program>
{
    public string EnvironmentName { get; init; } = Environments.Development;

    public Action<IServiceCollection> TestServices { get; init; } = _ => { };

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(EnvironmentName);
        builder.UseSetting("ConnectionStrings:Database", sql);
        builder.UseSetting("ConnectionStrings:Redis", redis);
        builder.ConfigureTestServices(TestServices);
    }
}
