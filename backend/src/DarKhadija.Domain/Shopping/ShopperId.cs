using System.Security.Cryptography;

namespace DarKhadija.Domain.Shopping;

/// <summary>
/// Whose bag and favourites these are: a guest, known by the random id in her cookie. Customers join in 010.
/// Whoever has the id has the lists, so it is never logged and its text does not show it.
/// </summary>
public sealed record ShopperId
{
    private const string Format = "N";

    private readonly Guid _guest;

    private ShopperId(Guid guest) => _guest = guest;

    /// <summary>What the cookie holds.</summary>
    public string Value => _guest.ToString(Format);

    /// <summary>All 128 bits are random, so nobody can guess another guest's id.</summary>
    public static ShopperId NewGuest() => new(new Guid(RandomNumberGenerator.GetBytes(16)));

    /// <summary>Null for anything that was never given to a guest.</summary>
    public static ShopperId? ParseGuest(string? value) =>
        Guid.TryParseExact(value, Format, out var guest) && guest != Guid.Empty ? new ShopperId(guest) : null;

    public override string ToString() => "guest";
}
