using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Customers.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;

namespace DarKhadija.Application.Customers.Admin;

/// <summary>
/// Ends all sessions of a customer at once and keeps her from signing in and ordering (015, FR-003). Her orders, reviews
/// and bag stay as they are.
/// </summary>
/// <param name="Reason">For the Owner and Managers. Never logged, and in no audit entry.</param>
public sealed record BlockCustomer(int Id, string? Reason) : ICommand<AdminCustomerDetails>;

public sealed record BlockCustomerBody(string? Reason)
{
    public BlockCustomer ToCommand(int id) => new(id, Reason);
}

/// <summary>She may sign in again with a new code. Her old sessions stay ended, and nothing of the block is kept.</summary>
public sealed record UnblockCustomer(int Id) : ICommand<AdminCustomerDetails>;

internal sealed class BlockCustomerHandler(CustomerBlocking blocking, CustomerSessions sessions, IClock clock)
    : ICommandHandler<BlockCustomer, AdminCustomerDetails>
{
    public Task<Result<AdminCustomerDetails>> HandleAsync(BlockCustomer command, CancellationToken cancellationToken) =>
        blocking.ChangeAsync(
            command.Id, AuditActions.CustomerBlocked,
            async (customer, adminId) =>
            {
                var blocked = customer.Block(command.Reason, adminId, clock.UtcNow);
                if (blocked.IsSuccess)
                {
                    await sessions.EndAllAsync(customer.Id, RevokeReason.Blocked, cancellationToken);
                }

                return blocked;
            },
            cancellationToken);
}

internal sealed class UnblockCustomerHandler(CustomerBlocking blocking) : ICommandHandler<UnblockCustomer, AdminCustomerDetails>
{
    public Task<Result<AdminCustomerDetails>> HandleAsync(UnblockCustomer command, CancellationToken cancellationToken) =>
        blocking.ChangeAsync(
            command.Id, AuditActions.CustomerUnblocked, (customer, _) => Task.FromResult(customer.Unblock()), cancellationToken);
}

/// <summary>
/// What blocking and unblocking share. Her row is held first: an order she is placing at this moment, and a second
/// admin, wait for the end and then see how it is.
/// </summary>
internal sealed class CustomerBlocking(IAppDbContext db, ICustomerLocks locks, ICurrentAdmin admin, IClock clock)
{
    /// <param name="change">Gets her and the id of the admin.</param>
    public async Task<Result<AdminCustomerDetails>> ChangeAsync(
        int id, string action, Func<Customer, int, Task<Result>> change, CancellationToken cancellationToken)
    {
        if (admin.Id is not { } adminId)
        {
            return AdminErrors.SessionEnded;
        }

        if (await locks.LockAsync(id, cancellationToken) is not { DeletedAt: null } customer)
        {
            return CustomerErrors.NotFound;
        }

        var changed = await change(customer, adminId);
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        // By hand and with her id alone: a customer is never IAudited, or the log would keep what she may erase.
        db.AuditLogs.Add(new AuditLog(
            AuditCategory.Change, action, nameof(Customer), $"{id}", adminId, admin.Ip, clock.UtcNow));
        await db.SaveChangesAsync(cancellationToken);
        return await AdminCustomerDetails.ReadAsync(db, id, cancellationToken);
    }
}
