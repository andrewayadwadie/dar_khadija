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
    RateLimited,
    Unavailable,
}
