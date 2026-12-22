using System.Text.Json.Serialization;

namespace DarKhadija.Domain.Shopping;

/// <summary>What changed on a line since she was last shown it (009, FR-004).</summary>
public enum CartWarning
{
    /// <summary>The price went up or down. Ends once she has seen it.</summary>
    [JsonStringEnumMemberName("PRICE_CHANGED")]
    PriceChanged,

    /// <summary>Fewer pieces are left than she wanted. Ends once she has seen it.</summary>
    [JsonStringEnumMemberName("QUANTITY_REDUCED")]
    QuantityReduced,

    /// <summary>Nothing is left of it now. Stays until there is stock again or she removes it.</summary>
    [JsonStringEnumMemberName("OUT_OF_STOCK")]
    OutOfStock,

    /// <summary>The shop does not sell it any more. Stays until it does or she removes it.</summary>
    [JsonStringEnumMemberName("UNAVAILABLE")]
    Unavailable,
}
