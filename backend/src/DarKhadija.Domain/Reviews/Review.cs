using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Reviews;

/// <summary>Who sends a review, and how it is signed from then on (FR-007).</summary>
public sealed record ReviewAuthor
{
    private ReviewAuthor(int? customerId, GuestKey? guestKey, string? displayName, int? guestNumber) =>
        (CustomerId, GuestKey, DisplayName, GuestNumber) = (customerId, guestKey, displayName, guestNumber);

    internal int? CustomerId { get; }

    internal GuestKey? GuestKey { get; }

    internal string? DisplayName { get; }

    internal int? GuestNumber { get; }

    public static ReviewAuthor Customer(int id, string fullName) => new(id, null, ReviewName.Of(fullName), null);

    /// <param name="number">The same for all her reviews.</param>
    public static ReviewAuthor Guest(GuestKey key, int number) => new(null, key, null, number);

    public override string ToString() => CustomerId is null ? "guest" : "customer";
}

/// <summary>
/// What one shopper thinks of one product (013): stars that count at once, and perhaps a comment that an admin reads
/// first. Every change to it goes through ReviewDesk, which locks the product's rating row and counts the stars again.
/// </summary>
/// <remarks>It belongs to a customer or a guest, and to nobody after an account was deleted.</remarks>
public sealed class Review : AuditableEntity<int>, IAggregateRoot, IAuditedForAdmins
{
    public const int MaxStars = 5;

    public const int MaxNoteLength = 500;

    private Review()
    {
    }

    public int ProductId { get; private set; }

    public int? CustomerId { get; private set; }

    [NotAudited]
    public GuestKey? GuestKey { get; private set; }

    /// <summary>A guest's signature, see <see cref="ReviewName"/>. It stays in her account until she edits the review (FR-012).</summary>
    public int? GuestNumber { get; private set; }

    /// <summary>A customer's signature, made of the name she had when she sent the review.</summary>
    [AuditedWithoutValue]
    public string? DisplayName { get; private set; }

    /// <summary>1 to 5 stars.</summary>
    public byte Rating { get; private set; }

    [AuditedWithoutValue]
    public string? Comment { get; private set; }

    public ReviewStatus Status { get; private set; }

    /// <summary>When she last sent it.</summary>
    [NotAudited]
    public DateTime SentAt { get; private set; }

    /// <summary>Set while it is featured on the home page. The newest comes first.</summary>
    public DateTime? FeaturedAt { get; private set; }

    /// <summary>Between the staff. She never sees it.</summary>
    [AuditedWithoutValue]
    public string? InternalNote { get; private set; }

    /// <summary>Who gave it the status it has. Null while that came from the rules.</summary>
    [NotAudited]
    public int? ModeratedByAdminId { get; private set; }

    [NotAudited]
    public DateTime? ModeratedAt { get; private set; }

    public byte[] RowVersion { get; private set; } = [];

    /// <summary>Whether its stars are part of the product's rating (FR-002).</summary>
    public bool Counts => Status != ReviewStatus.Declined;

    /// <summary>Whether shoppers may read it (FR-006).</summary>
    public bool IsPublished => Status == ReviewStatus.Approved && Comment is not null;

    private bool IsNobodys => CustomerId is null && GuestKey is null;

    /// <summary>Her first review of this product.</summary>
    /// <param name="rating">1 to 5, already checked by the validator.</param>
    public static Review Send(int productId, ReviewAuthor author, int rating, ReviewComment? comment, DateTime now)
    {
        ArgumentNullException.ThrowIfNull(author);
        var review = new Review
        {
            ProductId = productId,
            CustomerId = author.CustomerId,
            GuestKey = author.GuestKey,
            Comment = comment?.Value,
        };
        review.SetStatusByRule();
        review.Sign(author, rating, now);
        return review;
    }

    /// <summary>
    /// She changed it (FR-008). A decision was about the old comment, so another one waits again, and without one there is
    /// nothing left to decide.
    /// </summary>
    /// <inheritdoc cref="Send" path="/param"/>
    public void SendAgain(ReviewAuthor author, int rating, ReviewComment? comment, DateTime now)
    {
        ArgumentNullException.ThrowIfNull(author);
        if (IsNobodys || author.CustomerId != CustomerId || author.GuestKey != GuestKey)
        {
            throw new InvalidOperationException("This review was sent by another shopper.");
        }

        if (comment?.Value != Comment)
        {
            Comment = comment?.Value;
            SetStatusByRule();
        }

        Sign(author, rating, now);
    }

    /// <summary>False when it changed since <paramref name="version"/> was read: the staff speak of a text they have not seen.</summary>
    public bool HasVersion(IReadOnlyList<byte> version) => version.SequenceEqual(RowVersion);

    /// <summary>Refused only when a review without a comment is to wait again.</summary>
    public Result Decide(ReviewStatus status, int adminId, DateTime now)
    {
        if (status == ReviewStatus.Pending && Comment is null)
        {
            return ReviewErrors.HasNoComment;
        }

        Status = status;
        ModeratedByAdminId = adminId;
        ModeratedAt = now;
        if (status != ReviewStatus.Approved)
        {
            FeaturedAt = null;
        }

        return Result.Success();
    }

    /// <summary>Featuring it once more keeps its place.</summary>
    public Result Feature(bool isFeatured, DateTime now)
    {
        if (!isFeatured)
        {
            FeaturedAt = null;
            return Result.Success();
        }

        if (!IsPublished)
        {
            return ReviewErrors.NotApproved;
        }

        FeaturedAt ??= now;
        return Result.Success();
    }

    /// <summary>An empty note takes it out. What a deleted account left gets none, or it could name her again.</summary>
    public Result WriteNote(string? note)
    {
        var written = PlainText.Create("note", note, MaxNoteLength);
        if (written.IsFailure)
        {
            return written;
        }

        if (written.Value is not null && IsNobodys)
        {
            return ReviewErrors.HasNoComment;
        }

        InternalNote = written.Value;
        return Result.Success();
    }

    /// <summary>The guest signed in (FR-012). Her review keeps its number until she edits it.</summary>
    public void JoinAccount(int customerId)
    {
        if (GuestKey is null)
        {
            throw new InvalidOperationException("Only a guest's review joins an account.");
        }

        CustomerId = customerId;
        GuestKey = null;
    }

    /// <summary>She deleted her account (FR-011). Only the stars and the dates stay, and what counted still counts.</summary>
    public void Erase()
    {
        CustomerId = null;
        GuestKey = null;
        GuestNumber = null;
        DisplayName = null;
        Comment = null;
        InternalNote = null;
        FeaturedAt = null;
        if (Status == ReviewStatus.Pending)
        {
            SetStatusByRule();
        }
    }

    /// <summary>A comment that nobody has read waits, and stars alone need no decision.</summary>
    private void SetStatusByRule()
    {
        Status = Comment is null ? ReviewStatus.Approved : ReviewStatus.Pending;
        FeaturedAt = null;
        ModeratedByAdminId = null;
        ModeratedAt = null;
    }

    private void Sign(ReviewAuthor author, int rating, DateTime now)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(rating, 1);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(rating, MaxStars);
        Rating = (byte)rating;
        DisplayName = author.DisplayName;
        GuestNumber = author.GuestNumber;
        SentAt = now;
    }
}
