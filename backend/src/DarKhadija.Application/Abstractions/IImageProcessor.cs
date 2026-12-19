using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Abstractions;

/// <summary>One size of a picture, as WebP.</summary>
public sealed record ImageVariant(int Width, int Height, ReadOnlyMemory<byte> Content);

/// <summary>The widths a picture is stored at, and whether a tiny blurred copy is made to show while it loads.</summary>
public sealed record ImageProfile(IReadOnlyList<int> Widths, bool WithPlaceholder)
{
    /// <summary>Settings and category pictures (003).</summary>
    public static readonly ImageProfile Page = new([480, 960, 1600], WithPlaceholder: false);

    /// <summary>Product pictures (004, plan.md: Images).</summary>
    public static readonly ImageProfile Product = new([480, 960, 1200, 1600], WithPlaceholder: true);
}

/// <param name="Placeholder">A 16-pixel-wide WebP as a data URL, when the profile asks for one.</param>
public sealed record ProcessedImage(IReadOnlyList<ImageVariant> Variants, string? Placeholder);

public interface IImageProcessor
{
    /// <summary>
    /// Checks what the file really is, whatever its name, and draws it again in the sizes of the storefront,
    /// smallest first. Nothing of the original file is kept, so hidden data such as the location is gone.
    /// </summary>
    Task<Result<IReadOnlyList<ImageVariant>>> ProcessAsync(ReadOnlyMemory<byte> file, CancellationToken cancellationToken);

    /// <summary>As the other overload, at the widths of <paramref name="profile"/>.</summary>
    Task<Result<ProcessedImage>> ProcessAsync(ReadOnlyMemory<byte> file, ImageProfile profile, CancellationToken cancellationToken);
}
