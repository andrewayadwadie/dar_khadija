using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Contact;

/// <summary>
/// What a shopper sent from the contact page (014), and how far the staff are with it. What she sends leaves no audit
/// entry; what the staff do leaves one without anything personal.
/// </summary>
public sealed class ContactMessage : AuditableEntity<int>, IAggregateRoot, IAuditedForAdmins
{
    public const int MaxNoteLength = 500;

    /// <summary>Some signs become several letters when they are folded.</summary>
    public const int MaxSearchNameLength = 150;

    public const int SpamRetentionDays = 30;

    public const int FinishedRetentionMonths = 12;

    private ContactMessage()
    {
    }

    /// <summary>Made by her browser for one text, so a repeated sending is one message.</summary>
    [NotAudited]
    public Guid SendKey { get; private set; }

    /// <summary>The account she was signed in to, also when she typed another name or phone. Null for a guest.</summary>
    public int? CustomerId { get; private set; }

    [AuditedWithoutValue]
    public string Name { get; private set; } = null!;

    /// <summary>Her name as the staff's search compares it, whichever way it is written.</summary>
    [NotAudited]
    public string SearchName { get; private set; } = null!;

    [AuditedWithoutValue]
    public PhoneNumber Phone { get; private set; } = null!;

    public ContactMessageType Type { get; private set; }

    /// <summary>See <see cref="ContactText.OrderNumber"/>: it may belong to nobody or to somebody else.</summary>
    [AuditedWithoutValue]
    public string? OrderNumber { get; private set; }

    [AuditedWithoutValue]
    public string Message { get; private set; } = null!;

    /// <summary>Of the page she wrote on. She is answered in it.</summary>
    public Language Locale { get; private set; }

    /// <summary>False when the human check could not run (FR-007). One that failed was never saved.</summary>
    public bool IsChecked { get; private set; }

    public DateTime SentAt { get; private set; }

    public ContactMessageStatus Status { get; private set; }

    [NotAudited]
    public DateTime StatusSetAt { get; private set; }

    /// <summary>The last change by the staff. Neither reading nor the email moves it.</summary>
    [NotAudited]
    public DateTime ChangedAt { get; private set; }

    /// <summary>When it was opened first.</summary>
    public DateTime? ReadAt { get; private set; }

    /// <summary>Who took it out of New. Nobody has a new one.</summary>
    public int? HandledByAdminId { get; private set; }

    [NotAudited]
    public DateTime? HandledAt { get; private set; }

    /// <summary>Between the staff. She never sees it.</summary>
    [AuditedWithoutValue]
    public string? InternalNote { get; private set; }

    public byte[] RowVersion { get; private set; } = [];

    public ContactMessageEmail Email { get; private set; } = null!;

    /// <param name="customerId">Null for a guest.</param>
    /// <param name="hasBrandEmail">Without one the message is only saved.</param>
    public static ContactMessage Send(
        Guid sendKey, int? customerId, ContactText text, PhoneNumber phone, ContactMessageType type, Language locale,
        bool isChecked, bool hasBrandEmail, DateTime now)
    {
        ArgumentNullException.ThrowIfNull(text);
        return new ContactMessage
        {
            SendKey = sendKey,
            CustomerId = customerId,
            Name = text.Name,
            SearchName = SearchNameOf(text.Name),
            Phone = phone,
            Type = type,
            OrderNumber = text.OrderNumber,
            Message = text.Message,
            Locale = locale,
            IsChecked = isChecked,
            SentAt = now,
            Status = ContactMessageStatus.New,
            StatusSetAt = now,
            ChangedAt = now,
            Email = ContactMessageEmail.For(hasBrandEmail),
        };
    }

    /// <summary>Spam marked before this is deleted (FR-009).</summary>
    public static DateTime OldestSpam(DateTime now) => now.AddDays(-SpamRetentionDays);

    /// <summary>A finished message last changed before this is deleted (FR-010).</summary>
    public static DateTime OldestFinished(DateTime now) => now.AddMonths(-FinishedRetentionMonths);

    /// <summary>Whether it is deleted by age. One that still waits for an answer never is.</summary>
    public bool IsOld(DateTime now) => Status switch
    {
        ContactMessageStatus.Spam => StatusSetAt < OldestSpam(now),
        ContactMessageStatus.Replied or ContactMessageStatus.Closed => ChangedAt < OldestFinished(now),
        _ => false,
    };

    /// <summary>False when it changed since <paramref name="version"/> was read.</summary>
    public bool HasVersion(IReadOnlyList<byte> version) => version.SequenceEqual(RowVersion);

    /// <summary>
    /// Whether she is on this order: with her account, or with a phone that the order or its customer has. Otherwise
    /// anybody could have read its number somewhere.
    /// </summary>
    /// <param name="customerPhone">Of the account that ordered. Null once it is deleted.</param>
    public bool IsFromSomebodyOn(Order order, PhoneNumber? customerPhone)
    {
        ArgumentNullException.ThrowIfNull(order);
        return CustomerId == order.CustomerId || Phone == order.RecipientPhone || Phone == order.ExtraPhone || Phone == customerPhone;
    }

    /// <summary>It stays New: that somebody opened it answers nobody.</summary>
    public void Read(DateTime now) => ReadAt ??= now;

    /// <summary>"Reply on WhatsApp" (FR-008). Only a new one is there to be taken.</summary>
    public void Take(int adminId, DateTime now)
    {
        if (Status == ContactMessageStatus.New)
        {
            MoveTo(ContactMessageStatus.InProgress, adminId, now);
        }
    }

    /// <summary>The status it has already is no change, so marking spam again does not keep it longer.</summary>
    public Result SetStatus(ContactMessageStatus status, int adminId, DateTime now)
    {
        if (status == Status)
        {
            return Result.Success();
        }

        if (Status == ContactMessageStatus.Spam && status != ContactMessageStatus.New)
        {
            return ContactErrors.IsSpam;
        }

        MoveTo(status, adminId, now);
        return Result.Success();
    }

    /// <summary>An empty note takes it out.</summary>
    public Result WriteNote(string? note, DateTime now)
    {
        var written = PlainText.Create("note", note, MaxNoteLength);
        if (written.IsFailure)
        {
            return written;
        }

        InternalNote = written.Value;
        ChangedAt = now;
        return Result.Success();
    }

    private static string SearchNameOf(string name)
    {
        var folded = ArabicTextNormalizer.Normalize(name);
        return folded.Length > MaxSearchNameLength ? folded[..MaxSearchNameLength] : folded;
    }

    private void MoveTo(ContactMessageStatus status, int adminId, DateTime now)
    {
        Status = status;
        StatusSetAt = now;
        ChangedAt = now;
        if (status == ContactMessageStatus.New)
        {
            (HandledByAdminId, HandledAt) = (null, null);
        }
        else if (HandledByAdminId is null)
        {
            (HandledByAdminId, HandledAt) = (adminId, now);
        }
    }
}
