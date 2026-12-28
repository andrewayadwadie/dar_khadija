using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.BackInStock;
using DarKhadija.Application.Customers.Auth;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Customers.Profile;

/// <summary>
/// Changes her phone with the code sent to the new one. Her other sessions end, and the old number is told, in case
/// it was not her (FR-006). What she waits for goes to the new number (016).
/// </summary>
public sealed record ConfirmPhone(string ChallengeId, string Code) : ICommand<CustomerProfile>, IWithoutTransaction, ICodeAnswer;

internal sealed class ConfirmPhoneValidator : CodeAnswerValidator<ConfirmPhone>;

internal sealed class ConfirmPhoneHandler(
    IAppDbContext db,
    IOtpStore codes,
    IOtpSender sender,
    ICurrentCustomer caller,
    ICustomerLocks locks,
    IRegistrationLock phones,
    CustomerSessions sessions,
    AlertDesk alerts,
    IClock clock)
    : ICommandHandler<ConfirmPhone, CustomerProfile>
{
    public async Task<Result<CustomerProfile>> HandleAsync(ConfirmPhone command, CancellationToken cancellationToken)
    {
        if (caller.Id is not { } id)
        {
            return CustomerErrors.SessionEnded;
        }

        // The code is used up before the transaction, so that a repeated transaction does not fail on it.
        var proven = await codes.CheckAsync(command.ChallengeId, command.Code, OtpPurpose.ChangePhone, id, cancellationToken);
        if (proven.IsFailure)
        {
            return proven.Error;
        }

        PhoneNumber? oldPhone = null;
        var changed = await db.ExecuteInTransactionAsync<CustomerProfile>(async token =>
        {
            if (await locks.LockAsync(id, token) is not { MaySignIn: true } customer)
            {
                return CustomerErrors.SessionEnded;
            }

            if (await phones.IsTakenAsync(proven.Value, token))
            {
                return CustomerErrors.PhoneTaken;
            }

            oldPhone = customer.Phone;
            customer.ChangePhone(proven.Value, clock.UtcNow);
            await alerts.MoveAsync(oldPhone!, proven.Value, token);
            await sessions.EndAllAsync(id, RevokeReason.PhoneChanged, token, keep: caller.SessionId);
            await db.SaveChangesAsync(token);
            return CustomerProfile.Of(customer);
        }, cancellationToken);
        if (changed.IsSuccess)
        {
            // Sent also when she has closed the page. The sender logs a failure, which does not undo the change.
            await sender.SendPhoneChangedAsync(oldPhone!, changed.Value.PreferredLocale, CancellationToken.None);
        }

        return changed;
    }
}
