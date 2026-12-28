using DarKhadija.Domain.Settings;

namespace DarKhadija.Domain.Tests.Settings;

public sealed class ShopOpeningTests
{
    private static readonly string[] Everything = [PageKeys.Privacy, PageKeys.Terms, PageKeys.About];

    [Fact]
    public void Nothing_speaks_against_it_when_all_is_done() =>
        Assert.Empty(ShopOpening.ObstaclesOf(sendsToMailbox: false, keepsPicturesOnServer: false, Everything));

    [Fact]
    public void Each_reason_is_enough()
    {
        Assert.Equal([OpeningObstacle.MessagesGoToMailbox], ShopOpening.ObstaclesOf(true, false, Everything));
        Assert.Equal([OpeningObstacle.PicturesOnServer], ShopOpening.ObstaclesOf(false, true, Everything));
        Assert.Equal([OpeningObstacle.PrivacyPageMissing], ShopOpening.ObstaclesOf(false, false, [PageKeys.Terms]));
        Assert.Equal([OpeningObstacle.TermsPageMissing], ShopOpening.ObstaclesOf(false, false, [PageKeys.Privacy]));
    }

    [Fact]
    public void All_reasons_are_named_at_once() =>
        Assert.Equal(Enum.GetValues<OpeningObstacle>(), ShopOpening.ObstaclesOf(true, true, [PageKeys.About]));
}
