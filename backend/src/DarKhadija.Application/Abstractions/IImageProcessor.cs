using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Abstractions;

/// <summary>One size of a picture, as WebP.</summary>
public sealed record ImageVariant(int Width, int Height, ReadOnlyMemory<byte> Content);

public interface IImageProcessor
{
    /// <summary>
    /// Checks what the file really is, whatever its name, and draws it again in the sizes of the storefront,
    /// smallest first. Nothing of the original file is kept, so hidden data such as the location is gone.
    /// </summary>
    Task<Result<IReadOnlyList<ImageVariant>>> ProcessAsync(ReadOnlyMemory<byte> file, CancellationToken cancellationToken);
}
