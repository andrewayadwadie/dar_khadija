using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Orders;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Customers.Admin;

/// <summary>Which customers the Owner and Managers are looking for (015, FR-002). Days are days in Cairo, both of them included.</summary>
/// <param name="Q">Names, phones and emails are typed here, so it is never logged, and is no part of an address or a cache key.</param>
/// <param name="AgeTo">Included: up to the day before the next birthday.</param>
/// <param name="HasOrders">Any order counts, also a cancelled one.</param>
internal sealed record CustomerFilter(
    string? Q, Gender? Gender, int? AgeFrom, int? AgeTo, bool? HasOrders, bool? IsBlocked, DateOnly? RegisteredFrom, DateOnly? RegisteredTo)
{
    /// <summary>An email is the longest thing to look for.</summary>
    public const int MaxTextLength = EmailAddress.MaxLength;
}

/// <summary>A customer with what her orders say about her.</summary>
internal sealed class CustomerWithOrders
{
    public required Customer Customer { get; init; }

    /// <summary>Every order she placed, whatever became of it.</summary>
    public required int Orders { get; init; }

    /// <summary>The delivered revenue of her orders.</summary>
    public required decimal TotalSpent { get; init; }

    public required DateTime? LastOrderAt { get; init; }
}

/// <summary>What the search and each part of the filter mean as queries. Nobody finds a customer who deleted her account.</summary>
internal static class CustomerSelection
{
    /// <summary>More words than any name has.</summary>
    private const int MaxWords = 6;

    public static IQueryable<Customer> WithAccount(this IQueryable<Customer> customers) =>
        customers.Where(customer => customer.DeletedAt == null);

    /// <summary>By her whole phone however it is typed, or by the words of her name in any order. Order staff find her like this too.</summary>
    public static IQueryable<Customer> Find(this IQueryable<Customer> customers, string typed)
    {
        if (PhoneNumber.CreateEgyptianMobile(typed) is { IsSuccess: true, Value: var phone })
        {
            return customers.Where(customer => customer.Phone == phone);
        }

        var words = ArabicTextNormalizer.Words(typed).Take(MaxWords).ToList();
        foreach (var word in words)
        {
            customers = customers.Where(customer => customer.SearchName!.Contains(word));
        }

        return words.Count == 0 ? customers.Where(_ => false) : customers;
    }

    public static IQueryable<Customer> Matching(
        this IQueryable<Customer> customers, CustomerFilter filter, IAppDbContext db, DateOnly today)
    {
        customers = customers.WithAccount();
        if (filter.Gender is { } gender)
        {
            customers = customers.Where(customer => customer.Gender == gender);
        }

        if (filter.AgeFrom is { } youngest)
        {
            var latest = CustomerDetails.LatestBirthday(youngest, today);
            customers = customers.Where(customer => customer.DateOfBirth <= latest);
        }

        if (filter.AgeTo is { } oldest)
        {
            var tooOld = CustomerDetails.LatestBirthday(oldest + 1, today);
            customers = customers.Where(customer => customer.DateOfBirth > tooOld);
        }

        if (filter.HasOrders is { } hasOrders)
        {
            customers = customers.Where(customer => db.Orders.Any(order => order.CustomerId == customer.Id) == hasOrders);
        }

        if (filter.IsBlocked is { } isBlocked)
        {
            customers = customers.Where(customer => customer.IsBlocked == isBlocked);
        }

        if (filter.RegisteredFrom is { } from)
        {
            var start = CairoTime.StartOf(from);
            customers = customers.Where(customer => customer.CreatedAt >= start);
        }

        if (filter.RegisteredTo is { } to)
        {
            var end = CairoTime.StartOf(to.AddDays(1));
            customers = customers.Where(customer => customer.CreatedAt < end);
        }

        if (string.IsNullOrWhiteSpace(filter.Q))
        {
            return customers;
        }

        // Only here: order staff do not find her by her email, or they would learn whether it is right (FR-002a).
        return EmailAddress.Create(filter.Q) is { IsSuccess: true, Value: var email }
            ? customers.Where(customer => customer.Email == email)
            : customers.Find(filter.Q);
    }

    public static IQueryable<CustomerWithOrders> WithOrders(this IQueryable<Customer> customers, IAppDbContext db) =>
        customers.Select(customer => new CustomerWithOrders
        {
            Customer = customer,
            Orders = db.Orders.Count(order => order.CustomerId == customer.Id),
            TotalSpent = db.Orders.Delivered().Where(order => order.CustomerId == customer.Id).Sum(order => order.Revenue),
            LastOrderAt = db.Orders.Where(order => order.CustomerId == customer.Id).Max(order => (DateTime?)order.PlacedAt),
        });
}
