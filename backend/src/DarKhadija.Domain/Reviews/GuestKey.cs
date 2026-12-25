using System.Security.Cryptography;
using DarKhadija.Domain.Shopping;

namespace DarKhadija.Domain.Reviews;

/// <summary>
/// Finds a guest's reviews without keeping her id, which opens her bag. It is the SHA-256 of the id: with 128 random
/// bits nobody can guess the id from it, so it needs no secret.
/// </summary>
public sealed record GuestKey
{
    /// <summary>In bytes.</summary>
    public const int Length = SHA256.HashSizeInBytes;

    /// <summary>As text, so that two equal keys are equal records.</summary>
    private readonly string _hash;

    private GuestKey(byte[] hash) => _hash = Convert.ToHexString(hash);

    public static GuestKey Of(ShopperId guest)
    {
        ArgumentNullException.ThrowIfNull(guest);
        return new GuestKey(SHA256.HashData(Convert.FromHexString(guest.Value)));
    }

    /// <summary>As the database has it.</summary>
    public static GuestKey FromBytes(byte[] hash)
    {
        ArgumentNullException.ThrowIfNull(hash);
        return hash.Length == Length ? new GuestKey(hash) : throw new ArgumentException($"A key has {Length} bytes.", nameof(hash));
    }

    public byte[] ToBytes() => Convert.FromHexString(_hash);

    public override string ToString() => "guest";
}
