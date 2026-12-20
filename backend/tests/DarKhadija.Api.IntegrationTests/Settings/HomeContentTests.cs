using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Settings;

/// <summary>The announcement bar and the home sections. 005 shows them; here they are read through the API.</summary>
public sealed class HomeContentTests(Backing backing) : IAsyncLifetime
{
    private static readonly string[] DesignOrder =
        ["Hero", "CategoryTiles", "BestSellers", "CategoryRows", "NewIn", "CustomerReviews", "PromoBand", "Newsletter"];

    private AdminApi _api = null!;
    private Browser _owner = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Eight_sections_exist_in_the_order_of_the_design()
    {
        var home = await HomeAsync();
        var sections = home.GetProperty("sections").EnumerateArray().ToList();

        Assert.Equal(DesignOrder, sections.Select(section => section.GetProperty("type").GetString()));
        Assert.Equal(Enumerable.Range(1, 8), sections.Select(section => section.GetProperty("displayOrder").GetInt32()));
        Assert.All(sections, section => Assert.True(section.GetProperty("isVisible").GetBoolean()));
        Assert.Equal("أناقة مُفصلة لكِ", sections[0].GetProperty("titleAr").GetString());
        Assert.Equal("تسوّقي حسب القسم", sections[1].GetProperty("titleAr").GetString());
        Assert.Equal("Shop by category", sections[1].GetProperty("titleEn").GetString());
        Assert.Equal(JsonValueKind.Null, sections[1].GetProperty("itemCount").ValueKind);
        Assert.Equal(8, sections[4].GetProperty("itemCount").GetInt32());
        Assert.Equal(6, sections[5].GetProperty("itemCount").GetInt32());
        Assert.Equal(JsonValueKind.Null, sections[7].GetProperty("itemCount").ValueKind);
        Assert.Equal(JsonValueKind.Null, home.GetProperty("savedAt").ValueKind);

        var shown = await _api.ReadPublicAsync("/home-sections?lang=en");
        Assert.Equal(DesignOrder, shown.EnumerateArray().Select(section => section.GetProperty("type").GetString()));
        Assert.Equal("Elegance, tailored for you", shown[0].GetProperty("title").GetString());
    }

    [Fact]
    public async Task Tiles_can_be_moved_retitled_and_hidden()
    {
        var body = await CurrentAsync();
        var tiles = body[1] with { TitleAr = "اختاري القسم", TitleEn = "Choose a category" };
        body.RemoveAt(1);
        body.Add(tiles);
        (await SaveAsync(body)).Ok();
        var shown = (await _api.ReadPublicAsync("/home-sections")).EnumerateArray().Last();
        Assert.Equal("CategoryTiles", shown.GetProperty("type").GetString());
        Assert.Equal("اختاري القسم", shown.GetProperty("title").GetString());

        body = await CurrentAsync();
        body[^1] = body[^1] with { IsVisible = false };
        (await SaveAsync(body)).Ok();
        Assert.DoesNotContain((await _api.ReadPublicAsync("/home-sections")).EnumerateArray(),
            section => section.GetProperty("type").GetString() == "CategoryTiles");
    }

    [Theory]
    [InlineData(3)]
    [InlineData(7)]
    public async Task Migration_inserts_tiles_after_the_hero_in_an_existing_order(int heroPosition)
    {
        var token = TestContext.Current.CancellationToken;
        var before = await _api.WithDbAsync(async db =>
        {
            await db.Database.MigrateAsync("20261219173155_SizeGuides", token);
            var sections = await db.HomeSections.OrderByDescending(section => section.DisplayOrder).ToListAsync(token);
            var hero = sections.Single(section => section.Type == Domain.Settings.HomeSectionType.Hero);
            sections.Remove(hero);
            sections.Insert(heroPosition - 1, hero);
            for (var index = 0; index < sections.Count; index++)
            {
                sections[index].MoveTo(index + 1);
            }

            await db.SaveChangesAsync(token);
            await db.Database.MigrateAsync(token);
            return sections.Select(section => section.Type.ToString()).ToList();
        });

        before.Insert(heroPosition, "CategoryTiles");
        var after = (await HomeAsync()).GetProperty("sections").EnumerateArray().ToList();
        Assert.Equal(before, after.Select(section => section.GetProperty("type").GetString()));
        Assert.Equal(Enumerable.Range(1, 8), after.Select(section => section.GetProperty("displayOrder").GetInt32()));
    }

