using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Customers.Auth;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;

namespace DarKhadija.Application.BackInStock;

/// <summary>
/// Sends a guest a code that proves her number for alerts and for nothing else (016, FR-002). The answer never says whether
/// the number has an account.
/// </summary>
public sealed record AskCode(string Phone, Language Locale) : ICommand<CodeSent>, IWithoutTransaction;

internal sealed class AskCodeValidator : AbstractValidator<AskCode>
{
    public AskCodeValidator()
    {
        RuleFor(command => command.Phone).MaximumLength(64);
        RuleFor(command => command.Locale).IsInEnum();
    }
}

internal sealed class AskCodeHandler(CodeSending sending, IShopper shopper) : ICommandHandler<AskCode, CodeSent>
{
    public async Task<Result<CodeSent>> HandleAsync(AskCode command, CancellationToken cancellationToken)
    {
        var phone = CodeSending.ReadPhone(command.Phone);
        if (phone.IsFailure)
        {
            return phone.Error;
        }

        // The part of the shop's codes that is kept for customers is for signing in, so no number may use it here.
        var sent = await sending.SendAsync(
            new OtpChallenge(phone.Value, OtpPurpose.BackInStock, CustomerId: null), command.Locale, forCustomer: false, cancellationToken);
        if (sent.IsSuccess)
        {
            shopper.Keep(shopper.Current ?? ShopperId.NewGuest()); // Whom the confirmed number is remembered for.
        }

        return sent;
    }
}
