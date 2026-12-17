using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;

namespace DarKhadija.Application.Settings;

/// <inheritdoc cref="Contact.ContactSettings"/>
/// <param name="Link">A path on the storefront, such as /sale, or a full https address.</param>
/// <param name="StartsAt">UTC. Null: from now on.</param>
/// <param name="EndsAt">UTC. Null: until she turns it off.</param>
public sealed record AnnouncementSettings(
    string? TextAr, string? TextEn, string? Link, bool IsActive, DateTime? StartsAt, DateTime? EndsAt,
    int Version, DateTime? SavedAt, string? SavedBy)
{
    internal static AnnouncementSettings Of(SiteSettings settings, string? savedBy) => new(
        settings.AnnouncementAr, settings.AnnouncementEn, settings.AnnouncementUrl?.Value, settings.AnnouncementActive,
        settings.AnnouncementStartsAt, settings.AnnouncementEndsAt,
        settings.AnnouncementVersion, settings.AnnouncementSavedAt, savedBy);
}

/// <summary>
/// Replaces the announcement bar. An inactive one may be half written; an active one needs both texts.
/// </summary>
/// <param name="StartsAt">A moment with its offset, or UTC.</param>
public sealed record UpdateAnnouncement(
    string? TextAr, string? TextEn, string? Link, bool IsActive, DateTime? StartsAt, DateTime? EndsAt,
    int Version) : ICommand<AdminSettings>, IPublicSettingsChange;

internal sealed class UpdateAnnouncementValidator : AbstractValidator<UpdateAnnouncement>
{
    public UpdateAnnouncementValidator()
    {
        RuleFor(command => command.TextAr).MaximumLength(SiteSettings.MaxAnnouncementLength);
        RuleFor(command => command.TextEn).MaximumLength(SiteSettings.MaxAnnouncementLength);
        RuleFor(command => command.Link)
            .Must(link => string.IsNullOrWhiteSpace(link) || SiteLink.Create(link).IsSuccess)
            .WithMessage("A path on this site, such as /sale, or a full https address.");
    }
}

internal sealed class UpdateAnnouncementHandler(
    IAppDbContext db, ISettingsLock settingsLock, ICurrentAdmin current, IClock clock)
    : ICommandHandler<UpdateAnnouncement, AdminSettings>
{
    public async Task<Result<AdminSettings>> HandleAsync(UpdateAnnouncement command, CancellationToken cancellationToken)
    {
        var settings = await settingsLock.LockAsync(cancellationToken);
        var updated = settings.UpdateAnnouncement(
            command.Version, command.TextAr, command.TextEn,
            SettingsRules.ValueOrNull(command.Link, SiteLink.Create),
            command.IsActive, AsUtc(command.StartsAt), AsUtc(command.EndsAt),
            current.Id, clock.UtcNow);
        if (updated.IsFailure)
        {
            return updated.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return await db.ReadAdminSettingsAsync(cancellationToken);
    }

    /// <summary>A time without an offset is taken as UTC, which is what the dashboard sends.</summary>
    private static DateTime? AsUtc(DateTime? moment) => moment switch
    {
        null => null,
        { Kind: DateTimeKind.Local } local => local.ToUniversalTime(),
        { } other => DateTime.SpecifyKind(other, DateTimeKind.Utc),
    };
}
