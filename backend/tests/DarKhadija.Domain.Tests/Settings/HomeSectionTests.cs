using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Settings;

public class HomeSectionTests
{
    private static readonly DateTime Now = new(2026, 12, 17, 9, 0, 0, DateTimeKind.Utc);

    private static readonly byte[] Version = [];

    private static HomeSection Section(HomeSectionType type) => new(type, 1, HomeSectionConfig.DefaultFor(type));

    private static HomeButton Button() => HomeButton.Create("تسوّقي الجديد", "Shop new in", "/new").Value!;

    [Fact]
    public void The_eight_managed_sections_include_category_tiles()
    {
        Assert.Equal(8, HomeSection.Count);
        Assert.Equal(HomeSection.Count, Enum.GetValues<HomeSectionType>().Length);
        Assert.Equal("CategoryTiles", (HomeSectionType.CategoryTiles).ToString());
    }

    [Theory]
    [InlineData(HomeSectionType.CategoryTiles, typeof(NoConfig))]
    [InlineData(HomeSectionType.Hero, typeof(BannerConfig))]
    [InlineData(HomeSectionType.BestSellers, typeof(ListConfig))]
    [InlineData(HomeSectionType.CategoryRows, typeof(ListConfig))]
    [InlineData(HomeSectionType.NewIn, typeof(ListConfig))]
    [InlineData(HomeSectionType.CustomerReviews, typeof(ListConfig))]
    [InlineData(HomeSectionType.PromoBand, typeof(BannerConfig))]
    [InlineData(HomeSectionType.Newsletter, typeof(NoConfig))]
    public void Each_type_starts_with_settings_of_its_own_kind(HomeSectionType type, Type kind)
    {
        var section = Section(type);

        Assert.IsType(kind, section.Config);
        Assert.True(section.IsVisible);
    }

    [Theory]
    [InlineData(HomeSectionType.Hero)]
    [InlineData(HomeSectionType.NewIn)]
    [InlineData(HomeSectionType.Newsletter)]
    [InlineData(HomeSectionType.CategoryTiles)]
    public void Each_type_accepts_only_its_own_settings(HomeSectionType type)
    {
        var section = Section(type);
        HomeSectionConfig[] others =
        [
            .. new HomeSectionConfig[] { BannerConfig.Create(null, null).Value, new ListConfig(8), NoConfig.Instance }
                .Where(config => config.GetType() != section.Config.GetType()),
        ];

        Assert.All(others, config =>
            Assert.Equal("HOME_SECTION_SETTINGS_MISMATCH", section.Change(Version, true, null, null, config).Error.Code));
    }

    [Theory]
    [InlineData(HomeSectionType.BestSellers, 3, false)]
    [InlineData(HomeSectionType.BestSellers, 4, true)]
    [InlineData(HomeSectionType.NewIn, 24, true)]
    [InlineData(HomeSectionType.NewIn, 25, false)]
    [InlineData(HomeSectionType.CategoryRows, 0, false)]
    [InlineData(HomeSectionType.CustomerReviews, 3, true)]
    [InlineData(HomeSectionType.CustomerReviews, 2, false)]
    [InlineData(HomeSectionType.CustomerReviews, 12, true)]
    [InlineData(HomeSectionType.CustomerReviews, 13, false)]
    public void Product_counts_are_4_to_24_and_review_counts_3_to_12(HomeSectionType type, int count, bool accepted)
    {
        var section = Section(type);

        var result = section.Change(Version, true, null, null, new ListConfig(count));

        Assert.Equal(accepted, result.IsSuccess);
        if (!accepted)
        {
            Assert.Equal(["itemCount"], result.Error.Fields!.Keys);
            Assert.NotEqual(count, ((ListConfig)section.Config).ItemCount);
        }
    }

    [Fact]
    public void A_change_replaces_visibility_titles_and_settings()
    {
        var section = Section(HomeSectionType.Hero);
        var title = LocalizedText.Create("أناقة مُفصلة لكِ", "Elegance, tailored for you", HomeSection.MaxTitleLength).Value;
        var config = BannerConfig.Create("https://cdn.example.com/hero.webp", Button()).Value;

        var result = section.Change(Version, false, title, null, config);

        Assert.True(result.IsSuccess);
        Assert.False(section.IsVisible);
        Assert.Equal(title, section.Title);
        Assert.Null(section.Subtitle);
        Assert.Equal(config, section.Config);
    }

    [Fact]
    public void An_old_version_is_refused_and_nothing_changes()
    {
        var section = Section(HomeSectionType.Newsletter);

        var result = section.Change([1, 2, 3, 4, 5, 6, 7, 8], false, null, null, NoConfig.Instance);

        Assert.Equal("CONCURRENCY_CONFLICT", result.Error.Code);
        Assert.True(section.IsVisible);
    }

    [Theory]
    [InlineData(null, null, null)]
    [InlineData("", " ", "")]
    public void No_button_is_valid(string? textAr, string? textEn, string? link)
    {
        var result = HomeButton.Create(textAr, textEn, link);

        Assert.True(result.IsSuccess);
        Assert.Null(result.Value);
    }

