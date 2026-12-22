using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Search;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Search;

/// <summary>A search the overlay offers before a shopper types, in both languages.</summary>
public sealed record PopularSearchText(string TextAr, string TextEn);

/// <summary>In the order shoppers see them.</summary>
public sealed record ListPopularSearches : IQuery<IReadOnlyList<PopularSearchText>>;

/// <summary>Replaces the whole list, in this order (008 FR-012). An empty one hides the section in the shop.</summary>
public sealed record SavePopularSearches(IReadOnlyList<PopularSearchText> Items)
    : ICommand<IReadOnlyList<PopularSearchText>>, IPublicCatalogChange;

internal sealed class ListPopularSearchesHandler(IAppDbContext db)
    : IQueryHandler<ListPopularSearches, IReadOnlyList<PopularSearchText>>
{
    public async Task<Result<IReadOnlyList<PopularSearchText>>> HandleAsync(
        ListPopularSearches query, CancellationToken cancellationToken) =>
        await db.PopularSearches.AsNoTracking().OrderBy(popular => popular.DisplayOrder).ThenBy(popular => popular.Id)
            .Select(popular => new PopularSearchText(popular.Text.Ar, popular.Text.En)).ToListAsync(cancellationToken);
}

internal sealed class SavePopularSearchesHandler(IAppDbContext db)
    : ICommandHandler<SavePopularSearches, IReadOnlyList<PopularSearchText>>
{
    public async Task<Result<IReadOnlyList<PopularSearchText>>> HandleAsync(
        SavePopularSearches command, CancellationToken cancellationToken)
    {
        var items = command.Items ?? [];
        if (items.Count > PopularSearch.MaxCount || Repeats(items, item => item?.TextAr) || Repeats(items, item => item?.TextEn))
        {
            return SearchErrors.PopularSearchInvalid;
        }

        var wanted = new List<PopularSearch>();
        foreach (var item in items)
        {
            var popular = PopularSearch.Create(item?.TextAr, item?.TextEn, wanted.Count + 1);
            if (popular.IsFailure)
            {
                return SearchErrors.PopularSearchInvalid;
            }

            wanted.Add(popular.Value);
        }

        // A text that stays keeps its row, so the audit log names only what changed.
        var saved = await db.PopularSearches.ToListAsync(cancellationToken);
        foreach (var popular in wanted)
        {
            if (saved.Find(row => row.Text == popular.Text) is { } kept)
            {
                kept.MoveTo(popular.DisplayOrder);
                saved.Remove(kept);
            }
            else
            {
                db.PopularSearches.Add(popular);
            }
        }

        db.PopularSearches.RemoveRange(saved);
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success<IReadOnlyList<PopularSearchText>>(
            [.. wanted.Select(popular => new PopularSearchText(popular.Text.Ar, popular.Text.En))]);
    }

    /// <summary>Two texts that find the same are one, however they are written.</summary>
    private static bool Repeats(IReadOnlyList<PopularSearchText> items, Func<PopularSearchText?, string?> text) =>
        items.Select(item => SearchWords.Joined(text(item))).Distinct(StringComparer.Ordinal).Count() != items.Count;
}
