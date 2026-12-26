using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Contact.Admin;

/// <summary>Somebody opened it (014, US2). Only the first time is a change, and it stays New.</summary>
public sealed record MarkMessageRead(int Id) : ICommand<AdminMessageView>;

internal sealed class MarkMessageReadHandler(IAppDbContext db, IClock clock) : ICommandHandler<MarkMessageRead, AdminMessageView>
{
    public async Task<Result<AdminMessageView>> HandleAsync(MarkMessageRead command, CancellationToken cancellationToken)
    {
        var found = await db.FindMessageAsync(command.Id, cancellationToken);
        if (found.IsFailure)
        {
            return found.Error;
        }

        found.Value.Read(clock.UtcNow);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            // A colleague opened or changed it at the same moment. This admin only wants to read it, so she reads what it is now.
        }

        return await AdminMessageView.ReadAsync(db, command.Id, cancellationToken);
    }
}
