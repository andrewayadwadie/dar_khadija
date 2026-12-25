namespace DarKhadija.Domain.Common;

/// <summary>What somebody typed in a box of several lines: plain text, without other control characters.</summary>
public static class PlainText
{
    /// <summary>Trimmed and with the same line ends everywhere, or null when nothing was typed.</summary>
    /// <param name="field">The name a refusal carries.</param>
    public static Result<string?> Create(string field, string? typed, int maxLength)
    {
        var text = typed?.ReplaceLineEndings("\n").Trim();
        if (string.IsNullOrEmpty(text))
        {
            return Result.Success<string?>(null);
        }

        // The same code as a request the validator refuses.
        return text.Length > maxLength || text.Any(character => char.IsControl(character) && character != '\n')
            ? new Error("VALIDATION_FAILED", "One or more fields are invalid.", ErrorType.Validation)
            {
                Fields = new Dictionary<string, string[]> { [field] = [$"At most {maxLength} characters of plain text."] },
            }
            : Result.Success<string?>(text);
    }
}
