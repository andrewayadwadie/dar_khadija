using System.Diagnostics.CodeAnalysis;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Settings;

/// <summary>
/// The about page or a policy. It has one draft, which only admins see, and one published copy, which
/// shoppers see. The five pages are inserted by their migration.
/// </summary>
public sealed class ContentPage : AuditableEntity<int>, IAudited
{
    public ContentPage(string key) => Key = key;

    /// <summary>One of <see cref="PageKeys"/>.</summary>
    public string Key { get; private set; }

    public PageContent Draft { get; private set; } = PageContent.Empty;

    /// <summary>Null until a draft is saved for the first time.</summary>
    [NotAudited]
    public DateTime? DraftSavedAt { get; private set; }

    [NotAudited]
    public int? DraftSavedById { get; private set; }

    /// <summary>Empty until the page is published for the first time.</summary>
    public PageContent Published { get; private set; } = PageContent.Empty;

    /// <summary>The last time. Null when shoppers have never seen this page.</summary>
    public DateTime? PublishedAt { get; private set; }

    [NotAudited]
    public int? PublishedById { get; private set; }

    [SuppressMessage("Performance", "CA1819:Properties should not return arrays", Justification = "SQL Server's rowversion.")]
    public byte[] RowVersion { get; private set; } = [];

    public bool IsPublished => PublishedAt is not null;

    public bool HasUnpublishedChanges => Draft != Published;

    /// <param name="version">The version the admin was looking at. An older one is refused.</param>
    /// <param name="content">May be incomplete. Its HTML must have been cleaned.</param>
    /// <param name="savedById">Shown to the next admin, who may be saving over this.</param>
    public Result SaveDraft(IReadOnlyList<byte> version, PageContent content, int? savedById, DateTime savedAt)
    {
        ArgumentNullException.ThrowIfNull(content);
        if (!version.SequenceEqual(RowVersion))
        {
            return SettingsErrors.OldVersion;
        }

        var tooLong = content.TooLongFields().ToList();
        if (tooLong.Count > 0)
        {
            return SettingsErrors.BodyTooLong(tooLong);
        }

        Draft = content;
        DraftSavedById = savedById;
        DraftSavedAt = savedAt;
        return Result.Success();
    }

    /// <summary>Shows the draft to shoppers in place of what they saw before.</summary>
    /// <inheritdoc cref="SaveDraft" path="/param[@name='version']"/>
    public Result Publish(IReadOnlyList<byte> version, int? publishedById, DateTime publishedAt)
    {
        if (!version.SequenceEqual(RowVersion))
        {
            return SettingsErrors.OldVersion;
        }

        var missing = Draft.MissingFields().ToList();
        if (missing.Count > 0)
        {
            return SettingsErrors.PageIncomplete(missing);
        }

        Published = Draft;
        PublishedById = publishedById;
        PublishedAt = publishedAt;
        return Result.Success();
    }
}
