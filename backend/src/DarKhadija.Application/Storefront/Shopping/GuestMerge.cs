using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Reviews;
using DarKhadija.Domain.Shopping;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace DarKhadija.Application.Storefront.Shopping;

/// <summary>What she saved as a guest, read before the transaction that signs her in.</summary>
internal sealed record GuestSnapshot(ShopperId Guest, StoredCart Cart, IReadOnlyList<int> Favorites);

/// <param name="IsFull">Something did not fit.</param>
/// <param name="ChangedTags">Of what shoppers see change: her reviews may have replaced others.</param>
internal sealed record GuestMerged(bool IsFull, IReadOnlyCollection<string> ChangedTags);

/// <summary>
/// Moves a guest's bag, favourites and reviews into her account when she signs in or registers (010, FR-005; 013,
/// FR-012). The code in the guest's bag replaces the account's, because she typed it last (012, FR-008b). The three steps
/// stand around the caller's transaction: read, apply inside it, finish once it is committed.
/// </summary>
internal sealed partial class GuestMerge(
    IGuestCookie cookie,
    ICartStore carts,
    IFavoritesStore favorites,
    IGuestLists lists,
    ReviewMerge reviews,
    IAppDbContext db,
    IClock clock,
    ILogger<GuestMerge> logger)
{
    /// <summary>Null for a browser that saved nothing. Read once, so a repeated transaction sees the same lists.</summary>
    public async Task<GuestSnapshot?> ReadAsync(CancellationToken cancellationToken) => cookie.Current is { } guest
        ? new GuestSnapshot(
            guest, await carts.ReadAsync(guest, cancellationToken), await favorites.ReadAsync(guest, cancellationToken))
        : null;

    /// <summary>The caller's transaction holds the customer's row.</summary>
    public async Task<GuestMerged> ApplyAsync(GuestSnapshot? guest, int customerId, CancellationToken cancellationToken)
    {
        if (guest is null)
        {
            return new GuestMerged(false, []);
        }

        var customer = ShopperId.Customer(customerId);
        var isFull = false;
        if (guest.Cart is { Lines.Count: > 0 } or { CouponCode: not null })
        {
            var ids = guest.Cart.Lines.Select(line => line.VariantId).ToList();
            var variants = await db.VariantsShoppersSee().Where(item => ids.Contains(item.Variant.Id)).ToListAsync(cancellationToken);
            var account = await carts.ReadAsync(customer, cancellationToken);
            var merged = ListMerge.Cart(
                account.Lines,
                guest.Cart.Lines,
                variants.ToDictionary(item => item.Variant.Id, item => CartLimits.MostPieces(item.Variant)));
            await lists.SaveMergedCartAsync(
                customerId, new StoredCart(merged.Items, guest.Cart.CouponCode ?? account.CouponCode), cancellationToken);
            isFull = merged.IsFull;
        }

        if (guest.Favorites.Count > 0
            && !await favorites.SaveAsync(customer, guest.Favorites, clock.UtcNow, cancellationToken))
        {
            isFull = true;
        }

        // Last, because the ratings are locked after everything else.
        return new GuestMerged(isFull, await reviews.ApplyAsync(guest.Guest, customerId, cancellationToken));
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
