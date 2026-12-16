using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Settings;

/// <summary>A link in the storefront's footer. An inactive one is kept but only admins see it.</summary>
public sealed class SocialLink : AuditableEntity<int>, IAudited, IOrdered
{
    public const int MaxCount = 20;

    private SocialLink()
    {
    }

    public SocialPlatform Platform { get; private set; }

    public WebAddress Url { get; private set; } = null!;

    public bool IsActive { get; private set; }

    public int DisplayOrder { get; private set; }

    /// <summary>A new link, placed last. The caller saves it.</summary>
    /// <param name="all">Every link there is now.</param>
    public static Result<SocialLink> Add(
        IReadOnlyCollection<SocialLink> all, SocialPlatform platform, WebAddress url, bool isActive)
    {
        ArgumentNullException.ThrowIfNull(all);
        if (all.Count >= MaxCount)
        {
            return SettingsErrors.SocialLinkLimitReached;
        }

        var link = new SocialLink { DisplayOrder = Common.DisplayOrder.Next(all) };
        link.Change(platform, url, isActive);
        return link;
    }

    public void Change(SocialPlatform platform, WebAddress url, bool isActive)
    {
        Platform = platform;
        Url = url;
        IsActive = isActive;
    }

    public void MoveTo(int position) => DisplayOrder = position;
}
