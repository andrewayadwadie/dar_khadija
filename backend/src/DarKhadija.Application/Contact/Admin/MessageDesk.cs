using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Contact;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Contact.Admin;

/// <summary>
/// How every change by the staff goes (014). No row is held: of two who change a message at the same moment, the second
/// one's save finds another version and is refused with the same code as an old version.
/// </summary>
internal static class MessageDesk
{
    public static async Task<Result<ContactMessage>> FindMessageAsync(this IAppDbContext db, int id, CancellationToken cancellationToken) =>
        await db.ContactMessages.SingleOrDefaultAsync(message => message.Id == id, cancellationToken) is { } message
            ? message
            : ContactErrors.NotFound;

    /// <summary>Changes the message this admin has read, and gives it back as it is now.</summary>
    /// <param name="version">As <see cref="AdminMessageView.Version"/> gave it.</param>
    public static async Task<Result<AdminMessageView>> ChangeMessageAsync(
        this IAppDbContext db, int id, string version, Func<ContactMessage, Result> change, CancellationToken cancellationToken)
    {
        var found = await db.FindMessageAsync(id, cancellationToken);
        if (found.IsFailure)
        {
            return found.Error;
        }

        if (!found.Value.HasVersion(Convert.FromHexString(version)))
        {
            return ContactErrors.OldVersion;
        }

        var changed = change(found.Value);
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return await AdminMessageView.ReadAsync(db, id, cancellationToken);
    }

    public static int WhoHandles(this ICurrentAdmin admin) =>
        admin.Id ?? throw new InvalidOperationException("Only a signed-in admin handles a message.");
}
