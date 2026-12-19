using System.Globalization;

namespace DarKhadija.Domain.Catalog;

/// <summary>Makes a SKU when she leaves it empty: DK-{productId}-{first 3 letters of the colour slug}-{size code}.</summary>
public static class SkuGenerator
{
    public static string For(int productId, string? colorSlug, string? sizeCode)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(productId, 1);
        var parts = new List<string> { "DK", productId.ToString(CultureInfo.InvariantCulture) };
        if (!string.IsNullOrWhiteSpace(colorSlug))
        {
            var letters = colorSlug.Replace("-", "", StringComparison.Ordinal);
            parts.Add(letters[..Math.Min(3, letters.Length)].ToUpperInvariant());
        }

        if (!string.IsNullOrWhiteSpace(sizeCode))
        {
            parts.Add(sizeCode.Trim().ToUpperInvariant());
        }

        return string.Join('-', parts);
    }

    /// <summary>The SKU, or the same with -2, -3… when another variant of the product already has it.</summary>
    public static string Free(string sku, ISet<string> taken)
    {
        ArgumentNullException.ThrowIfNull(taken);
        var candidate = sku;
        for (var number = 2; taken.Contains(candidate); number++)
        {
            candidate = FormattableString.Invariant($"{sku}-{number}");
        }

        return candidate;
    }
}
