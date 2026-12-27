using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Contact.Admin;
using DarKhadija.Application.Customers.Auth;
using DarKhadija.Application.Reviews;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Shopping;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Profile;

/// <summary>
/// Erases her at once and for good, with a code sent to her phone (FR-009), but not while an order of hers is open
/// (011, FR-014). The empty row stays for her orders, which lose everything about her, and the phone can register again.
/// Of her reviews only the stars and dates stay, and they are nobody's (013, FR-011). Her messages go, also those she
/// sent as a guest (014, FR-011), and with them every alert of her number (016, FR-002).
/// </summary>
public sealed record DeleteAccount(string ChallengeId, string Code) : ICommand<Unit>, IWithoutTransaction, ICodeAnswer, IPublicChange
{
    /// <summary>Set by the handler: her comments leave the site.</summary>
    internal IReadOnlyCollection<string> ChangedTags { get; set; } = [];

    IReadOnlyCollection<string> IPublicChange.ChangedTags => ChangedTags;
}

internal sealed class DeleteAccountValidator : CodeAnswerValidator<DeleteAccount>;

internal sealed class DeleteAccountHandler(
    IAppDbContext db, IOtpStore codes, ICurrentCustomer caller, ICustomerLocks locks, IOrderLocks orders, ICustomerLists lists,
    ReviewDesk desk, IClock clock)
    : ICommandHandler<DeleteAccount, Unit>
{
    public async Task<Result<Unit>> HandleAsync(DeleteAccount command, CancellationToken cancellationToken)
    {
        if (caller.Id is not { } id)
        {
            return CustomerErrors.SessionEnded;
        }

        // The code is used up before the transaction, so that a repeated transaction does not fail on it.
        var proven = await codes.CheckAsync(command.ChallengeId, command.Code, OtpPurpose.DeleteAccount, id, cancellationToken);
        if (proven.IsFailure)
        {
            return proven.Error;
        }

        return await db.ExecuteInTransactionAsync<Unit>(async token =>
        {
            if (await locks.LockAsync(id, token) is not { MaySignIn: true } customer)
            {
                return CustomerErrors.SessionEnded;
            }

            if (customer.Phone != proven.Value)
            {
                return CustomerErrors.OtpExpired; // She changed her phone after the code was sent.
            }

            var now = clock.UtcNow;
            var erased = await EraseOrdersAsync(id, now, token);
            if (erased.IsFailure)
            {
                return erased.Error;
            }

            // The tokens go too, not only their validity: they know her addresses and browsers.
            await db.CustomerRefreshTokens.Where(row => row.CustomerId == id).ExecuteDeleteAsync(token);
            await db.CustomerAddresses.Where(row => row.CustomerId == id).ExecuteDeleteAsync(token);
            await db.CouponCustomers.Where(row => row.CustomerId == id).ExecuteDeleteAsync(token);
            await lists.DeleteAsync(id, token);
            await EraseMessagesAsync(customer, token);
            await db.BackInStockAlerts.Where(alert => alert.Phone == customer.Phone).ExecuteDeleteAsync(token);
            command.ChangedTags = await EraseReviewsAsync(id, token);
            customer.Delete(now);
            await db.SaveChangesAsync(token);
            return new Unit();
        }, cancellationToken);
    }

    /// <summary>Her row is held, so no order is added. Each order is held too, because the staff may be writing a note on it.</summary>
    private async Task<Result> EraseOrdersAsync(int customerId, DateTime now, CancellationToken cancellationToken)
    {
        var ids = await db.Orders.Where(order => order.CustomerId == customerId).OrderBy(order => order.Id).Select(order => order.Id)
            .ToListAsync(cancellationToken);
        foreach (var id in ids)
        {
            var order = await orders.LockAsync(id, cancellationToken)
                ?? throw new InvalidOperationException($"Order {id} is gone, but orders are never deleted.");
            await db.OrderHistory.Where(entry => entry.OrderId == id).LoadAsync(cancellationToken);
            var erased = order.Erase(now);
            if (erased.IsFailure)
            {
                return erased;
            }
        }

        return Result.Success();
    }

    /// <summary>In every status. An email that still waits finds no message, and is not sent.</summary>
    private Task<int> EraseMessagesAsync(Customer customer, CancellationToken cancellationToken) =>
        db.ContactMessages.WrittenBy(customer.Id, customer.Phone).ExecuteDeleteAsync(cancellationToken);

    /// <summary>Last, because the ratings are locked after everything else. What counted still counts.</summary>
    /// <returns>The tags of what shoppers see change.</returns>
    private async Task<IReadOnlyCollection<string>> EraseReviewsAsync(int customerId, CancellationToken cancellationToken)
    {
        var her = ShopperId.Customer(customerId);
        var products = await db.Reviews.Of(her).Select(review => review.ProductId).ToListAsync(cancellationToken);
        if (products.Count == 0)
        {
            return [];
        }

        var erased = await desk.ChangeAsync(
            products,
            reviews => reviews.Of(her),
            reviews =>
            {
                reviews.ForEach(review => review.Erase());
                return Task.FromResult(Result.Success());
            },
            cancellationToken);
        return erased.Value.Tags;
    }
}
