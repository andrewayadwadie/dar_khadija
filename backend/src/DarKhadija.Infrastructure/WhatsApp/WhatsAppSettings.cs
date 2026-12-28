using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.ValueObjects;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Infrastructure.WhatsApp;

internal enum WhatsAppMode
{
    /// <summary>Through Meta's WhatsApp Cloud API.</summary>
    Meta,

    /// <summary>As emails to one address of the shop, until there is an account at Meta (016, FR-012).</summary>
    Mailbox,
}

/// <param name="PhoneNumberId">The id that Meta gives the shop's number, not the number itself.</param>
/// <param name="ApiVersion">Of the Graph API, such as v26.0. Meta ends each version about two years after its release.</param>
/// <param name="OtpTemplate">An approved authentication template with a copy-code button, in Arabic (ar) and English (en).</param>
/// <param name="PhoneChangedTemplate">An approved utility template without variables, in the same two languages.</param>
/// <param name="AppSecret">Meta signs its reports with it.</param>
/// <param name="VerifyToken">A word of our own that Meta repeats once, when the webhook is set up.</param>
internal sealed record MetaAccount(
    string PhoneNumberId, string AccessToken, string ApiVersion, string OtpTemplate, string PhoneChangedTemplate, string AppSecret,
    string VerifyToken)
{
    /// <summary>A record would print its secrets.</summary>
    public override string ToString() => nameof(MetaAccount);
}

/// <summary>The WhatsApp section and the public address of the shop, checked when the API starts. Each mode needs its own values.</summary>
internal sealed class WhatsAppSettings
{
    private readonly IConfigurationSection _settings;

    /// <param name="environment">Missing in tools and tests that run without a host.</param>
    public WhatsAppSettings(IConfiguration configuration, IHostEnvironment? environment = null)
    {
        _settings = configuration.GetSection("WhatsApp");
        Mode = _settings[nameof(Mode)] switch
        {
            nameof(WhatsAppMode.Meta) => WhatsAppMode.Meta,
            nameof(WhatsAppMode.Mailbox) => WhatsAppMode.Mailbox,
            _ => throw new InvalidOperationException(
                "WhatsApp:Mode must be Meta or, until the shop has an account there, Mailbox."),
        };
        if (Mode is WhatsAppMode.Meta)
        {
            Meta = new MetaAccount(
                Required(nameof(MetaAccount.PhoneNumberId)), Required(nameof(MetaAccount.AccessToken)),
                Required(nameof(MetaAccount.ApiVersion)), Required(nameof(MetaAccount.OtpTemplate)),
                Required(nameof(MetaAccount.PhoneChangedTemplate)), Required(nameof(MetaAccount.AppSecret)),
                Required(nameof(MetaAccount.VerifyToken)));
        }
        else
        {
            Mailbox = EmailAddress.Create(_settings[nameof(Mailbox)]) is { IsSuccess: true } mailbox
                ? mailbox.Value
                : throw new InvalidOperationException(
                    "WhatsApp:Mailbox must be the email address that gets every code and message while WhatsApp:Mode is Mailbox.");
        }

        Storefront = StorefrontIn(configuration, environment?.IsDevelopment() == true);
    }

    public WhatsAppMode Mode { get; }

    /// <summary>Null in the mode <see cref="WhatsAppMode.Mailbox"/>.</summary>
    public MetaAccount? Meta { get; }

    /// <summary>Null in the mode <see cref="WhatsAppMode.Meta"/>.</summary>
    public EmailAddress? Mailbox { get; }

    public StorefrontAddress Storefront { get; }

    /// <summary>What the test mailbox calls a template whose name only Meta's account knows.</summary>
    public string NameOf(string setting) => _settings[setting] is { Length: > 0 } name ? name : $"WhatsApp:{setting}";

    private static StorefrontAddress StorefrontIn(IConfiguration configuration, bool isDevelopment) =>
        Uri.TryCreate(configuration["Storefront:PublicAddress"], UriKind.Absolute, out var address)
        && (address.Scheme == Uri.UriSchemeHttps || (isDevelopment && address.Scheme == Uri.UriSchemeHttp))
            ? new StorefrontAddress(address.GetLeftPart(UriPartial.Path).TrimEnd('/'))
            : throw new InvalidOperationException(
                "Storefront:PublicAddress must be the https address where shoppers find the shop, for the links in messages.");

    private string Required(string name) => _settings[name] is { Length: > 0 } value
        ? value
        : throw new InvalidOperationException(
            $"WhatsApp:{name} is not set. While WhatsApp:Mode is Meta, nobody can sign in to the shop or hear about an order without it.");
}
