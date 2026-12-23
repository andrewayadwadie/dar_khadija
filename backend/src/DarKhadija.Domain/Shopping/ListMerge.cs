using DarKhadija.Domain.Catalog;

namespace DarKhadija.Domain.Shopping;

/// <param name="IsFull">Something of the guest's did not fit.</param>
public sealed record MergedList<T>(IReadOnlyList<T> Items, bool IsFull);

/// <summary>
/// How a guest's lists join those of her account when she signs in (010, FR-005). What the account had always
/// stays, and the newest guest items fill the room that is left.
/// </summary>
public static class ListMerge
{
    /// <param name="mostPieces">
    /// What a line of each variant can hold now (<see cref="CartLimits.MostPieces"/>). One that is missing cannot be bought.
    /// </param>
    public static MergedList<CartLine> Cart(
        IReadOnlyList<CartLine> account, IReadOnlyList<CartLine> guest, IReadOnlyDictionary<int, int> mostPieces)
    {
        var lines = account.ToDictionary(line => line.VariantId);
        var isFull = false;
        foreach (var line in guest.OrderByDescending(line => line.AddedAt).ThenByDescending(line => line.VariantId))
        {
            if (lines.TryGetValue(line.VariantId, out var held))
            {
                // The line keeps the price she saw in her account's bag, so a change since then is still noticed.
                lines[line.VariantId] = held with
                {
                    Quantity = Together(held.Quantity, line.Quantity, mostPieces.GetValueOrDefault(line.VariantId)),
                };
            }
            else if (lines.Count < CartLimits.MaxLines)
            {
                lines.Add(line.VariantId, line);
            }
            else
            {
                isFull = true;
            }
        }

        return new MergedList<CartLine>([.. lines.Values], isFull);
    }

    /// <param name="account">Newest first, and first in the answer.</param>
    /// <param name="guest">Newest first.</param>
    public static MergedList<int> Favorites(IReadOnlyList<int> account, IReadOnlyList<int> guest)
    {
        var all = account.Concat(guest).Distinct().ToList();
        return new MergedList<int>([.. all.Take(CartLimits.MaxFavorites)], all.Count > CartLimits.MaxFavorites);
    }

    /// <summary>
    /// The sum, up to what can be bought. Never less than either line had: when stock no longer covers it, the bag
    /// says so itself (009).
    /// </summary>
    private static int Together(int held, int more, int mostPieces) => Math.Max(
        Math.Min(held + more, Math.Min(mostPieces, BagLineQuantity.MaxPerLine)),
        Math.Max(held, more));
}
