using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.ValueObjects;

/// <summary>
/// Where a button or the announcement bar leads: a path on this site, such as /new, or a full https address.
/// </summary>
public sealed record SiteLink
{
    private SiteLink(string value) => Value = value;

    public string Value { get; }

    public static Result<SiteLink> Create(string? input)
    {
        input = input?.Trim() ?? "";
        if (IsPath(input))
        {
            return new SiteLink(input);
        }

        return WebAddress.Create(input) is { IsSuccess: true } address
            ? new SiteLink(address.Value.Value)
            : new Error("SITE_LINK_INVALID", "A path on this site, such as /new, or a full https address.", ErrorType.Validation);
    }

    public override string ToString() => Value;

    /// <summary>
    /// One slash first: browsers read //host and /\host as another site. No spaces or control characters, which
    /// browsers drop or read in their own way.
    /// </summary>
    private static bool IsPath(string input) =>
        input.Length is > 0 and <= WebAddress.MaxLength
        && input[0] == '/'
        && (input.Length == 1 || (input[1] != '/' && input[1] != '\\'))
        && !input.Any(character => char.IsControl(character) || char.IsWhiteSpace(character) || character == '\\');
}
