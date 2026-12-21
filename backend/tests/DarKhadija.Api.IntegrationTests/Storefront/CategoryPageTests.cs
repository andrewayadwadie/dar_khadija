using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Storefront;

/// <summary>GET /categories/{slug}: what the category page shows above its products (006 FR-002, FR-007).</summary>
public sealed class CategoryPageTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task A_page_has_names_breadcrumbs_children_and_seo_in_each_language()
    {
        var dresses = _catalog.CategoryId;
        (await _owner.PutAsync($"/categories/{dresses}", Dresses() with
        {
            DescriptionAr = "فساتين لكل مناسبة", DescriptionEn = "Dresses for every occasion",
            SeoTitleAr = "فساتين دار خديجة", SeoTitleEn = "Dar Khadija dresses",
            SeoDescriptionAr = "تسوقي الفساتين", SeoDescriptionEn = "Shop dresses",
        })).Ok();
        var evening = await AddAsync("سهرة", "Evening", dresses);
        var day = await AddAsync("يومي", "Day", dresses);
        var hidden = await AddAsync("مخفي", "Hidden", dresses);
        (await _owner.PutAsync($"/categories/{hidden}", new CategoryBody("مخفي", "Hidden", ParentId: dresses, IsActive: false))).Ok();
        (await _owner.PutAsync("/categories/order", new CategoryOrderItem[]
        {
            new(dresses, null, 1), new(day, dresses, 1), new(evening, dresses, 2), new(hidden, dresses, 3),
        })).Ok();
        await _catalog.PublishedAsync(_catalog.Body("Own"));
        await _catalog.PublishedAsync(_catalog.Body("Evening one") with { CategoryId = evening });
        await _catalog.PublishedAsync(_catalog.Body("Evening two") with { CategoryId = evening });
        await _catalog.CreateAsync(_catalog.Body("Draft") with { CategoryId = evening });

        var page = await CategoryAsync("dresses");
        Assert.Equal(JsonValueKind.Null, (await ReadAsync("dresses")).GetProperty("redirectTo").ValueKind);
        Assert.Equal((dresses, "dresses", "فساتين", "فساتين لكل مناسبة"),
            (Id(page), Text(page, "slug"), Text(page, "name"), Text(page, "description")));
        Assert.Equal(3, page.GetProperty("total").GetInt32());
        Assert.Equal(("فساتين دار خديجة", "تسوقي الفساتين"),
            (Text(page.GetProperty("seo"), "title"), Text(page.GetProperty("seo"), "description")));
        Assert.Equal([dresses], page.GetProperty("breadcrumbs").EnumerateArray().Select(Id));
        var children = page.GetProperty("children").EnumerateArray().ToList();
        Assert.Equal([day, evening], children.Select(Id));
        Assert.Equal(["يومي", "سهرة"], children.Select(child => Text(child, "name")));

        var tree = (await _api.ReadPublicAsync("/categories")).EnumerateArray().Single(node => Id(node) == dresses);
        Assert.Equal(tree.GetProperty("total").GetInt32(), page.GetProperty("total").GetInt32());
        Assert.Equal(tree.GetProperty("children").EnumerateArray().Select(Total), children.Select(Total));

        var english = await CategoryAsync("evening?lang=en", "ar");
        Assert.Equal(("Evening", 2), (Text(english, "name"), english.GetProperty("total").GetInt32()));
        Assert.Equal(["Dresses", "Evening"], english.GetProperty("breadcrumbs").EnumerateArray().Select(crumb => Text(crumb, "name")));
        Assert.Equal(["dresses", "evening"], english.GetProperty("breadcrumbs").EnumerateArray().Select(crumb => Text(crumb, "slug")));
        Assert.Empty(english.GetProperty("children").EnumerateArray());
        Assert.Equal(JsonValueKind.Null, english.GetProperty("description").ValueKind);
        Assert.Equal("Dar Khadija dresses", Text((await CategoryAsync("dresses", "en")).GetProperty("seo"), "title"));
    }

    [Fact]
    public async Task Hidden_unknown_and_children_of_hidden_parents_are_not_found()
    {
        var dresses = _catalog.CategoryId;
        await AddAsync("سهرة", "Evening", dresses);
        var bags = await AddAsync("حقائب", "Bags");
        (await _owner.PutAsync($"/categories/{bags}", new CategoryBody("حقائب", "Bags", IsActive: false))).Ok();
        await AssertNotFoundAsync("bags");
        await AssertNotFoundAsync("nothing-here");
        Assert.Equal("Evening", Text(await CategoryAsync("evening?lang=en"), "name"));
        (await _owner.PutAsync($"/categories/{dresses}", Dresses() with { IsActive = false })).Ok();
        await AssertNotFoundAsync("dresses");
        await AssertNotFoundAsync("evening");

        var failure = await _api.ReadPublicFailureAsync("/categories/Not_A_Slug");
        Assert.Equal((HttpStatusCode.BadRequest, "VALIDATION_FAILED"), (failure.Status, failure.Code));
    }

    [Fact]
    public async Task An_old_slug_answers_with_the_current_one_until_the_category_is_hidden()
    {
        var dresses = _catalog.CategoryId;
        Assert.Equal("فساتين", Text(await CategoryAsync("dresses"), "name"));
        (await _owner.PutAsync($"/categories/{dresses}", Dresses() with { NameAr = "فساتين السهرة", Slug = "gowns" })).Ok();
        Assert.Equal("فساتين السهرة", Text(await CategoryAsync("gowns"), "name"));
        var moved = await ReadAsync("dresses");
        Assert.Equal(JsonValueKind.Null, moved.GetProperty("category").ValueKind);
        Assert.Equal("gowns", Text(moved, "redirectTo"));

        (await _owner.PutAsync($"/categories/{dresses}", Dresses() with { Slug = "gowns", IsActive = false })).Ok();
        await AssertNotFoundAsync("dresses");
        await AssertNotFoundAsync("gowns");
    }

    private static CategoryBody Dresses() => new("فساتين", "Dresses");

    private async Task<int> AddAsync(string ar, string en, int? parent = null) =>
        Id((await _owner.PostAsync("/categories", new CategoryBody(ar, en, ParentId: parent))).Ok().Json);

    private Task<JsonElement> ReadAsync(string slug, string? language = null) =>
        _api.ReadPublicAsync("/categories/" + slug, language);

    private async Task<JsonElement> CategoryAsync(string slug, string? language = null)
    {
        var answer = await ReadAsync(slug, language);
        Assert.Equal(JsonValueKind.Null, answer.GetProperty("redirectTo").ValueKind);
        return answer.GetProperty("category");
    }

    private async Task AssertNotFoundAsync(string slug)
    {
        var failure = await _api.ReadPublicFailureAsync("/categories/" + slug);
        Assert.Equal((HttpStatusCode.NotFound, "CATEGORY_NOT_FOUND"), (failure.Status, failure.Code));
    }

    private static string? Text(JsonElement item, string name) => item.GetProperty(name).GetString();

    private static int Total(JsonElement item) => item.GetProperty("total").GetInt32();
}
