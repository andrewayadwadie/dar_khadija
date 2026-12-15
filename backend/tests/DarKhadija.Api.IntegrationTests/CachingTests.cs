using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests;

public sealed class CachingTests(Backing backing)
{
    private readonly string _key = $"key-{Guid.NewGuid():N}";
    private readonly string _tag = $"tag-{Guid.NewGuid():N}";

    [Fact]
    public async Task Value_is_reused_until_its_tag_is_invalidated()
    {
        await using var api = new ApiFactory(Backing.DeadSql, backing.Redis);
        var cache = api.Services.GetRequiredService<ICacheService>();

        Assert.Equal("old", await ReadAsync(cache, "old"));
        Assert.Equal("old", await ReadAsync(cache, "new"));

        await cache.InvalidateTagsAsync(["unrelated"], TestContext.Current.CancellationToken);
        Assert.Equal("old", await ReadAsync(cache, "new"));

        await cache.InvalidateTagsAsync([_tag], TestContext.Current.CancellationToken);
        Assert.Equal("new", await ReadAsync(cache, "new"));
    }

    [Fact]
    public async Task Value_is_shared_between_api_instances()
    {
        await using var first = new ApiFactory(Backing.DeadSql, backing.Redis);
        await using var second = new ApiFactory(Backing.DeadSql, backing.Redis);

        await ReadAsync(first.Services.GetRequiredService<ICacheService>(), "shared");

        Assert.Equal("shared", await ReadAsync(second.Services.GetRequiredService<ICacheService>(), "other"));
    }

    [Fact]
    public async Task Reads_still_work_when_the_cache_is_down()
    {
        await using var api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis);

        Assert.Equal("value", await ReadAsync(api.Services.GetRequiredService<ICacheService>(), "value"));
    }

    private Task<string> ReadAsync(ICacheService cache, string current) => cache.GetOrCreateAsync(
        _key, _ => Task.FromResult(current), [_tag], TestContext.Current.CancellationToken);
}
