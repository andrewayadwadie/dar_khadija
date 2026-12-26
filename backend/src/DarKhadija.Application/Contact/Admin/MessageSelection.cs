using DarKhadija.Domain.Contact;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Contact.Admin;

/// <summary>What the inbox and the cleaning ask of the messages (014), as queries.</summary>
internal static class MessageSelection
{
    /// <summary>More words than any name has.</summary>
    private const int MaxWords = 6;

    /// <summary>
    /// Everything she wrote: with her account, and as a guest with her phone. Her page shows them (015), and they go
    /// with her account.
    /// </summary>
    /// <param name="phone">Empty after she deleted her account, and then nothing is hers any more.</param>
    public static IQueryable<ContactMessage> WrittenBy(this IQueryable<ContactMessage> messages, int customerId, PhoneNumber? phone) =>
        messages.Where(message => message.CustomerId == customerId || message.Phone == phone);

    /// <param name="status">Without one, all but Spam, which is only in its own list (FR-009).</param>
    /// <param name="typed">Names and phones are typed here, so it is never logged, and is no part of an address or a cache key.</param>
    public static IQueryable<ContactMessage> Matching(
        this IQueryable<ContactMessage> messages, ContactMessageStatus? status, ContactMessageType? type, string? typed)
    {
        messages = status is { } chosen
            ? messages.Where(message => message.Status == chosen)
            : messages.Where(message => message.Status != ContactMessageStatus.Spam);
        if (type is { } topic)
        {
            messages = messages.Where(message => message.Type == topic);
        }

        return string.IsNullOrWhiteSpace(typed) ? messages : Find(messages, typed);
    }

    /// <summary>The same as <see cref="ContactMessage.IsOld"/>; a test compares them.</summary>
    public static IQueryable<ContactMessage> WhichAreOld(this IQueryable<ContactMessage> messages, DateTime now)
    {
        var (oldestSpam, oldestFinished) = (ContactMessage.OldestSpam(now), ContactMessage.OldestFinished(now));
        return messages.Where(message =>
            (message.Status == ContactMessageStatus.Spam && message.StatusSetAt < oldestSpam)
            || ((message.Status == ContactMessageStatus.Replied || message.Status == ContactMessageStatus.Closed)
                && message.ChangedAt < oldestFinished));
    }

    /// <summary>
    /// The ones whose email went, or should have gone by now. The newest of them tells whether emails are getting through,
    /// so a warning ends with the first one that goes (FR-013).
    /// </summary>
    public static IQueryable<ContactMessage> WhichShowHowEmailsGo(this IQueryable<ContactMessage> messages, DateTime now)
    {
        var due = now - ContactMessageEmail.ExpectedWithin;
        return messages.Where(message => message.Email.State == ContactEmailState.Sent
            || (message.Email.State != ContactEmailState.NoAddress && message.SentAt < due));
    }

    /// <summary>By a whole phone; by the order's number or its beginning; or by the name, every word of it in any order.</summary>
    private static IQueryable<ContactMessage> Find(IQueryable<ContactMessage> messages, string typed)
    {
        if (PhoneIn(typed) is { } phone)
        {
            return messages.Where(message => message.Phone == phone);
        }

        if (OrderNumber.Beginning(typed) is { } number)
        {
            return messages.Where(message => message.OrderNumber != null && message.OrderNumber.StartsWith(number));
        }

        var words = ArabicTextNormalizer.Words(typed).Take(MaxWords).ToList();
        foreach (var word in words)
        {
            messages = messages.Where(message => message.SearchName.Contains(word));
        }

        return words.Count == 0 ? messages.Where(_ => false) : messages;
    }

    /// <summary>An Egyptian mobile however it is typed, or any other number with its country code.</summary>
    private static PhoneNumber? PhoneIn(string typed)
    {
        var egyptian = PhoneNumber.CreateEgyptianMobile(typed);
        var phone = egyptian.IsSuccess ? egyptian : PhoneNumber.Create(typed);
        return phone.IsSuccess ? phone.Value : null;
    }
}
