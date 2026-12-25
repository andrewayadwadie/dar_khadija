using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Storefront.Shopping;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Auth;

/// <summary>Makes an account for the phone that <see cref="VerifyCode"/> has proven, and signs her in.</summary>
public sealed record Register(
    string RegistrationToken,
    string FullName,
    DateOnly DateOfBirth,
    Gender Gender,
    Language Locale,
    bool AgreedToTerms,
    string? Email = null) : ICommand<CustomerSignInResult>, IWithoutTransaction, IPublicChange
{
    /// <summary>Set by the handler: her reviews move along, and one of them may replace another.</summary>
    internal IReadOnlyCollection<string> ChangedTags { get; set; } = [];

    IReadOnlyCollection<string> IPublicChange.ChangedTags => ChangedTags;
}

/// <summary>What she says about herself is checked by <see cref="CustomerDetails"/>.</summary>
internal sealed class RegisterValidator : AbstractValidator<Register>
{
    public RegisterValidator()
    {
        RuleFor(command => command.RegistrationToken).NotEmpty().MaximumLength(128);
        RuleFor(command => command.Locale).IsInEnum();
    }
}

internal sealed class RegisterHandler(
    IAppDbContext db,
    IRegistrationStore registrations,
    IRegistrationLock phones,
    CustomerSessions sessions,
    GuestMerge merge,
    IClock clock)
    : ICommandHandler<Register, CustomerSignInResult>
{
    public async Task<Result<CustomerSignInResult>> HandleAsync(Register command, CancellationToken cancellationToken)
    {
        // Everything she can correct comes first: the token works once.
        var now = clock.UtcNow;
        var details = CustomerDetails.Create(
            command.FullName, command.DateOfBirth, command.Gender, command.Email, CairoTime.DateAt(now));
        if (details.IsFailure)
        {
            return details.Error;
        }

        var isNeeded = await db.ContentPages.AnyAsync(
            page => (page.Key == PageKeys.Terms || page.Key == PageKeys.Privacy) && page.PublishedAt != null,
            cancellationToken);
        var agreement = new Agreement(isNeeded, command.AgreedToTerms);
        if (agreement is { IsNeeded: true, IsGiven: false })
        {
            return CustomerErrors.TermsRequired;
        }

        var proven = await registrations.TakeAsync(command.RegistrationToken, cancellationToken);
        if (proven.IsFailure)
        {
            return proven.Error;
        }

        var phone = proven.Value;
        var guest = await merge.ReadAsync(cancellationToken);
        var result = await db.ExecuteInTransactionAsync<CustomerSignInResult>(async token =>
        {
            if (await phones.IsTakenAsync(phone, token))
            {
                return CustomerErrors.PhoneTaken;
            }

            var registered = Customer.Register(phone, details.Value, command.Locale, agreement, now);
            if (registered.IsFailure)
            {
                return registered.Error;
            }

            var customer = registered.Value;
            db.Customers.Add(customer);
            await db.SaveChangesAsync(token); // Her lists and her session need her id.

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
