using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;

namespace DarKhadija.Application.Settings;

/// <inheritdoc cref="Contact.ContactSettings"/>
public sealed record SeoSettings(
    string? TitleAr, string? TitleEn, string? DescriptionAr, string? DescriptionEn, string? DefaultImageUrl,
    int Version, DateTime? SavedAt, string? SavedBy)
{
    internal static SeoSettings Of(SiteSettings settings, string? savedBy) => new(
        settings.SeoTitle?.Ar, settings.SeoTitle?.En, settings.SeoDescription?.Ar, settings.SeoDescription?.En,
        settings.DefaultOgImageUrl?.Value, settings.SeoVersion, settings.SeoSavedAt, savedBy);
}

/// <summary>Replaces the search engine tab. An empty field clears it.</summary>
public sealed record UpdateSeo(
    string? TitleAr, string? TitleEn, string? DescriptionAr, string? DescriptionEn, string? DefaultImageUrl,
    int Version) : ICommand<AdminSettings>, IPublicSettingsChange;

internal sealed class UpdateSeoValidator : AbstractValidator<UpdateSeo>
{
    public UpdateSeoValidator(IFileStorage storage)
    {
        this.OptionalText(command => command.TitleAr, command => command.TitleEn, SiteSettings.MaxSeoTitleLength);
        this.OptionalText(
            command => command.DescriptionAr, command => command.DescriptionEn, SiteSettings.MaxSeoDescriptionLength);
        RuleFor(command => command.DefaultImageUrl).OptionalPicture(storage);
    }
}

internal sealed class UpdateSeoHandler(
    IAppDbContext db, ISettingsLock settingsLock, ICurrentAdmin current, IClock clock)
    : ICommandHandler<UpdateSeo, AdminSettings>
{
    public async Task<Result<AdminSettings>> HandleAsync(UpdateSeo command, CancellationToken cancellationToken)
    {
        var settings = await settingsLock.LockAsync(cancellationToken);
        var updated = settings.UpdateSeo(
            command.Version,
            SettingsRules.TextOrNull(command.TitleAr, command.TitleEn, SiteSettings.MaxSeoTitleLength),
            SettingsRules.TextOrNull(command.DescriptionAr, command.DescriptionEn, SiteSettings.MaxSeoDescriptionLength),
            SettingsRules.ValueOrNull(command.DefaultImageUrl, WebAddress.Create),
            current.Id, clock.UtcNow);
        if (updated.IsFailure)
        {
            return updated.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return await db.ReadAdminSettingsAsync(cancellationToken);
    }
}
