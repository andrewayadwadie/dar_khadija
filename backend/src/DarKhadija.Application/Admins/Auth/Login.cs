using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Common;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Admins.Auth;

public sealed record Login(string Email, string Password) : ICommand<SignInResult>;

internal sealed class LoginValidator : AbstractValidator<Login>
{
    public LoginValidator()
    {
        RuleFor(command => command.Email).NotEmpty().MaximumLength(AdminRules.MaxEmailLength);
        RuleFor(command => command.Password).NotEmpty().MaximumLength(PasswordPolicy.MaxLength);
    }
}

internal sealed class LoginHandler(
    IAppDbContext db, IPasswordHasher hasher, ISecurityJournal journal, SignInFlow flow, IClock clock)
    : ICommandHandler<Login, SignInResult>
{
    public async Task<Result<SignInResult>> HandleAsync(Login command, CancellationToken cancellationToken)
    {
        var email = AdminUser.NormalizeEmail(command.Email);
        var found = await db.AdminUsers.AsNoTracking()
            .SingleOrDefaultAsync(admin => admin.Email == email, cancellationToken);

        // Always first, so every refusal takes the same time.
        var isCorrect = hasher.Verify(found?.PasswordHash, command.Password);

        if (found is null)
        {
            return await journal.RefuseUnknownEmailAsync(email, AdminErrors.InvalidCredentials, cancellationToken);
        }

        if (!isCorrect || !found.IsActive || found.IsLocked(clock.UtcNow))
        {
            return await journal.RefuseAsync(found.Id, AdminErrors.InvalidCredentials, cancellationToken);
        }

        var admin = await flow.LockAsync(found, cancellationToken);
        if (admin.IsFailure)
        {
            return admin.Error.LockoutEndsAt is null ? AdminErrors.InvalidCredentials : admin.Error;
        }

        return await flow.ContinueAsync(admin.Value, twoFactorDone: false, cancellationToken);
    }
}
