using System.Globalization;
using System.Net.Http.Json;
using System.Text.Json;
using DarKhadija.Infrastructure.Persistence.Seeding;
using DotNet.Testcontainers.Builders;
using DotNet.Testcontainers.Containers;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>
/// A real mail server that keeps what it gets. It refuses everybody outside example.com, as a real one refuses a mailbox
/// that does not exist.
/// </summary>
public sealed class Mailpit : IAsyncLifetime
{
    private readonly IContainer _container = new ContainerBuilder("axllent/mailpit:v1.35")
        .WithEnvironment("MP_DISABLE_VERSION_CHECK", "true")
        .WithEnvironment("MP_SMTP_ALLOWED_RECIPIENTS", @"@example\.com$")
        .WithPortBinding(1025, assignRandomHostPort: true)
        .WithPortBinding(8025, assignRandomHostPort: true)
        .WithWaitStrategy(Wait.ForUnixContainer().UntilHttpRequestIsSucceeded(request => request.ForPort(8025).ForPath("/readyz")))
        .Build();

    public int Port => _container.GetMappedPublicPort(1025);

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => await _container.StartAsync(Token);

    public ValueTask DisposeAsync() => _container.DisposeAsync();

    /// <summary>GET of its own API, such as "messages".</summary>
    public async Task<JsonElement> ReadAsync(string path)
    {
        using var client = new HttpClient { BaseAddress = new Uri($"http://{_container.Hostname}:{_container.GetMappedPublicPort(8025)}") };
        return await client.GetFromJsonAsync<JsonElement>($"/api/v1/{path}", Token);
    }

    /// <summary>The whole email with this Message-ID, without the domain behind it.</summary>
    public async Task<JsonElement> EmailAsync(string messageId)
    {
        var all = (await ReadAsync("messages")).GetProperty("messages").EnumerateArray();
        var id = all.First(email => email.GetProperty("MessageID").GetString() == $"{messageId}@example.com").GetProperty("ID").GetString();
        return await ReadAsync($"message/{id}");
    }

    /// <summary>The API as a developer starts it, without a database, sending its emails here.</summary>
    /// <param name="port">Another one than its own, where nobody listens.</param>
    internal ApiFactory NewApi(LogCapture logs, int? port = null) => new(Backing.DeadSql, Backing.DeadRedis)
    {
        Settings = new Dictionary<string, string>
        {
            ["Email:Host"] = _container.Hostname,
            ["Email:Port"] = (port ?? Port).ToString(CultureInfo.InvariantCulture),
            ["Email:Security"] = "None",
            ["Email:UserName"] = "",
            ["Email:Password"] = "",
            ["Email:From"] = "Dar Khadija <shop@example.com>",
        },
        TestServices = services =>
        {
            services.WithoutOutboxJob().AddSingleton<ILogEventSink>(logs);

            // Migrations and seeds have nothing to do with it, and there is no database.
            services.Remove(services.Single(service =>
                service.ServiceType == typeof(IHostedService) && service.ImplementationType == typeof(DatabaseInitializer)));
        },
    };
}
