using DarKhadija.Domain.Shopping;

namespace DarKhadija.Application.Abstractions;

/// <summary>Who is shopping, from this request's cookie.</summary>
public interface IShopper
{
    /// <summary>Null for a visitor who has saved nothing yet.</summary>
    ShopperId? Current { get; }

    /// <summary>
    /// Remembers her for another 30 days. Called only once something of hers is saved, so a refused write or a
    /// read never makes a guest.
    /// </summary>
    void Keep(ShopperId shopper);
}
