using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Shopping;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Application.Storefront.Shopping;

/// <summary>What she saved as a guest, read before the transaction that signs her in.</summary>
internal sealed record GuestSnapshot(ShopperId Guest, IReadOnlyList<CartLine> Lines, IReadOnlyList<int> Favorites);

/// <summary>
/// Moves a guest's bag and favourites into her account when she signs in or registers (010, FR-005). The three
/// steps stand around the caller's transaction: read, apply inside it, finish once it is committed.
/// </summary>
internal sealed partial class GuestMerge(
    IGuestCookie cookie,
    ICartStore carts,
    IFavoritesStore favorites,
    IGuestLists lists,
    IAppDbContext db,
    IClock clock,
    ILogger<GuestMerge> logger)
{
    /// <summary>Null for a browser that saved nothing. Read once, so a repeated transaction sees the same lists.</summary>
    public async Task<GuestSnapshot?> ReadAsync(CancellationToken cancellationToken) => cookie.Current is { } guest
        ? new GuestSnapshot(
            guest, await carts.ReadAsync(guest, cancellationToken), await favorites.ReadAsync(guest, cancellationToken))
        : null;

    /// <summary>True when something did not fit. The caller's transaction holds the customer's row.</summary>
    public async Task<bool> ApplyAsync(GuestSnapshot? guest, int customerId, CancellationToken cancellationToken)
    {
        if (guest is null)
        {
            return false;
        }

        var customer = ShopperId.Customer(customerId);
        var isFull = false;
        if (guest.Lines.Count > 0)
        {
            var ids = guest.Lines.Select(line => line.VariantId).ToList();
            var variants = await db.VariantsShoppersSee().Where(item => ids.Contains(item.Variant.Id)).ToListAsync(cancellationToken);
            var merged = ListMerge.Cart(
                await carts.ReadAsync(customer, cancellationToken),
                guest.Lines,
                variants.ToDictionary(item => item.Variant.Id, item => CartLimits.MostPieces(item.Variant)));
            await lists.SaveMergedCartAsync(customerId, merged.Items, cancellationToken);
            isFull = merged.IsFull;
        }

        if (guest.Favorites.Count > 0
            && !await favorites.SaveAsync(customer, guest.Favorites, clock.UtcNow, cancellationToken))
        {
            isFull = true;
        }

        return isFull;
    }

    /// <summary>
    /// After the commit. She is signed in and the lists are hers, so nothing here may fail, and a caller who has
    /// gone away no longer matters.
    /// </summary>
    public async Task FinishAsync(GuestSnapshot? guest)
    {
        if (guest is null)
        {
            return;
        }

        cookie.Clear();
        try
        {
            await lists.DeleteAsync(guest.Guest);
        }
#pragma warning disable CA1031 // Without the cookie nobody reaches these lists again, and they expire by themselves.
        catch (Exception exception)
#pragma warning restore CA1031
        {
            LogNotDeleted(logger, exception);
        }
    }

    [LoggerMessage(LogLevel.Warning, "A guest's lists could not be deleted after they were merged")]
    private static partial void LogNotDeleted(ILogger logger, Exception exception);
}
