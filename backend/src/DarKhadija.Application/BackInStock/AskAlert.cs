using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;

namespace DarKhadija.Application.BackInStock;

/// <summary>
/// She wants to know when a sold-out size is back, with one tap: signed in, or as a guest who confirmed a number today
/// (016, FR-002). Asking twice is answered as the first time.
/// </summary>
/// <param name="Locale">The language of the page, and then of the message.</param>
public sealed record AskAlert(int VariantId, Language Locale) : ICommand<Unit>;

internal sealed class AskAlertValidator : AbstractValidator<AskAlert>
{
    public AskAlertValidator()
    {
        RuleFor(command => command.VariantId).GreaterThan(0);
        RuleFor(command => command.Locale).IsInEnum();
    }
}

internal sealed class AskAlertHandler(AlertDesk desk, IShopper shopper, ICustomerLocks customers) : ICommandHandler<AskAlert, Unit>
{
    public async Task<Result<Unit>> HandleAsync(AskAlert command, CancellationToken cancellationToken)
    {
        // Held, because she may be changing her number or deleting her account on another device.
        if (shopper.Current?.CustomerId is { } id && await customers.LockAsync(id, cancellationToken) is not { MaySignIn: true })
        {
            return CustomerErrors.SessionEnded;
        }

        return await desk.FindPhoneAsync(cancellationToken) is { } phone
            ? await desk.AddAsync(command.VariantId, phone, command.Locale, cancellationToken)
            : BackInStockErrors.PhoneNotProven;
    }
}
