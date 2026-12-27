using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Customers.Admin;

public enum CustomerSort
{
    Newest = 0,
    Name = 1,
    MostOrders = 2,
    MostSpent = 3,

    /// <summary>The latest first, and who never ordered last.</summary>
    LastOrder = 4,
}

/// <summary>The body of POST /customers/list. A read, but names, phones and emails must not end up in an address (015, FR-009).</summary>
/// <param name="Q">A whole phone, a whole email, or words of the name in any order. Never logged.</param>
/// <param name="AgeFrom">In years on this day in Cairo, included like <paramref name="AgeTo"/>.</param>
/// <param name="HasOrders">False finds those who never placed one.</param>
/// <param name="RegisteredFrom">A day in Cairo.</param>
/// <param name="RegisteredTo">A day in Cairo, included.</param>
public sealed record ListCustomers(
    string? Q = null, Gender? Gender = null, int? AgeFrom = null, int? AgeTo = null, bool? HasOrders = null, bool? IsBlocked = null,
    DateOnly? RegisteredFrom = null, DateOnly? RegisteredTo = null, CustomerSort Sort = CustomerSort.Newest, int Page = 1, int PageSize = 24)
    : IQuery<PagedList<AdminCustomerRow>>, ICustomerFilter;

/// <param name="Orders">Every order she placed, whatever became of it.</param>
/// <param name="TotalSpent">Delivered revenue: without delivery fees and what came back.</param>
public sealed record AdminCustomerRow(
    int Id, string Name, string Phone, int Orders, decimal TotalSpent, DateTime? LastOrderAt, DateTime RegisteredAt, bool IsBlocked);

/// <summary>What the list and its file are filtered by.</summary>
internal interface ICustomerFilter
{
    string? Q { get; }

    Gender? Gender { get; }

    int? AgeFrom { get; }

    int? AgeTo { get; }

    bool? HasOrders { get; }

    bool? IsBlocked { get; }

    DateOnly? RegisteredFrom { get; }

    DateOnly? RegisteredTo { get; }
}

internal static class CustomerFilterRules
{
    /// <summary>Far enough from the ends of the calendar to be moved to another time zone.</summary>
    private static readonly DateOnly FirstDay = new(2000, 1, 1);

    private static readonly DateOnly LastDay = new(9000, 1, 1);

    public static void AddFilterRules<T>(this AbstractValidator<T> validator)
        where T : ICustomerFilter
    {
        validator.RuleFor(filter => filter.Q).MaximumLength(CustomerFilter.MaxTextLength);
        validator.RuleFor(filter => filter.Gender).IsInEnum();
        validator.RuleFor(filter => filter.AgeFrom).InclusiveBetween(0, CustomerDetails.MaxAge);
        validator.RuleFor(filter => filter.AgeTo).InclusiveBetween(0, CustomerDetails.MaxAge);
        validator.RuleFor(filter => filter.RegisteredFrom).InclusiveBetween(FirstDay, LastDay);
        validator.RuleFor(filter => filter.RegisteredTo).InclusiveBetween(FirstDay, LastDay);
    }

    public static CustomerFilter Read(this ICustomerFilter asked) => new(
        asked.Q, asked.Gender, asked.AgeFrom, asked.AgeTo, asked.HasOrders, asked.IsBlocked, asked.RegisteredFrom, asked.RegisteredTo);
}

internal sealed class ListCustomersValidator : AbstractValidator<ListCustomers>
{
    public ListCustomersValidator()
    {
        this.AddFilterRules();
        RuleFor(query => query.Sort).IsInEnum();
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).ValidPageSize();
    }
}

internal sealed class ListCustomersHandler(IAppDbContext db, IClock clock) : IQueryHandler<ListCustomers, PagedList<AdminCustomerRow>>
{
    public async Task<Result<PagedList<AdminCustomerRow>>> HandleAsync(ListCustomers query, CancellationToken cancellationToken)
    {
        var found = db.Customers.AsNoTracking().Matching(query.Read(), db, CairoTime.DateAt(clock.UtcNow)).WithOrders(db);
        var page = await Sorted(found, query.Sort)
            .Select(row => new
            {
                row.Customer.Id,
                row.Customer.FullName,
                row.Customer.Phone,
                row.Orders,
                row.TotalSpent,
                row.LastOrderAt,
                row.Customer.CreatedAt,
                row.Customer.IsBlocked,
            })
            .ToPageAsync(query.Page, query.PageSize, cancellationToken);
        return new PagedList<AdminCustomerRow>(
            [
                .. page.Items.Select(row => new AdminCustomerRow(
                    row.Id, row.FullName!, row.Phone!.Value, row.Orders, row.TotalSpent, row.LastOrderAt, row.CreatedAt, row.IsBlocked)),
            ],
            page.Page, page.PageSize, page.Total);
    }

    /// <summary>Of two who are equal the newer one comes first, so that no page shows somebody twice.</summary>
    private static IQueryable<CustomerWithOrders> Sorted(IQueryable<CustomerWithOrders> customers, CustomerSort sort) => sort switch
    {
        CustomerSort.Name => customers.OrderBy(row => row.Customer.FullName).ThenByDescending(row => row.Customer.Id),
        CustomerSort.MostOrders => customers.OrderByDescending(row => row.Orders).ThenByDescending(row => row.Customer.Id),
        CustomerSort.MostSpent => customers.OrderByDescending(row => row.TotalSpent).ThenByDescending(row => row.Customer.Id),
        CustomerSort.LastOrder => customers.OrderByDescending(row => row.LastOrderAt).ThenByDescending(row => row.Customer.Id),
        _ => customers.OrderByDescending(row => row.Customer.CreatedAt).ThenByDescending(row => row.Customer.Id),
    };
}
