using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Admins.Audit;

/// <summary>
/// Deletes up to one batch of sign-in entries older than 12 months (FR-013). Returns how many, so the
/// caller repeats it until nothing is left and no single transaction holds many rows.
/// </summary>
public sealed record DeleteExpiredSignInEntries(int BatchSize) : ICommand<int>;

/// <summary>The same for refresh tokens of sessions that can never continue.</summary>
public sealed record DeleteExpiredRefreshTokens(int BatchSize) : ICommand<int>;

internal sealed class DeleteExpiredSignInEntriesHandler(IAppDbContext db, IClock clock)
    : ICommandHandler<DeleteExpiredSignInEntries, int>
{
    public async Task<Result<int>> HandleAsync(DeleteExpiredSignInEntries command, CancellationToken cancellationToken)
    {
        var oldest = clock.UtcNow.AddMonths(-AuditLog.SignInRetentionMonths);
        return await db.AuditLogs
            .Where(entry => entry.Category == AuditCategory.SignIn && entry.CreatedAt < oldest)
            .OrderBy(entry => entry.CreatedAt).Take(command.BatchSize)
            .ExecuteDeleteAsync(cancellationToken);
    }
}

internal sealed class DeleteExpiredRefreshTokensHandler(IAppDbContext db, IClock clock)
    : ICommandHandler<DeleteExpiredRefreshTokens, int>
{
    public async Task<Result<int>> HandleAsync(DeleteExpiredRefreshTokens command, CancellationToken cancellationToken)
    {
        var now = clock.UtcNow;
        return await db.RefreshTokens
            .Where(token => token.SessionExpiresAt < now)
            .OrderBy(token => token.Id).Take(command.BatchSize)
            .ExecuteDeleteAsync(cancellationToken);
    }
}
