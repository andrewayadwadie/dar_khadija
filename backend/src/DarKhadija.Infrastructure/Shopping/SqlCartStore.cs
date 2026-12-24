using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Shopping;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.Shopping;

/// <summary>
/// Customers' bags. Each write holds the customer's row, as a sign-in does, so two devices and a merge take turns,
/// also while she has no bag yet.
/// </summary>
internal sealed class SqlCartStore(AppDbContext db, ICustomerLocks locks, IClock clock) : ICartStore
{
    public async Task<StoredCart> ReadAsync(ShopperId shopper, CancellationToken cancellationToken)
    {
        var customerId = IdOf(shopper);
        var rows = await (
            from cart in db.Set<Cart>().AsNoTracking()
            where cart.CustomerId == customerId
            from item in db.Set<CartItem>().Where(item => item.CartId == cart.Id).DefaultIfEmpty()
            select new { cart.CouponCode, Item = item }
        ).ToListAsync(cancellationToken);
        return new StoredCart(
            [.. rows.Select(row => row.Item).OfType<CartItem>().Select(item => item.ToLine())
                .OrderByDescending(line => line.AddedAt).ThenByDescending(line => line.VariantId)],
            rows.FirstOrDefault()?.CouponCode);
    }

    public async Task<CartLine?> FindAsync(ShopperId shopper, int variantId, CancellationToken cancellationToken) =>
        await ItemsOf(IdOf(shopper))
            .Where(item => item.VariantId == variantId)
            .Select(item => new CartLine(item.VariantId, item.Quantity, item.PriceSeen, item.AddedAt))
            .SingleOrDefaultAsync(cancellationToken);

    public async Task<CartSave> SaveAsync(
        ShopperId shopper, CartLine line, int expectedQuantity, CancellationToken cancellationToken)
    {
        var customerId = IdOf(shopper);
        var save = await db.ExecuteInTransactionAsync<CartSave>(async token =>
        {
            if (await locks.LockAsync(customerId, token) is not { MaySignIn: true })
            {
                return new CartSave(CartSaveOutcome.Changed, 0); // She deleted the account a moment ago: nothing of her may come back.
            }

            var items = await ItemsOf(customerId).ToListAsync(token);
            var item = items.Find(held => held.VariantId == line.VariantId);
            if ((item?.Quantity ?? 0) != expectedQuantity)
            {
                return new CartSave(CartSaveOutcome.Changed, 0);
            }

            if (item is null && items.Count >= CartLimits.MaxLines)
            {
                return new CartSave(CartSaveOutcome.Full, 0);
            }

            var cart = await GetOrCreateAsync(customerId, token);
            if (item is null)
            {
                db.Add(new CartItem(cart, line));
            }
            else
            {
                item.Update(line.Quantity, line.PriceSeen);
            }

            cart.Changed(clock.UtcNow);
            await db.SaveChangesAsync(token);

            var others = items.Where(held => held.VariantId != line.VariantId).Sum(held => held.Quantity);
            return new CartSave(CartSaveOutcome.Saved, others + line.Quantity);
        }, cancellationToken);
        return save.Value;
    }

    public async Task RemoveAsync(ShopperId shopper, IReadOnlyCollection<int> variantIds, CancellationToken cancellationToken)
    {
        var customerId = IdOf(shopper);
        await db.ExecuteInTransactionAsync<Unit>(async token =>
        {
            await locks.LockAsync(customerId, token);
            if (await ItemsOf(customerId).Where(item => variantIds.Contains(item.VariantId)).ExecuteDeleteAsync(token) > 0)
            {
                await db.Set<Cart>().Where(cart => cart.CustomerId == customerId)
                    .ExecuteUpdateAsync(set => set.SetProperty(cart => cart.UpdatedAt, clock.UtcNow), token);
            }

            return new Unit();
        }, cancellationToken);
    }

    public async Task SaveCouponAsync(ShopperId shopper, string? code, CancellationToken cancellationToken)
    {
        var customerId = IdOf(shopper);
        await db.ExecuteInTransactionAsync<Unit>(async token =>
        {
            await locks.LockAsync(customerId, token);
            await db.Set<Cart>().Where(cart => cart.CustomerId == customerId)
                .ExecuteUpdateAsync(set => set.SetProperty(cart => cart.CouponCode, code), token);
            return new Unit();
        }, cancellationToken);
    }

    /// <summary>Hers do not expire.</summary>
    public Task KeepAsync(ShopperId shopper, CancellationToken cancellationToken) => Task.CompletedTask;

    /// <summary>Only while her row is held: otherwise two devices could each make one.</summary>
    internal async Task<Cart> GetOrCreateAsync(int customerId, CancellationToken cancellationToken) =>
        await db.Set<Cart>().SingleOrDefaultAsync(cart => cart.CustomerId == customerId, cancellationToken)
        ?? db.Add(new Cart(customerId, clock.UtcNow)).Entity;

    private static int IdOf(ShopperId shopper) =>
        shopper.CustomerId ?? throw new ArgumentException("A guest's bag is not in the database.", nameof(shopper));

    private IQueryable<CartItem> ItemsOf(int customerId) => db.Set<CartItem>().Where(item => item.Cart.CustomerId == customerId);
}
