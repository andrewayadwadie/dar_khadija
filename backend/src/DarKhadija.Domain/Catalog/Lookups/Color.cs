using System.Text.RegularExpressions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Catalog.Lookups;

/// <summary>A colour with the swatch shown on product cards and in the colour filter.</summary>
public sealed partial class Color : CatalogLookup
{
    public const int HexLength = 7;

    private Color()
    {
    }

    private Color(LocalizedText name, Slug slug, string hex, int displayOrder) : base(name, slug, displayOrder) => Hex = hex;

    /// <summary>#RRGGBB in capitals.</summary>
    public string Hex { get; private set; } = null!;

    public static Result<Color> Create(LocalizedText name, Slug slug, string? hex, int displayOrder)
    {
        var swatch = Swatch(hex);
        return swatch.IsFailure ? swatch.Error : new Color(name, slug, swatch.Value, displayOrder);
    }

    public Result Change(LocalizedText name, Slug slug, string? hex, bool isActive)
    {
        var swatch = Swatch(hex);
        if (swatch.IsFailure)
        {
            return swatch.Error;
        }

        Change(name, slug, isActive);
        Hex = swatch.Value;
        return Result.Success();
    }

    private static Result<string> Swatch(string? hex)
    {
        var value = hex?.Trim() ?? "";
        return HexPattern().IsMatch(value)
            ? value.ToUpperInvariant()
            : CatalogErrors.Invalid("hex", "A swatch is # and six hexadecimal digits, such as #1A2B3C.");
    }

    [GeneratedRegex(@"\A#[0-9A-Fa-f]{6}\z")]
    private static partial Regex HexPattern();
}
