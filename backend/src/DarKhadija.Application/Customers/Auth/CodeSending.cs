using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Customers.Auth;

public sealed record CodeSent(string ChallengeId, int ResendAfterSeconds, int ExpiresInSeconds);

/// <summary>Sends a code for any purpose, within the limits that all purposes share.</summary>
internal sealed class CodeSending(IOtpLimits limits, IOtpStore codes, IOtpSender sender, ICurrentCustomer caller)
{
    public static Result<PhoneNumber> ReadPhone(string? typed) =>
        string.IsNullOrWhiteSpace(typed) ? CustomerErrors.PhoneMissing : PhoneNumber.CreateEgyptianMobile(typed);

    /// <param name="forCustomer">She may use the part of the shop's cap that is kept for customers.</param>
    public async Task<Result<CodeSent>> SendAsync(
        OtpChallenge challenge, Language language, bool forCustomer, CancellationToken cancellationToken)
    {
        var phone = challenge.Phone;
        var counted = await limits.CountSendAsync(phone, caller.Ip ?? "unknown", forCustomer, cancellationToken);
        if (counted.IsFailure)
        {
            return counted.Error;
        }

        var issued = await codes.IssueAsync(challenge, cancellationToken);
        var sent = await sender.SendCodeAsync(phone, issued.Code, language, cancellationToken);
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
