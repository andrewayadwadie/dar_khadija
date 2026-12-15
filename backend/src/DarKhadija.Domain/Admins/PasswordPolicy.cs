using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Admins;

/// <summary>At least 10 characters and not a common password (FR-001).</summary>
public static class PasswordPolicy
{
    public const int MinLength = 10;

    public const int MaxLength = 128;

    private static readonly Lazy<HashSet<string>> Common = new(ReadCommonPasswords);

    /// <summary>Null when the password is accepted.</summary>
    public static Error? Check(string password)
    {
        ArgumentNullException.ThrowIfNull(password);
        return password.Length switch
        {
            < MinLength => AdminErrors.PasswordTooShort,
            > MaxLength => AdminErrors.PasswordTooLong,
            _ => Common.Value.Contains(password) ? AdminErrors.PasswordTooCommon : null,
        };
    }

    /// <summary>From the NCSC list of the 100,000 most used passwords, those of 10 characters or more.</summary>
    private static HashSet<string> ReadCommonPasswords()
    {
        using var stream = typeof(PasswordPolicy).Assembly.GetManifestResourceStream("common-passwords.txt")!;
        using var reader = new StreamReader(stream);
        var passwords = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        while (reader.ReadLine() is { } line)
        {
            passwords.Add(line);
        }

        return passwords;
    }
}
