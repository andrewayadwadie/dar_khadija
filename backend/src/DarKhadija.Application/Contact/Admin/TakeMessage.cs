using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Contact.Admin;

/// <summary>
/// "Reply on WhatsApp" (014, FR-008): a new message is in progress and hers. Any other one stays as it is, and the answer
/// names who has it.
/// </summary>
public sealed record TakeMessage(int Id) : ICommand<AdminMessageView>;

internal sealed class TakeMessageHandler(IAppDbContext db, ICurrentAdmin admin, IClock clock)
    : ICommandHandler<TakeMessage, AdminMessageView>
{
    public async Task<Result<AdminMessageView>> HandleAsync(TakeMessage command, CancellationToken cancellationToken)
    {
        var found = await db.FindMessageAsync(command.Id, cancellationToken);
        if (found.IsFailure)
        {
            return found.Error;
        }

        found.Value.Take(admin.WhoHandles(), clock.UtcNow);
        await db.SaveChangesAsync(cancellationToken);
        return await AdminMessageView.ReadAsync(db, command.Id, cancellationToken);
    }
}
