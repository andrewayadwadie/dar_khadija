using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Admin;

/// <summary>
/// The body of POST /customers/search: a read, but names and phones must not end up in an address (012, US6). For order
/// staff it is the only way to find a customer (015, FR-002a).
/// </summary>
/// <param name="Q">Words of her name in any order, or her whole phone. Never logged.</param>
public sealed record FindCustomers(string? Q) : IQuery<IReadOnlyList<FoundCustomer>>
{
    public const int MaxRows = 10;
}

/// <param name="Phone">Tells two customers with one name apart.</param>
public sealed record FoundCustomer(int Id, string Name, string Phone, bool IsBlocked);

internal sealed class FindCustomersValidator : AbstractValidator<FindCustomers>
{
    public FindCustomersValidator() => RuleFor(query => query.Q).NotEmpty().MaximumLength(CustomerDetails.MaxNameLength);
}

internal sealed class FindCustomersHandler(IAppDbContext db) : IQueryHandler<FindCustomers, IReadOnlyList<FoundCustomer>>
{
    public async Task<Result<IReadOnlyList<FoundCustomer>>> HandleAsync(FindCustomers query, CancellationToken cancellationToken)
    {
        var found = await db.Customers.AsNoTracking().WithAccount().Find(query.Q!)
            .OrderBy(customer => customer.FullName).ThenBy(customer => customer.Id).Take(FindCustomers.MaxRows)
            .Select(customer => new { customer.Id, customer.FullName, customer.Phone, customer.IsBlocked })
            .ToListAsync(cancellationToken);
        return found.ConvertAll(customer => new FoundCustomer(customer.Id, customer.FullName!, customer.Phone!.Value, customer.IsBlocked));
    }
}
