using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Common;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Admins.Users;

public sealed record GetAdmin(int Id) : IQuery<AdminDetails>;

internal sealed class GetAdminHandler(IAppDbContext db) : IQueryHandler<GetAdmin, AdminDetails>
{
    public async Task<Result<AdminDetails>> HandleAsync(GetAdmin query, CancellationToken cancellationToken) =>
        await db.AdminUsers.Where(admin => admin.Id == query.Id)
            .Select(AdminDetails.FromAdmin).SingleOrDefaultAsync(cancellationToken) is { } found
            ? found
            : AdminErrors.NotFound;
}
