using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Infrastructure;
using DotNet.Testcontainers.Builders;
using DotNet.Testcontainers.Containers;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests.Settings;

/// <summary>R2 speaks the S3 protocol, so a small S3 server stands in for it.</summary>
public sealed class StorageTests : IAsyncLifetime
{
    private const string Bucket = "dar-khadija";

    private const ushort Port = 9090;

    private readonly IContainer _s3 = new ContainerBuilder("adobe/s3mock:4.9.1")
        .WithEnvironment("COM_ADOBE_TESTING_S3MOCK_STORE_INITIAL_BUCKETS", Bucket)
        .WithPortBinding(Port, assignRandomHostPort: true)
        .WithWaitStrategy(Wait.ForUnixContainer().UntilHttpRequestIsSucceeded(
            request => request.ForPort(Port).ForPath("/favicon.ico")))
        .Build();

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private string Endpoint => $"http://{_s3.Hostname}:{_s3.GetMappedPublicPort(Port)}";

    public async ValueTask InitializeAsync() => await _s3.StartAsync(Token);

    public ValueTask DisposeAsync() => _s3.DisposeAsync();

    [Fact]
    public async Task File_is_stored_with_its_type_and_may_be_cached_forever()
    {
        await using var provider = Services(new() { ["Storage:R2:Endpoint"] = Endpoint });
        var storage = provider.GetRequiredService<IFileStorage>();

        await storage.SaveAsync("images/abc/480.webp", "a picture"u8.ToArray(), "image/webp", Token);

        Assert.Equal("https://images.example.com/images/abc/480.webp", storage.UrlOf("images/abc/480.webp"));
        using var client = new HttpClient();
        using var stored = await client.GetAsync(new Uri($"{Endpoint}/{Bucket}/images/abc/480.webp"), Token);
        Assert.Equal(HttpStatusCode.OK, stored.StatusCode);
        Assert.Equal("a picture", await stored.Content.ReadAsStringAsync(Token));
        Assert.Equal("image/webp", stored.Content.Headers.ContentType!.MediaType);
        Assert.Contains("immutable", string.Join(',', stored.Headers.GetValues("Cache-Control")), StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("Storage:R2:Bucket")]
    [InlineData("Storage:R2:SecretKey")]
    public async Task Missing_setting_is_named(string name)
    {
        await using var provider = Services(new() { [name] = "" });

        var failure = Assert.Throws<InvalidOperationException>(provider.GetRequiredService<IFileStorage>);

        Assert.Contains(name, failure.Message, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("Development", HttpStatusCode.OK)]
    [InlineData("Production", HttpStatusCode.NotFound)]
    public async Task Only_a_developers_api_serves_its_own_uploads(string environment, HttpStatusCode expected)
    {
        var folder = Directory.CreateTempSubdirectory("dk-uploads-");
        try
        {
            await File.WriteAllTextAsync(Path.Combine(folder.FullName, "480.webp"), "a picture", Token);
            await using var api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis)
            {
                EnvironmentName = environment,
                Settings = new Dictionary<string, string> { ["Storage:LocalFolder"] = folder.FullName },
            };
            using var client = api.CreateClient();

            using var answer = await client.GetAsync(new Uri("/uploads/480.webp", UriKind.Relative), Token);

            Assert.Equal(expected, answer.StatusCode);
            if (expected == HttpStatusCode.OK)
            {
                Assert.Equal("image/webp", answer.Content.Headers.ContentType!.MediaType);
                Assert.Equal("nosniff", answer.Headers.GetValues("X-Content-Type-Options").Single());
            }
        }
        finally
        {
            folder.Delete(recursive: true);
        }
    }

    private ServiceProvider Services(Dictionary<string, string?> changes) => new ServiceCollection()
        .AddSingleton<IConfiguration>(new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Storage:Provider"] = "R2",
                ["Storage:PublicAddress"] = "https://images.example.com/",
                ["Storage:R2:Endpoint"] = Endpoint,
                ["Storage:R2:Bucket"] = Bucket,
                ["Storage:R2:AccessKey"] = "key",
                ["Storage:R2:SecretKey"] = "secret",
            })
            .AddInMemoryCollection(changes)
            .Build())
        .AddSingleton<IHostEnvironment>(new TestEnvironment())
        .AddLogging()
        .AddInfrastructure()
        .BuildServiceProvider();

    private sealed class TestEnvironment : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Production;

        public string ApplicationName { get; set; } = "Tests";

        public string ContentRootPath { get; set; } = Path.GetTempPath();

        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
