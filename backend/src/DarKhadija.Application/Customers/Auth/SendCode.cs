using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Auth;

/// <summary>
/// Sends a sign-in code to a phone. The answer is the same whether or not the phone has an account; only the
/// part of the shop's cap that is kept for customers tells them apart (FR-010).
/// </summary>
public sealed record SendCode(string Phone, Language Locale) : ICommand<CodeSent>, IWithoutTransaction;

public sealed record CodeSent(string ChallengeId, int ResendAfterSeconds, int ExpiresInSeconds);

internal sealed class SendCodeValidator : AbstractValidator<SendCode>
{
    public SendCodeValidator()
    {
        RuleFor(command => command.Phone).MaximumLength(64);
        RuleFor(command => command.Locale).IsInEnum();
    }
}

internal sealed class SendCodeHandler(
    IAppDbContext db, IOtpLimits limits, IOtpStore codes, IOtpSender sender, ICurrentCustomer caller)
    : ICommandHandler<SendCode, CodeSent>
{
    public async Task<Result<CodeSent>> HandleAsync(SendCode command, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(command.Phone))
        {
            return CustomerErrors.PhoneMissing;
        }

        var parsed = PhoneNumber.CreateEgyptianMobile(command.Phone);
        if (parsed.IsFailure)
        {
            return parsed.Error;
        }

        var phone = parsed.Value;
        var hasAccount = await db.Customers.AnyAsync(customer => customer.Phone == phone, cancellationToken);
        var counted = await limits.CountSendAsync(phone, caller.Ip ?? "unknown", hasAccount, cancellationToken);
        if (counted.IsFailure)
        {
            return counted.Error;
        }

        var issued = await codes.IssueAsync(new OtpChallenge(phone, OtpPurpose.SignIn, null), cancellationToken);
        var sent = await sender.SendCodeAsync(phone, issued.Code, command.Locale, cancellationToken);
        if (sent.IsFailure)
        {
            // Not her fault: she may try again at once.
            await limits.GiveBackAsync(phone, cancellationToken);
            return sent.Error;
        }

        return new CodeSent(
            issued.ChallengeId, (int)OtpPolicy.ResendAfter.TotalSeconds, (int)OtpPolicy.CodeLifetime.TotalSeconds);
    }
}
