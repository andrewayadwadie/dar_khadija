using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Search;

/// <summary>
/// A search the shop's team offers to shoppers before they type (008 FR-012). The team writes it; it never
/// comes from the log by itself.
/// </summary>
public sealed class PopularSearch : Entity<int>, IAggregateRoot, IAudited, IOrdered
{
    public const int MaxCount = 5;

    public const int MaxLength = 60;

    private PopularSearch()
    {
    }

    public LocalizedText Text { get; private set; } = null!;

    public int DisplayOrder { get; private set; }

    /// <summary>Whether it may be offered: short enough, and it finds something to look for.</summary>
    public static bool IsText(string? text) =>
        text is not null && text.Trim().Length <= MaxLength && SearchPhrase.Parse(text) is not null;

    public static Result<PopularSearch> Create(string? ar, string? en, int place)
    {
        var text = LocalizedText.Create(ar, en, MaxLength);
        if (text.IsFailure)
        {
            return text.Error;
        }

        return IsText(ar) && IsText(en)
            ? new PopularSearch { Text = text.Value, DisplayOrder = place }
            : SearchErrors.PopularSearchInvalid;
    }

    public void MoveTo(int position) => DisplayOrder = position;
}
