using System.Text.RegularExpressions;
using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.ValueObjects;

/// <summary>One plain email address, safe to use as the recipient of a message.</summary>
public sealed partial record EmailAddress
{
    public const int MaxLength = 254;

    private EmailAddress(string value) => Value = value;

    public string Value { get; }

    public static Result<EmailAddress> Create(string? input)
    {
        input = input?.Trim() ?? "";
        return input.Length <= MaxLength && Pattern().IsMatch(input)
            ? new EmailAddress(input)
            : new Error("EMAIL_INVALID", "The email address is not valid.", ErrorType.Validation);
    }

    public override string ToString() => Value;

    [GeneratedRegex(@"\A[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])\z")]
    private static partial Regex Pattern();
}
