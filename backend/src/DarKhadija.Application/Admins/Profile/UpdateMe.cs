using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Common;
using FluentValidation;

namespace DarKhadija.Application.Admins.Profile;

/// <summary>Her name and how the dashboard looks for her. Email and role belong to the Owner.</summary>
/// <param name="PreferredLocale">"ar", "en" or null.</param>
/// <param name="PreferredTheme">"light", "dark" or null to follow the device.</param>
public sealed record UpdateMe(string FullName, string? PreferredLocale = null, string? PreferredTheme = null)
    : ICommand<AdminProfile>;

internal sealed class UpdateMeValidator : AbstractValidator<UpdateMe>
{
    public UpdateMeValidator()
    {
        RuleFor(command => command.FullName).ValidName();
        RuleFor(command => command.PreferredLocale).Must(locale => locale is null or "ar" or "en");
        RuleFor(command => command.PreferredTheme).Must(theme => theme is null or "light" or "dark");
    }
}

internal sealed class UpdateMeHandler(IAppDbContext db, ICurrentAdmin current, IAdminLocks locks)
    : ICommandHandler<UpdateMe, AdminProfile>
{
    public async Task<Result<AdminProfile>> HandleAsync(UpdateMe command, CancellationToken cancellationToken)
    {
        if (current.Id is not { } id || await locks.LockAsync(id, cancellationToken) is not { } admin)
        {
            return AdminErrors.SessionEnded;
        }

        admin.Rename(command.FullName.Trim());
        admin.SetPreferences(command.PreferredLocale, command.PreferredTheme);
        await db.SaveChangesAsync(cancellationToken);
        return AdminProfile.Of(admin);
    }
}