    [Theory]
    [InlineData("تسوّقي", null, null, "buttonTextEn,buttonLink")]
    [InlineData(null, "Shop", "/new", "buttonTextAr")]
    [InlineData("تسوّقي", "Shop", null, "buttonLink")]
    [InlineData(null, null, "/new", "buttonTextAr,buttonTextEn")]
    public void A_button_needs_both_texts_and_a_link(string? textAr, string? textEn, string? link, string missing)
    {
        var result = HomeButton.Create(textAr, textEn, link);

        Assert.Equal("VALIDATION_FAILED", result.Error.Code);
        Assert.Equal(missing.Split(','), result.Error.Fields!.Keys);
    }

    [Fact]
    public void Button_texts_are_at_most_40_characters()
    {
        var result = HomeButton.Create(new string('ا', 41), "Shop", "/new");

        Assert.Equal(["buttonTextAr"], result.Error.Fields!.Keys);
    }

    [Theory]
    [InlineData("/new", "/new")]
    [InlineData(" /categories/abayas?sort=new ", "/categories/abayas?sort=new")]
    [InlineData("/", "/")]
    [InlineData("https://instagram.com/darkhadija", "https://instagram.com/darkhadija")]
    public void Links_are_paths_on_our_site_or_https(string input, string expected) =>
        Assert.Equal(expected, SiteLink.Create(input).Value.Value);

    [Theory]
    [InlineData("new")]
    [InlineData("//evil.example.com/new")]
    [InlineData("/\\evil.example.com")]
    [InlineData("/new page")]
    [InlineData("http://example.com")]
    [InlineData("javascript:alert(1)")]
    [InlineData("data:text/html,<script>")]
    [InlineData("https://instagram.com@evil.example.com")]
    [InlineData("")]
    public void Other_links_are_refused(string input) =>
        Assert.Equal("SITE_LINK_INVALID", SiteLink.Create(input).Error.Code);

    [Fact]
    public void A_button_with_a_bad_link_names_the_link() =>
        Assert.Equal(["buttonLink"], HomeButton.Create("تسوّقي", "Shop", "javascript:alert(1)").Error.Fields!.Keys);

    [Fact]
    public void A_banner_picture_must_be_an_https_address()
    {
        Assert.True(BannerConfig.Create("https://cdn.example.com/a.webp", null).IsSuccess);
        Assert.Equal(["imageUrl"], BannerConfig.Create("http://cdn.example.com/a.webp", null).Error.Fields!.Keys);
    }

    [Fact]
    public void Settings_with_the_same_values_are_equal()
    {
        Assert.Equal(BannerConfig.Create(null, Button()).Value, BannerConfig.Create(null, Button()).Value);
        Assert.Equal(new ListConfig(8), new ListConfig(8));
    }

    [Fact]
    public void An_active_announcement_needs_both_texts()
    {
        var settings = new SiteSettings();

        var result = settings.UpdateAnnouncement(1, "شحن مجاني", null, null, true, null, null, 4, Now);

        Assert.Equal(["textEn"], result.Error.Fields!.Keys);
        Assert.False(settings.AnnouncementActive);
        Assert.Equal(1, settings.AnnouncementVersion);
    }

    [Fact]
    public void An_inactive_announcement_may_be_half_written()
    {
        var settings = new SiteSettings();

        var result = settings.UpdateAnnouncement(1, "شحن مجاني", null, null, false, null, null, 4, Now);

        Assert.True(result.IsSuccess);
        Assert.Equal("شحن مجاني", settings.AnnouncementAr);
        Assert.Equal(2, settings.AnnouncementVersion);
        Assert.Equal(4, settings.AnnouncementSavedById);
        Assert.Equal(Now, settings.AnnouncementSavedAt);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void An_announcement_ends_after_it_starts(int hours)
    {
        var settings = new SiteSettings();

        var result = settings.UpdateAnnouncement(
            1, "شحن مجاني", "Free shipping", null, true, Now, Now.AddHours(hours), 4, Now);

        Assert.Equal(["endsAt"], result.Error.Fields!.Keys);
    }

    [Fact]
    public void An_old_announcement_version_is_refused()
    {
        var settings = new SiteSettings();
        settings.UpdateAnnouncement(1, "أ", "A", null, false, null, null, 4, Now);

        var result = settings.UpdateAnnouncement(1, "ب", "B", null, false, null, null, 4, Now);

        Assert.Equal("CONCURRENCY_CONFLICT", result.Error.Code);
        Assert.Equal("أ", settings.AnnouncementAr);
    }

    [Fact]
    public void A_full_announcement_is_kept_with_its_link_and_dates()
    {
        var settings = new SiteSettings();
        var link = SiteLink.Create("/sale").Value;

        settings.UpdateAnnouncement(1, " شحن مجاني ", "Free shipping", link, true, Now, Now.AddDays(3), 4, Now);

        Assert.Equal("شحن مجاني", settings.AnnouncementAr);
        Assert.Equal(link, settings.AnnouncementUrl);
        Assert.Equal(Now.AddDays(3), settings.AnnouncementEndsAt);
    }

    [Theory]
    [InlineData(null, null, 0, true)]
    [InlineData(0, null, 0, true)]
    [InlineData(1, null, 0, false)]
    [InlineData(null, 1, 0, true)]
    [InlineData(null, 0, 0, false)]
    [InlineData(-2, -1, 0, false)]
    public void An_announcement_is_shown_from_its_start_until_its_end(int? startHours, int? endHours, int nowHours, bool shown)
    {
        var window = new AnnouncementWindow(
            startHours is { } start ? Now.AddHours(start) : null, endHours is { } end ? Now.AddHours(end) : null);

        Assert.Equal(shown, window.Contains(Now.AddHours(nowHours)));
    }
}
