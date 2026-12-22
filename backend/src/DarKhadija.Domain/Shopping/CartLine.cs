namespace DarKhadija.Domain.Shopping;

/// <summary>One variant in a bag, as she left it. Prices and stock are read again whenever the bag is shown.</summary>
/// <param name="PriceSeen">The price she was last shown. Only compared with the current one, never charged.</param>
public sealed record CartLine(int VariantId, int Quantity, decimal PriceSeen, DateTime AddedAt);
