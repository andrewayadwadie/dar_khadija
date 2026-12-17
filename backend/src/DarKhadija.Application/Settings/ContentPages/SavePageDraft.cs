using System.Text.Json;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;

namespace DarKhadija.Application.Settings.ContentPages;

/// <summary>Replaces the whole draft, which may be incomplete. Shoppers see no difference.</summary>
public sealed record SavePageDraft(
    string Key,
    string? TitleAr, string? TitleEn, string? BodyHtmlAr, string? BodyHtmlEn, string? BodyJsonAr, string? BodyJsonEn,
    string? HeroImageUrl, string? SeoTitleAr, string? SeoTitleEn, string? SeoDescriptionAr, string? SeoDescriptionEn,
    string Version) : ICommand<PageDetails>;

internal sealed class SavePageDraftValidator : AbstractValidator<SavePageDraft>
{
    /// <summary>Before cleaning. Only stops what no page could be; the real limit is checked afterwards.</summary>
    private const int MaxUncleanedLength = 10 * PageContent.MaxBodyLength;

    public SavePageDraftValidator(IFileStorage storage)
    {
        RuleFor(command => command.TitleAr).MaximumLength(PageContent.MaxTitleLength);
        RuleFor(command => command.TitleEn).MaximumLength(PageContent.MaxTitleLength);
        RuleFor(command => command.BodyHtmlAr).MaximumLength(MaxUncleanedLength);
        RuleFor(command => command.BodyHtmlEn).MaximumLength(MaxUncleanedLength);
        RuleFor(command => command.BodyJsonAr).MaximumLength(MaxUncleanedLength).Must(BeADocument);
        RuleFor(command => command.BodyJsonEn).MaximumLength(MaxUncleanedLength).Must(BeADocument);
        RuleFor(command => command.HeroImageUrl).OptionalPicture(storage);
        RuleFor(command => command.SeoTitleAr).MaximumLength(PageContent.MaxSeoTitleLength);
        RuleFor(command => command.SeoTitleEn).MaximumLength(PageContent.MaxSeoTitleLength);
        RuleFor(command => command.SeoDescriptionAr).MaximumLength(PageContent.MaxSeoDescriptionLength);
        RuleFor(command => command.SeoDescriptionEn).MaximumLength(PageContent.MaxSeoDescriptionLength);
        RuleFor(command => command.Version).RowVersion();
    }

    private static bool BeADocument(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return true;
        }

        try
        {
            using var document = JsonDocument.Parse(json);
            return document.RootElement.ValueKind == JsonValueKind.Object;
        }
        catch (JsonException)
        {
            return false;
        }
    }
}

internal sealed class SavePageDraftHandler(
    IAppDbContext db, IHtmlSanitizer sanitizer, ICurrentAdmin current, IClock clock)
    : ICommandHandler<SavePageDraft, PageDetails>
{
    public async Task<Result<PageDetails>> HandleAsync(SavePageDraft command, CancellationToken cancellationToken)
    {
        if (await db.FindPageAsync(command.Key, cancellationToken) is not { } page)
        {
            return SettingsErrors.PageNotFound;
        }

        var saved = page.SaveDraft(Convert.FromHexString(command.Version), new PageContent
        {
            TitleAr = SettingsRules.TrimmedOrNull(command.TitleAr),
            TitleEn = SettingsRules.TrimmedOrNull(command.TitleEn),
            BodyHtmlAr = SettingsRules.TrimmedOrNull(sanitizer.Clean(command.BodyHtmlAr)),
            BodyHtmlEn = SettingsRules.TrimmedOrNull(sanitizer.Clean(command.BodyHtmlEn)),
            BodyJsonAr = SettingsRules.TrimmedOrNull(command.BodyJsonAr),
            BodyJsonEn = SettingsRules.TrimmedOrNull(command.BodyJsonEn),
            HeroImageUrl = SettingsRules.ValueOrNull(command.HeroImageUrl, WebAddress.Create),
            SeoTitleAr = SettingsRules.TrimmedOrNull(command.SeoTitleAr),
            SeoTitleEn = SettingsRules.TrimmedOrNull(command.SeoTitleEn),
            SeoDescriptionAr = SettingsRules.TrimmedOrNull(command.SeoDescriptionAr),
            SeoDescriptionEn = SettingsRules.TrimmedOrNull(command.SeoDescriptionEn),
        }, current.Id, clock.UtcNow);
        if (saved.IsFailure)
        {
            return saved.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return await db.DescribeAsync(page, cancellationToken);
    }
}
