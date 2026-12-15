using System.Security.Cryptography;
using System.Text;

namespace DarKhadija.Application.Admins;

/// <summary>Ten codes of almost 80 random bits. That is too many to guess, so a plain hash is enough to store them.</summary>
internal static class RecoveryCodes
{
    public const int Count = 10;

    private const int Length = 16;

    private const int GroupLength = 4;

    /// <summary>Without 0, 1, I, L, O and U, which are easy to misread.</summary>
    private const string Alphabet = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

    /// <summary>Grouped for reading, such as ABCD-2345-EFGH-6789.</summary>
    public static IReadOnlyList<string> Create() =>
    [
        .. Enumerable.Range(0, Count).Select(_ => string.Join('-',
            RandomNumberGenerator.GetString(Alphabet, Length).Chunk(GroupLength).Select(group => new string(group)))),
    ];

    /// <summary>Spaces, dashes and case do not matter.</summary>
    public static string Hash(string code) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(
        string.Concat(code.Where(char.IsLetterOrDigit)).ToUpperInvariant())));
}
