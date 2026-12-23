namespace DarKhadija.Domain.Common;

/// <summary>What kind of failure this is. The API maps each kind to an HTTP status.</summary>
public enum ErrorType
{
    Unexpected,
    Validation,
    Unauthorized,
    Forbidden,
    NotFound,
    Conflict,

    /// <summary>It existed, but its time is over.</summary>
    Gone,
    RateLimited,
    Unavailable,

    /// <summary>A service outside the shop refused or did not answer.</summary>
    ProviderFailed,
}
