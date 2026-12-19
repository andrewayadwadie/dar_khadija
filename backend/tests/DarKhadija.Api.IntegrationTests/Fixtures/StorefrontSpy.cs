using System.Collections.Concurrent;
using DarKhadija.Application.Abstractions;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>
/// Stands in for the signed webhook. It is told after the cached copies with the same tags were cleared
/// (PublicChangesDecorator), so a tag here means both happened; PublicChangesTests covers the real sender.
/// </summary>
public sealed class StorefrontSpy : IStorefrontRevalidator
{
    private readonly ConcurrentQueue<string> _tags = new();

    public IReadOnlyList<string> Tags => [.. _tags];

    public void Queue(IReadOnlyCollection<string> tags)
    {
        ArgumentNullException.ThrowIfNull(tags);
        foreach (var tag in tags)
        {
            _tags.Enqueue(tag);
        }
    }

    public void Clear() => _tags.Clear();

    /// <summary>For <see cref="AdminApi.StartAsync"/>.</summary>
    public void Use(IServiceCollection services) => services.AddSingleton<IStorefrontRevalidator>(this);
}
