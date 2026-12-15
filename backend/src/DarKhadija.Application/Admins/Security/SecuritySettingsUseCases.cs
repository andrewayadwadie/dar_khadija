using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Admins.Security;

public sealed record SecuritySettingsView(bool RequireTwoFactorForAdmins);

public sealed record GetSecuritySettings : IQuery<SecuritySettingsView>;

/// <summary>When on, admins without two-factor sign-in must set it up at their next sign-in.</summary>
public sealed record UpdateSecuritySettings(bool RequireTwoFactorForAdmins) : ICommand<SecuritySettingsView>;

internal sealed class GetSecuritySettingsHandler(IAppDbContext db)
    : IQueryHandler<GetSecuritySettings, SecuritySettingsView>
{
    public async Task<Result<SecuritySettingsView>> HandleAsync(
        GetSecuritySettings query, CancellationToken cancellationToken) =>
        new SecuritySettingsView(await db.IsTwoFactorRequiredAsync(cancellationToken));
}

internal sealed class UpdateSecuritySettingsHandler(IAppDbContext db, ICurrentAdmin current, IAdminLocks locks)
    : ICommandHandler<UpdateSecuritySettings, SecuritySettingsView>
{
    public async Task<Result<SecuritySettingsView>> HandleAsync(
        UpdateSecuritySettings command, CancellationToken cancellationToken)
    {
        // Held, so she cannot turn off her own two-factor sign-in in between.
        if (current.Id is not { } id || await locks.LockAsync(id, cancellationToken) is not { } owner)
        {
            return AdminErrors.SessionEnded;
        }

        if (command.RequireTwoFactorForAdmins && !owner.TwoFactorEnabled)
        {
            return AdminErrors.OwnerTwoFactorNeeded;
        }

        var settings = await db.SecuritySettings.SingleOrDefaultAsync(
            row => row.Id == SecuritySettings.SingleId, cancellationToken);
        if (settings is null)
        {
            settings = new SecuritySettings();
            db.SecuritySettings.Add(settings);
        }

        settings.RequireTwoFactor(command.RequireTwoFactorForAdmins);
        await db.SaveChangesAsync(cancellationToken);
        return new SecuritySettingsView(settings.RequireTwoFactorForAdmins);
    }
}
