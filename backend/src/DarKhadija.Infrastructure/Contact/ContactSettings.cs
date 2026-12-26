using Microsoft.Extensions.Configuration;

namespace DarKhadija.Infrastructure.Contact;

/// <summary>The Contact section, checked when the API starts. Browser tests raise it, because they share one address.</summary>
internal sealed class ContactSettings
{
    public ContactSettings(IConfiguration configuration)
    {
        var settings = configuration.GetSection("Contact");
        SendsPerVisitorPerHour = Read(settings, nameof(SendsPerVisitorPerHour), 3);
        SendsPerPhonePerHour = Read(settings, nameof(SendsPerPhonePerHour), 3);
        SendsPerAddressPerHour = Read(settings, nameof(SendsPerAddressPerHour), 30);
        UncheckedPerVisitorPerHour = Read(settings, nameof(UncheckedPerVisitorPerHour), 1);
        UncheckedPerAddressPerHour = Read(settings, nameof(UncheckedPerAddressPerHour), 5);
    }

    /// <summary>Of a customer or a guest.</summary>
    public int SendsPerVisitorPerHour { get; }

    public int SendsPerPhonePerHour { get; }

    /// <summary>More than a visitor has, because many phones of one mobile network share an address.</summary>
    public int SendsPerAddressPerHour { get; }

    /// <summary>Few, because a bot can leave the check out whenever it wants to.</summary>
    public int UncheckedPerVisitorPerHour { get; }

    public int UncheckedPerAddressPerHour { get; }

    private static int Read(IConfigurationSection settings, string name, int usual) =>
        settings.GetValue(name, usual) is var number and > 0
            ? number
            : throw new InvalidOperationException($"Contact:{name} must be more than 0.");
}
