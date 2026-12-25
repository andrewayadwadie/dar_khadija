using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Reviews;

public static class ReviewErrors
{
    /// <summary>A web address or an email address (FR-001).</summary>
    public static readonly Error CommentHasLink = new(
        "REVIEW_COMMENT_HAS_LINK", "A comment cannot have a link or an email address.", ErrorType.Validation)
    {
        Fields = new Dictionary<string, string[]> { ["comment"] = ["No links and no email addresses."] },
    };

    /// <summary>She, or everyone at her address, sent too many (FR-009).</summary>
    public static Error TooManySent(TimeSpan wait) =>
        new("RATE_LIMITED", "Too many reviews were sent.", ErrorType.RateLimited) { RetryAfter = wait };

    /// <summary>For the staff: only an approved comment can be featured.</summary>
    public static readonly Error NotApproved = new(
        "REVIEW_NOT_APPROVED", "Only an approved review with a comment can be featured.", ErrorType.Conflict);

    /// <summary>For the staff: stars alone have nothing to read, so they cannot wait for a decision.</summary>
    public static readonly Error HasNoComment = new("REVIEW_HAS_NO_COMMENT", "This review has no comment.", ErrorType.Conflict);

    /// <summary>For the staff: she changed it after the list was read, so the decision is about another text.</summary>
    public static readonly Error Changed = new("REVIEW_CHANGED", "This review was changed after it was read.", ErrorType.Conflict);

    /// <summary>For the staff: she or a colleague changed it after they opened it.</summary>
    public static readonly Error OldVersion = new(
        "CONCURRENCY_CONFLICT", "This review was changed by someone else. Reload and try again.", ErrorType.Conflict);

    /// <summary>For the staff: she deleted it.</summary>
    public static readonly Error NotFound = new("REVIEW_NOT_FOUND", "There is no such review.", ErrorType.NotFound);
}
