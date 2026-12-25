namespace DarKhadija.Domain.Reviews;

/// <summary>What the staff decided about a review (013, FR-004, FR-005).</summary>
public enum ReviewStatus : byte
{
    /// <summary>It has a comment that nobody has decided about yet. Its stars count already.</summary>
    Pending = 1,

    /// <summary>Its comment is shown. A review without one is approved from the start, and only counts.</summary>
    Approved = 2,

    /// <summary>Its comment is not shown and its stars do not count.</summary>
    Declined = 3,
}
