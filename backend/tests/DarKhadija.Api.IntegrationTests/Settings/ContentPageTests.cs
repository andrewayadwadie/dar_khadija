using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Auditing;

namespace DarKhadija.Api.IntegrationTests.Settings;

public sealed class ContentPageTests(Backing backing) : IAsyncLifetime
{
    private const string Picture = AdminApi.ImagesAddress + "/images/abc/960.webp";

    private static readonly PageBody About = new(
        "من نحن", "About us", "<h2>قصتنا</h2>", "<h2>Our story</h2>", """{"type":"doc"}""", """{"type":"doc"}""", Picture,
        "من نحن | دار خديجة", "About | Dar Khadija", "تعرّفي علينا", "Get to know us");

    private static readonly SeoBody Seo = new(
        "دار خديجة | أزياء", "Dar Khadija | Fashion", "أزياء مختارة", "Chosen fashion", Picture);

    private AdminApi _api = null!;
    private Browser _owner = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Five_pages_exist_and_none_is_public()
    {
        var pages = (await _owner.GetAsync("/pages")).Ok().Json.EnumerateArray().ToList();

        Assert.Equal(["about", "returns", "delivery", "privacy", "terms"], pages.Select(page => page.GetProperty("key").GetString()));
        Assert.All(pages, page => Assert.Equal(JsonValueKind.Null, page.GetProperty("publishedAt").ValueKind));
        Assert.All(pages, page => Assert.False(page.GetProperty("hasUnpublishedChanges").GetBoolean()));
        Assert.Empty(await PublishedPagesAsync());
        await AssertNotFoundAsync("about");
    }

    [Fact]
    public async Task Draft_is_kept_and_shoppers_see_nothing_until_it_is_published()
    {
        await AssertNotFoundAsync("about"); // Now "not found" is what any cache holds.
        Assert.Empty(await PublishedPagesAsync());

        var draft = await SaveAsync(new PageBody(TitleAr: " من نحن ", BodyHtmlAr: "<p>نص</p>"));
        Assert.Equal("من نحن", draft.Json.GetProperty("draft").GetProperty("titleAr").GetString());
        Assert.True(draft.Json.GetProperty("hasUnpublishedChanges").GetBoolean());
        Assert.Equal((await _owner.GetAsync("/auth/me")).Text("fullName"), draft.Text("savedBy"));
        await AssertNotFoundAsync("about");
        Assert.Empty(await PublishedPagesAsync());

        await SaveAsync(About);
        var published = (await PublishAsync()).Ok();

        Assert.False(published.Json.GetProperty("hasUnpublishedChanges").GetBoolean());
        Assert.Equal((await _owner.GetAsync("/auth/me")).Text("fullName"), published.Text("publishedBy"));
        Assert.Equal(["about"], await PublishedPagesAsync());
        var arabic = await _api.ReadPublicAsync("/pages/about");
        Assert.Equal("من نحن", arabic.GetProperty("title").GetString());
        Assert.Equal("<h2>قصتنا</h2>", arabic.GetProperty("bodyHtml").GetString());
        Assert.Equal(Picture, arabic.GetProperty("heroImageUrl").GetString());
        var english = await _api.ReadPublicAsync("/pages/about?lang=en");
        Assert.Equal("About us", english.GetProperty("title").GetString());
        Assert.Equal("About | Dar Khadija", english.GetProperty("seoTitle").GetString());
        Assert.Equal("Get to know us", english.GetProperty("seoDescription").GetString());
    }

    [Fact]
    public async Task Draft_of_a_published_page_leaves_the_public_one_alone()
    {
        await SaveAsync(About);
        (await PublishAsync()).Ok();

        var draft = await SaveAsync(About with { TitleAr = "عنوان جديد", TitleEn = null });

        Assert.Equal("من نحن", (await _api.ReadPublicAsync("/pages/about")).GetProperty("title").GetString());
        Assert.True(draft.Json.GetProperty("hasUnpublishedChanges").GetBoolean());
        (await PublishAsync()).Refused(HttpStatusCode.BadRequest, "PAGE_INCOMPLETE");
        Assert.Equal("About us", (await _api.ReadPublicAsync("/pages/about?lang=en")).GetProperty("title").GetString());

        await SaveAsync(About with { TitleAr = "عنوان جديد" });
        (await PublishAsync()).Ok();
        Assert.Equal("عنوان جديد", (await _api.ReadPublicAsync("/pages/about")).GetProperty("title").GetString());
    }

