using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Contact;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Contact.Admin;

/// <summary>The body of POST /messages/search. A read, but names and phones must not end up in an address (014, FR-004).</summary>
/// <param name="Status">Without one, all but Spam.</param>
/// <param name="CustomerId">Only what this customer wrote, also as a guest with her phone (015). An id says nothing about her.</param>
/// <param name="Q">A whole phone, an order number or its beginning, or words of the name.</param>
public sealed record SearchMessages(
    ContactMessageStatus? Status = null, ContactMessageType? Type = null, string? Q = null, int Page = 1, int PageSize = 24,
    int? CustomerId = null)
    : IQuery<PagedList<AdminMessageRow>>;

/// <param name="OrderNumber">As she typed it, so there may be no such order.</param>
/// <param name="Excerpt">The start of the text on one line.</param>
/// <param name="IsChecked">False when the human check could not run.</param>
/// <param name="Email">Whether the brand got it by email.</param>
/// <param name="HandledBy">Who took it out of New.</param>
public sealed record AdminMessageRow(
    int Id, string Name, string Phone, ContactMessageType Type, string? OrderNumber, string Excerpt, ContactMessageStatus Status,
    bool IsRead, bool IsChecked, ContactEmailState Email, string? HandledBy, DateTime SentAt);

internal sealed class SearchMessagesValidator : AbstractValidator<SearchMessages>
{
    private const int MaxTextLength = 100;

    public SearchMessagesValidator()
    {
        RuleFor(query => query.Status).IsInEnum();
        RuleFor(query => query.Type).IsInEnum();
        RuleFor(query => query.CustomerId).GreaterThan(0);
        RuleFor(query => query.Q).MaximumLength(MaxTextLength);
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).ValidPageSize();
    }
}

internal sealed class SearchMessagesHandler(IAppDbContext db) : IQueryHandler<SearchMessages, PagedList<AdminMessageRow>>
{
    private const int ExcerptLength = 160;

    public async Task<Result<PagedList<AdminMessageRow>>> HandleAsync(SearchMessages query, CancellationToken cancellationToken)
    {
        var messages = db.ContactMessages.AsNoTracking().Matching(query.Status, query.Type, query.Q);
        if (query.CustomerId is { } customerId)
        {
            var phone = await db.Customers.Where(customer => customer.Id == customerId).Select(customer => customer.Phone)
                .SingleOrDefaultAsync(cancellationToken);
            messages = messages.WrittenBy(customerId, phone);
        }

        var page = await messages
            .OrderByDescending(message => message.SentAt).ThenByDescending(message => message.Id)
            .Select(message => new
            {
                message.Id,
                message.Name,
                message.Phone,
                message.Type,
                message.OrderNumber,
                Start = message.Message.Substring(0, ExcerptLength + 1), // One more tells whether anything is left out.
                message.Status,
                message.ReadAt,
                message.IsChecked,
                message.Email.State,
                message.HandledByAdminId,
                message.SentAt,
            })
            .ToPageAsync(query.Page, query.PageSize, cancellationToken);
        var names = await db.ListNamesAsync([.. page.Items.Select(row => row.HandledByAdminId).Distinct()], cancellationToken);

        return new PagedList<AdminMessageRow>(
            [
                .. page.Items.Select(row => new AdminMessageRow(
                    row.Id, row.Name, row.Phone.Value, row.Type, row.OrderNumber, ExcerptOf(row.Start), row.Status, row.ReadAt is not null,
                    row.IsChecked, row.State, names.NameOf(row.HandledByAdminId), row.SentAt)),
            ],
            page.Page, page.PageSize, page.Total);
    }

    private static string ExcerptOf(string start)
    {
        if (start.Length <= ExcerptLength)
        {
            return OnOneLine(start);
        }

        // Never half of a sign that takes two places, such as an emoji.
        var end = char.IsHighSurrogate(start[ExcerptLength - 1]) ? ExcerptLength - 1 : ExcerptLength;
        return OnOneLine(start[..end]) + "…";
    }

    private static string OnOneLine(string text) => string.Join(' ', text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
}
