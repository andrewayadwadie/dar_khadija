using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Common;
using FluentValidation;

namespace DarKhadija.Application.Admins.Users;

/// <summary>The new admin must replace the temporary password when she first signs in.</summary>
public sealed record CreateAdmin(string Email, string FullName, AdminRole Role, string TemporaryPassword)
    : ICommand<AdminDetails>;

internal sealed class CreateAdminValidator : AbstractValidator<CreateAdmin>
{
    public CreateAdminValidator()
    {
        RuleFor(command => command.Email).ValidEmail();
        RuleFor(command => command.FullName).ValidName();
        RuleFor(command => command.Role).IsInEnum();
    }
}

internal sealed class CreateAdminHandler(IAppDbContext db, IPasswordHasher hasher, IClock clock)
    : ICommandHandler<CreateAdmin, AdminDetails>
{
    public async Task<Result<AdminDetails>> HandleAsync(CreateAdmin command, CancellationToken cancellationToken)
    {
        if (PasswordPolicy.Check(command.TemporaryPassword) is { } error)
        {
            return error;
        }

        if (await db.FindIdByEmailAsync(command.Email, cancellationToken) is not null)
        {
            return AdminErrors.EmailTaken;
        }

        var admin = new AdminUser(
            command.Email, command.FullName.Trim(), command.Role, hasher.Hash(command.TemporaryPassword),
            mustChangePassword: true, clock.UtcNow);
        db.AdminUsers.Add(admin);
        await db.SaveChangesAsync(cancellationToken);
        return AdminDetails.Of(admin);
    }
}
