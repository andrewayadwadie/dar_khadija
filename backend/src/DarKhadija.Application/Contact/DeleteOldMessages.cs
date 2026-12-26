using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Contact.Admin;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Contact;

/// <summary>
/// Deletes up to one batch of the messages nobody waits for any more (014, FR-009, FR-010): Spam after 30 days, finished
/// ones 12 months after their last change. Returns how many, so the caller repeats it until nothing is left.
/// </summary>
public sealed record DeleteOldMessages(int BatchSize) : ICommand<int>;

internal sealed class DeleteOldMessagesHandler(IAppDbContext db, IClock clock) : ICommandHandler<DeleteOldMessages, int>
{
    public async Task<Result<int>> HandleAsync(DeleteOldMessages command, CancellationToken cancellationToken) =>
        await db.ContactMessages.WhichAreOld(clock.UtcNow)
            .OrderBy(message => message.Id).Take(command.BatchSize)
            .ExecuteDeleteAsync(cancellationToken);
}
