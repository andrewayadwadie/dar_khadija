using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Admins;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Infrastructure.Auth;

internal sealed class AdminLocks(AppDbContext db) : IAdminLocks
{
    public Task<AdminUser?> LockAsync(int adminId, CancellationToken cancellationToken) => db.AdminUsers
        .FromSql($"SELECT * FROM AdminUsers WITH (UPDLOCK, ROWLOCK) WHERE Id = {adminId}")
        .SingleOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<AdminUser>> LockActiveOwnersAsync(CancellationToken cancellationToken) => await db.AdminUsers
        .FromSql($"SELECT * FROM AdminUsers WITH (UPDLOCK, ROWLOCK) WHERE Role = {(byte)AdminRole.Owner} AND IsActive = 1")
        .ToListAsync(cancellationToken);
}
