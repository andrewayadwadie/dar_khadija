using System.Globalization;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Orders.Admin;

/// <summary>Which orders the staff are looking for (011, FR-009). Days are days in Cairo, both of them included.</summary>
/// <param name="Late">Only the ones that wait too long to be confirmed.</param>
/// <param name="Q">Names and phones are typed here, so it is never logged, and is no part of an address or a cache key.</param>
internal sealed record OrderFilter(OrderStatus? Status, bool? Late, DateOnly? From, DateOnly? To, int? GovernorateId, string? Q)
{
    public const int MaxTextLength = 100;

    /// <summary>Far enough from the ends of the calendar to be moved to another time zone.</summary>
    public static readonly DateOnly FirstDay = new(2000, 1, 1);

    public static readonly DateOnly LastDay = new(9000, 1, 1);
}

/// <summary>What each part of the filter means as a query.</summary>
internal static class OrderSelection
{
    /// <summary>More words than any name has.</summary>
    private const int MaxWords = 6;

    private const int DigitsOfDay = 6;

    public static IQueryable<Order> Matching(this IQueryable<Order> orders, OrderFilter filter, IAppDbContext db, DateTime now)
    {
        if (filter.Status is { } status)
        {
            orders = orders.Where(order => order.Status == status);
        }

        if (filter.Late is true)
        {
            orders = orders.Late(now);
        }

        if (filter.From is { } from)
        {
            var start = CairoTime.StartOf(from);
            orders = orders.Where(order => order.PlacedAt >= start);
        }

        if (filter.To is { } to)
        {
            var end = CairoTime.StartOf(to.AddDays(1));
            orders = orders.Where(order => order.PlacedAt < end);
        }

        if (filter.GovernorateId is { } governorateId)
        {
            orders = orders.Where(order => order.GovernorateId == governorateId);
        }

        return string.IsNullOrWhiteSpace(filter.Q) ? orders : Find(orders, filter.Q, db);
    }

    public static IQueryable<Order> Late(this IQueryable<Order> orders, DateTime now)
    {
        var before = OrderPolicy.LateBefore(now);
        return orders.Where(order => order.Status == OrderStatus.Pending && order.PlacedAt < before);
    }

    /// <summary>
    /// By a whole phone, of whoever gets the parcel or whoever ordered it; by the number or its beginning; or by the
    /// names, every word of them in any order.
    /// </summary>
    private static IQueryable<Order> Find(IQueryable<Order> orders, string typed, IAppDbContext db)
    {
        if (PhoneNumber.CreateEgyptianMobile(typed) is { IsSuccess: true, Value: var phone })
        {
            return orders.Where(order => order.RecipientPhone == phone
                || db.Customers.Any(customer => customer.Id == order.CustomerId && customer.Phone == phone));
        }

        if (NumberIn(typed) is { } number)
        {
            return orders.Where(order => order.Number.StartsWith(number));
        }

        var words = ArabicTextNormalizer.Words(typed).Take(MaxWords).ToList();
        foreach (var word in words)
        {
            orders = orders.Where(order => order.SearchName != null && order.SearchName.Contains(word));
        }

        return words.Count == 0 ? orders.Where(_ => false) : orders;
    }

    /// <summary>
    /// The beginning of an order number as it is stored, however it was typed: with or without DK and its hyphens, and
    /// in Arabic digits. Null when it is something else.
    /// </summary>
    private static string? NumberIn(string typed)
    {
        var text = string.Concat(ArabicTextNormalizer.Normalize(typed).Where(character => character is not (' ' or '-')));
        var digits = text.StartsWith("dk", StringComparison.Ordinal) ? text[2..] : text;
        if (digits.Length == 0 || !digits.All(char.IsAsciiDigit))
        {
            return null;
        }

        return digits.Length <= DigitsOfDay
            ? string.Create(CultureInfo.InvariantCulture, $"DK-{digits}")
            : string.Create(CultureInfo.InvariantCulture, $"DK-{digits[..DigitsOfDay]}-{digits[DigitsOfDay..]}");
    }
}
