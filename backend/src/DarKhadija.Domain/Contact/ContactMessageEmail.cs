namespace DarKhadija.Domain.Contact;

/// <summary>
/// How the email about one message went. In a row of its own, because the job that sends it would otherwise change the
/// message's version, and a colleague's save would fail for no reason.
/// </summary>
public sealed class ContactMessageEmail
{
    /// <summary>One that has not gone by then means that emails are not getting through (FR-013).</summary>
    public static readonly TimeSpan ExpectedWithin = TimeSpan.FromHours(1);

    private ContactMessageEmail()
    {
    }

    public int MessageId { get; private set; }

    public ContactEmailState State { get; private set; }

    public DateTime? SentAt { get; private set; }

    internal static ContactMessageEmail For(bool hasBrandEmail) => new()
    {
        State = hasBrandEmail ? ContactEmailState.Waiting : ContactEmailState.NoAddress,
    };

    public void MarkSent(DateTime now) => (State, SentAt) = (ContactEmailState.Sent, now);

    /// <summary>The brand email was taken out of the settings before this one went.</summary>
    public void MarkWithoutAddress() => EndWaiting(ContactEmailState.NoAddress);

    public void GiveUp() => EndWaiting(ContactEmailState.Failed);

    private void EndWaiting(ContactEmailState state)
    {
        if (State == ContactEmailState.Waiting)
        {
            State = state;
        }
    }
}
