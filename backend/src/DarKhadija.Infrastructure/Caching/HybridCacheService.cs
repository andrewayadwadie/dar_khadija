using DarKhadija.Application.Abstractions;
using Microsoft.Extensions.Caching.Hybrid;

namespace DarKhadija.Infrastructure.Caching;

internal sealed class HybridCacheService(HybridCache cache) : ICacheService
{
    public async Task<T> GetOrCreateAsync<T>(
        string key,
        Func<CancellationToken, Task<T>> factory,
        IReadOnlyCollection<string> tags,
        CancellationToken cancellationToken) =>
        await cache.GetOrCreateAsync(
            key,
            factory,
            static async (create, token) => await create(token),
            options: null,
            tags,
            cancellationToken);

    public async Task InvalidateTagsAsync(IReadOnlyCollection<string> tags, CancellationToken cancellationToken) =>
        await cache.RemoveByTagAsync(tags, cancellationToken);
}
