using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Orders;

/// <summary>A note on an order: several lines of plain text, without other control characters.</summary>
internal static class OrderNote
{
    /// <summary>Trimmed, or null when nothing was typed.</summary>
    /// <param name="field">The name a refusal carries.</param>
    public static Result<string?> Create(string field, string? typed, int maxLength)
    {
        var note = typed?.ReplaceLineEndings("\n").Trim();
        if (string.IsNullOrEmpty(note))
        {
            return Result.Success<string?>(null);
        }

        return note.Length > maxLength || note.Any(character => char.IsControl(character) && character != '\n')
            ? OrderErrors.Invalid(field, $"At most {maxLength} characters of plain text.")
            : Result.Success<string?>(note);
    }
}
