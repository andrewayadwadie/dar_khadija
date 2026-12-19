using DarKhadija.Application.Abstractions;

namespace DarKhadija.Infrastructure.Storage;

/// <summary>Files on this machine, for development and tests. The API serves them in development only.</summary>
internal sealed class LocalFileStorage(StorageOptions options) : IFileStorage
{
    public async Task SaveAsync(
        string path, ReadOnlyMemory<byte> content, string contentType, CancellationToken cancellationToken)
    {
        var file = Path.Combine(options.LocalFolder, path);
        Directory.CreateDirectory(Path.GetDirectoryName(file)!);
        await File.WriteAllBytesAsync(file, content, cancellationToken);
    }

    public Task CopyAsync(string fromPath, string toPath, CancellationToken cancellationToken)
    {
        var file = Path.Combine(options.LocalFolder, toPath);
        Directory.CreateDirectory(Path.GetDirectoryName(file)!);
        File.Copy(Path.Combine(options.LocalFolder, fromPath), file);
        return Task.CompletedTask;
    }

    public Task DeleteAsync(string path, CancellationToken cancellationToken)
    {
        File.Delete(Path.Combine(options.LocalFolder, path)); // Nothing happens when it is not there.
        return Task.CompletedTask;
    }

    public string UrlOf(string path) => options.UrlOf(path);
}
