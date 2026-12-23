using Microsoft.Extensions.Configuration;

namespace DarKhadija.Infrastructure.Customers;

/// <summary>The WhatsApp section, read when the API starts. Every value is needed.</summary>
internal sealed class WhatsAppSettings(IConfiguration configuration)
{
    /// <summary>The id that Meta gives the shop's number, not the number itself.</summary>
    public string PhoneNumberId { get; } = Required(configuration, "PhoneNumberId");

    public string AccessToken { get; } = Required(configuration, "AccessToken");

    /// <summary>Of the Graph API, such as v26.0. Meta ends each version about two years after its release.</summary>
    public string ApiVersion { get; } = Required(configuration, "ApiVersion");

    /// <summary>An approved authentication template with a copy-code button, in Arabic (ar) and English (en).</summary>
    public string OtpTemplate { get; } = Required(configuration, "OtpTemplate");

    /// <summary>An approved utility template without variables, in the same two languages.</summary>
    public string PhoneChangedTemplate { get; } = Required(configuration, "PhoneChangedTemplate");

    private static string Required(IConfiguration configuration, string name) =>
        configuration[$"WhatsApp:{name}"] is { Length: > 0 } value
            ? value
            : throw new InvalidOperationException($"WhatsApp:{name} is not set. Without it nobody can sign in to the shop.");
}
