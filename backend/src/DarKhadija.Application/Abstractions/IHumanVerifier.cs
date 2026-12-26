namespace DarKhadija.Application.Abstractions;

/// <summary>Tells people from programs on a form that anyone may send (014, FR-007).</summary>
public interface IHumanVerifier
{
    /// <param name="token">What the check in her browser gave. Null: it could not run there.</param>
    Task<HumanCheck> CheckAsync(string? token, CancellationToken cancellationToken);
}

public enum HumanCheck
{
    Passed,

    /// <summary>The check ran and refused. A new token is needed.</summary>
    Failed,

    /// <summary>Nobody could tell, which is not her fault.</summary>
    Unavailable,
}
