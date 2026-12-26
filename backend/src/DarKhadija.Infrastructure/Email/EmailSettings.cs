using DarKhadija.Application.Abstractions;
using MailKit.Security;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using MimeKit;

namespace DarKhadija.Infrastructure.Email;

/// <summary>The Email section and the address of the dashboard, checked when the API starts (014).</summary>
internal sealed class EmailSettings
{
    /// <param name="environment">Missing in tools and tests that run without a host.</param>
    public EmailSettings(IConfiguration configuration, IHostEnvironment? environment = null)
    {
        var isDevelopment = environment?.IsDevelopment() == true;
        var settings = configuration.GetSection("Email");
        Host = Required(settings, nameof(Host));
        Port = int.TryParse(settings[nameof(Port)], out var port) && port is > 0 and <= 65535
            ? port
            : throw new InvalidOperationException("Email:Port must be a port number, such as 587.");
        Security = settings[nameof(Security)] switch
        {
            "StartTls" => SecureSocketOptions.StartTls,
            "Tls" => SecureSocketOptions.SslOnConnect,
            "None" when isDevelopment => SecureSocketOptions.None,
            "None" => throw new InvalidOperationException(
                "Email:Security None works only in development. Without it every message would cross the internet as plain text."),
            _ => throw new InvalidOperationException("Email:Security must be StartTls, Tls or, in development, None."),
        };

        // The test mailbox on a developer's machine knows no users.
        UserName = isDevelopment ? settings[nameof(UserName)] : Required(settings, nameof(UserName));
        Password = isDevelopment ? settings[nameof(Password)] : Required(settings, nameof(Password));
        From = MailboxAddress.TryParse(settings[nameof(From)], out var from) && from.Domain is { Length: > 0 }
            ? from
            : throw new InvalidOperationException("Email:From must be an email address, such as Dar Khadija <shop@example.com>.");
        Dashboard = DashboardIn(configuration, isDevelopment);
    }

    public string Host { get; }

    public int Port { get; }

    public SecureSocketOptions Security { get; }

    public string? UserName { get; }

    public string? Password { get; }

    public MailboxAddress From { get; }

    public DashboardAddress Dashboard { get; }

    private static string Required(IConfigurationSection settings, string name) =>
        settings[name] is { Length: > 0 } value
            ? value
            : throw new InvalidOperationException($"Email:{name} is not set. Without it the shop gets no email about a message.");

    private static DashboardAddress DashboardIn(IConfiguration configuration, bool isDevelopment) =>
        Uri.TryCreate(configuration["Dashboard:Address"], UriKind.Absolute, out var address)
        && (address.Scheme == Uri.UriSchemeHttps || (isDevelopment && address.Scheme == Uri.UriSchemeHttp))
            ? new DashboardAddress(address.GetLeftPart(UriPartial.Path).TrimEnd('/'))
            : throw new InvalidOperationException("Dashboard:Address must be the https address of the dashboard, for the links in emails.");
}
