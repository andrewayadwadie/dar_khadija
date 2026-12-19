using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Settings.HomeSections;

/// <summary>One section as the tab sends it. Fields of another type's settings must stay empty.</summary>
/// <param name="Id">Sections are never added or removed, so every one has an id.</param>
public sealed record HomeSectionInput(
    int Id, bool IsVisible, string Version,
    string? TitleAr, string? TitleEn, string? SubtitleAr, string? SubtitleEn,
    string? ImageUrl, string? ButtonTextAr, string? ButtonTextEn, string? ButtonLink, int? ItemCount);

/// <summary>
/// Replaces every home section, in the order shoppers see: visibility, titles and settings. Each carries its
/// row version; if any is old, or any section is refused, nothing is saved.
/// </summary>
public sealed record UpdateHomeSections(IReadOnlyList<HomeSectionInput> Sections)
    : ICommand<HomeSectionsSettings>, IPublicHomeChange;

internal sealed class UpdateHomeSectionsValidator : AbstractValidator<UpdateHomeSections>
{
    public UpdateHomeSectionsValidator(IFileStorage storage)
    {
        RuleFor(command => command.Sections).Cascade(CascadeMode.Stop).NotNull()
            .Must(all => all.Select(section => section?.Id).Distinct().Count() == all.Count)
            .WithMessage("A section is named twice.");
        RuleForEach(command => command.Sections).NotNull().SetValidator(new HomeSectionInputValidator(storage));
    }
}

internal sealed class HomeSectionInputValidator : AbstractValidator<HomeSectionInput>
{
    public HomeSectionInputValidator(IFileStorage storage)
    {
        RuleFor(section => section.Version).RowVersion();
        this.OptionalText(section => section.TitleAr, section => section.TitleEn, HomeSection.MaxTitleLength);
        this.OptionalText(section => section.SubtitleAr, section => section.SubtitleEn, HomeSection.MaxSubtitleLength);
        RuleFor(section => section.ImageUrl).OptionalPicture(storage);
    }
}

internal sealed class UpdateHomeSectionsHandler(
    IAppDbContext db, ISettingsLock settingsLock, ICurrentAdmin current, IClock clock)
    : ICommandHandler<UpdateHomeSections, HomeSectionsSettings>
{
    public async Task<Result<HomeSectionsSettings>> HandleAsync(
        UpdateHomeSections command, CancellationToken cancellationToken)
    {
        // Also makes two saves of this tab wait for each other.
        var settings = await settingsLock.LockAsync(cancellationToken);
        var sections = await db.HomeSections.ToListAsync(cancellationToken);
        var ordered = DisplayOrder.Apply(
            sections, [.. command.Sections.Select((input, index) => new ItemPosition(input.Id, index + 1))]);
        if (ordered.IsFailure)
        {
            return ordered.Error;
        }

        var byId = sections.ToDictionary(section => section.Id);
        if (command.Sections.Any(input => !Convert.FromHexString(input.Version).SequenceEqual(byId[input.Id].RowVersion)))
        {
            return SettingsErrors.OldVersion;
        }

        Dictionary<string, string[]> refused = [];
        foreach (var (input, index) in command.Sections.Select((input, index) => (input, index)))
        {
            var changed = Change(byId[input.Id], input);
            if (changed.IsFailure && changed.Error.Fields is { } fields)
            {
                foreach (var (field, messages) in fields)
                {
                    refused[$"sections[{index}].{field}"] = messages;
                }
            }
            else if (changed.IsFailure)
            {
                return changed.Error;
            }
        }

        if (refused.Count > 0)
        {
            return new Error("VALIDATION_FAILED", "One or more fields are invalid.", ErrorType.Validation) { Fields = refused };
        }

        settings.HomeSectionsSaved(current.Id, clock.UtcNow);
        await db.SaveChangesAsync(cancellationToken);
        return await db.ReadHomeSectionsAsync(cancellationToken);
    }

    private static Result Change(HomeSection section, HomeSectionInput input)
    {
        var config = Config(section.Type, input);
        if (config.IsFailure)
        {
            return config.Error;
        }

        return section.Change(
            Convert.FromHexString(input.Version), input.IsVisible,
            SettingsRules.TextOrNull(input.TitleAr, input.TitleEn, HomeSection.MaxTitleLength),
            SettingsRules.TextOrNull(input.SubtitleAr, input.SubtitleEn, HomeSection.MaxSubtitleLength),
            config.Value);
    }

    /// <summary>The settings of the section's own kind. A field of another kind is refused, not ignored.</summary>
    private static Result<HomeSectionConfig> Config(HomeSectionType type, HomeSectionInput input)
    {
        var kind = HomeSectionConfig.DefaultFor(type);
        (string Field, bool IsSet)[] banner =
        [
            ("imageUrl", !string.IsNullOrWhiteSpace(input.ImageUrl)),
            ("buttonTextAr", !string.IsNullOrWhiteSpace(input.ButtonTextAr)),
            ("buttonTextEn", !string.IsNullOrWhiteSpace(input.ButtonTextEn)),
            ("buttonLink", !string.IsNullOrWhiteSpace(input.ButtonLink)),
        ];
        (string Field, bool IsSet)[] list = [("itemCount", input.ItemCount is not null)];
        var foreign = (kind switch
        {
            BannerConfig => list,
            ListConfig => banner,
            _ => [.. banner, .. list],
        }).Where(part => part.IsSet).Select(part => part.Field).ToList();
        if (foreign.Count > 0)
        {
            return SettingsErrors.Invalid(foreign, "This section has no such setting.");
        }

        switch (kind)
        {
            case BannerConfig:
                var button = HomeButton.Create(input.ButtonTextAr, input.ButtonTextEn, input.ButtonLink);
                if (button.IsFailure)
                {
                    return button.Error;
                }

                var created = BannerConfig.Create(input.ImageUrl, button.Value);
                return created.IsSuccess ? created.Value : created.Error;
            case ListConfig:
                return input.ItemCount is { } count
                    ? new ListConfig(count)
                    : SettingsErrors.Invalid("itemCount", "How many to show.");
            default:
                return kind;
        }
    }
}
