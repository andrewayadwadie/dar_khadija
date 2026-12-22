using System.Collections.Frozen;
using System.Globalization;
using System.Text;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Catalog;

/// <summary>How a category, product or lookup gets its slug when she does not type one.</summary>
public static class SlugRules
{
    /// <summary>Egyptian spelling: ج is g. Short vowels are not written, so neither are they here.</summary>
    private static readonly FrozenDictionary<char, string> Arabic = new Dictionary<char, string>
    {
        ['ا'] = "a", ['أ'] = "a", ['إ'] = "i", ['آ'] = "a", ['ء'] = "", ['ؤ'] = "o", ['ئ'] = "e",
        ['ب'] = "b", ['ت'] = "t", ['ث'] = "th", ['ج'] = "g", ['ح'] = "h", ['خ'] = "kh", ['د'] = "d",
        ['ذ'] = "z", ['ر'] = "r", ['ز'] = "z", ['س'] = "s", ['ش'] = "sh", ['ص'] = "s", ['ض'] = "d",
        ['ط'] = "t", ['ظ'] = "z", ['ع'] = "a", ['غ'] = "gh", ['ف'] = "f", ['ق'] = "q", ['ك'] = "k",
        ['ل'] = "l", ['م'] = "m", ['ن'] = "n", ['ه'] = "h", ['ة'] = "a", ['و'] = "w", ['ي'] = "y",
        ['ى'] = "a", ['٠'] = "0", ['١'] = "1", ['٢'] = "2", ['٣'] = "3", ['٤'] = "4", ['٥'] = "5",
        ['٦'] = "6", ['٧'] = "7", ['٨'] = "8", ['٩'] = "9",
    }.ToFrozenDictionary();

    private static readonly Error NoLetters = new(
        "SLUG_INVALID", "The name has no letters to make a slug from. Type one.", ErrorType.Validation)
    {
        Fields = new Dictionary<string, string[]> { ["slug"] = ["Type a slug."] },
    };

    /// <summary>A product may keep a reserved slug only while it is that product's current slug.</summary>
    public static bool CanAssignToProduct(Slug slug, Slug? current = null) =>
        slug == current || slug.Value is not ("best-sellers" or "cards");

    /// <summary>From the English name, or from the Arabic one when the English has no letters.</summary>
    public static Result<Slug> FromName(string? english, string? arabic)
    {
        var text = Latin(english);
        if (text.Length == 0)
        {
            text = Latin(Transliterate(arabic));
        }

        return text.Length == 0 ? NoLetters : Slug.Create(Shorten(text, Slug.MaxLength));
    }

    /// <summary>The wanted slug, then the same with -2, -3… for when it is taken.</summary>
    public static IReadOnlyList<Slug> Candidates(Slug wanted, int count)
    {
        ArgumentNullException.ThrowIfNull(wanted);
        ArgumentOutOfRangeException.ThrowIfLessThan(count, 1);

        List<Slug> candidates = [wanted];
        for (var number = 2; number <= count; number++)
        {
            var suffix = string.Create(CultureInfo.InvariantCulture, $"-{number}");
            candidates.Add(Slug.Create(Shorten(wanted.Value, Slug.MaxLength - suffix.Length) + suffix).Value);
        }

        return candidates;
    }

    private static string Transliterate(string? arabic)
    {
        var latin = new StringBuilder();
        foreach (var letter in arabic ?? "")
        {
            latin.Append(Arabic.TryGetValue(letter, out var sound) ? sound : letter.ToString());
        }

        return latin.ToString();
    }

    /// <summary>Lower-case Latin letters and digits, with one hyphen between words; accents dropped.</summary>
    private static string Latin(string? text)
    {
        var slug = new StringBuilder();
        foreach (var letter in (text ?? "").Normalize(NormalizationForm.FormD))
        {
            if (CharUnicodeInfo.GetUnicodeCategory(letter) == UnicodeCategory.NonSpacingMark)
            {
                continue;
            }

            var lower = char.ToLowerInvariant(letter);
            if (char.IsAsciiLetterLower(lower) || char.IsAsciiDigit(lower))
            {
                slug.Append(lower);
            }
            else if (slug.Length > 0 && slug[^1] != '-')
            {
                slug.Append('-');
            }
        }

        return slug.ToString().TrimEnd('-');
    }

    /// <summary>At most <paramref name="length"/> characters, cut between words when it can be.</summary>
    private static string Shorten(string slug, int length)
    {
        if (slug.Length <= length)
        {
            return slug;
        }

        var cut = slug[..length];
        var lastHyphen = cut.LastIndexOf('-');
        return (lastHyphen > 0 ? cut[..lastHyphen] : cut).TrimEnd('-');
    }
}