    [Fact]
    public async Task Order_visibility_and_settings_are_saved_in_one_call()
    {
        await _api.ReadPublicAsync("/home-sections"); // Now the old list is what the cache holds.
        var body = await CurrentAsync();
        (body[4], body[5]) = (body[5], body[4]); // "Customer reviews" above "New in"
        body[6] = body[6] with { IsVisible = false }; // the promo band
        body[0] = body[0] with
        {
            TitleAr = "تشكيلة الشتاء", TitleEn = "The winter edit",
            ButtonTextAr = "تسوّقي الشتاء", ButtonTextEn = "Shop winter", ButtonLink = "/categories/winter",
        };

        var saved = (await SaveAsync(body)).Ok();

        Assert.Equal((await _owner.GetAsync("/auth/me")).Text("fullName"), saved.Json.GetProperty("savedBy").GetString());
        var shown = (await _api.ReadPublicAsync("/home-sections")).EnumerateArray().ToList();
        Assert.Equal(
            ["Hero", "CategoryTiles", "BestSellers", "CategoryRows", "CustomerReviews", "NewIn", "Newsletter"],
            shown.Select(section => section.GetProperty("type").GetString()));
        Assert.Equal("تشكيلة الشتاء", shown[0].GetProperty("title").GetString());
        Assert.Equal("تسوّقي الشتاء", shown[0].GetProperty("buttonText").GetString());
        Assert.Equal("/categories/winter", shown[0].GetProperty("buttonLink").GetString());

        var listed = (await HomeAsync()).GetProperty("sections").EnumerateArray().ToList();
        Assert.Equal(body.Select(section => section.Id), listed.Select(section => section.GetProperty("id").GetInt32()));
        Assert.False(listed[6].GetProperty("isVisible").GetBoolean());
        Assert.Equal("PromoBand", listed[6].GetProperty("type").GetString());
    }

    [Fact]
    public async Task A_missing_extra_or_repeated_section_is_refused()
    {
        var body = await CurrentAsync();
        var hidden = body.Select(section => section with { IsVisible = false }).ToList();

        (await SaveAsync(hidden[1..])).Refused(HttpStatusCode.Conflict, "ORDER_OUT_OF_DATE");
        (await SaveAsync([.. hidden, hidden[0] with { Id = 999 }])).Refused(HttpStatusCode.Conflict, "ORDER_OUT_OF_DATE");
        (await SaveAsync([.. hidden[1..], hidden[1]])).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _owner.PutAsync("/home-sections", new HomeSectionsBody(null))).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

