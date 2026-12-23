using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Profile;

public sealed record GetProfile : IQuery<CustomerProfile>;

internal sealed class GetProfileHandler(IAppDbContext db, ICurrentCustomer caller) : IQueryHandler<GetProfile, CustomerProfile>
{
    public async Task<Result<CustomerProfile>> HandleAsync(GetProfile query, CancellationToken cancellationToken)
    {
        var customer = await db.Customers.AsNoTracking()
            .SingleOrDefaultAsync(row => row.Id == caller.Id && row.DeletedAt == null, cancellationToken);
        return customer is null ? CustomerErrors.SessionEnded : CustomerProfile.Of(customer);
    }
}
