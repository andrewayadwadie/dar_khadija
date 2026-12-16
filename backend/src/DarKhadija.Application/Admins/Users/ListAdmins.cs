using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Admins.Users;

public sealed record ListAdmins(int Page, int PageSize) : IQuery<PagedList<AdminDetails>>;

internal sealed class ListAdminsValidator : AbstractValidator<ListAdmins>
{
    public ListAdminsValidator()
    {
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).ValidPageSize();
    }
}

internal sealed class ListAdminsHandler(IAppDbContext db) : IQueryHandler<ListAdmins, PagedList<AdminDetails>>
{
    public async Task<Result<PagedList<AdminDetails>>> HandleAsync(ListAdmins query, CancellationToken cancellationToken) =>
        await db.AdminUsers
            .OrderByDescending(admin => admin.IsActive).ThenBy(admin => admin.FullName).ThenBy(admin => admin.Id)
            .Select(AdminDetails.FromAdmin)
            .ToPageAsync(query.Page, query.PageSize, cancellationToken);
}
