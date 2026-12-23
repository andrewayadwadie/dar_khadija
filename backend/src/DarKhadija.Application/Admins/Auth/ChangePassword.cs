using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auth;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using FluentValidation;

namespace DarKhadija.Application.Admins.Auth;

/// <summary>Her own password. Other sessions end; the one she is using continues.</summary>
public sealed record ChangePassword(string CurrentPassword, string NewPassword) : ICommand<Unit>;

internal sealed class ChangePasswordValidator : AbstractValidator<ChangePassword>
{
    public ChangePasswordValidator() =>
        RuleFor(command => command.CurrentPassword).NotEmpty().MaximumLength(PasswordPolicy.MaxLength);
}

internal sealed class ChangePasswordHandler(
    IAppDbContext db, ICurrentAdmin current, IPasswordHasher hasher, ISecurityJournal journal, SignInFlow flow,
    SessionService sessions, SecurityLog log, IClock clock)
    : ICommandHandler<ChangePassword, Unit>
{
    public async Task<Result<Unit>> HandleAsync(ChangePassword command, CancellationToken cancellationToken)
    {
        var read = await db.ReadCurrentAsync(current, cancellationToken);
        if (read.IsFailure)
        {
            return read.Error;
        }

        var snapshot = read.Value;
        if (!hasher.Verify(snapshot.PasswordHash, command.CurrentPassword) || snapshot.IsLocked(clock.UtcNow))
        {
            return await journal.RefuseAsync(snapshot.Id, AdminErrors.PasswordWrong, cancellationToken);
        }

        if (PasswordPolicy.Check(command.NewPassword) is { } error)
        {
            return error;
        }

        if (command.NewPassword == command.CurrentPassword)
        {
            return AdminErrors.PasswordUnchanged;
        }

        var newHash = hasher.Hash(command.NewPassword);
        var locked = await flow.LockAsync(snapshot, cancellationToken);
        if (locked.IsFailure)
        {
            return AdminErrors.PasswordWrong;
        }

        var admin = locked.Value;
        admin.ChangePassword(newHash, clock.UtcNow);
        await sessions.EndAllAsync(admin.Id, RevokeReason.PasswordChanged, cancellationToken, keep: current.SessionId);
        log.Add(AuditCategory.Security, AuditActions.PasswordChanged, admin.Id, admin.Id);
        await db.SaveChangesAsync(cancellationToken);
        return new Unit();
    }
}
