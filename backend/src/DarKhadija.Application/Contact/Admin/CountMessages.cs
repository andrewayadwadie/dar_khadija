using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Contact;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Contact.Admin;

/// <summary>For the tabs of the inbox and the number in the menu, which the dashboard asks for all the time (014, FR-013, FR-014).</summary>
public sealed record CountMessages : IQuery<MessageCounts>;

/// <param name="EmailsFail">
/// The newest message whose email should have gone by now was not emailed. It ends by itself with the first one that goes.
/// </param>
public sealed record MessageCounts(int New, int InProgress, int Replied, int Closed, int Spam, bool EmailsFail);

internal sealed class CountMessagesHandler(IAppDbContext db, IClock clock) : IQueryHandler<CountMessages, MessageCounts>
{
    public async Task<Result<MessageCounts>> HandleAsync(CountMessages query, CancellationToken cancellationToken)
    {
        var counted = await db.ContactMessages.GroupBy(message => message.Status)
            .Select(group => new { Status = group.Key, Count = group.Count() })
            .ToDictionaryAsync(group => group.Status, group => group.Count, cancellationToken);
        var newest = await db.ContactMessages.WhichShowHowEmailsGo(clock.UtcNow)
            .OrderByDescending(message => message.SentAt).ThenByDescending(message => message.Id)
            .Select(message => (ContactEmailState?)message.Email.State)
            .FirstOrDefaultAsync(cancellationToken);
        return new MessageCounts(
            Of(ContactMessageStatus.New), Of(ContactMessageStatus.InProgress), Of(ContactMessageStatus.Replied),
            Of(ContactMessageStatus.Closed), Of(ContactMessageStatus.Spam), EmailsFail: newest is not (null or ContactEmailState.Sent));

        int Of(ContactMessageStatus status) => counted.GetValueOrDefault(status);
    }
}
