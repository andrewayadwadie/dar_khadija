using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Catalog;

/// <summary>Which of these slugs are already used by something else of the same kind.</summary>
internal delegate Task<List<Slug>> TakenAmong(IReadOnlyList<Slug> candidates, CancellationToken cancellationToken);

/// <summary>Choosing a free slug, and remembering old ones so their addresses keep working (FR-011).</summary>
internal static class Slugs
{
    /// <summary>Enough for any real catalogue; past it she types one herself.</summary>
    private const int Tries = 50;

    /// <summary>
    /// The slug she typed, refused when it is taken; or one made from the name, with the first free number.
    /// </summary>
    public static async Task<Result<Slug>> ChooseAsync(
        string? typed, string? nameEn, string? nameAr, TakenAmong takenAmong, CancellationToken cancellationToken,
        Func<Slug, bool>? canAssign = null)
    {
        if (!string.IsNullOrWhiteSpace(typed))
        {
            var slug = Slug.Create(typed.Trim());
            if (slug.IsSuccess && canAssign?.Invoke(slug.Value) == false)
            {
                slug = new Error("SLUG_INVALID", "This product slug is reserved. Choose another slug.", ErrorType.Validation);
            }

            if (slug.IsFailure)
            {
                return slug.Error with { Fields = new Dictionary<string, string[]> { ["slug"] = [slug.Error.Message] } };
            }

            return (await takenAmong([slug.Value], cancellationToken)).Count > 0 ? CatalogErrors.SlugTaken : slug;
        }

        var fromName = SlugRules.FromName(nameEn, nameAr);
        if (fromName.IsFailure)
        {
            return fromName.Error;
        }

        var candidates = SlugRules.Candidates(fromName.Value, Tries);
        if (canAssign is not null)
        {
            candidates = candidates.Where(canAssign).ToList();
        }

        var taken = (await takenAmong(candidates, cancellationToken)).ToHashSet();
        return candidates.FirstOrDefault(candidate => !taken.Contains(candidate)) is { } free ? free : CatalogErrors.SlugTaken;
    }

    /// <summary>
    /// As <see cref="ChooseAsync"/>, where an old slug of another category or product also counts as taken, so
    /// an old address never starts leading somewhere new.
    /// </summary>
    public static Task<Result<Slug>> ChooseAsync(
        this IAppDbContext db, SlugOwner owner, int? entityId, string? typed, string? nameEn, string? nameAr,
        TakenAmong currentAmong, CancellationToken cancellationToken, Func<Slug, bool>? canAssign = null) =>
        ChooseAsync(typed, nameEn, nameAr, async (candidates, token) =>
        {
            var current = await currentAmong(candidates, token);
            var old = await db.SlugRedirects.AsNoTracking()
                .Where(redirect => redirect.Owner == owner && redirect.EntityId != entityId && candidates.Contains(redirect.OldSlug))
                .Select(redirect => redirect.OldSlug)
                .ToListAsync(token);
            return [.. current, .. old];
        }, cancellationToken, canAssign);

    /// <summary>
    /// Records that <paramref name="entityId"/> moved from <paramref name="old"/> to <paramref name="now"/>.
    /// Taking back one of its own old slugs drops that redirect, so none ever points to itself.
    /// </summary>
    public static async Task MovedAsync(
        this IAppDbContext db, SlugOwner owner, int entityId, Slug old, Slug now, CancellationToken cancellationToken)
    {
        if (old == now)
        {
            return;
        }

        var mine = await db.SlugRedirects
            .Where(redirect => redirect.Owner == owner && redirect.EntityId == entityId
                && (redirect.OldSlug == now || redirect.OldSlug == old))
            .ToListAsync(cancellationToken);
        db.SlugRedirects.RemoveRange(mine.Where(redirect => redirect.OldSlug == now));
        if (!mine.Exists(redirect => redirect.OldSlug == old))
        {
            db.SlugRedirects.Add(SlugRedirect.For(owner, entityId, old));
        }
    }
}
