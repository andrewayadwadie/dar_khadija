using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Auth;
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
    /// allowed failure starts the lockout. The key then holds the end of the lockout instead of a count.
    /// Returns that end in Unix milliseconds when it was already locked, otherwise 0.
    /// </summary>
    private const string CountFailure =
        """
        local value = tonumber(redis.call('GET', KEYS[1]) or '0')
        if value > tonumber(ARGV[2]) then return value end
        if value >= tonumber(ARGV[1]) then redis.call('DEL', KEYS[1]) end
        local count = redis.call('INCR', KEYS[1])
        if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[4]) end
        if count == tonumber(ARGV[1]) then redis.call('SET', KEYS[1], ARGV[3], 'EX', ARGV[5]) end
        return 0
        """;

    public async Task<Error> RefuseAsync(int adminId, Error error, CancellationToken cancellationToken)
    {
        var lockedUntil = await WriteAsync<DateTime?>(async (db, locks, token) =>
        {
            var now = clock.UtcNow;
            if (await locks.LockAsync(adminId, token) is not { } admin)
            {
                return null;
            }

            var lockedUntil = admin.IsLocked(now) ? admin.LockoutEndsAt : null;
            db.AuditLogs.Add(Entry(AuditCategory.SignIn, AuditActions.SignInFailed, adminId));
            if (admin.RecordFailure(now))
            {
                db.AuditLogs.Add(Entry(AuditCategory.SignIn, AuditActions.LockedOut, adminId));
            }

            await db.SaveChangesAsync(token);
            return lockedUntil;
        }, cancellationToken);

        return lockedUntil is { } endsAt ? AdminErrors.Locked(endsAt) : error;
    }

    public async Task<Error> RefuseUnknownEmailAsync(string email, Error error, CancellationToken cancellationToken)
    {
        var lockedUntil = await WriteAsync<DateTime?>(async (db, _, token) =>
        {
            db.AuditLogs.Add(Entry(AuditCategory.SignIn, AuditActions.SignInFailed, adminId: null));
            await db.SaveChangesAsync(token);
            return await CountUnknownAsync(email);
        }, cancellationToken);

        return lockedUntil is { } endsAt ? AdminErrors.Locked(endsAt) : error;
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

    private async Task<T> WriteAsync<T>(
        Func<AppDbContext, IAdminLocks, CancellationToken, Task<T>> write, CancellationToken cancellationToken)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var locks = scope.ServiceProvider.GetRequiredService<IAdminLocks>();
        var result = await db.ExecuteInTransactionAsync<T>(
            async token => await write(db, locks, token), cancellationToken);
        return result.Value;
    }

    /// <summary>The end of the lockout when the email was already locked.</summary>
    private async Task<DateTime?> CountUnknownAsync(string email)
    {
        var key = $"dk:unknown-email:{Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(email)))}";
        try
        {
            var now = new DateTimeOffset(clock.UtcNow);
            var lockedUntil = (long)await redis.GetDatabase().ScriptEvaluateAsync(CountFailure, [key],
            [
                AdminUser.MaxFailedAttempts,
                now.ToUnixTimeMilliseconds(),
                (now + AdminUser.LockoutTime).ToUnixTimeMilliseconds(),
                (int)AdminUser.FailureWindow.TotalSeconds,
                (int)AdminUser.LockoutTime.TotalSeconds,
            ]);
            return lockedUntil == 0 ? null : DateTimeOffset.FromUnixTimeMilliseconds(lockedUntil).UtcDateTime;
        }
        catch (Exception exception) when (exception is RedisException or TimeoutException)
        {
            return null; // Signing in must keep working without Redis; the limit per address still holds.
        }
    }

    private AuditLog Entry(AuditCategory category, string action, int? adminId) => new(
        category, action, nameof(AdminUser), adminId?.ToString(CultureInfo.InvariantCulture), adminId, current.Ip,
        clock.UtcNow);
}
