using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Contact;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Contact;

/// <summary>Emails a message to the brand address of this moment, and notes how it went (014, FR-003, FR-013).</summary>
internal sealed class SendContactEmail(IAppDbContext db, IEmailSender sender, DashboardAddress dashboard, IClock clock)
    : OutboxHandler<ContactMessageReceived>
{
    protected override async Task<Result<Unit>> HandleAsync(ContactMessageReceived happened, CancellationToken cancellationToken)
    {
        var message = await db.ContactMessages.AsNoTracking().Include(found => found.Email)
            .SingleOrDefaultAsync(found => found.Id == happened.MessageId, cancellationToken);
        if (message is not { Email.State: ContactEmailState.Waiting })
        {
            return new Unit(); // She deleted her account, or it went and only the outbox does not know.
        }

        var brand = await db.SiteSettings.Select(settings => settings.BrandEmail).SingleAsync(cancellationToken);
        if (brand is null)
        {
            await NoteAsync(happened, email => email.MarkWithoutAddress(), cancellationToken);
            return new Unit();
        }

        var sent = await sender.SendAsync(ContactEmail.Write(message, brand, dashboard), cancellationToken);
        if (sent.IsSuccess)
        {
            // Also while the API is stopping: what is not noted now goes out a second time.
            await NoteAsync(happened, email => email.MarkSent(clock.UtcNow), CancellationToken.None);
        }

        return sent;
    }

    protected override Task GiveUpAsync(ContactMessageReceived happened, CancellationToken cancellationToken) =>
        NoteAsync(happened, email => email.GiveUp(), cancellationToken);

    /// <summary>In the row of the email only, so the version of the message stays what a colleague has read.</summary>
    private async Task NoteAsync(ContactMessageReceived happened, Action<ContactMessageEmail> note, CancellationToken cancellationToken)
    {
        if (await db.ContactMessageEmails.SingleOrDefaultAsync(row => row.MessageId == happened.MessageId, cancellationToken) is { } email)
        {
            note(email);
            await db.SaveChangesAsync(cancellationToken);
        }
    }
}
