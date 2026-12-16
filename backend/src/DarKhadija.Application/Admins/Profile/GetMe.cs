using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Admins.Profile;

public sealed record GetMe : IQuery<AdminProfile>;

internal sealed class GetMeHandler(IAppDbContext db, ICurrentAdmin current) : IQueryHandler<GetMe, AdminProfile>
{
    public async Task<Result<AdminProfile>> HandleAsync(GetMe query, CancellationToken cancellationToken)
    {
        var admin = await db.ReadCurrentAsync(current, cancellationToken);
        return admin.IsSuccess ? AdminProfile.Of(admin.Value) : admin.Error;
    }
}
