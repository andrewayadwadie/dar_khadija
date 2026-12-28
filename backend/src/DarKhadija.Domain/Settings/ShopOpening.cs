namespace DarKhadija.Domain.Settings;

/// <summary>What has to be done before the closed shop is opened to everybody (016 FR-011, FR-012).</summary>
public enum OpeningObstacle
{
    /// <summary>Codes and messages reach one mailbox of the shop, so no customer could sign in.</summary>
    MessagesGoToMailbox,

    /// <summary>The API shows no pictures from its own disk in production, and a release would leave them behind.</summary>
    PicturesOnServer,

    PrivacyPageMissing,

    TermsPageMissing,
}

public static class ShopOpening
{
    /// <summary>All of them at once, so that nobody has to try again after each. Empty: the shop can be opened.</summary>
    public static IReadOnlyList<OpeningObstacle> ObstaclesOf(
        bool sendsToMailbox, bool keepsPicturesOnServer, IReadOnlyCollection<string> publishedPages)
    {
        ArgumentNullException.ThrowIfNull(publishedPages);
        List<OpeningObstacle> obstacles = [];
        AddIf(sendsToMailbox, OpeningObstacle.MessagesGoToMailbox);
        AddIf(keepsPicturesOnServer, OpeningObstacle.PicturesOnServer);
        AddIf(!publishedPages.Contains(PageKeys.Privacy), OpeningObstacle.PrivacyPageMissing);
        AddIf(!publishedPages.Contains(PageKeys.Terms), OpeningObstacle.TermsPageMissing);
        return obstacles;

        void AddIf(bool isInTheWay, OpeningObstacle obstacle)
        {
            if (isInTheWay)
            {
                obstacles.Add(obstacle);
            }
        }
    }
}
