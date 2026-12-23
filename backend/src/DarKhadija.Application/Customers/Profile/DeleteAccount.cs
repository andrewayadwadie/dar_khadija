using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Customers.Auth;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Profile;

/// <summary>
/// Erases her at once and for good, with a code sent to her phone (FR-009). The empty row stays for her orders, and
/// the phone can register again.
/// </summary>
public sealed record DeleteAccount(string ChallengeId, string Code) : ICommand<Unit>, IWithoutTransaction, ICodeAnswer;

internal sealed class DeleteAccountValidator : CodeAnswerValidator<DeleteAccount>;

internal sealed class DeleteAccountHandler(
    IAppDbContext db, IOtpStore codes, ICurrentCustomer caller, ICustomerLocks locks, ICustomerLists lists, IClock clock)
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

            // The tokens go too, not only their validity: they know her addresses and browsers.
            await db.CustomerRefreshTokens.Where(row => row.CustomerId == id).ExecuteDeleteAsync(token);
            await db.CustomerAddresses.Where(row => row.CustomerId == id).ExecuteDeleteAsync(token);
            await lists.DeleteAsync(id, token);
            customer.Delete(clock.UtcNow);
            await db.SaveChangesAsync(token);
            return new Unit();
        }, cancellationToken);
    }
}
