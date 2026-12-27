using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Customers.Auth;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;

namespace DarKhadija.Application.BackInStock;

/// <summary>
/// A guest gives the code back, and waits for the size with the number it proves (016, FR-002). Her browser needs no other
/// code for a day, also when this size is refused.
/// </summary>
public sealed record ConfirmAlert(int VariantId, string ChallengeId, string Code, Language Locale)
    : ICommand<Unit>, IWithoutTransaction, ICodeAnswer;

internal sealed class ConfirmAlertValidator : CodeAnswerValidator<ConfirmAlert>
{
    public ConfirmAlertValidator()
    {
        RuleFor(command => command.VariantId).GreaterThan(0);
        RuleFor(command => command.Locale).IsInEnum();
    }
}

internal sealed class ConfirmAlertHandler(IAppDbContext db, IOtpStore codes, IShopper shopper, IProvenPhones proven, AlertDesk desk)
    : ICommandHandler<ConfirmAlert, Unit>
{
    public async Task<Result<Unit>> HandleAsync(ConfirmAlert command, CancellationToken cancellationToken)
    {
        // The code is used up before the transaction, so that a repeated transaction does not fail on it.
        var phone = await codes.CheckAsync(command.ChallengeId, command.Code, OtpPurpose.BackInStock, null, cancellationToken);
        if (phone.IsFailure)
        {
            return phone.Error;
        }

        // Without a guest there is nobody to remember it for: her browser refused the cookie, or she signed in meanwhile.
        if (shopper.Current is { CustomerId: null } guest)
        {
            await proven.KeepAsync(guest, phone.Value, cancellationToken);
            shopper.Keep(guest);
        }

        return await db.ExecuteInTransactionAsync(
            token => desk.AddAsync(command.VariantId, phone.Value, command.Locale, token), cancellationToken);
    }
}
