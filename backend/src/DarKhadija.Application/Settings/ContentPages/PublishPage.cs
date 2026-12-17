using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using FluentValidation;

namespace DarKhadija.Application.Settings.ContentPages;

/// <summary>Shows the saved draft to shoppers. It needs a title and text in both languages.</summary>
public sealed record PublishPage(string Key, string Version) : ICommand<PageDetails>, IPublicChange
{
    /// <summary>The settings too, because they say which pages are published.</summary>
    IReadOnlyCollection<string> IPublicChange.ChangedTags => [CacheTags.Content(Key), CacheTags.Settings];
}

internal sealed class PublishPageValidator : AbstractValidator<PublishPage>
{
    public PublishPageValidator() => RuleFor(command => command.Version).RowVersion();
}

internal sealed class PublishPageHandler(IAppDbContext db, ICurrentAdmin current, IClock clock)
    : ICommandHandler<PublishPage, PageDetails>
{
    public async Task<Result<PageDetails>> HandleAsync(PublishPage command, CancellationToken cancellationToken)
    {
        if (await db.FindPageAsync(command.Key, cancellationToken) is not { } page)
        {
            return SettingsErrors.PageNotFound;
        }

        var published = page.Publish(Convert.FromHexString(command.Version), current.Id, clock.UtcNow);
        if (published.IsFailure)
        {
            return published.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return await db.DescribeAsync(page, cancellationToken);
    }
}
