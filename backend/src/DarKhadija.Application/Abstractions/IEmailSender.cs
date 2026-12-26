using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Abstractions;

/// <param name="Key">The same whenever this email is sent again, so mail programs can show it once. It names nobody.</param>
/// <param name="Text">For programs that show no HTML.</param>
public sealed record EmailMessage(EmailAddress To, string Subject, string Html, string Text, string Key)
{
    /// <summary>A record would print all of it, and its text can end up in a log.</summary>
    public override string ToString() => $"{nameof(EmailMessage)} {Key}";
}

/// <summary>Hands an email to the shop's mail server. Called only by handlers of the outbox, which try again.</summary>
public interface IEmailSender
{
    /// <summary>Fails with EMAIL_NOT_SENT, whatever the reason. The reason is in the log, without an address.</summary>
    Task<Result<Unit>> SendAsync(EmailMessage message, CancellationToken cancellationToken);
}

public static class EmailErrors
{
    public static readonly Error NotSent = new("EMAIL_NOT_SENT", "The mail server did not take the email.", ErrorType.Unavailable);
}
