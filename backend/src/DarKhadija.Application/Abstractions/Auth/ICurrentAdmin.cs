namespace DarKhadija.Application.Abstractions.Auth;

/// <summary>Who is making the request, and from where.</summary>
public interface ICurrentAdmin
{
    /// <summary>Null when nobody is signed in, and for a command run on the server.</summary>
    int? Id { get; }

    /// <summary>The session the request belongs to: the family id of its refresh tokens.</summary>
    Guid? SessionId { get; }

    string? Ip { get; }

    string? UserAgent { get; }
}
