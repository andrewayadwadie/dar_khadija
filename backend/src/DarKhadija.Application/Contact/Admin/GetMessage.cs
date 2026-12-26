using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Contact;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Contact.Admin;

/// <summary>One message with everything about it (014, FR-004). Reading it changes nothing: see <see cref="MarkMessageRead"/>.</summary>
public sealed record GetMessage(int Id) : IQuery<AdminMessageView>;

/// <param name="Version">Sent back with a change of status or note, which is refused if the message changed since.</param>
/// <param name="OrderNumber">As she typed it.</param>
/// <param name="Order">Null when she named no order, or one that does not exist.</param>
/// <param name="Locale">Of the page she wrote on. She is answered in it.</param>
/// <param name="IsChecked">False when the human check could not run.</param>
/// <param name="HasAccount">She was signed in when she sent it.</param>
/// <param name="HandledBy">Who took it out of New.</param>
/// <param name="InternalNote">Between the staff. She never sees it.</param>
public sealed record AdminMessageView(
    int Id, string Version, string Name, string Phone, ContactMessageType Type, string? OrderNumber, AdminMessageOrder? Order,
    string Message, Language Locale, bool IsChecked, bool HasAccount, ContactMessageStatus Status, bool IsRead, string? HandledBy,
    DateTime? HandledAt, string? InternalNote, AdminMessageEmail Email, DateTime SentAt)
{
    /// <summary>As it is saved now. A change answers with this too.</summary>
    internal static async Task<Result<AdminMessageView>> ReadAsync(IAppDbContext db, int id, CancellationToken cancellationToken)
    {
        var message = await db.ContactMessages.AsNoTracking().Include(found => found.Email)
            .SingleOrDefaultAsync(found => found.Id == id, cancellationToken);
        if (message is null)
        {
            return ContactErrors.NotFound;
        }

        var names = await db.ListNamesAsync([message.HandledByAdminId], cancellationToken);
        return new AdminMessageView(
            message.Id, Convert.ToHexString(message.RowVersion), message.Name, message.Phone.Value, message.Type, message.OrderNumber,
            await AdminMessageOrder.FindAsync(db, message, cancellationToken), message.Message, message.Locale, message.IsChecked,
            message.CustomerId is not null, message.Status, message.ReadAt is not null, names.NameOf(message.HandledByAdminId),
            message.HandledAt, message.InternalNote, new AdminMessageEmail(message.Email.State, message.Email.SentAt), message.SentAt);
    }
}

/// <param name="IsOfAnotherPhone">
/// Neither her phone nor her account is on this order, so she may be somebody else. Also once its customer deleted her account.
/// </param>
public sealed record AdminMessageOrder(int Id, string Number, bool IsOfAnotherPhone)
{
    internal static async Task<AdminMessageOrder?> FindAsync(IAppDbContext db, ContactMessage message, CancellationToken cancellationToken)
    {
        if (Domain.Orders.OrderNumber.Read(message.OrderNumber) is not { } number
            || await db.Orders.AsNoTracking().SingleOrDefaultAsync(found => found.Number == number, cancellationToken) is not { } order)
        {
            return null;
        }

        var phone = await db.Customers.Where(customer => customer.Id == order.CustomerId)
            .Select(customer => customer.Phone).SingleAsync(cancellationToken);
        return new AdminMessageOrder(order.Id, order.Number, !message.IsFromSomebodyOn(order, phone));
    }
}

/// <param name="SentAt">Null unless it was sent.</param>
public sealed record AdminMessageEmail(ContactEmailState State, DateTime? SentAt);

internal sealed class GetMessageHandler(IAppDbContext db) : IQueryHandler<GetMessage, AdminMessageView>
{
    public Task<Result<AdminMessageView>> HandleAsync(GetMessage query, CancellationToken cancellationToken) =>
        AdminMessageView.ReadAsync(db, query.Id, cancellationToken);
}
