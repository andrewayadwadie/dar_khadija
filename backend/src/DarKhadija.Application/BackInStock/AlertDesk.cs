using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Storefront.Shopping;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.BackInStock;

/// <summary>The one place that adds alerts and moves them to another number (016, FR-002).</summary>
internal sealed class AlertDesk(IAppDbContext db, IAlertLocks locks, IShopper shopper, IProvenPhones proven, IClock clock)
{
    /// <summary>
    /// The number she may ask for without a code: that of her account, or the one she confirmed as a guest today.
    /// </summary>
    /// <returns>Null for everybody else.</returns>
    public async Task<PhoneNumber?> FindPhoneAsync(CancellationToken cancellationToken) => shopper.Current switch
    {
        null => null,
        { CustomerId: { } id } => await db.Customers.Where(customer => customer.Id == id).Select(customer => customer.Phone)
            .SingleOrDefaultAsync(cancellationToken),
        var guest => await proven.FindAsync(guest, cancellationToken),
    };

    /// <summary>Inside a transaction. A size she waits for already stays as it is.</summary>
    public async Task<Result<Unit>> AddAsync(int variantId, PhoneNumber phone, Language locale, CancellationToken cancellationToken)
    {
        // One that is off or was taken out of the matrix is not on the page either.
        var variant = await db.VariantsShoppersSee().Where(row => row.Variant.Id == variantId).Select(row => row.Variant)
            .SingleOrDefaultAsync(cancellationToken);
        if (variant is not { IsActive: true, IsRetired: false })
        {
            return CatalogErrors.VariantNotFound;
        }

        if (BagLineQuantity.IsSellable(variant))
        {
            return BackInStockErrors.InStock;
        }

        var waiting = await locks.HoldAsync(phone, cancellationToken);
        if (waiting.Any(alert => alert.VariantId == variantId))
        {
            return new Unit();
        }

        if (waiting.Count >= BackInStockAlert.MaxPerPhone)
        {
            return BackInStockErrors.LimitReached;
        }

        db.BackInStockAlerts.Add(BackInStockAlert.Ask(variantId, phone, locale, clock.UtcNow));
        await db.SaveChangesAsync(cancellationToken);
        return new Unit();
    }

    /// <summary>
    /// She has a new number, and what she waits for goes there. Inside the transaction that holds her row
    /// (<see cref="ICustomerLocks"/>). Where the new number waits for the same size, that one stays.
    /// </summary>
    public async Task MoveAsync(PhoneNumber from, PhoneNumber to, CancellationToken cancellationToken)
    {
        await locks.HoldAsync(from, cancellationToken);
        var there = (await locks.HoldAsync(to, cancellationToken)).Select(alert => alert.VariantId).ToList();
        await db.BackInStockAlerts.WaitingFor(from).Where(alert => there.Contains(alert.VariantId)).ExecuteDeleteAsync(cancellationToken);
        await db.BackInStockAlerts.Where(alert => alert.Phone == from)
            .ExecuteUpdateAsync(set => set.SetProperty(alert => alert.Phone, to), cancellationToken);
    }
}