        Assert.All((await HomeAsync()).GetProperty("sections").EnumerateArray(), section =>
            Assert.True(section.GetProperty("isVisible").GetBoolean()));
    }

    [Fact]
    public async Task An_old_row_version_is_refused_and_nothing_is_saved()
    {
        var body = await CurrentAsync();
        (await SaveAsync([body[0] with { TitleAr = "الأولى", TitleEn = "First" }, .. body[1..]])).Ok();

        var stale = body.Select(section => section with { IsVisible = false }).ToList();
        (await SaveAsync(stale)).Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");

        var sections = (await HomeAsync()).GetProperty("sections").EnumerateArray().ToList();
        Assert.Equal("الأولى", sections[0].GetProperty("titleAr").GetString());
        Assert.All(sections, section => Assert.True(section.GetProperty("isVisible").GetBoolean()));
    }

    [Fact]
    public async Task Hidden_sections_are_not_public()
    {
        var body = (await CurrentAsync()).Select(section => section with { IsVisible = false }).ToList();
        body[3] = body[3] with { IsVisible = true };

        (await SaveAsync(body)).Ok();

        Assert.Equal(["CategoryRows"], (await _api.ReadPublicAsync("/home-sections")).EnumerateArray()
            .Select(section => section.GetProperty("type").GetString()));
    }

    [Theory]
    [InlineData(1, "itemCount")]
    [InlineData(0, "itemCount")] // the hero has no count
    [InlineData(4, "imageUrl")] // "new in" has no picture
    [InlineData(7, "buttonTextAr")] // the newsletter has no button
    public async Task Each_section_accepts_only_its_own_settings(int index, string field)
    {
        var body = await CurrentAsync();
        body[index] = field switch
        {
            "itemCount" => body[index] with { ItemCount = 8 },
            "imageUrl" => body[index] with { ImageUrl = "https://cdn.example.com/a.webp" },
            _ => body[index] with { ButtonTextAr = "اشتركي", ButtonTextEn = "Join", ButtonLink = "/join" },
        };

        var answer = await SaveAsync(body);

        answer.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.True(answer.Json.GetProperty("errors").TryGetProperty($"sections[{index}].{field}", out _), answer.Body);
    }

    [Theory]
    [InlineData(0, "titleAr", 101)]
    [InlineData(0, "subtitleEn", 201)]
    [InlineData(0, "buttonTextAr", 41)]
    [InlineData(6, "buttonTextEn", 41)]
    [InlineData(0, "buttonLink", 0)]
    [InlineData(0, "imageUrl", 0)]
    [InlineData(4, "itemCount", 25)]
    [InlineData(2, "itemCount", 3)]
    [InlineData(5, "itemCount", 13)]
    [InlineData(3, "titleEn", 0)]
    public async Task Values_outside_the_limits_are_refused_and_name_the_field(int index, string field, int length)
    {
        var body = await CurrentAsync();
        var text = new string('ب', length);
        var withButton = body[index] with { ButtonTextAr = "تسوّقي", ButtonTextEn = "Shop", ButtonLink = "/new" };
        body[index] = field switch
        {
            "titleAr" => body[index] with { TitleAr = text },
            "subtitleEn" => body[index] with { SubtitleAr = "وصف", SubtitleEn = text },
            "buttonTextAr" => withButton with { ButtonTextAr = text },
            "buttonTextEn" => withButton with { ButtonTextEn = text },
            "buttonLink" => withButton with { ButtonLink = "javascript:alert(1)" },
            "imageUrl" => body[index] with { ImageUrl = "https://elsewhere.example.com/a.webp" }, // not uploaded here
            "itemCount" => body[index] with { ItemCount = length },
            _ => body[index] with { TitleAr = "عنوان بالعربي فقط", TitleEn = null }, // one language without the other
        };

        var answer = await SaveAsync(body);

        answer.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.True(answer.Json.GetProperty("errors").TryGetProperty($"sections[{index}].{field}", out _), answer.Body);
    }

    [Fact]
    public async Task A_hero_picture_uploaded_here_is_public()
    {
        var url = (await _owner.UploadAsync("/uploads/images", Pictures.Jpeg(1600, 900), "hero.jpg", "image/jpeg")).Ok().Text("url");
        var body = await CurrentAsync();

        (await SaveAsync([body[0] with { ImageUrl = url }, .. body[1..]])).Ok();

        Assert.Equal(url, (await _api.ReadPublicAsync("/home-sections"))[0].GetProperty("imageUrl").GetString());
    }

    [Fact]
    public async Task There_is_no_announcement_until_one_is_active()
    {
        Assert.Equal(JsonValueKind.Null, (await _api.ReadPublicAsync("/settings/public")).GetProperty("announcement").ValueKind);

        (await SaveAnnouncementAsync(new AnnouncementBody("شحن مجاني", "Free shipping"))).Ok();
        Assert.Equal(JsonValueKind.Null, (await _api.ReadPublicAsync("/settings/public")).GetProperty("announcement").ValueKind);

        var saved = (await SaveAnnouncementAsync(
            new AnnouncementBody("شحن مجاني فوق ١٥٠٠ ج.م", "Free shipping over EGP 1,500", "/shipping", true, Version: 2))).Ok();

        var announcement = saved.Json.GetProperty("announcement");
        Assert.Equal(3, announcement.GetProperty("version").GetInt32());
        Assert.Equal((await _owner.GetAsync("/auth/me")).Text("fullName"), announcement.GetProperty("savedBy").GetString());
        var arabic = (await _api.ReadPublicAsync("/settings/public")).GetProperty("announcement");
        Assert.Equal("شحن مجاني فوق ١٥٠٠ ج.م", arabic.GetProperty("text").GetString());
        Assert.Equal("/shipping", arabic.GetProperty("link").GetString());
        Assert.Equal(
            "Free shipping over EGP 1,500",
            (await _api.ReadPublicAsync("/settings/public?lang=en")).GetProperty("announcement").GetProperty("text").GetString());
    }

    [Fact]
    public async Task An_announcement_starts_and_ends_on_time_although_the_answer_is_cached()
    {
        var now = _api.Clock.UtcNow;
        (await SaveAnnouncementAsync(new AnnouncementBody(
            "تخفيضات الشتاء", "Winter sale", null, true, now.AddMinutes(10), now.AddMinutes(40)))).Ok();

        Assert.Equal(JsonValueKind.Null, (await PublicAnnouncementAsync()).ValueKind);

        _api.Clock.Advance(TimeSpan.FromMinutes(10));
        Assert.Equal("تخفيضات الشتاء", (await PublicAnnouncementAsync()).GetProperty("text").GetString());
        Assert.Equal(JsonValueKind.Null, (await PublicAnnouncementAsync()).GetProperty("link").ValueKind);

        _api.Clock.Advance(TimeSpan.FromMinutes(30));
        Assert.Equal(JsonValueKind.Null, (await PublicAnnouncementAsync()).ValueKind);
    }

    [Theory]
    [InlineData("textEn")]
    [InlineData("textAr")]
    [InlineData("endsAt")]
    [InlineData("link")]
    public async Task An_invalid_announcement_saves_nothing_and_names_the_field(string field)
    {
        var now = _api.Clock.UtcNow;
        var valid = new AnnouncementBody("شحن مجاني", "Free shipping", "/shipping", true);
        var body = field switch
        {
            "textEn" => valid with { TextEn = " " },
            "textAr" => valid with { TextAr = new string('ش', 201) },
            "endsAt" => valid with { StartsAt = now.AddDays(2), EndsAt = now.AddDays(1) },
            _ => valid with { Link = "http://example.com" },
        };

        var answer = await SaveAnnouncementAsync(body);

        answer.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.True(answer.Json.GetProperty("errors").TryGetProperty(field, out _), answer.Body);
        Assert.Equal(1, (await _owner.GetAsync("/settings")).Ok().Json.GetProperty("announcement").GetProperty("version").GetInt32());
    }

    [Fact]
    public async Task An_old_announcement_version_is_refused_but_another_tab_does_not_conflict()
    {
        (await _owner.PutAsync("/settings/seo", new SeoBody("دار خديجة", "Dar Khadija"))).Ok();
        (await SaveAnnouncementAsync(new AnnouncementBody("أ", "A"))).Ok();

        (await SaveAnnouncementAsync(new AnnouncementBody("ب", "B"))).Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");

        Assert.Equal("أ", (await _owner.GetAsync("/settings")).Json.GetProperty("announcement").GetProperty("textAr").GetString());
    }

    private async Task<JsonElement> PublicAnnouncementAsync() =>
        (await _api.ReadPublicAsync("/settings/public")).GetProperty("announcement");

    private async Task<JsonElement> HomeAsync() => (await _owner.GetAsync("/home-sections")).Ok().Json;

    /// <summary>Every section as it is now, ready to send back.</summary>
    private async Task<List<HomeSectionBody>> CurrentAsync() =>
    [
        .. (await HomeAsync()).GetProperty("sections").EnumerateArray().Select(section => new HomeSectionBody(
            section.GetProperty("id").GetInt32(),
            section.GetProperty("isVisible").GetBoolean(),
            section.GetProperty("version").GetString()!,
            Read(section, "titleAr"), Read(section, "titleEn"), Read(section, "subtitleAr"), Read(section, "subtitleEn"),
            Read(section, "imageUrl"), Read(section, "buttonTextAr"), Read(section, "buttonTextEn"), Read(section, "buttonLink"),
            section.GetProperty("itemCount") is { ValueKind: JsonValueKind.Number } count ? count.GetInt32() : null)),
    ];

    private static string? Read(JsonElement section, string name) => section.GetProperty(name).GetString();

    private Task<Answer> SaveAsync(IReadOnlyList<HomeSectionBody?> sections) =>
        _owner.PutAsync("/home-sections", new HomeSectionsBody(sections));

    private Task<Answer> SaveAnnouncementAsync(AnnouncementBody body) => _owner.PutAsync("/settings/announcement", body);
}
