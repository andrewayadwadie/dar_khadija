using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Customers;

/// <summary>What blocking a customer needs (015, FR-003).</summary>
public static class CustomerBlock
{
    public const int MinReasonLength = 3;

    public const int MaxReasonLength = 300;

    internal static Result<string> CheckReason(string? typed)
    {
        var reason = PlainText.Create("reason", typed, MaxReasonLength);
        if (reason.IsFailure)
        {
            return reason.Error;
        }

        return reason.Value is { Length: >= MinReasonLength } text
            ? text
            : CustomerErrors.Invalid(new Dictionary<string, string[]> { ["reason"] = [$"At least {MinReasonLength} characters."] });
    }
}