    [Fact]
    public async Task Publishing_without_english_names_the_empty_fields()
    {
        await SaveAsync(About with { TitleEn = null, BodyHtmlEn = "<p>&nbsp;</p><script>alert(1)</script>" });

        var answer = await PublishAsync();

        answer.Refused(HttpStatusCode.BadRequest, "PAGE_INCOMPLETE");
        Assert.Equal(["bodyHtmlEn", "titleEn"],
            answer.Json.GetProperty("errors").EnumerateObject().Select(error => error.Name).Order(StringComparer.Ordinal));
        await AssertNotFoundAsync("about");
    }

    [Fact]
    public async Task Body_is_cleaned_before_it_is_stored()
    {
        var saved = await SaveAsync(About with
        {
            BodyHtmlAr = "<p onclick=\"alert(1)\">نص</p><script>alert(1)</script><img src=\"https://evil.example/a.png\">",
        });

        Assert.Equal("<p>نص</p>", saved.Json.GetProperty("draft").GetProperty("bodyHtmlAr").GetString());
    }

    [Theory]
    [InlineData("ABOUT")]
    [InlineData("contact")]
    public async Task Unknown_key_is_not_found(string key)
    {
        await AssertNotFoundAsync(key);
        (await _owner.GetAsync($"/pages/{key}")).Refused(HttpStatusCode.NotFound, "PAGE_NOT_FOUND");
        (await _owner.PutAsync($"/pages/{key}/draft", About with { Version = new string('0', 16) }))
            .Refused(HttpStatusCode.NotFound, "PAGE_NOT_FOUND");
        (await _owner.PostAsync($"/pages/{key}/publish", new { version = new string('0', 16) }))
            .Refused(HttpStatusCode.NotFound, "PAGE_NOT_FOUND");
    }

    [Fact]
    public async Task Old_version_is_refused_and_keeps_what_was_saved()
    {
        var old = (await _owner.GetAsync("/pages/about")).Text("version");
        var saved = await SaveAsync(About);

        (await _owner.PutAsync("/pages/about/draft", About with { TitleAr = "متأخر", Version = old }))
            .Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");
        (await _owner.PostAsync("/pages/about/publish", new { version = old }))
            .Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");

        Assert.Equal(saved.Json.GetRawText(), (await _owner.GetAsync("/pages/about")).Json.GetRawText());
    }

    [Fact]
    public async Task Two_saves_at_the_same_moment_keep_one()
    {
        var version = (await _owner.GetAsync("/pages/about")).Text("version");

        var answers = await Task.WhenAll(Enumerable.Range(0, 4).Select(number =>
            _owner.PutAsync("/pages/about/draft", About with { TitleEn = $"Title {number}", Version = version })));

        Assert.Single(answers, answer => answer.Status == HttpStatusCode.OK);
        Assert.Equal(3, answers.Count(answer => answer.Code == "CONCURRENCY_CONFLICT"));
    }

    public static TheoryData<PageBody, string> WrongPages() => new()
    {
        { About with { TitleAr = new string('ع', 151) }, "titleAr" },
        { About with { TitleEn = new string('a', 151) }, "titleEn" },
        { About with { BodyHtmlAr = $"<p>{new string('ع', 100_000)}</p>" }, "bodyHtmlAr" },
        { About with { BodyHtmlEn = $"<p>{new string('a', 100_000)}</p>" }, "bodyHtmlEn" },
        { About with { BodyHtmlEn = new string(' ', 1_000_001) }, "bodyHtmlEn" },
        { About with { BodyJsonAr = "{" }, "bodyJsonAr" },
        { About with { BodyJsonEn = "[]" }, "bodyJsonEn" },
        { About with { SeoTitleAr = new string('ع', 71) }, "seoTitleAr" },
        { About with { SeoTitleEn = new string('a', 71) }, "seoTitleEn" },
        { About with { SeoDescriptionAr = new string('ع', 201) }, "seoDescriptionAr" },
        { About with { SeoDescriptionEn = new string('a', 201) }, "seoDescriptionEn" },
        { About with { HeroImageUrl = "https://evil.example/a.webp" }, "heroImageUrl" },
        { About with { HeroImageUrl = "javascript:alert(1)" }, "heroImageUrl" },
    };

    [Theory]
    [MemberData(nameof(WrongPages))]
    public async Task Value_over_its_limit_saves_nothing_and_names_the_field(PageBody body, string field)
    {
        var before = await _owner.GetAsync("/pages/about");

        AssertField(await _owner.PutAsync("/pages/about/draft", body with { Version = before.Text("version") }), field);

        Assert.Equal(before.Body, (await _owner.GetAsync("/pages/about")).Body);
    }

