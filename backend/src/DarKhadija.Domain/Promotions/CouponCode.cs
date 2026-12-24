using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Promotions;

/// <summary>
/// A code that can be typed, unique over all coupons. A coupon has one that many can use, or, as a batch, many that
/// work once each. It is stored as <see cref="Clean"/> writes it.
/// </summary>
public sealed partial class CouponCode : Entity<int>
{
    public const int MinLength = 3;

    public const int MaxLength = 30;

    public const int MinPrefixLength = 2;

    public const int MaxPrefixLength = 15;

    public const int MaxPerBatch = 1000;

    /// <summary>Before the codes that the shop makes one at a time.</summary>
    public const string DefaultPrefix = "DK";

    /// <summary>Capitals and digits that nobody mistakes for one another: no 0, O, 1, I and L.</summary>
    private const string Readable = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

    private const int DrawnLength = 6;

    private CouponCode()
    {
    }

    internal CouponCode(string code) => Code = code;

    public int CouponId { get; private set; }

    public string Code { get; private set; } = null!;

    /// <summary>
    /// What was typed or pasted as a code is written: capitals, Latin digits, plain hyphens, and nothing that cannot be
    /// seen. It may still be no code at all, see <see cref="IsValid"/>.
    /// </summary>
    public static string Clean(string? typed)
    {
        var code = new StringBuilder(typed?.Length ?? 0);
        foreach (var character in typed ?? "")
        {
            switch (char.GetUnicodeCategory(character))
            {
                case var _ when char.IsWhiteSpace(character):
                case UnicodeCategory.Control or UnicodeCategory.Format: // Also the marks that turn the direction of a text.
                    break;
                case UnicodeCategory.DashPunctuation:
                case var _ when character is '\u2212': // The minus sign.
                    code.Append('-');
                    break;
                case UnicodeCategory.DecimalDigitNumber: // Also ٢ and ۲.
                    code.Append(CharUnicodeInfo.GetDecimalDigitValue(character));
                    break;
                default:
                    code.Append(char.ToUpperInvariant(character));
                    break;
            }
        }

        return code.ToString();
    }

    /// <param name="code">As <see cref="Clean"/> writes it.</param>
    public static bool IsValid(string code) => code is { Length: >= MinLength and <= MaxLength } && Letters().IsMatch(code);

    internal static bool IsValidPrefix(string prefix) =>
        prefix is { Length: >= MinPrefixLength and <= MaxPrefixLength } && Letters().IsMatch(prefix);

    /// <summary>
    /// Different codes that start with this prefix. Of 887 million each, so hardly ever is one taken; the caller looks,
    /// and the unique index has the last word.
    /// </summary>
    public static IReadOnlyCollection<string> Draw(string prefix, int count)
    {
        var codes = new HashSet<string>(StringComparer.Ordinal);
        while (codes.Count < count)
        {
            codes.Add($"{prefix}-{RandomNumberGenerator.GetString(Readable, DrawnLength)}");
        }

        return codes;
    }

    [GeneratedRegex(@"\A[A-Z0-9-]+\z")]
    private static partial Regex Letters();
}
