namespace DarKhadija.Application.Abstractions.Auth;

/// <summary>Which customer is making the request, and from where.</summary>
public interface ICurrentCustomer
{
    /// <summary>Null for a guest and for an admin.</summary>
    int? Id { get; }

    /// <summary>The session the request belongs to: the family id of its refresh tokens.</summary>
    Guid? SessionId { get; }

    string? Ip { get; }

    string? UserAgent { get; }
}
