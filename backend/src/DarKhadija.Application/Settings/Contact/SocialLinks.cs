using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Settings.Contact;

public sealed record SocialLinkView(int Id, SocialPlatform Platform, string Url, bool IsActive, int DisplayOrder)
{
    internal static SocialLinkView Of(SocialLink link) =>
        new(link.Id, link.Platform, link.Url.Value, link.IsActive, link.DisplayOrder);
}

/// <param name="Id">Null for a new link.</param>
public sealed record SocialLinkInput(int? Id, SocialPlatform Platform, string Url, bool IsActive);

public sealed record ListSocialLinks : IQuery<IReadOnlyList<SocialLinkView>>;

internal sealed class SocialLinkInputValidator : AbstractValidator<SocialLinkInput>
{
    public SocialLinkInputValidator()
    {
        RuleFor(link => link.Platform).IsInEnum(); // JSON also accepts any number for an enum.
        RuleFor(link => link.Url).Must(url => WebAddress.Create(url).IsSuccess)
            .WithMessage("The address must be a full https address.");
    }
}

internal static class SocialLinkQueries
{
    public static IOrderedQueryable<SocialLink> InOrder(this IQueryable<SocialLink> links) =>
        links.OrderBy(link => link.DisplayOrder).ThenBy(link => link.Id);

    public static async Task<IReadOnlyList<SocialLinkView>> ListSocialLinksAsync(
        this IAppDbContext db, CancellationToken cancellationToken) =>
        [.. (await db.SocialLinks.AsNoTracking().InOrder().ToListAsync(cancellationToken)).Select(SocialLinkView.Of)];
}

internal sealed class ListSocialLinksHandler(IAppDbContext db)
    : IQueryHandler<ListSocialLinks, IReadOnlyList<SocialLinkView>>
{
    public async Task<Result<IReadOnlyList<SocialLinkView>>> HandleAsync(
        ListSocialLinks query, CancellationToken cancellationToken) =>
        Result.Success(await db.ListSocialLinksAsync(cancellationToken));
}

internal static class SocialLinkChanges
{
    /// <inheritdoc cref="PhoneChanges.ReplacePhonesAsync"/>
    public static async Task<Result> ReplaceSocialLinksAsync(
        this IAppDbContext db, IReadOnlyList<SocialLinkInput> wanted, CancellationToken cancellationToken)
    {
        var all = await db.SocialLinks.ToListAsync(cancellationToken);
        if (wanted.Any(input => input.Id is { } id && !all.Exists(link => link.Id == id)))
        {
            return SettingsErrors.SocialLinkNotFound;
        }

        var removed = all.FindAll(link => !wanted.Any(input => input.Id == link.Id));
        db.SocialLinks.RemoveRange(removed);
        all.RemoveAll(removed.Contains);

        for (var index = 0; index < wanted.Count; index++)
        {
            var input = wanted[index];
            var url = WebAddress.Create(input.Url).Value;
            var link = all.Find(link => link.Id == input.Id);
            if (link is not null)
            {
                link.Change(input.Platform, url, input.IsActive);
            }
            else
            {
                var added = SocialLink.Add(all, input.Platform, url, input.IsActive);
                if (added.IsFailure)
                {
                    return added.Error;
                }

                link = added.Value;
                all.Add(link);
                db.SocialLinks.Add(link);
            }

            link.MoveTo(index + 1);
        }

        return Result.Success();
    }
}
