using System.Security.Cryptography;

namespace DarKhadija.Domain.Shopping;

/// <summary>
/// Whose bag and favourites these are: a customer's, or a guest's. Whoever has a guest's id has her lists, so it is
/// never logged and its text does not show it.
/// </summary>
public sealed record ShopperId
{
    private const string Format = "N";

    private readonly Guid _guest;

    private ShopperId(Guid guest) => _guest = guest;

    private ShopperId(int customerId) => CustomerId = customerId;

    /// <summary>Null for a guest.</summary>
    public int? CustomerId { get; }

    /// <summary>What a guest's cookie holds. A customer has none.</summary>
    public string Value => CustomerId is null
        ? _guest.ToString(Format)
        : throw new InvalidOperationException("A customer has no guest id.");

    /// <summary>All 128 bits are random, so nobody can guess another guest's id.</summary>
    public static ShopperId NewGuest() => new(new Guid(RandomNumberGenerator.GetBytes(16)));

    /// <summary>Null for anything that was never given to a guest.</summary>
    public static ShopperId? ParseGuest(string? value) =>
        Guid.TryParseExact(value, Format, out var guest) && guest != Guid.Empty ? new ShopperId(guest) : null;

    public static ShopperId Customer(int id)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(id);
        return new ShopperId(id);
    }

    public override string ToString() => CustomerId is null ? "guest" : "customer";
}
