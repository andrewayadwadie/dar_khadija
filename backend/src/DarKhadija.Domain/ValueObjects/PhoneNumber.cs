using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.ValueObjects;

/// <summary>A phone number in E.164 form. Egyptian mobiles may be typed locally, such as 010….</summary>
public sealed partial record PhoneNumber
{
    private PhoneNumber(string value) => Value = value;

    public string Value { get; }

    public bool IsEgyptianMobile =>
        Value.StartsWith("+20", StringComparison.Ordinal) && EgyptianMobile().IsMatch(Value[2..]);

    public static Result<PhoneNumber> Create(string? input)
    {
        var digits = Clean(input ?? string.Empty);

        if (EgyptianMobile().IsMatch(digits))
        {
            digits = "+2" + digits;
        }
        else if (digits.StartsWith("00", StringComparison.Ordinal))
        {
            digits = "+" + digits[2..];
        }

        return E164().IsMatch(digits)
            ? new PhoneNumber(digits)
            : new Error("PHONE_INVALID", "Phone number is not valid.", ErrorType.Validation);
    }

    /// <summary>
    /// For phones that get a code. Also takes 10… typed after a fixed +20, and 20… without a plus.
    /// </summary>
    public static Result<PhoneNumber> CreateEgyptianMobile(string? input)
    {
        var digits = Clean(input ?? string.Empty);
        if (EgyptianMobile().IsMatch("0" + digits))
        {
            digits = "0" + digits;
        }
        else if (digits.StartsWith("20", StringComparison.Ordinal))
        {
            digits = "+" + digits;
        }

        var phone = Create(digits);
        return phone is { IsSuccess: true, Value.IsEgyptianMobile: true }
            ? phone
            : new Error("PHONE_NOT_EGYPTIAN", "Not an Egyptian mobile number.", ErrorType.Validation);
    }

    public override string ToString() => Value;

    /// <summary>Drops separators and turns Arabic digits into Latin ones, as typed on an Arabic keyboard.</summary>
    private static string Clean(string input)
    {
        var cleaned = new StringBuilder(input.Length);
        foreach (var character in input)
        {
            if (char.IsDigit(character))
            {
                cleaned.Append(CharUnicodeInfo.GetDecimalDigitValue(character));
            }
            else if (!char.IsWhiteSpace(character) && character is not ('-' or '(' or ')'))
            {
                cleaned.Append(character);
            }
        }

        return cleaned.ToString();
    }

    [GeneratedRegex(@"\A01[0125][0-9]{8}\z")]
    private static partial Regex EgyptianMobile();

    [GeneratedRegex(@"\A\+[1-9][0-9]{7,14}\z")]
    private static partial Regex E164();
}
