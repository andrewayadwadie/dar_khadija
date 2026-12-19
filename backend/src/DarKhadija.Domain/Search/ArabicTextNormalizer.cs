using System.Globalization;
using System.Text;

namespace DarKhadija.Domain.Search;

/// <summary>
/// Folds the ways the same Arabic word can be typed into one, so search finds it however she wrote it
/// (specs/008-search-filters-sort/plan.md, Normalisation). Used both when indexing and when searching.
/// </summary>
public static class ArabicTextNormalizer
{
    /// <summary>Normalised words, in order, with no empty ones.</summary>
    public static IReadOnlyList<string> Words(string? text) =>
        Normalize(text).Split(' ', StringSplitOptions.RemoveEmptyEntries);

    public static string Normalize(string? text)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            return "";
        }

        var folded = new StringBuilder(text.Length);
        var lastWasSpace = true;
        foreach (var raw in text.Normalize(NormalizationForm.FormKC))
        {
            var c = Fold(raw);
            if (c is null)
            {
                continue;
            }

            if (c == ' ')
            {
                if (!lastWasSpace)
                {
                    folded.Append(' ');
                }

                lastWasSpace = true;
                continue;
            }

            folded.Append(c.Value);
            lastWasSpace = false;
        }

        return folded.ToString().TrimEnd();
    }

    /// <summary>The character to keep, a space for one that separates words, or null to drop it.</summary>
    private static char? Fold(char c)
    {
        switch (c)
        {
            case >= '\u064B' and <= '\u065F' or '\u0670' or '\u0640': // Tashkeel and tatweel.
                return null;
            case 'أ' or 'إ' or 'آ' or 'ٱ':
                return 'ا';
            case 'ة':
                return 'ه';
            case 'ى' or 'ئ':
                return 'ي';
            case 'ؤ':
                return 'و';
            case >= '\u0660' and <= '\u0669': // Arabic-Indic digits.
                return (char)('0' + (c - '\u0660'));
            case >= '\u06F0' and <= '\u06F9': // Eastern Arabic-Indic digits, as typed in Persian keyboards.
                return (char)('0' + (c - '\u06F0'));
            case '-':
                return '-';
        }

        if (char.IsWhiteSpace(c))
        {
            return ' ';
        }

        var category = char.GetUnicodeCategory(c);
        if (category is UnicodeCategory.ConnectorPunctuation or UnicodeCategory.DashPunctuation
            or UnicodeCategory.OpenPunctuation or UnicodeCategory.ClosePunctuation
            or UnicodeCategory.InitialQuotePunctuation or UnicodeCategory.FinalQuotePunctuation
            or UnicodeCategory.OtherPunctuation or UnicodeCategory.MathSymbol or UnicodeCategory.CurrencySymbol
            or UnicodeCategory.ModifierSymbol or UnicodeCategory.OtherSymbol)
        {
            return ' ';
        }

        return char.ToLowerInvariant(c);
    }
}
