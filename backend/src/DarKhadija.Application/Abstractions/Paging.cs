using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Abstractions;

internal static class Paging
{
    private const int MaxPageSize = 100;

    /// <summary>High enough for any real list, low enough that the row number never overflows.</summary>
    private const int MaxPage = 1_000_000;

    public static void ValidPage<T>(this IRuleBuilder<T, int> rule) => rule.InclusiveBetween(1, MaxPage);

    public static void ValidPageSize<T>(this IRuleBuilder<T, int> rule) => rule.InclusiveBetween(1, MaxPageSize);

    /// <param name="rows">Must have a complete order, or rows can repeat between pages.</param>
    public static async Task<PagedList<T>> ToPageAsync<T>(
        this IQueryable<T> rows, int page, int pageSize, CancellationToken cancellationToken)
    {
        var total = await rows.CountAsync(cancellationToken);
        var items = await rows.Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(cancellationToken);
        return new PagedList<T>(items, page, pageSize, total);
    }
}
