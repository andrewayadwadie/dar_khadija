using System.Diagnostics.CodeAnalysis;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Settings;

/// <summary>
/// One part of the home page. The eight are inserted by their migration and never added or removed; the
/// owner orders them, hides them and changes their titles and settings.
/// </summary>
public sealed class HomeSection : AuditableEntity<int>, IAudited, IOrdered
{
    public const int Count = 8;

    public const int MaxTitleLength = 100;

    public const int MaxSubtitleLength = 200;

    public const int MinProducts = 4;

    public const int MaxProducts = 24;

    public const int MinReviews = 3;

    public const int MaxReviews = 12;

    private HomeSection()
    {
    }

    /// <summary>Only the migration adds sections; tests use this.</summary>
    public HomeSection(
        HomeSectionType type, int displayOrder, HomeSectionConfig config,
        LocalizedText? title = null, LocalizedText? subtitle = null)
    {
        Type = type;
        DisplayOrder = displayOrder;
        Config = config;
        Title = title;
        Subtitle = subtitle;
    }

    public HomeSectionType Type { get; private set; }

    public bool IsVisible { get; private set; } = true;

    public int DisplayOrder { get; private set; }

    public LocalizedText? Title { get; private set; }

    public LocalizedText? Subtitle { get; private set; }

    /// <summary>Of the kind <see cref="HomeSectionConfig.DefaultFor"/> gives for <see cref="Type"/>.</summary>
    public HomeSectionConfig Config { get; private set; } = NoConfig.Instance;

    [SuppressMessage("Performance", "CA1819:Properties should not return arrays", Justification = "SQL Server's rowversion.")]
    public byte[] RowVersion { get; private set; } = [];

    /// <param name="version">The version the admin was looking at. An older one is refused.</param>
    public Result Change(
        IReadOnlyList<byte> version, bool isVisible, LocalizedText? title, LocalizedText? subtitle, HomeSectionConfig config)
    {
        ArgumentNullException.ThrowIfNull(version);
        ArgumentNullException.ThrowIfNull(config);
        if (!version.SequenceEqual(RowVersion))
        {
            return SettingsErrors.OldVersion;
        }

        if (config.GetType() != HomeSectionConfig.DefaultFor(Type).GetType())
        {
            return SettingsErrors.SectionSettingsMismatch;
        }

        if (config is ListConfig { ItemCount: var count })
        {
            var (min, max) = Type == HomeSectionType.CustomerReviews ? (MinReviews, MaxReviews) : (MinProducts, MaxProducts);
            if (count < min || count > max)
            {
                return SettingsErrors.Invalid("itemCount", $"From {min} to {max}.");
            }
        }

        IsVisible = isVisible;
        Title = title;
        Subtitle = subtitle;
        Config = config;
        return Result.Success();
    }

    public void MoveTo(int position) => DisplayOrder = position;
}
