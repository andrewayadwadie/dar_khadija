using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Common;
using FluentValidation;

namespace DarKhadija.Application.Admins.Users;

public sealed record UpdateAdmin(int Id, string FullName, AdminRole Role) : ICommand<AdminDetails>;

internal sealed class UpdateAdminValidator : AbstractValidator<UpdateAdmin>
{
    public UpdateAdminValidator()
    {
        RuleFor(command => command.FullName).ValidName();
        RuleFor(command => command.Role).IsInEnum();
    }
}

internal sealed class UpdateAdminHandler(IAppDbContext db, IAdminLocks locks) : ICommandHandler<UpdateAdmin, AdminDetails>
{
    public async Task<Result<AdminDetails>> HandleAsync(UpdateAdmin command, CancellationToken cancellationToken)
    {
        if (command.Role != AdminRole.Owner && await locks.IsLastOwnerAsync(command.Id, cancellationToken))
        {
            return AdminErrors.LastOwner;
        }

        if (await locks.LockAsync(command.Id, cancellationToken) is not { } admin)
        {
            return AdminErrors.NotFound;
        }

        admin.Rename(command.FullName.Trim());
        admin.ChangeRole(command.Role);
        await db.SaveChangesAsync(cancellationToken);
        return AdminDetails.Of(admin);
    }
}
