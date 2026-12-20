using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Catalog;

/// <summary>
/// One product picture, stored as WebP at several widths beside <see cref="StorageKey"/> (FR-006). The first
/// is the cover, the second the picture shown on hover.
/// </summary>
public sealed class ProductImage : Entity<int>, IAudited, IOrdered
{
    public const int MaxAltLength = 200;
    public const int MaxStorageKeyLength = 200;
    public const int MaxLqipLength = 2000;

    private ProductImage()
    {
    }

    /// <param name="storageKey">Such as products/12/9f…: each width is at {key}-{width}.webp.</param>
    /// <param name="widths">The widths stored, smallest first.</param>
    /// <param name="lqip">A tiny blurred copy as a data URL, shown while the picture loads.</param>
    public ProductImage(string storageKey, string url, int width, int height, IReadOnlyList<int> widths, string lqip)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(storageKey);
        ArgumentException.ThrowIfNullOrWhiteSpace(url);
        ArgumentNullException.ThrowIfNull(widths);
        StorageKey = storageKey;
        Url = url;
        Width = width;
        Height = height;
        Widths = string.Join(',', widths);
        Lqip = lqip;
    }

    public int ProductId { get; private set; }

    public int? ColorId { get; private set; }

    public string StorageKey { get; private set; } = null!;

    /// <summary>The largest width.</summary>
    public string Url { get; private set; } = null!;

    public int Width { get; private set; }

    public int Height { get; private set; }

    /// <summary>The widths stored, such as "480,960,1200,1600".</summary>
    public string Widths { get; private set; } = null!;

    [NotAudited]
    public string Lqip { get; private set; } = null!;

    public string? AltAr { get; private set; }

    public string? AltEn { get; private set; }

    public int DisplayOrder { get; private set; }

    public IReadOnlyList<int> StoredWidths =>
        [.. Widths.Split(',', StringSplitOptions.RemoveEmptyEntries).Select(width => int.Parse(width, System.Globalization.CultureInfo.InvariantCulture))];

    /// <summary>The same picture stored again at <paramref name="storageKey"/>, with its alt text and colour.</summary>
    public ProductImage CopyAs(string storageKey, string url)
    {
        var copy = new ProductImage(storageKey, url, Width, Height, StoredWidths, Lqip);
        copy.Describe(AltAr, AltEn, ColorId);
        return copy;
    }

    public void MoveTo(int position) => DisplayOrder = position;

    internal void Describe(string? altAr, string? altEn, int? colorId)
    {
        AltAr = string.IsNullOrWhiteSpace(altAr) ? null : altAr.Trim();
        AltEn = string.IsNullOrWhiteSpace(altEn) ? null : altEn.Trim();
        ColorId = colorId;
    }
}
