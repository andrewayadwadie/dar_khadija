using System.Globalization;
using System.Security.Cryptography;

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
}
