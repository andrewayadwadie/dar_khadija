using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Customers.Auth;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Profile;

/// <summary>Sends a code to her own phone, with which she can delete the account (<see cref="DeleteAccount"/>).</summary>
public sealed record SendDeletionCode : ICommand<CodeSent>, IWithoutTransaction;

internal sealed class SendDeletionCodeHandler(IAppDbContext db, ICurrentCustomer caller, CodeSending sending)
    : ICommandHandler<SendDeletionCode, CodeSent>
{
    public async Task<Result<CodeSent>> HandleAsync(SendDeletionCode command, CancellationToken cancellationToken)
    {
        var customer = await db.Customers.AsNoTracking()
            .SingleOrDefaultAsync(row => row.Id == caller.Id && row.DeletedAt == null, cancellationToken);
        if (customer is null)
        {
            return CustomerErrors.SessionEnded;
        }

        // Said before a code is on its way. The deletion itself checks again, under the lock.
        if (await db.Orders.AnyAsync(
            order => order.CustomerId == customer.Id && OrderPolicy.OpenStatuses.Contains(order.Status), cancellationToken))
        {
            return OrderErrors.Open;
        }

        return await sending.SendAsync(
            new OtpChallenge(customer.Phone!, OtpPurpose.DeleteAccount, customer.Id),
            customer.PreferredLocale,
            forCustomer: true,
            cancellationToken);
    }
}
