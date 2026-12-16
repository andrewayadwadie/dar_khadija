namespace DarKhadija.Application.Abstractions;

/// <summary>Public files, such as images: Cloudflare R2, or a folder in development.</summary>
public interface IFileStorage
{
    /// <param name="path">Such as images/9f…/960.webp. Never from user input, and never reused.</param>
    Task SaveAsync(string path, ReadOnlyMemory<byte> content, string contentType, CancellationToken cancellationToken);

    /// <summary>The address a browser can open.</summary>
    string UrlOf(string path);
}
