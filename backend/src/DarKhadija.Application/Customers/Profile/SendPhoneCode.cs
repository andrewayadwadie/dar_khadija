using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Customers.Auth;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Profile;

/// <summary>
/// Sends a code to the phone she wants to change to. That another account has it is said only after the code
/// (<see cref="ConfirmPhone"/>).
/// </summary>
public sealed record SendPhoneCode(string NewPhone) : ICommand<CodeSent>, IWithoutTransaction;

internal sealed class SendPhoneCodeValidator : AbstractValidator<SendPhoneCode>
{
    public SendPhoneCodeValidator() => RuleFor(command => command.NewPhone).MaximumLength(64);
}

internal sealed class SendPhoneCodeHandler(IAppDbContext db, ICurrentCustomer caller, CodeSending sending)
    : ICommandHandler<SendPhoneCode, CodeSent>
{
    public async Task<Result<CodeSent>> HandleAsync(SendPhoneCode command, CancellationToken cancellationToken)
    {
        var parsed = CodeSending.ReadPhone(command.NewPhone);
        if (parsed.IsFailure)
        {
            return parsed.Error;
        }

        var customer = await db.Customers.AsNoTracking()
            .SingleOrDefaultAsync(row => row.Id == caller.Id && row.DeletedAt == null, cancellationToken);
        if (customer is null)
        {
            return CustomerErrors.SessionEnded;
        }

        if (customer.Phone == parsed.Value)
        {
            return CustomerErrors.PhoneIsHers;
        }

        return await sending.SendAsync(
            new OtpChallenge(parsed.Value, OtpPurpose.ChangePhone, customer.Id),
            customer.PreferredLocale,
            forCustomer: true,
            cancellationToken);
    }
}
