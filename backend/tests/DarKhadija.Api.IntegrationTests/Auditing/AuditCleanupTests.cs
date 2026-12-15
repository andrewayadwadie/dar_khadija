using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Infrastructure.Auth;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests.Auditing;

/// <summary>FR-013.</summary>
public sealed class AuditCleanupTests(Backing backing)
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Only_old_sign_in_entries_and_finished_sessions_go()
    {
        await using var api = await AdminApi.StartAsync(backing);
        var now = api.Clock.UtcNow;
        var adminId = await api.AddOwnerAsync();
        await api.SaveAsync(async db =>
        {
            var old = now.AddMonths(-12).AddSeconds(-1);

            // More than one batch.
            db.AuditLogs.AddRange(Enumerable.Range(0, 1200).Select(_ => Entry(AuditCategory.SignIn, "old", old)));
            db.AuditLogs.AddRange(
                Entry(AuditCategory.SignIn, "recent", now.AddMonths(-12)),
                Entry(AuditCategory.Security, "old", old),
                Entry(AuditCategory.Change, "old", now.AddYears(-9)));
            db.RefreshTokens.AddRange(
                RefreshToken.StartSession(adminId, new string('A', 64), now.AddDays(-31), null, null),
                RefreshToken.StartSession(adminId, new string('B', 64), now.AddDays(-29), null, null));
            return await db.SaveChangesAsync(Token);
        });

        await api.Services.GetServices<IHostedService>().OfType<AuditCleanupService>().Single().CleanAsync(Token);

        var left = (await api.AuditAsync()).Where(entry => entry.EntityType == "Test").Select(entry => (entry.Category, entry.Action));
        Assert.Equal(
            [(AuditCategory.SignIn, "recent"), (AuditCategory.Security, "old"), (AuditCategory.Change, "old")], left);
        Assert.Equal(new string('B', 64), (await api.WithDbAsync(db => db.RefreshTokens.SingleAsync(Token))).TokenHash);
    }

    private static AuditLog Entry(AuditCategory category, string action, DateTime at) =>
        new(category, action, "Test", null, null, null, at);
}
