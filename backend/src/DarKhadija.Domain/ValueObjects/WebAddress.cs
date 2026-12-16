using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.ValueObjects;

/// <summary>A full https address that is safe to put in a link. Nothing else, such as javascript:, is accepted.</summary>
public sealed record WebAddress
{
    public const int MaxLength = 2048;

    private WebAddress(string value) => Value = value;

    public string Value { get; }

    public static Result<WebAddress> Create(string? input)
    {
        input = input?.Trim() ?? "";

        // Browsers read a backslash as a slash, so what it points to would not be what was checked here.
        var isReadable = !input.Any(character => char.IsControl(character) || char.IsWhiteSpace(character) || character == '\\');

        return isReadable
            && Uri.TryCreate(input, UriKind.Absolute, out var address)
            && address.Scheme == Uri.UriSchemeHttps
            && address.Host.Length > 0
            && !HasUserName(input)
            && address.AbsoluteUri.Length <= MaxLength
                ? new WebAddress(address.AbsoluteUri)
                : new Error("WEB_ADDRESS_INVALID", "The address must be a full https address.", ErrorType.Validation);
    }

    public override string ToString() => Value;

    /// <summary>https://instagram.com@example.com looks like Instagram and opens example.com.</summary>
    private static bool HasUserName(string input)
    {
        var host = input[(input.IndexOf(':', StringComparison.Ordinal) + 1)..].TrimStart('/');
        var end = host.IndexOfAny(['/', '?', '#']);
        return (end < 0 ? host : host[..end]).Contains('@', StringComparison.Ordinal);
    }
}
