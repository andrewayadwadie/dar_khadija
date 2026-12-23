using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;

namespace DarKhadija.Application.Customers.Profile;

/// <summary>Her details and the language of her messages. A new phone has to be proven: see <see cref="ConfirmPhone"/>.</summary>
public sealed record UpdateProfile(
    string FullName, DateOnly DateOfBirth, Gender Gender, Language PreferredLocale, string? Email = null)
    : ICommand<CustomerProfile>;

/// <summary>The rest is checked by <see cref="CustomerDetails"/>.</summary>
internal sealed class UpdateProfileValidator : AbstractValidator<UpdateProfile>
{
    public UpdateProfileValidator() => RuleFor(command => command.PreferredLocale).IsInEnum();
}

internal sealed class UpdateProfileHandler(IAppDbContext db, ICurrentCustomer caller, ICustomerLocks locks, IClock clock)
    : ICommandHandler<UpdateProfile, CustomerProfile>
{
    public async Task<Result<CustomerProfile>> HandleAsync(UpdateProfile command, CancellationToken cancellationToken)
    {
        var details = CustomerDetails.Create(
            command.FullName, command.DateOfBirth, command.Gender, command.Email, CairoTime.DateAt(clock.UtcNow));
        if (details.IsFailure)
        {
            return details.Error;
        }

        if (caller.Id is not { } id || await locks.LockAsync(id, cancellationToken) is not { MaySignIn: true } customer)
        {
            return CustomerErrors.SessionEnded;
        }

        customer.Change(details.Value, command.PreferredLocale);
        await db.SaveChangesAsync(cancellationToken);
        return CustomerProfile.Of(customer);
    }
}
