namespace DarKhadija.Application.Abstractions.Auth;

public interface IPasswordHasher
{
    string Hash(string password);

    /// <summary>
    /// With a null <paramref name="hash"/> it does the same work and returns false, so the time taken
    /// does not tell whether an account exists.
    /// </summary>
    bool Verify(string? hash, string password);
}
