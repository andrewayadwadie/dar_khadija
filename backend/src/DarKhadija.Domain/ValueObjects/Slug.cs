using System.Text.RegularExpressions;
using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.ValueObjects;

/// <summary>The readable part of a web address, such as evening-dresses.</summary>
public sealed partial record Slug
{
    /// <summary>Short enough for a unique index.</summary>
    public const int MaxLength = 200;

    private Slug(string value) => Value = value;

    public string Value { get; }

    public static Result<Slug> Create(string? value) =>
        value is { Length: <= MaxLength } && Pattern().IsMatch(value)
            ? new Slug(value)
            : new Error("SLUG_INVALID", "Use lower-case Latin letters, digits and single hyphens.", ErrorType.Validation);

    public override string ToString() => Value;

    [GeneratedRegex(@"\A[a-z0-9]+(-[a-z0-9]+)*\z")]
    private static partial Regex Pattern();
}
