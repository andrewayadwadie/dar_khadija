using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Settings.ContentPages;

/// <param name="PublishedAt">Null when shoppers cannot open it.</param>
/// <param name="HasUnpublishedChanges">The draft is not what shoppers see.</param>
public sealed record PageSummary(string Key, DateTime? PublishedAt, bool HasUnpublishedChanges);

/// <param name="SavedAt">The draft. Null until one is saved for the first time.</param>
/// <param name="Version">Sent back when saving or publishing, to notice that someone else did so in between.</param>
public sealed record PageDetails(
    string Key, PageDraft Draft, DateTime? SavedAt, string? SavedBy, DateTime? PublishedAt, string? PublishedBy,
    bool HasUnpublishedChanges, string Version);

/// <param name="BodyJsonAr">The same text as the editor keeps it, so that nothing is lost between two edits.</param>
public sealed record PageDraft(
    string? TitleAr, string? TitleEn, string? BodyHtmlAr, string? BodyHtmlEn, string? BodyJsonAr, string? BodyJsonEn,
    string? HeroImageUrl, string? SeoTitleAr, string? SeoTitleEn, string? SeoDescriptionAr, string? SeoDescriptionEn)
{
    internal static PageDraft Of(PageContent content) => new(
        content.TitleAr, content.TitleEn, content.BodyHtmlAr, content.BodyHtmlEn, content.BodyJsonAr, content.BodyJsonEn,
        content.HeroImageUrl?.Value, content.SeoTitleAr, content.SeoTitleEn,
        content.SeoDescriptionAr, content.SeoDescriptionEn);
}

/// <summary>The five pages, published or not.</summary>
public sealed record ListPages : IQuery<IReadOnlyList<PageSummary>>;

public sealed record GetPage(string Key) : IQuery<PageDetails>;

internal sealed class ListPagesHandler(IAppDbContext db) : IQueryHandler<ListPages, IReadOnlyList<PageSummary>>
{
    public async Task<Result<IReadOnlyList<PageSummary>>> HandleAsync(ListPages query, CancellationToken cancellationToken)
    {
        var pages = await db.ContentPages.AsNoTracking().OrderBy(page => page.Id).ToListAsync(cancellationToken);
        return Result.Success<IReadOnlyList<PageSummary>>(
            [.. pages.Select(page => new PageSummary(page.Key, page.PublishedAt, page.HasUnpublishedChanges))]);
    }
}

internal sealed class GetPageHandler(IAppDbContext db) : IQueryHandler<GetPage, PageDetails>
{
    public async Task<Result<PageDetails>> HandleAsync(GetPage query, CancellationToken cancellationToken) =>
        await db.FindPageAsync(query.Key, cancellationToken) is { } page
            ? await db.DescribeAsync(page, cancellationToken)
            : SettingsErrors.PageNotFound;
}

internal static class PageQueries
{
    /// <summary>Null for an unknown key. SQL Server would also find ABOUT, so the key is compared here.</summary>
    public static async Task<ContentPage?> FindPageAsync(
        this IAppDbContext db, string key, CancellationToken cancellationToken) =>
        PageKeys.All.Contains(key)
            ? await db.ContentPages.SingleAsync(page => page.Key == key, cancellationToken)
            : null;

    public static async Task<PageDetails> DescribeAsync(
        this IAppDbContext db, ContentPage page, CancellationToken cancellationToken)
    {
        int?[] ids = [page.DraftSavedById, page.PublishedById];
        var names = await db.ListNamesAsync(ids, cancellationToken);
        return new PageDetails(
            page.Key, PageDraft.Of(page.Draft),
            page.DraftSavedAt, names.NameOf(page.DraftSavedById), page.PublishedAt, names.NameOf(page.PublishedById),
            page.HasUnpublishedChanges, Convert.ToHexString(page.RowVersion));
    }
}
