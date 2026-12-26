using System.Globalization;
using System.Security.Cryptography;
using DarKhadija.Domain.Search;

namespace DarKhadija.Domain.Orders;

/// <summary>
/// DK-YYMMDD-XXXX: the day and four random digits, so a number tells nobody how many orders the shop gets.
/// It is no secret; every read checks whose order it is.
/// </summary>
public static class OrderNumber
{
    public const int Length = 14;

    /// <summary>How many are drawn at once. Even with half of a day's numbers taken, all ten are taken once in a thousand.</summary>
    public const int CandidateCount = 10;

    private const int PerDay = 10_000;

    private const int DigitsOfDay = 6;

    private const int DigitsOfNumber = 10;

    /// <param name="day">The date in Cairo.</param>
    public static IReadOnlyList<string> Candidates(DateOnly day)
    {
        var digits = new HashSet<int>();
        while (digits.Count < CandidateCount)
        {
            digits.Add(RandomNumberGenerator.GetInt32(PerDay));
        }

        return [.. digits.Select(number => string.Create(CultureInfo.InvariantCulture, $"DK-{day:yyMMdd}-{number:0000}"))];
    }

    /// <summary>Null when every candidate is taken.</summary>
    public static string? FirstFree(IEnumerable<string> candidates, IReadOnlyCollection<string> taken) =>
        candidates.FirstOrDefault(number => !taken.Contains(number));

    /// <summary>
    /// A whole number as it is stored, however it was typed: "dk 261223 4821", or only its digits, Arabic ones too. Null
    /// when it is something else, or only the beginning of one.
    /// </summary>
    public static string? Read(string? typed) => DigitsIn(typed) is { Length: DigitsOfNumber } digits ? Write(digits) : null;

    /// <summary>The same for a number or its beginning, which is what the staff search with.</summary>
    public static string? Beginning(string? typed) => DigitsIn(typed) is { } digits ? Write(digits) : null;

    private static string? DigitsIn(string? typed)
    {
        var text = string.Concat(ArabicTextNormalizer.Normalize(typed).Where(character => character is not (' ' or '-')));
        var digits = text.StartsWith("dk", StringComparison.Ordinal) ? text[2..] : text;
        return digits.Length > 0 && digits.All(char.IsAsciiDigit) ? digits : null;
    }

    private static string Write(string digits) =>
        digits.Length <= DigitsOfDay ? $"DK-{digits}" : $"DK-{digits[..DigitsOfDay]}-{digits[DigitsOfDay..]}";
}
