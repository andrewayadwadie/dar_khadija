using DarKhadija.Domain.Shopping;

namespace DarKhadija.Application.Abstractions;

/// <summary>The guest this browser was before she signed in, whoever is shopping now (<see cref="IShopper"/>).</summary>
public interface IGuestCookie
{
    ShopperId? Current { get; }

    /// <summary>Her next write as a guest starts a new one.</summary>
    void Clear();
}
