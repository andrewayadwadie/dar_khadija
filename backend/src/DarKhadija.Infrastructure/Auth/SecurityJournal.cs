using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using StackExchange.Redis;

namespace DarKhadija.Infrastructure.Auth;

internal sealed class SecurityJournal(
    IServiceScopeFactory scopes, ICurrentAdmin current, IClock clock, IConnectionMultiplexer redis) : ISecurityJournal
{
    /// <summary>
    /// Counts like <see cref="AdminUser.RecordFailure"/>: the window starts at the first failure, and the last
    /// allowed failure starts the lockout. Returns 1 when it was already locked.
    /// </summary>
    private const string CountFailure =
        """
        local count = tonumber(redis.call('GET', KEYS[1]) or '0')
        if count >= tonumber(ARGV[1]) then return 1 end
        count = redis.call('INCR', KEYS[1])
        if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[2]) end
        if count == tonumber(ARGV[1]) then redis.call('EXPIRE', KEYS[1], ARGV[3]) end
        return 0
        """;

    public async Task<Error> RefuseAsync(int adminId, Error error, CancellationToken cancellationToken)
    {
        var wasLocked = await WriteAsync(async (db, locks, token) =>
        {
            var now = clock.UtcNow;
            if (await locks.LockAsync(adminId, token) is not { } admin)
            {
                return false;
            }

            var wasLocked = admin.IsLocked(now);
            db.AuditLogs.Add(Entry(AuditCategory.SignIn, AuditActions.SignInFailed, adminId));
            if (admin.RecordFailure(now))
            {
                db.AuditLogs.Add(Entry(AuditCategory.SignIn, AuditActions.LockedOut, adminId));
            }

            await db.SaveChangesAsync(token);
            return wasLocked;
        }, cancellationToken);

        return wasLocked ? AdminErrors.Locked : error;
    }

    public async Task<Error> RefuseUnknownEmailAsync(string email, Error error, CancellationToken cancellationToken)
    {
        var wasLocked = await WriteAsync(async (db, _, token) =>
        {
            db.AuditLogs.Add(Entry(AuditCategory.SignIn, AuditActions.SignInFailed, adminId: null));
            await db.SaveChangesAsync(token);
            return await CountUnknownAsync(email);
        }, cancellationToken);

        return wasLocked ? AdminErrors.Locked : error;
    }

    public Task EndReusedSessionAsync(int adminId, Guid sessionId, CancellationToken cancellationToken) =>
        WriteAsync(async (db, locks, token) =>
        {
            await locks.LockAsync(adminId, token);
            DateTime? now = clock.UtcNow;
            RevokeReason? reason = RevokeReason.Reused;
            var ended = await db.RefreshTokens.Where(row => row.FamilyId == sessionId && row.RevokedAt == null)
                .ExecuteUpdateAsync(
                    set => set.SetProperty(row => row.RevokedAt, now).SetProperty(row => row.RevokeReason, reason), token);
            if (ended > 0)
            {
                db.AuditLogs.Add(Entry(AuditCategory.Security, AuditActions.SessionReused, adminId));
                await db.SaveChangesAsync(token);
            }

            return true;
        }, cancellationToken);

    private async Task<bool> WriteAsync(
        Func<AppDbContext, IAdminLocks, CancellationToken, Task<bool>> write, CancellationToken cancellationToken)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var locks = scope.ServiceProvider.GetRequiredService<IAdminLocks>();
        var result = await db.ExecuteInTransactionAsync<bool>(
            async token => await write(db, locks, token), cancellationToken);
        return result.Value;
    }

    private async Task<bool> CountUnknownAsync(string email)
    {
        var key = $"dk:unknown-email:{Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(email)))}";
        try
        {
            return (bool)await redis.GetDatabase().ScriptEvaluateAsync(CountFailure, [key],
            [
                AdminUser.MaxFailedAttempts,
                (int)AdminUser.FailureWindow.TotalSeconds,
                (int)AdminUser.LockoutTime.TotalSeconds,
            ]);
        }
        catch (Exception exception) when (exception is RedisException or TimeoutException)
        {
            return false; // Signing in must keep working without Redis; the limit per address still holds.
        }
    }

    private AuditLog Entry(AuditCategory category, string action, int? adminId) => new(
        category, action, nameof(AdminUser), adminId?.ToString(CultureInfo.InvariantCulture), adminId, current.Ip,
        clock.UtcNow);
}
