using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Settings.Contact;

/// <param name="Version">Sent back when saving, to notice that someone else saved this tab in between.</param>
/// <param name="SavedAt">Null until the tab is saved for the first time.</param>
/// <param name="SavedBy">The name of the admin who saved it.</param>
public sealed record ContactSettings(
    string? BrandEmail, string? AddressAr, string? AddressEn, string? MapUrl,
    string? WorkingHoursAr, string? WorkingHoursEn, int Version, DateTime? SavedAt, string? SavedBy)
{
    internal static ContactSettings Of(SiteSettings settings, string? savedBy) => new(
        settings.BrandEmail?.Value, settings.Address?.Ar, settings.Address?.En, settings.MapUrl?.Value,
        settings.WorkingHours?.Ar, settings.WorkingHours?.En, settings.ContactVersion, settings.ContactSavedAt, savedBy);
}

/// <summary>
/// Replaces the whole contact tab: all of it or nothing. An empty field clears it, the order of the lists is
/// the order shoppers see, and a phone number or link that is not in its list is deleted.
/// </summary>
public sealed record UpdateContact(
    string? BrandEmail, string? AddressAr, string? AddressEn, string? MapUrl,
    string? WorkingHoursAr, string? WorkingHoursEn,
    IReadOnlyList<PhoneInput> Phones, IReadOnlyList<SocialLinkInput> SocialLinks,
    int Version) : ICommand<AdminSettings>, IPublicSettingsChange;

internal sealed class UpdateContactValidator : AbstractValidator<UpdateContact>
{
    public UpdateContactValidator()
    {
        RuleFor(command => command.BrandEmail).OptionalEmail();
        RuleFor(command => command.MapUrl).OptionalWebAddress();
        this.OptionalText(command => command.AddressAr, command => command.AddressEn, SiteSettings.MaxAddressLength);
        this.OptionalText(
            command => command.WorkingHoursAr, command => command.WorkingHoursEn, SiteSettings.MaxWorkingHoursLength);

        // A list that is left out is a mistake. Taken as empty, it would delete everything.
        RuleFor(command => command.Phones).Cascade(CascadeMode.Stop).NotNull()
            .Must(phones => AreDifferent(phones.Select(phone => phone?.Id))).WithMessage("A phone number is named twice.")
            .Must(phones => phones.Count(phone => phone is { IsPrimaryWhatsApp: true }) <= 1)
            .WithMessage("Only one number can be the primary one.");
        RuleForEach(command => command.Phones).NotNull().SetValidator(new PhoneInputValidator());
        RuleFor(command => command.SocialLinks).Cascade(CascadeMode.Stop).NotNull()
            .Must(links => AreDifferent(links.Select(link => link?.Id))).WithMessage("A social link is named twice.");
        RuleForEach(command => command.SocialLinks).NotNull().SetValidator(new SocialLinkInputValidator());
    }

    private static bool AreDifferent(IEnumerable<int?> ids)
    {
        var known = ids.Where(id => id is not null).ToList();
        return known.Distinct().Count() == known.Count;
    }
}

internal sealed class UpdateContactHandler(
    IAppDbContext db, ISettingsLock settingsLock, ICurrentAdmin current, IClock clock)
    : ICommandHandler<UpdateContact, AdminSettings>
{
    public async Task<Result<AdminSettings>> HandleAsync(UpdateContact command, CancellationToken cancellationToken)
    {
        var settings = await settingsLock.LockAsync(cancellationToken);
        var updated = settings.UpdateContact(
            command.Version,
            SettingsRules.ValueOrNull(command.BrandEmail, EmailAddress.Create),
            SettingsRules.TextOrNull(command.AddressAr, command.AddressEn, SiteSettings.MaxAddressLength),
            SettingsRules.ValueOrNull(command.MapUrl, WebAddress.Create),
            SettingsRules.TextOrNull(command.WorkingHoursAr, command.WorkingHoursEn, SiteSettings.MaxWorkingHoursLength),
            current.Id, clock.UtcNow);
        if (updated.IsFailure)
        {
            return updated.Error;
        }

        var phones = await db.ReplacePhonesAsync(command.Phones, cancellationToken);
        if (phones.IsFailure)
        {
            return phones.Error;
        }

        var links = await db.ReplaceSocialLinksAsync(command.SocialLinks, cancellationToken);
        if (links.IsFailure)
        {
            return links.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return await db.ReadAdminSettingsAsync(cancellationToken);
    }
}
