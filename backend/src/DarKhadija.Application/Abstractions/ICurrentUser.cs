namespace DarKhadija.Application.Abstractions;

/// <summary>Who is making the request. Implemented with sign-in, in feature 002.</summary>
public interface ICurrentUser
{
    /// <summary>Null when nobody is signed in.</summary>
    int? Id { get; }
}
