namespace DarKhadija.Application.Abstractions;

/// <summary>Cache for reads. A miss is always correct, only slower.</summary>
public interface ICacheService
{
    Task<T> GetOrCreateAsync<T>(
        string key,
        Func<CancellationToken, Task<T>> factory,
        IReadOnlyCollection<string> tags,
        CancellationToken cancellationToken) => GetOrCreateAsync(key, factory, tags, expiration: null, cancellationToken);

    /// <param name="expiration">How long the shared copy lives. Null for the usual 10 minutes.</param>
    Task<T> GetOrCreateAsync<T>(
        string key,
        Func<CancellationToken, Task<T>> factory,
        IReadOnlyCollection<string> tags,
        TimeSpan? expiration,
        CancellationToken cancellationToken);

    /// <summary>Makes every entry that carries any of these tags count as missing.</summary>
    Task InvalidateTagsAsync(IReadOnlyCollection<string> tags, CancellationToken cancellationToken);
}
