using System.Globalization;
using System.Text;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Reviews;

/// <summary>How a review is signed (013, FR-007): "سارة م." for a customer, "عميلة ٠٠٤٢" for a guest.</summary>
public static class ReviewName
{
    public const int MaxLength = 60;

    /// <summary>A space, one letter (two characters outside the basic plane) and a full stop.</summary>
    private const int InitialLength = 4;

    /// <summary>Half a name: the word after it belongs to it. As <see cref="ArabicTextNormalizer"/> writes them.</summary>
    private static readonly HashSet<string> Beginnings =
        ["عبد", "ابو", "ام", "abd", "abdel", "abdul", "abdal", "abu", "abo", "abou", "om", "omm", "umm"];

    /// <summary>They belong to the word before them, as in "هبة الله" and "نور الدين".</summary>
    private static readonly HashSet<string> Endings = ["الله", "الدين", "الهدي", "الزهراء", "الاسلام"];

    /// <summary>An article that stands alone belongs to the word after it, but never begins a whole name.</summary>
    private static readonly HashSet<string> Articles = ["ال", "el", "al"];

    /// <summary>The first name and the initial of the last one. A single name stays as it is.</summary>
    public static string Of(string fullName)
    {
        ArgumentNullException.ThrowIfNull(fullName);
        var parts = Parts(fullName);
        var first = parts.Count == 0 ? "" : string.Join(' ', parts[0]);
        return parts.Count > 1 && Initial(parts[^1]) is { } initial
            ? $"{Cut(first, MaxLength - InitialLength)} {initial}."
            : Cut(first, MaxLength);
    }

    /// <summary>What the page shows. Null for what a deleted account left behind.</summary>
    /// <param name="displayName">What <see cref="Of"/> made of a customer's name, the same in both languages.</param>
    public static string? In(Language language, string? displayName, int? guestNumber) =>
        displayName ?? (guestNumber is { } number ? Guest(number, language) : null);

    private static string Guest(int number, Language language)
    {
        var digits = number.ToString("D4", CultureInfo.InvariantCulture);
        return language == Language.En
            ? $"Customer {digits}"
            : $"عميلة {string.Concat(digits.Select(digit => (char)(digit - '0' + '٠')))}";
    }

    /// <summary>The names in it, each with the words that belong together.</summary>
    private static List<List<string>> Parts(string fullName)
    {
        List<List<string>> parts = [];
        var isOpen = false;
        foreach (var word in fullName.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries))
        {
            var folded = ArabicTextNormalizer.Normalize(word);
            if (isOpen || (parts.Count > 0 && Endings.Contains(folded)))
            {
                parts[^1].Add(word);
            }
            else
            {
                parts.Add([word]);
            }

            isOpen = Beginnings.Contains(folded) || (parts.Count > 1 && Articles.Contains(folded));
        }

        return parts;
    }

    /// <summary>Its first letter after the article, or null when it has none.</summary>
    private static string? Initial(List<string> part)
    {
        var words = part.Count > 1 && Articles.Contains(ArabicTextNormalizer.Normalize(part[0])) ? part[1..] : part;
        var name = WithoutArticle(words[0]);
        foreach (var letter in name.EnumerateRunes())
        {
            if (Rune.IsLetter(letter))
            {
                return Rune.ToUpperInvariant(letter).ToString();
            }
        }

        return null;
    }

    /// <summary>"المصري" and "El-Masry" without what they begin with. "Elsayed" may be a name of its own and stays.</summary>
    private static string WithoutArticle(string word)
    {
        const string Arabic = "ال";
        if (word.Length > Arabic.Length && word.StartsWith(Arabic, StringComparison.Ordinal))
        {
            return word[Arabic.Length..];
        }

        return word.Length > 3 && word[2] == '-' && Articles.Contains(word[..2].ToLowerInvariant()) ? word[3..] : word;
    }

    /// <summary>Never through the middle of a character.</summary>
    private static string Cut(string name, int length)
    {
        if (name.Length <= length)
        {
            return name;
        }

        return name[..(char.IsHighSurrogate(name[length - 1]) ? length - 1 : length)].TrimEnd();
    }
}
