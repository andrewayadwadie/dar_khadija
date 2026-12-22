using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Search;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Search;

/// <param name="Query">As it was typed last.</param>
/// <param name="AverageResults">With one decimal.</param>
public sealed record SearchedText(string Query, int Count, decimal AverageResults);

public sealed record TextWithoutResults(string Query, int Count);

/// <param name="Total">Every search in the range, not only the listed ones.</param>
/// <param name="Top">The texts searched most, whatever they found.</param>
/// <param name="ZeroResults">The texts that matched no product, those searched most first.</param>
public sealed record SearchInsights(
    int Total, IReadOnlyList<SearchedText> Top, IReadOnlyList<TextWithoutResults> ZeroResults);

/// <summary>What shoppers searched for (008 US4). Every way to write one text counts together.</summary>
/// <param name="From">First day, in Cairo.</param>
/// <param name="To">Last day, in Cairo, included.</param>
public sealed record GetSearchInsights(DateOnly? From, DateOnly? To) : IQuery<SearchInsights>
{
    public const int MaxRows = 20;
}

internal sealed class GetSearchInsightsValidator : AbstractValidator<GetSearchInsights>
{
    private static readonly DateOnly FirstDay = new(2000, 1, 1);

    /// <summary>Keeps the day calculation inside the dates .NET knows.</summary>
    private static readonly DateOnly LastDay = new(9000, 1, 1);

    public GetSearchInsightsValidator()
    {
        RuleFor(query => query.From).InclusiveBetween(FirstDay, LastDay);
        RuleFor(query => query.To).InclusiveBetween(FirstDay, LastDay);
        RuleFor(query => query.To).Must((query, to) => !(to < query.From)).WithMessage("The last day is before the first.");
    }
}

internal sealed class GetSearchInsightsHandler(IAppDbContext db) : IQueryHandler<GetSearchInsights, SearchInsights>
{
    public async Task<Result<SearchInsights>> HandleAsync(GetSearchInsights query, CancellationToken cancellationToken)
    {
        var logs = db.SearchLogs.AsNoTracking();
        if (query.From is { } from)
        {
            var start = CairoTime.StartOf(from);
            logs = logs.Where(log => log.CreatedAt >= start);
        }

        if (query.To is { } to)
        {
            var end = CairoTime.StartOf(to.AddDays(1));
            logs = logs.Where(log => log.CreatedAt < end);
        }

        var total = await logs.CountAsync(cancellationToken);
        var top = await MostAsync(logs, cancellationToken);
        var zero = await MostAsync(logs.Where(log => log.ResultCount == 0), cancellationToken);
        var ids = top.Concat(zero).Select(text => text.LastId).Distinct().ToList();
        var written = await db.SearchLogs.AsNoTracking().Where(log => ids.Contains(log.Id))
            .ToDictionaryAsync(log => log.Id, log => log.Query, cancellationToken);
        return new SearchInsights(
            total,
            [.. top.Select(text => new SearchedText(
                written[text.LastId], text.Count, decimal.Round((decimal)text.Average, 1, MidpointRounding.AwayFromZero)))],
            [.. zero.Select(text => new TextWithoutResults(written[text.LastId], text.Count))]);
    }

    private static Task<List<Counted>> MostAsync(IQueryable<SearchLog> logs, CancellationToken cancellationToken) =>
        logs.GroupBy(log => log.NormalizedQuery)
            .Select(text => new { text.Key, Count = text.Count(), Average = text.Average(log => (double)log.ResultCount), LastId = text.Max(log => log.Id) })
            .OrderByDescending(text => text.Count).ThenBy(text => text.Key).Take(GetSearchInsights.MaxRows)
            .Select(text => new Counted(text.Count, text.Average, text.LastId)).ToListAsync(cancellationToken);

    private sealed record Counted(int Count, double Average, long LastId);
}
