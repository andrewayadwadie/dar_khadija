using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;
using static DarKhadija.Api.IntegrationTests.Catalog.SizeGuidesTests;

namespace DarKhadija.Api.IntegrationTests.Storefront;

/// <summary>007 T004: GET /products/by-slug/{slug}, what the product page is built from (FR-001, FR-002a, FR-008).</summary>
public sealed class ProductDetailTests(Backing backing) : IAsyncLifetime
{
    private readonly StorefrontSpy _spy = new();
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing, services: _spy.Use);
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Details_localize_and_use_the_most_specific_size_guide()
    {
        var category = Id((await _owner.PostAsync("/categories",
            new CategoryBody("سهرة", "Evening", ParentId: _catalog.CategoryId))).Ok().Json);
        var body = _catalog.Body() with
        {
            Slug = "silk-dress", CategoryId = category,
            MaterialId = await AttributeAsync("materials", "حرير", "Silk"),
            FitId = await AttributeAsync("fits", "واسع", "Loose fit"),
            SeasonId = await AttributeAsync("seasons", "الصيف", "Summer"),
            OccasionIds = [await AttributeAsync("occasions", "مساء", "Evening")],
            CareAr = "اغسليها يدوياً", CareEn = "Hand wash",
            ModelInfoAr = "ترتدي المقاس الصغير", ModelInfoEn = "Wears size S",
        };
        await _catalog.PublishedAsync(body);

        var english = await DetailAsync("silk-dress", "en");
        Assert.Equal(JsonValueKind.Null, english.GetProperty("sizeGuide").ValueKind);
        Assert.Equal(("Silk", "Loose fit", "Summer", "Hand wash", "Wears size S"), Attributes(english));
        Assert.Equal("Evening", english.GetProperty("occasions")[0].GetString());
        var arabic = await DetailAsync("silk-dress");
        Assert.Equal(("حرير", "واسع", "الصيف", "اغسليها يدوياً", "ترتدي المقاس الصغير"), Attributes(arabic));
        Assert.Equal("مساء", arabic.GetProperty("occasions")[0].GetString());

        (await _owner.PostAsync("/size-guides", Guide(productTypeId: body.ProductTypeId, titleEn: "By type"))).Ok();
        Assert.Equal("By type", Text((await DetailAsync("silk-dress", "en")).GetProperty("sizeGuide"), "title"));
        (await _owner.PostAsync("/size-guides", Guide(_catalog.CategoryId, titleEn: "By parent"))).Ok();
        Assert.Equal("By parent", Text((await DetailAsync("silk-dress", "en")).GetProperty("sizeGuide"), "title"));
        (await _owner.PostAsync("/size-guides", Guide(category, titleEn: "By category"))).Ok();
        var guide = (await DetailAsync("silk-dress", "en")).GetProperty("sizeGuide");
        Assert.Equal("By category", Text(guide, "title"));
        Assert.Equal("Measure under the arms", Text(guide, "notes"));
        Assert.Equal("Bust", guide.GetProperty("table").GetProperty("columns")[1].GetString());
        var guideAr = (await DetailAsync("silk-dress")).GetProperty("sizeGuide");
        Assert.Equal("مقاسات الفساتين", Text(guideAr, "title"));
        Assert.Equal("الصدر", guideAr.GetProperty("table").GetProperty("columns")[1].GetString());
        Assert.Equal("90", guideAr.GetProperty("table").GetProperty("rows")[1][1].GetString());
    }

    [Fact]
    public async Task Delivery_and_returns_follow_the_saved_settings_and_published_policy()
    {
        const string slug = "delivery-dress";
        await _catalog.PublishedAsync(_catalog.Body() with { Slug = slug });
        var before = await DetailAsync(slug);
        Assert.Equal(JsonValueKind.Null, before.GetProperty("delivery").ValueKind);
        Assert.Null(Text(before, "returnSummary"));
        Assert.False(before.TryGetProperty("returnPolicyUrl", out _));

        var governorates = (await _owner.GetAsync("/settings")).Ok().Json.GetProperty("shipping")
            .GetProperty("governorates").EnumerateArray().Select(item => new GovernorateBody(Id(item))).ToArray();
        governorates[0] = governorates[0] with { ShippingFee = 50, DeliveryDaysMin = 3, DeliveryDaysMax = 5, IsActive = true };
        governorates[1] = governorates[1] with { ShippingFee = 60, DeliveryDaysMin = 2, DeliveryDaysMax = 7, IsActive = true };
        governorates[2] = governorates[2] with { ShippingFee = 70, DeliveryDaysMin = 1, DeliveryDaysMax = 30 };
        var shipping = new ShippingBody(ReturnSummaryAr: "استرجاع خلال أسبوع", ReturnSummaryEn: "Returns within one week")
        {
            Governorates = governorates,
        };
        await DetailAsync(slug, "en");
        _spy.Clear();
        (await _owner.PutAsync("/settings/shipping", shipping)).Ok();
        Assert.Contains("settings", _spy.Tags);

        var arabic = await DetailAsync(slug);
        var delivery = arabic.GetProperty("delivery");
        Assert.Equal((2, 7), (delivery.GetProperty("minDays").GetInt32(), delivery.GetProperty("maxDays").GetInt32()));
        Assert.Equal("استرجاع خلال أسبوع", Text(arabic, "returnSummary"));
        Assert.Equal("Returns within one week", Text(await DetailAsync(slug, "en"), "returnSummary"));
        Assert.False(arabic.TryGetProperty("returnPolicyUrl", out _));

        var version = (await _owner.GetAsync("/pages/returns")).Text("version");
        var draft = (await _owner.PutAsync("/pages/returns/draft", new PageBody(
            TitleAr: "الاسترجاع", TitleEn: "Returns", BodyHtmlAr: "<p>السياسة</p>", BodyHtmlEn: "<p>Policy</p>",
            Version: version))).Ok();
        Assert.False((await DetailAsync(slug)).TryGetProperty("returnPolicyUrl", out _));
        (await _owner.PostAsync("/pages/returns/publish", new { version = draft.Text("version") })).Ok();
        Assert.Equal("/ar/policies/returns", Text(await DetailAsync(slug), "returnPolicyUrl"));

        (await _owner.PutAsync("/settings/shipping", shipping with { Version = 2, ReturnSummaryAr = null })).Ok();
        arabic = await DetailAsync(slug);
        var english = await DetailAsync(slug, "en");
        Assert.Null(Text(arabic, "returnSummary"));
        Assert.Equal("/ar/policies/returns", Text(arabic, "returnPolicyUrl"));
        Assert.Equal("Returns within one week", Text(english, "returnSummary"));
        Assert.Equal("/en/policies/returns", Text(english, "returnPolicyUrl"));
    }

    private async Task<int> AttributeAsync(string kind, string ar, string en) =>
        Id((await _owner.PostAsync($"/lookups/{kind}", new LookupBody(ar, en))).Ok().Json);

    private static (string?, string?, string?, string?, string?) Attributes(JsonElement detail) =>
        (Text(detail, "material"), Text(detail, "fit"), Text(detail, "season"), Text(detail, "care"), Text(detail, "modelInfo"));

    [Fact]
    public async Task A_visible_product_has_its_page_in_each_language()
    {
        var evening = Id((await _owner.PostAsync("/categories",
            new CategoryBody("سهرة", "Evening", ParentId: _catalog.CategoryId))).Ok().Json);
        var tag = Id((await _owner.PostAsync("/lookups/tags", new LookupBody("فساتين سهرة", "Evening dresses", "evening-dresses"))).Ok().Json);
        var retiredTag = Id((await _owner.PostAsync("/lookups/tags", new LookupBody("قديم", "Old", "old"))).Ok().Json);
        var product = await _catalog.CreateAsync(_catalog.Body("Satin gown") with
        {
            CategoryId = evening, Slug = "satin-gown",
            ShortDescriptionAr = "ساتان ناعم", ShortDescriptionEn = "Soft satin",
            DescriptionHtmlEn = "<p>Soft <script>alert(1)</script>satin</p>",
            CompareAtPrice = 1500, CostPrice = 721, NewUntil = new DateOnly(2027, 1, 31),
            SeoTitleEn = "Satin gown | Dar Khadija", SeoDescriptionEn = "A satin evening gown",
            TagIds = [tag, retiredTag],
        });
        var id = Id(product);
        var (black, rose) = (await _catalog.LookupAsync("colors"), await _catalog.LookupAsync("colors", 1));
        var (small, medium, large) = (await _catalog.LookupAsync("sizes"), await _catalog.LookupAsync("sizes", 1),
            await _catalog.LookupAsync("sizes", 2));
        product = (await _owner.PutAsync($"/products/{id}/variants", new VariantsBody(Version(product), [black, rose], [small, medium, large],
        [
            new(black, small, 3), new(black, medium, 0), new(black, large, 12),
            new(rose, small, 7), new(rose, medium, 20, IsActive: false), new(rose, large, 1),
        ]))).Ok().Json;
        var pictures = (await _owner.UploadManyAsync($"/products/{id}/images",
            ("front.png", Pictures.Png(30, 40), "image/png"), ("rose.png", Pictures.Png(60, 80), "image/png"))).Ok().Json;
        var images = pictures.GetProperty("images").EnumerateArray().Select(Id).ToList();
        (await _owner.PatchAsync($"/products/{id}/images/{images[1]}", new ImageDescriptionBody("الوردي", "Rose", rose))).Ok();
        (await _owner.PostAsync($"/products/{id}/publish")).Ok();
        (await _owner.PutAsync($"/lookups/tags/{retiredTag}", new LookupBody("قديم", "Old", "old", IsActive: false))).Ok();

        var arabic = await DetailAsync("satin-gown");
        Assert.Equal((id, "satin-gown", "فستان سهرة", "ساتان ناعم"),
            (Id(arabic), Text(arabic, "slug"), Text(arabic, "name"), Text(arabic, "shortDescription")));
        Assert.Contains("قماش ناعم", Text(arabic, "descriptionHtml"), StringComparison.Ordinal);
        Assert.Equal(("evening", "سهرة"), (Text(arabic.GetProperty("category"), "slug"), Text(arabic.GetProperty("category"), "name")));
        Assert.Equal(["dresses", "evening"], arabic.GetProperty("breadcrumbs").EnumerateArray().Select(crumb => Text(crumb, "slug")));
        Assert.Equal((1200m, 1500m, 20, "EGP"), (arabic.GetProperty("price").GetDecimal(),
            arabic.GetProperty("compareAtPrice").GetDecimal(), arabic.GetProperty("discountPercent").GetInt32(), Text(arabic, "currency")));
        Assert.Equal((true, false), (arabic.GetProperty("isNew").GetBoolean(), arabic.GetProperty("isBestSeller").GetBoolean()));
        Assert.Equal((0m, 0), (arabic.GetProperty("rating").GetProperty("average").GetDecimal(),
            arabic.GetProperty("rating").GetProperty("count").GetInt32()));

        var gallery = arabic.GetProperty("images").EnumerateArray().ToList();
        Assert.Equal(2, gallery.Count);
        Assert.All(gallery, image =>
        {
            Assert.StartsWith(AdminApi.ImagesAddress, Text(image, "url"), StringComparison.Ordinal);
            Assert.False(string.IsNullOrEmpty(Text(image, "lqip")));
            Assert.True(image.GetProperty("width").GetInt32() > 0 && image.GetProperty("height").GetInt32() > 0);
        });
        Assert.Equal(JsonValueKind.Null, gallery[0].GetProperty("colorId").ValueKind);
        Assert.Equal((rose, "الوردي"), (gallery[1].GetProperty("colorId").GetInt32(), Text(gallery[1], "alt")));

        Assert.Equal([black, rose], arabic.GetProperty("colors").EnumerateArray().Select(Id));
        Assert.All(arabic.GetProperty("colors").EnumerateArray(), color => Assert.StartsWith("#", Text(color, "hex"), StringComparison.Ordinal));
        Assert.Equal([small, medium, large], arabic.GetProperty("sizes").EnumerateArray().Select(Id));
        var variants = arabic.GetProperty("variants").EnumerateArray().ToList();
        Assert.Equal(5, variants.Count);
        Assert.Equal(
            [(black, small, "low", 3), (black, medium, "out", 0), (black, large, "inStock", 0), (rose, small, "inStock", 0), (rose, large, "low", 1)],
            variants.Select(row => (row.GetProperty("colorId").GetInt32(), row.GetProperty("sizeId").GetInt32(), Text(row, "stock"),
                row.TryGetProperty("lowStockCount", out var count) ? count.GetInt32() : 0)));
        Assert.All(variants, row => Assert.Equal(1200m, row.GetProperty("price").GetDecimal()));
        Assert.All(variants, row => Assert.All(row.EnumerateObject(), field =>
            Assert.True(field.Name is "id" or "colorId" or "sizeId" or "price" or "stock" or "lowStockCount", field.Name)));

        var tags = Assert.Single(arabic.GetProperty("tags").EnumerateArray());
        Assert.Equal(("evening-dresses", "فساتين سهرة"), (Text(tags, "slug"), Text(tags, "name")));
        var seo = arabic.GetProperty("seo");
        Assert.Equal(JsonValueKind.Null, seo.GetProperty("title").ValueKind);
        Assert.Equal(Text(gallery[0], "url"), Text(seo, "ogImage"));
        Assert.Equal(("/ar/p/satin-gown", "/en/p/satin-gown"),
            (Text(seo.GetProperty("alternates"), "ar"), Text(seo.GetProperty("alternates"), "en")));
        AssertNothingPrivate(arabic);

        var english = await DetailAsync("satin-gown", "en");
        Assert.Equal(("Satin gown", "Soft satin", "Evening"),
            (Text(english, "name"), Text(english, "shortDescription"), Text(english.GetProperty("category"), "name")));
        var description = Text(english, "descriptionHtml")!;
        Assert.Contains("satin", description, StringComparison.Ordinal);
        Assert.DoesNotContain("<script", description, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(["Dresses", "Evening"], english.GetProperty("breadcrumbs").EnumerateArray().Select(crumb => Text(crumb, "name")));
        Assert.Equal("Rose", Text(english.GetProperty("images")[1], "alt"));
        Assert.Equal("Evening dresses", Text(english.GetProperty("tags")[0], "name"));
        Assert.Equal(("Satin gown | Dar Khadija", "A satin evening gown"),
            (Text(english.GetProperty("seo"), "title"), Text(english.GetProperty("seo"), "description")));
        Assert.NotEqual(Text(arabic.GetProperty("colors")[0], "name"), Text(english.GetProperty("colors")[0], "name"));
        AssertNothingPrivate(english);
    }

    [Fact]
    public async Task Drafts_archived_products_hidden_categories_and_products_without_a_sellable_choice_are_not_found()
    {
        await _catalog.CreateAsync(_catalog.Body("Draft") with { Slug = "draft-dress" });
        await AssertNotFoundAsync("draft-dress");
        await AssertNotFoundAsync("nothing-here");

        var archived = await _catalog.PublishedAsync(_catalog.Body("Archived") with { Slug = "archived-dress" });
        await DetailAsync("archived-dress");
        (await _owner.PostAsync($"/products/{Id(archived)}/archive")).Ok();
        await AssertNotFoundAsync("archived-dress");

        var bags = Id((await _owner.PostAsync("/categories", new CategoryBody("حقائب", "Bags"))).Ok().Json);
        await _catalog.PublishedAsync(_catalog.Body("Clutch") with { CategoryId = bags, Slug = "clutch" });
        await DetailAsync("clutch");
        (await _owner.PutAsync($"/categories/{bags}", new CategoryBody("حقائب", "Bags", IsActive: false))).Ok();
        await AssertNotFoundAsync("clutch");

        // A live product always keeps an active variant (PRODUCT_NOT_PUBLISHABLE), so only old data can lack one.
        var retired = await _catalog.PublishedAsync(_catalog.Body("Retired") with { Slug = "retired-dress" });
        (await _owner.PutAsync($"/products/{Id(retired)}/variants",
            new VariantsBody(Version(retired), [], [], [new(null, null, 0, IsActive: false)]))).Refused(
            HttpStatusCode.BadRequest, "PRODUCT_NOT_PUBLISHABLE");
        await _api.WithDbAsync(db => db.ProductVariants.Where(variant => variant.ProductId == Id(retired))
            .ExecuteUpdateAsync(set => set.SetProperty(variant => variant.IsActive, false)));
        await AssertNotFoundAsync("retired-dress");

        Assert.Equal((HttpStatusCode.BadRequest, "VALIDATION_FAILED"), await _api.ReadPublicFailureAsync("/products/by-slug/Not_A_Slug"));
    }

    [Fact]
    public async Task An_old_slug_answers_with_the_current_one_until_the_product_is_hidden()
    {
        var product = await _catalog.PublishedAsync(_catalog.Body() with { Slug = "gown" });
        await DetailAsync("gown");
        (await _owner.PutAsync($"/products/{Id(product)}", _catalog.Body() with { Slug = "satin-gown", RowVersion = Version(product) })).Ok();

        var moved = await ReadAsync("gown");
        Assert.Equal(JsonValueKind.Null, moved.GetProperty("product").ValueKind);
        Assert.Equal("satin-gown", Text(moved, "redirectTo"));
        Assert.Equal(Id(product), Id(await DetailAsync("satin-gown")));

        (await _owner.PostAsync($"/products/{Id(product)}/archive")).Ok();
        await AssertNotFoundAsync("gown");
        await AssertNotFoundAsync("satin-gown");
    }

    [Fact]
    public async Task A_product_save_and_a_stock_change_clear_the_cached_page()
    {
        var product = await _catalog.PublishedAsync(_catalog.Body() with { Slug = "gown" });
        var id = Id(product);
        Assert.Equal("out", Text((await DetailAsync("gown")).GetProperty("variants")[0], "stock"));

        _spy.Clear();
        var variant = Id(product.GetProperty("variants")[0]);
        (await _owner.PostAsync($"/variants/{variant}/stock-adjust", new { change = 2, reason = "Restock", note = (string?)null })).Ok();
        Assert.Contains($"product:{id}", _spy.Tags);
        var low = (await DetailAsync("gown")).GetProperty("variants")[0];
        Assert.Equal(("low", 2), (Text(low, "stock"), low.GetProperty("lowStockCount").GetInt32()));

        _spy.Clear();
        var current = await _owner.GetAsync($"/products/{id}");
        (await _owner.PutAsync($"/products/{id}", _catalog.Body() with
        {
            NameAr = "فستان ساتان", Slug = "gown", RowVersion = Version(current.Ok().Json),
        })).Ok();
        Assert.Contains($"product:{id}", _spy.Tags);
        Assert.Equal("فستان ساتان", Text(await DetailAsync("gown"), "name"));
    }

    [Fact]
    public async Task Grandfathered_reserved_slugs_and_aliases_resolve_through_the_qualified_route()
    {
        var bestSeller = await _catalog.PublishedAsync(_catalog.Body("Legacy") with { Slug = "legacy-dress" });
        var cards = await _catalog.PublishedAsync(_catalog.Body("Moved") with { Slug = "moved-dress" });
        (await _owner.PutAsync($"/products/{Id(cards)}", _catalog.Body("Moved") with { Slug = "moved-gown", RowVersion = Version(cards) })).Ok();

        // Legacy fixtures: rows saved before the words were reserved (T003), written straight to the database.
        await _api.WithDbAsync(async db =>
        {
            await db.Products.Where(product => product.Id == Id(bestSeller))
                .ExecuteUpdateAsync(set => set.SetProperty(product => product.Slug, Slug.Create("best-sellers").Value));
            return await db.SlugRedirects.Where(redirect => redirect.Owner == SlugOwner.Product && redirect.EntityId == Id(cards))
                .ExecuteUpdateAsync(set => set.SetProperty(redirect => redirect.OldSlug, Slug.Create("cards").Value));
        });

        Assert.Equal(Id(bestSeller), Id(await DetailAsync("best-sellers")));
        var alias = await ReadAsync("cards");
        Assert.Equal(("moved-gown", JsonValueKind.Null), (Text(alias, "redirectTo"), alias.GetProperty("product").ValueKind));

        var collection = await _api.ReadPublicAsync("/products/best-sellers");
        Assert.Equal(JsonValueKind.Array, collection.GetProperty("items").ValueKind);
        Assert.False(collection.TryGetProperty("redirectTo", out _));
    }

    private Task<JsonElement> ReadAsync(string slug, string language = "ar") =>
        _api.ReadPublicAsync($"/products/by-slug/{slug}?lang={language}");

    private async Task<JsonElement> DetailAsync(string slug, string language = "ar")
    {
        var answer = await ReadAsync(slug, language);
        Assert.Equal(JsonValueKind.Null, answer.GetProperty("redirectTo").ValueKind);
        return answer.GetProperty("product");
    }

    private async Task AssertNotFoundAsync(string slug) =>
        Assert.Equal((HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND"), await _api.ReadPublicFailureAsync($"/products/by-slug/{slug}"));

    /// <summary>No cost price, no quantity cap and no stock number other than a low count anywhere in the answer (FR-002a).</summary>
    private static void AssertNothingPrivate(JsonElement answer)
    {
        foreach (var (name, value) in Walk(answer))
        {
            Assert.False(name.Contains("cost", StringComparison.OrdinalIgnoreCase), name);
            Assert.True(name == "maxDays" || !name.Contains("max", StringComparison.OrdinalIgnoreCase), name);
            Assert.False(name.Contains("quantity", StringComparison.OrdinalIgnoreCase), name);
            if (name.Contains("stock", StringComparison.OrdinalIgnoreCase) && value.ValueKind == JsonValueKind.Number)
            {
                Assert.Equal("lowStockCount", name);
                Assert.InRange(value.GetInt32(), 1, 4);
            }
        }
    }

    private static IEnumerable<(string Name, JsonElement Value)> Walk(JsonElement element) => element.ValueKind switch
    {
        JsonValueKind.Object => element.EnumerateObject().SelectMany(field => Walk(field.Value).Prepend((field.Name, field.Value))),
        JsonValueKind.Array => element.EnumerateArray().SelectMany(Walk),
        _ => [],
    };

    private static string? Text(JsonElement item, string name) => item.GetProperty(name).GetString();
}
