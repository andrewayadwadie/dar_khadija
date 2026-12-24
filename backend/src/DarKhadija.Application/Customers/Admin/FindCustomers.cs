using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Admin;

/// <summary>The body of POST /customers/search: a read, but names and phones must not end up in an address (012, US6).</summary>
/// <param name="Q">Words of her name in any order, or her whole phone. Never logged.</param>
public sealed record FindCustomers(string? Q) : IQuery<IReadOnlyList<FoundCustomer>>
{
    public const int MaxRows = 10;
}

/// <param name="Phone">Tells two customers with one name apart.</param>
public sealed record FoundCustomer(int Id, string Name, string Phone);

internal sealed class FindCustomersValidator : AbstractValidator<FindCustomers>
{
    public FindCustomersValidator() => RuleFor(query => query.Q).NotEmpty().MaximumLength(CustomerDetails.MaxNameLength);
}

internal sealed class FindCustomersHandler(IAppDbContext db) : IQueryHandler<FindCustomers, IReadOnlyList<FoundCustomer>>
{
    /// <summary>More words than any name has.</summary>
    private const int MaxWords = 6;

    public async Task<Result<IReadOnlyList<FoundCustomer>>> HandleAsync(FindCustomers query, CancellationToken cancellationToken)
    {
        var customers = db.Customers.AsNoTracking().Where(customer => customer.DeletedAt == null);
        if (PhoneNumber.CreateEgyptianMobile(query.Q) is { IsSuccess: true, Value: var phone })
        {
            customers = customers.Where(customer => customer.Phone == phone);
        }
        else
        {
            var words = ArabicTextNormalizer.Words(query.Q).Take(MaxWords).ToList();
            if (words.Count == 0)
            {
                return Array.Empty<FoundCustomer>();
            }

            foreach (var word in words)
            {
                customers = customers.Where(customer => customer.SearchName!.Contains(word));
            }
        }

        var found = await customers.OrderBy(customer => customer.FullName).ThenBy(customer => customer.Id).Take(FindCustomers.MaxRows)
            .Select(customer => new { customer.Id, customer.FullName, customer.Phone }).ToListAsync(cancellationToken);
        return found.ConvertAll(customer => new FoundCustomer(customer.Id, customer.FullName!, customer.Phone!.Value));
    }
}
