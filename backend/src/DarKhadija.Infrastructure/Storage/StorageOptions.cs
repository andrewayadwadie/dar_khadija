using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Infrastructure.Storage;

/// <summary>The Storage section. A missing value is reported when it is first needed, like a connection string.</summary>
internal sealed class StorageOptions(IConfiguration configuration, IHostEnvironment environment)
{
    private readonly IConfigurationSection _settings = configuration.GetSection("Storage");

    public bool IsLocal => Provider.Equals("Local", StringComparison.OrdinalIgnoreCase);

    /// <summary>A full path, or one inside the API's folder.</summary>
    public string LocalFolder => Path.Combine(environment.ContentRootPath, _settings["LocalFolder"] ?? "uploads");

    public string Endpoint => Required("R2:Endpoint");

    public string Bucket => Required("R2:Bucket");

    public string AccessKey => Required("R2:AccessKey");

    public string SecretKey => Required("R2:SecretKey");

    private string Provider
    {
        get
        {
            var provider = _settings["Provider"] is { Length: > 0 } value ? value : "Local";
            return provider.ToUpperInvariant() is "LOCAL" or "R2"
                ? provider
                : throw new InvalidOperationException($"Storage:Provider must be Local or R2, not '{provider}'.");
        }
    }

    public string UrlOf(string path) => $"{Required("PublicAddress").TrimEnd('/')}/{path}";

    private string Required(string name) => _settings[name] is { Length: > 0 } value
        ? value
        : throw new InvalidOperationException($"Storage:{name} is not set.");
}
