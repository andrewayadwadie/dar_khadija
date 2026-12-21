using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;

namespace DarKhadija.Api.IntegrationTests.Storefront;

public sealed class HomeTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private Browser _owner = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Empty_lists_reviews_and_an_untitled_promo_are_omitted()
    {
        var sections = (await _api.ReadPublicAsync("/home")).GetProperty("sections");
        Assert.Equal(["Hero", "Newsletter"], sections.EnumerateArray().Select(section => section.GetProperty("type").GetString()));
        Assert.Equal("أناقة مُفصلة لكِ", sections[0].GetProperty("title").GetString());
        Assert.Equal("اشتركي في نشرتنا", sections[1].GetProperty("title").GetString());
        Assert.Equal(JsonValueKind.Null, sections[1].GetProperty("buttonLink").ValueKind);
    }

    [Fact]
    public async Task Saving_reorders_and_localizes_banners_and_hides_the_newsletter_in_both_cached_languages()
    {
        await _api.ReadPublicAsync("/home?lang=ar");
        await _api.ReadPublicAsync("/home?lang=en");
        var picture = (await _owner.UploadAsync("/uploads/images", Pictures.Jpeg(400, 300), "cover.jpg", "image/jpeg")).Ok().Text("url")!;
        var current = (await _owner.GetAsync("/home-sections")).Ok().Json.GetProperty("sections");
        var sections = current.EnumerateArray().Select(item =>
        {
            var section = item.Deserialize<HomeSectionBody>(JsonSerializerOptions.Web)!;
            return item.GetProperty("type").GetString() switch
            {
                "Newsletter" => section with { IsVisible = false },
                "PromoBand" => section with
                {
                    TitleAr = "تخفيضات", TitleEn = "Sale", SubtitleAr = "هذا الأسبوع", SubtitleEn = "This week",
                    ButtonTextAr = "اختاري", ButtonTextEn = "Choose", ButtonLink = "/sale", ImageUrl = picture,
                },
                "Hero" => section with
                {
                    TitleAr = "الشتاء", TitleEn = "Winter", SubtitleAr = "تشكيلة جديدة", SubtitleEn = "New collection",
                    ButtonTextAr = "تسوّقي", ButtonTextEn = "Shop", ButtonLink = "/winter", ImageUrl = picture,
                },
                _ => section,
            };
        }).Reverse().ToList();
        (await _owner.PutAsync("/home-sections", new HomeSectionsBody(sections))).Ok();

        var arabic = (await _api.ReadPublicAsync("/home?lang=ar", "en")).GetProperty("sections");
        var english = (await _api.ReadPublicAsync("/home?lang=en", "ar")).GetProperty("sections");
        Assert.Equal(2, arabic.GetArrayLength());
        Assert.Equal(2, english.GetArrayLength());
        CheckBanner(arabic[0], "PromoBand", "تخفيضات", "هذا الأسبوع", "اختاري", "/sale", picture);
        CheckBanner(arabic[1], "Hero", "الشتاء", "تشكيلة جديدة", "تسوّقي", "/winter", picture);
        CheckBanner(english[0], "PromoBand", "Sale", "This week", "Choose", "/sale", picture);
        CheckBanner(english[1], "Hero", "Winter", "New collection", "Shop", "/winter", picture);
        Assert.Equal("Sale", (await _api.ReadPublicAsync("/home", "en")).GetProperty("sections")[0].GetProperty("title").GetString());
    }

    private static void CheckBanner(JsonElement section, string type, string title, string subtitle, string button, string link, string picture)
    {
        Assert.Equal(type, section.GetProperty("type").GetString());
        Assert.Equal(title, section.GetProperty("title").GetString());
        Assert.Equal(subtitle, section.GetProperty("subtitle").GetString());
        Assert.Equal(button, section.GetProperty("buttonText").GetString());
        Assert.Equal(link, section.GetProperty("buttonLink").GetString());
        Assert.Equal(picture, section.GetProperty("imageUrl").GetString());
    }

    [Fact]
    public async Task New_in_uses_first_publication_then_id_and_refreshes_after_catalog_and_section_saves()
    {
        var catalog = await CatalogSetup.StartAsync(_owner);
        var earliest = await catalog.CreateWithPictureAsync(catalog.Body("First publication"));
        var oldId = CatalogSetup.Id(earliest);
        var unpublished = await catalog.CreateWithPictureAsync(catalog.Body("Draft"));
        Assert.Empty(await NewInAsync());
        Assert.Empty(await NewInAsync("en"));

        var published = (await _owner.PostAsync($"/products/{oldId}/publish")).Ok();
        var firstDate = published.Text("publishedAt");
        Assert.NotNull(firstDate);
        Assert.Equal(oldId, CatalogSetup.Id(Assert.Single(await NewInAsync())));

        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var second = CatalogSetup.Id(await catalog.PublishedAsync(catalog.Body("First today")));
        var third = CatalogSetup.Id(await catalog.PublishedAsync(catalog.Body("Second today")));
        var hiddenCategory = CatalogSetup.Id((await _owner.PostAsync("/categories", new CategoryBody("مخفي", "Hidden"))).Ok().Json);
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        await catalog.PublishedAsync(catalog.Body("Hidden product") with { CategoryId = hiddenCategory });
        (await _owner.PutAsync($"/categories/{hiddenCategory}", new CategoryBody("مخفي", "Hidden", IsActive: false))).Ok();

        Assert.Equal(new[] { third, second, oldId }, (await NewInAsync()).Select(CatalogSetup.Id));
        Assert.Equal("Second today", (await NewInAsync("en"))[0].GetProperty("name").GetString());
        Assert.DoesNotContain(await NewInAsync(), item => CatalogSetup.Id(item) == CatalogSetup.Id(unpublished));
        (await _owner.PostAsync($"/products/{oldId}/archive")).Ok();
        Assert.Equal(new[] { third, second }, (await NewInAsync()).Select(CatalogSetup.Id));
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        Assert.Equal(firstDate, (await _owner.PostAsync($"/products/{oldId}/publish")).Ok().Text("publishedAt"));
        Assert.Equal(new[] { third, second, oldId }, (await NewInAsync()).Select(CatalogSetup.Id));

        var fourth = CatalogSetup.Id(await catalog.PublishedAsync(catalog.Body("Fourth")));
        var fifth = CatalogSetup.Id(await catalog.PublishedAsync(catalog.Body("Fifth")));
        var current = (await _owner.GetAsync("/home-sections")).Ok().Json.GetProperty("sections");
        var sections = current.EnumerateArray().Select(item =>
        {
            var section = item.Deserialize<HomeSectionBody>(JsonSerializerOptions.Web)!;
            return item.GetProperty("type").GetString() == "NewIn" ? section with { ItemCount = 4 } : section;
        }).ToList();
        (await _owner.PutAsync("/home-sections", new HomeSectionsBody(sections))).Ok();
        Assert.Equal(new[] { fifth, fourth, third, second }, (await NewInAsync("en")).Select(CatalogSetup.Id));
    }

    private async Task<JsonElement[]> NewInAsync(string language = "ar")
    {
        var home = await _api.ReadPublicAsync($"/home?lang={language}");
        var section = home.GetProperty("sections").EnumerateArray()
            .SingleOrDefault(item => item.GetProperty("type").GetString() == "NewIn");
        return section.ValueKind == JsonValueKind.Undefined ? [] : [.. section.GetProperty("products").EnumerateArray()];
    }
}
