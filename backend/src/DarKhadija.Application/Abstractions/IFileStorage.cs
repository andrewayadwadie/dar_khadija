namespace DarKhadija.Application.Abstractions;

/// <summary>Public files, such as images: Cloudflare R2, or a folder in development.</summary>
public interface IFileStorage
{
    /// <param name="path">Such as images/9f…/960.webp. Never from user input, and never reused.</param>
    Task SaveAsync(string path, ReadOnlyMemory<byte> content, string contentType, CancellationToken cancellationToken);

    /// <summary>Stores a copy of a file kept here at a new path, without reading it through the API.</summary>
    Task CopyAsync(string fromPath, string toPath, CancellationToken cancellationToken);

    /// <summary>Removes a file; one that is not there is no error.</summary>
    Task DeleteAsync(string path, CancellationToken cancellationToken);

    /// <summary>The address a browser can open.</summary>
    string UrlOf(string path);

    /// <summary>
    /// Whether the address is of a file kept here. Other pictures are refused: their owner could change them
    /// later, or see who looks at them.
    /// </summary>
    bool Owns(string? address) =>
        Uri.TryCreate(address, UriKind.Absolute, out var found)
        && found.AbsoluteUri.StartsWith(UrlOf(""), StringComparison.Ordinal);
}
