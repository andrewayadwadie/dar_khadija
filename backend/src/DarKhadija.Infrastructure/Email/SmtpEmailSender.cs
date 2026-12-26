using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using MailKit.Net.Smtp;
using Microsoft.Extensions.Logging;
using MimeKit;
using MimeKit.Text;

namespace DarKhadija.Infrastructure.Email;

/// <summary>
/// Sends over SMTP with MailKit (014). Of a failure only its kind and the server's status are logged: the text of these
/// exceptions can repeat an address.
/// </summary>
internal sealed partial class SmtpEmailSender(EmailSettings settings, ILogger<SmtpEmailSender> logger) : IEmailSender
{
    /// <summary>For all of it, from connecting to the server's last word.</summary>
    private static readonly TimeSpan Limit = TimeSpan.FromSeconds(30);

    public async Task<Result<Unit>> SendAsync(EmailMessage message, CancellationToken cancellationToken)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        limit.CancelAfter(Limit);
        try
        {
            using var email = Compose(message);
            using var client = new SmtpClient();
            await client.ConnectAsync(settings.Host, settings.Port, settings.Security, limit.Token);
            if (settings.UserName is { Length: > 0 } user)
            {
                await client.AuthenticateAsync(user, settings.Password ?? "", limit.Token);
            }

            await client.SendAsync(new SmtpSendRequest(email), limit.Token);
            await LeaveAsync(client, limit.Token);
            return new Unit();
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (SmtpCommandException refused)
        {
            LogRefused(logger, message.Key, nameof(SmtpCommandException), (int)refused.StatusCode);
        }
#pragma warning disable CA1031 // Sockets, certificates, passwords, protocols: whatever it is, the outbox tries again.
        catch (Exception exception)
#pragma warning restore CA1031
        {
            LogFailed(logger, message.Key, exception.GetType().Name);
        }

        return EmailErrors.NotSent;
    }

    /// <summary>The server has taken the email, so whatever happens while saying goodbye must not send it again.</summary>
    private static async Task LeaveAsync(SmtpClient client, CancellationToken cancellationToken)
    {
        try
        {
            await client.DisconnectAsync(quit: true, cancellationToken);
        }
#pragma warning disable CA1031
        catch (Exception)
#pragma warning restore CA1031
        {
            // The connection is closed with the client.
        }
    }

    private MimeMessage Compose(EmailMessage message)
    {
        var email = new MimeMessage
        {
            Subject = message.Subject,
            MessageId = $"{message.Key}@{settings.From.Domain}", // The same at every try.
            Body = new MultipartAlternative
            {
                new TextPart(TextFormat.Plain) { Text = message.Text },
                new TextPart(TextFormat.Html) { Text = message.Html },
            },
        };
        email.From.Add(settings.From);
        email.To.Add(new MailboxAddress(null, message.To.Value));
        email.Headers.Add(HeaderId.AutoSubmitted, "auto-generated"); // So that no holiday notice answers it.
        return email;
    }

    [LoggerMessage(LogLevel.Error, "The mail server refused the email {Key}: {Kind}, status {Status}")]
    private static partial void LogRefused(ILogger logger, string key, string kind, int status);

    [LoggerMessage(LogLevel.Error, "The email {Key} could not be sent: {Kind}")]
    private static partial void LogFailed(ILogger logger, string key, string kind);
}