    [Theory]
    [InlineData("")]
    [InlineData("1")]
    [InlineData("not a version!!!")]
    public async Task Unreadable_version_is_a_wrong_field(string version)
    {
        AssertField(await _owner.PutAsync("/pages/about/draft", About with { Version = version }), "version");
        AssertField(await _owner.PostAsync("/pages/about/publish", new { version }), "version");
    }

    [Fact]
    public async Task Audit_entry_has_the_text_but_not_the_json_of_the_editor()
    {
        await SaveAsync(About);

        var entry = Assert.Single(await _api.AuditAsync(AuditActions.Updated), entry => entry.EntityType == "ContentPage");
        Assert.Contains("draftBodyHtmlAr", entry.ChangesJson, StringComparison.Ordinal);
        Assert.DoesNotContain("json", entry.ChangesJson, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("published", entry.ChangesJson, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Search_engine_defaults_are_public_at_once_in_both_languages()
    {
        Assert.Equal(JsonValueKind.Null, (await SeoDefaultsAsync()).GetProperty("title").ValueKind);

        var saved = (await _owner.PutAsync("/settings/seo", Seo)).Ok().Json.GetProperty("seo");

        Assert.Equal(2, saved.GetProperty("version").GetInt32());
        Assert.Equal((await _owner.GetAsync("/auth/me")).Text("fullName"), saved.GetProperty("savedBy").GetString());
        Assert.Equal(Seo.TitleAr, (await SeoDefaultsAsync()).GetProperty("title").GetString());
        var english = await SeoDefaultsAsync("?lang=en");
        Assert.Equal(Seo.TitleEn, english.GetProperty("title").GetString());
        Assert.Equal(Seo.DescriptionEn, english.GetProperty("description").GetString());
        Assert.Equal(Picture, english.GetProperty("imageUrl").GetString());
        (await _owner.PutAsync("/settings/seo", Seo)).Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");
    }

    public static TheoryData<SeoBody, string> WrongSeo() => new()
    {
        { Seo with { TitleAr = new string('ع', 71) }, "titleAr" },
        { Seo with { TitleEn = new string('a', 71) }, "titleEn" },
        { Seo with { TitleEn = " " }, "titleEn" },
        { Seo with { DescriptionAr = new string('ع', 201) }, "descriptionAr" },
        { Seo with { DescriptionEn = new string('a', 201) }, "descriptionEn" },
        { Seo with { DescriptionAr = null }, "descriptionAr" },
        { Seo with { DefaultImageUrl = "https://evil.example/a.webp" }, "defaultImageUrl" },
    };

    [Theory]
    [MemberData(nameof(WrongSeo))]
    public async Task Wrong_search_engine_default_saves_nothing_and_names_the_field(SeoBody body, string field)
    {
        AssertField(await _owner.PutAsync("/settings/seo", body), field);

        Assert.Equal(1, (await _owner.GetAsync("/settings")).Json.GetProperty("seo").GetProperty("version").GetInt32());
    }

    private static void AssertField(Answer answer, string field)
    {
        answer.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.Equal([field], answer.Json.GetProperty("errors").EnumerateObject().Select(error => error.Name));
    }

    /// <summary>Over whatever is there now.</summary>
    private async Task<Answer> SaveAsync(PageBody body) => (await _owner.PutAsync(
        "/pages/about/draft", body with { Version = (await _owner.GetAsync("/pages/about")).Text("version") })).Ok();

    private async Task<Answer> PublishAsync() => await _owner.PostAsync(
        "/pages/about/publish", new { version = (await _owner.GetAsync("/pages/about")).Text("version") });

    private async Task<JsonElement> SeoDefaultsAsync(string query = "") =>
        (await _api.ReadPublicAsync("/settings/public" + query)).GetProperty("seoDefaults");

    private async Task<IEnumerable<string?>> PublishedPagesAsync() =>
        (await _api.ReadPublicAsync("/settings/public")).GetProperty("publishedPages").EnumerateArray().Select(key => key.GetString());

    private async Task AssertNotFoundAsync(string key)
    {
        var (status, code) = await _api.ReadPublicFailureAsync($"/pages/{key}");
        Assert.Equal((HttpStatusCode.NotFound, "PAGE_NOT_FOUND"), (status, code));
    }
}
