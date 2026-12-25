using Microsoft.Extensions.Configuration;

namespace DarKhadija.Infrastructure.Reviews;

/// <summary>The Reviews section, checked when the API starts. Browser tests raise it, because they share one address.</summary>
internal sealed class ReviewSettings
{
    public ReviewSettings(IConfiguration configuration)
    {
        var settings = configuration.GetSection("Reviews");
        SendsPerGuestPerHour = Read(settings, nameof(SendsPerGuestPerHour), 5);
        SendsPerCustomerPerDay = Read(settings, nameof(SendsPerCustomerPerDay), 20);
        SendsPerAddressPerHour = Read(settings, nameof(SendsPerAddressPerHour), 30);
    }

    public int SendsPerGuestPerHour { get; }

    public int SendsPerCustomerPerDay { get; }

    /// <summary>More than a guest has, because many phones of one mobile network share an address.</summary>
    public int SendsPerAddressPerHour { get; }

    private static int Read(IConfigurationSection settings, string name, int usual) =>
        settings.GetValue(name, usual) is var number and > 0
            ? number
            : throw new InvalidOperationException($"Reviews:{name} must be more than 0.");
}
