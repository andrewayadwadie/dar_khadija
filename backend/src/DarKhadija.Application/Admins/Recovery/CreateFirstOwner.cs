using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Common;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Admins.Recovery;

/// <summary>Server command only. Works once; later Owners are made in the dashboard.</summary>
public sealed record CreateFirstOwner(string Email, string FullName, string Password) : ICommand<int>;

internal sealed class CreateFirstOwnerValidator : AbstractValidator<CreateFirstOwner>
{
    public CreateFirstOwnerValidator()
    {
        RuleFor(command => command.Email).ValidEmail();
        RuleFor(command => command.FullName).ValidName();
    }
}

internal sealed class CreateFirstOwnerHandler(IAppDbContext db, IPasswordHasher hasher, IClock clock)
    : ICommandHandler<CreateFirstOwner, int>
{
    public async Task<Result<int>> HandleAsync(CreateFirstOwner command, CancellationToken cancellationToken)
    {
        if (await db.AdminUsers.AnyAsync(admin => admin.Role == AdminRole.Owner, cancellationToken))
        {
            return AdminErrors.OwnerExists;
        }

        if (PasswordPolicy.Check(command.Password) is { } error)
        {
            return error;
        }

        // She chose this password herself, so she does not have to change it.
        var owner = new AdminUser(
            command.Email, command.FullName.Trim(), AdminRole.Owner, hasher.Hash(command.Password),
            mustChangePassword: false, clock.UtcNow);
        db.AdminUsers.Add(owner);
        await db.SaveChangesAsync(cancellationToken);
        return owner.Id;
    }
}
