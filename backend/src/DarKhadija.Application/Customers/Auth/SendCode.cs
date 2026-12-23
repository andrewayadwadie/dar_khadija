using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Auth;

/// <summary>
/// Sends a sign-in code to a phone. The answer is the same whether or not the phone has an account; only the
/// part of the shop's cap that is kept for customers tells them apart (FR-010).
/// </summary>
public sealed record SendCode(string Phone, Language Locale) : ICommand<CodeSent>, IWithoutTransaction;

internal sealed class SendCodeValidator : AbstractValidator<SendCode>
{
    public SendCodeValidator()
    {
        RuleFor(command => command.Phone).MaximumLength(64);
        RuleFor(command => command.Locale).IsInEnum();
    }
}

internal sealed class SendCodeHandler(IAppDbContext db, CodeSending sending) : ICommandHandler<SendCode, CodeSent>
{
    public async Task<Result<CodeSent>> HandleAsync(SendCode command, CancellationToken cancellationToken)
    {
        var parsed = CodeSending.ReadPhone(command.Phone);
        if (parsed.IsFailure)
        {
            return parsed.Error;
        }

        var phone = parsed.Value;
        var hasAccount = await db.Customers.AnyAsync(customer => customer.Phone == phone, cancellationToken);
        return await sending.SendAsync(
            new OtpChallenge(phone, OtpPurpose.SignIn, CustomerId: null), command.Locale, hasAccount, cancellationToken);
    }
}
