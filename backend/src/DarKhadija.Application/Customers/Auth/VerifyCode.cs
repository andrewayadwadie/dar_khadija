using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Storefront.Shopping;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Auth;

/// <summary>Signs a customer in with the code she received. A phone without an account may register instead.</summary>
public sealed record VerifyCode(string ChallengeId, string Code)
    : ICommand<CustomerSignInResult>, IWithoutTransaction, ICodeAnswer, IPublicChange
{
    /// <summary>Set by the handler: her reviews move along, and one of them may replace another.</summary>
    internal IReadOnlyCollection<string> ChangedTags { get; set; } = [];

    IReadOnlyCollection<string> IPublicChange.ChangedTags => ChangedTags;
}

/// <param name="Session">Null when the phone has no account yet.</param>
/// <param name="RegistrationToken">Then this lets her register with the phone she has just proven.</param>
/// <param name="ListsFull">Some of what she saved as a guest did not fit into her lists.</param>
public sealed record CustomerSignInResult(CustomerSession? Session, string? RegistrationToken, bool ListsFull);

internal sealed class VerifyCodeValidator : CodeAnswerValidator<VerifyCode>;

internal sealed class VerifyCodeHandler(
    IAppDbContext db,
    IOtpStore codes,
    IRegistrationStore registrations,
    ICustomerLocks locks,
    CustomerSessions sessions,
    GuestMerge merge,
    IClock clock)
    : ICommandHandler<VerifyCode, CustomerSignInResult>
{
    public async Task<Result<CustomerSignInResult>> HandleAsync(VerifyCode command, CancellationToken cancellationToken)
    {
        // The code is used up before the transaction, so that a repeated transaction does not fail on it.
        var proven = await codes.CheckAsync(command.ChallengeId, command.Code, OtpPurpose.SignIn, null, cancellationToken);
        if (proven.IsFailure)
        {
            return proven.Error;
        }

        var phone = proven.Value;
        var id = await db.Customers.Where(customer => customer.Phone == phone)
            .Select(customer => (int?)customer.Id)
            .SingleOrDefaultAsync(cancellationToken);
        if (id is null)
        {
            return new CustomerSignInResult(null, await registrations.IssueAsync(phone, cancellationToken), ListsFull: false);
        }

        var guest = await merge.ReadAsync(cancellationToken);
        var result = await db.ExecuteInTransactionAsync<CustomerSignInResult>(async token =>
        {
            var customer = await locks.LockAsync(id.Value, token);
            if (customer is null || customer.Phone != phone)
            {
                return CustomerErrors.OtpExpired; // She changed her phone or deleted the account a moment ago.
            }

            if (!customer.MaySignIn)
            {
                return CustomerErrors.Blocked;
            }

            customer.SignedIn(clock.UtcNow);
            var merged = await merge.ApplyAsync(guest, customer.Id, token);
            command.ChangedTags = merged.ChangedTags;
            var session = sessions.Start(customer);
            await db.SaveChangesAsync(token);
            return new CustomerSignInResult(session, null, merged.IsFull);
        }, cancellationToken);
        if (result.IsSuccess)
        {
            await merge.FinishAsync(guest);
        }

        return result;
    }
}
