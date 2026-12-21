using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Catalog;

/// <summary>T024: products through the API (US2: FR-004, FR-010, FR-011, FR-012).</summary>
public sealed class ProductsTests(Backing backing) : IAsyncLifetime
{
    private readonly StorefrontSpy _storefront = new();
    private static readonly string[] NewNames = ["عيد", "eid", "mulberry", "حرير", "charcoal", "فحمي", "kaftans", "قفاطين"];

    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing, services: _storefront.Use);
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task An_incomplete_draft_is_saved_with_one_variant_and_its_sku()
    {
        var draft = await _catalog.CreateAsync(_catalog.Body() with { NameEn = null, Slug = "draft", DescriptionHtmlEn = null, Price = 0 });

        Assert.Equal("Draft", draft.GetProperty("status").GetString());
        Assert.Equal(["nameEn", "descriptionEn", "price", "image"], Strings(draft, "missingForPublish"));
        var variant = Assert.Single(draft.GetProperty("variants").EnumerateArray());
        Assert.Equal($"DK-{Id(draft)}", variant.GetProperty("sku").GetString());
        Assert.Equal(JsonValueKind.Null, draft.GetProperty("publishedAt").ValueKind);
    }

    [Fact]
    public async Task Publishing_without_the_English_name_lists_what_is_missing()
    {
        var product = await _catalog.CreateWithPictureAsync(_catalog.Body() with { NameEn = null, Slug = "no-english" });

        var answer = await _owner.PostAsync($"/products/{Id(product)}/publish");

        answer.Refused(HttpStatusCode.BadRequest, "PRODUCT_NOT_PUBLISHABLE");
        Assert.Equal(["nameEn"], Strings(answer.Json, "missing"));
        Assert.Equal("Draft", (await _owner.GetAsync($"/products/{Id(product)}")).Ok().Text("status"));
    }

    [Fact]
    public async Task Publishing_shows_it_sets_the_date_once_and_clears_its_pages()
    {
        var product = await _catalog.CreateWithPictureAsync();
        _storefront.Clear();

        var published = (await _owner.PostAsync($"/products/{Id(product)}/publish")).Ok().Json;

        Assert.Equal("Active", published.GetProperty("status").GetString());
        Assert.Equal(_api.Clock.UtcNow, published.GetProperty("publishedAt").GetDateTime().ToUniversalTime());
        Assert.Equal(["best-sellers", "catalog", $"product:{Id(product)}"], _storefront.Tags.Order());

        _api.Clock.Advance(TimeSpan.FromDays(2));
        (await _owner.RefreshAsync()).Ok();
        (await _owner.PostAsync($"/products/{Id(product)}/archive")).Ok();
        var again = (await _owner.PostAsync($"/products/{Id(product)}/publish")).Ok().Json;
        Assert.Equal(published.GetProperty("publishedAt").GetDateTime(), again.GetProperty("publishedAt").GetDateTime());
    }

    [Fact]
    public async Task A_change_from_an_old_version_is_refused_and_saves_nothing()
    {
        var product = await _catalog.CreateAsync();
        var old = Version(product);
        (await _owner.PutAsync($"/products/{Id(product)}", _catalog.Body() with { Price = 1300, RowVersion = old })).Ok();

        (await _owner.PutAsync($"/products/{Id(product)}", _catalog.Body() with { Price = 900, RowVersion = old }))
            .Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");

        Assert.Equal(1300, (await _owner.GetAsync($"/products/{Id(product)}")).Ok().Json.GetProperty("price").GetDecimal());
    }

    [Fact]
    public async Task A_changed_slug_leaves_a_redirect_and_stays_taken()
    {
        var product = await _catalog.CreateAsync();
        Assert.Equal("evening-dress", product.GetProperty("slug").GetString());

        (await _owner.PutAsync($"/products/{Id(product)}", _catalog.Body() with { Slug = "soiree", RowVersion = Version(product) })).Ok();

        Assert.True(await _api.WithDbAsync(db => db.SlugRedirects.AnyAsync(redirect =>
            redirect.Owner == SlugOwner.Product && redirect.EntityId == Id(product) && redirect.OldSlug == Slug.Create("evening-dress").Value)));
        (await _owner.PostAsync("/products", _catalog.Body() with { Slug = "evening-dress" })).Refused(HttpStatusCode.Conflict, "SLUG_TAKEN");
        Assert.Equal("evening-dress-2", (await _catalog.CreateAsync()).GetProperty("slug").GetString());
    }

    [Theory]
    [InlineData("best-sellers")]
    [InlineData("cards")]
    public async Task A_reserved_slug_cannot_be_assigned_to_a_product(string reserved)
    {
        var body = _catalog.Body() with { Slug = reserved };
        var create = await _owner.PostAsync("/products", body);
        create.Refused(HttpStatusCode.BadRequest, "SLUG_INVALID");
        Assert.True(create.Json.GetProperty("errors").TryGetProperty("slug", out _));

        var product = await _catalog.CreateAsync();
        var update = await _owner.PutAsync($"/products/{Id(product)}", body with { RowVersion = Version(product) });
        update.Refused(HttpStatusCode.BadRequest, "SLUG_INVALID");
        Assert.True(update.Json.GetProperty("errors").TryGetProperty("slug", out _));
        Assert.Equal("evening-dress", (await _owner.GetAsync($"/products/{Id(product)}")).Ok().Text("slug"));
    }

    [Theory]
    [InlineData("Best sellers", "best-sellers")]
    [InlineData("Cards", "cards")]
    public async Task Products_with_generated_slugs_skip_reserved_words(string name, string reserved)
    {
        var created = await _catalog.CreateAsync(_catalog.Body(name));
        Assert.Equal($"{reserved}-2", created.GetProperty("slug").GetString());

        var duplicate = (await _owner.PostAsync($"/products/{Id(created)}/duplicate")).Ok();
        Assert.Equal($"{reserved}-3", duplicate.Text("slug"));
    }

    [Theory]
    [InlineData("best-sellers")]
    [InlineData("cards")]
    public async Task A_product_can_keep_its_reserved_slug_and_leaves_a_redirect_when_renamed(string reserved)
    {
        var product = await _catalog.CreateAsync();
        var id = Id(product);
        var legacySlug = Slug.Create(reserved).Value;
        await _api.WithDbAsync(db => db.Products.Where(row => row.Id == id)
            .ExecuteUpdateAsync(setters => setters.SetProperty(row => row.Slug, legacySlug)));

        var current = (await _owner.GetAsync($"/products/{id}")).Ok().Json;
        var body = _catalog.Body() with { Slug = reserved, Price = 1300, RowVersion = Version(current) };
        var kept = (await _owner.PutAsync($"/products/{id}", body)).Ok().Json;
        Assert.Equal(reserved, kept.GetProperty("slug").GetString());
        Assert.Equal(1300, kept.GetProperty("price").GetDecimal());

        var renamed = (await _owner.PutAsync($"/products/{id}", body with { Slug = "soiree", RowVersion = Version(kept) })).Ok().Json;
        Assert.Equal("soiree", renamed.GetProperty("slug").GetString());
        Assert.True(await _api.WithDbAsync(db => db.SlugRedirects.AnyAsync(redirect =>
            redirect.Owner == SlugOwner.Product && redirect.EntityId == id && redirect.OldSlug == legacySlug)));

        (await _owner.PutAsync($"/products/{id}", body with { RowVersion = Version(renamed) }))
            .Refused(HttpStatusCode.BadRequest, "SLUG_INVALID");
    }

    [Fact]
    public async Task A_sku_of_another_product_is_refused()
    {
        var first = await _catalog.CreateAsync();
        var second = await _catalog.CreateAsync(_catalog.Body("Day dress"));
        var taken = first.GetProperty("variants")[0].GetProperty("sku").GetString();

        (await _owner.PutAsync($"/products/{Id(second)}/variants", new VariantsBody(Version(second), [], [], [new(null, null, 1, Sku: taken)])))
            .Refused(HttpStatusCode.Conflict, "SKU_TAKEN");
    }

    [Fact]
    public async Task A_delete_only_marks_it_and_frees_its_slug()
    {
        var product = await _catalog.CreateAsync();

        (await _owner.DeleteAsync($"/products/{Id(product)}")).Ok();

        (await _owner.GetAsync($"/products/{Id(product)}")).Refused(HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND");
        Assert.True(await _api.WithDbAsync(db => db.Products.IgnoreQueryFilters().Where(row => row.Id == Id(product)).Select(row => row.IsDeleted).SingleAsync()));
        Assert.Equal("evening-dress", (await _catalog.CreateAsync()).GetProperty("slug").GetString());
    }

    [Fact]
    public async Task A_category_with_a_product_cannot_be_deleted()
    {
        await _catalog.CreateAsync();

        (await _owner.DeleteAsync($"/categories/{_catalog.CategoryId}")).Refused(HttpStatusCode.Conflict, "CATEGORY_HAS_PRODUCTS");
    }

    [Fact]
    public async Task Descriptions_are_saved_without_scripts_handlers_or_javascript_links()
    {
        const string Unsafe = """<p onclick="steal()">Soft</p><script>alert(1)</script><a href="javascript:alert(2)">more</a>""";

        var product = await _catalog.CreateAsync(_catalog.Body() with { DescriptionHtmlAr = Unsafe, DescriptionHtmlEn = Unsafe });

        foreach (var field in new[] { "descriptionHtmlAr", "descriptionHtmlEn" })
        {
            var saved = product.GetProperty(field).GetString()!;
            Assert.Contains("Soft", saved, StringComparison.Ordinal);
            Assert.DoesNotContain("script", saved, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("onclick", saved, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("javascript:", saved, StringComparison.OrdinalIgnoreCase);
        }
    }

    [Fact]
    public async Task Only_admins_who_may_change_the_catalogue_see_the_cost_price()
    {
        var product = await _catalog.CreateAsync(_catalog.Body() with { CostPrice = 450 });
        await _api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
        await _api.AddAdminAsync("manager@example.com", AdminRole.Manager);

        Assert.Equal(450, (await _owner.GetAsync($"/products/{Id(product)}")).Ok().Json.GetProperty("costPrice").GetDecimal());
        var manager = await _api.SignInAsync("manager@example.com");
        Assert.Equal(450, (await manager.GetAsync($"/products/{Id(product)}")).Ok().Json.GetProperty("costPrice").GetDecimal());
        var staff = await _api.SignInAsync("staff@example.com");
        var seen = (await staff.GetAsync($"/products/{Id(product)}")).Ok();
        Assert.Equal(JsonValueKind.Null, seen.Json.GetProperty("costPrice").ValueKind);
        Assert.DoesNotContain("450", seen.Body, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Orders_staff_may_read_products_but_not_change_them()
    {
        var product = await _catalog.CreateAsync();
        await _api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
        var staff = await _api.SignInAsync("staff@example.com");

        (await staff.GetAsync($"/products/{Id(product)}")).Ok();
        (await staff.PostAsync("/products", _catalog.Body())).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
        (await staff.PutAsync($"/products/{Id(product)}", _catalog.Body() with { RowVersion = Version(product) })).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
        (await staff.PostAsync($"/products/{Id(product)}/publish")).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
        (await staff.DeleteAsync($"/products/{Id(product)}")).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
    }

    [Fact]
    public async Task Renaming_a_tag_colour_material_or_category_updates_the_search_text()
    {
        var tag = Id((await _owner.PostAsync("/lookups/tags", new LookupBody("مجموعة رمضان", "Ramadan edit"))).Ok().Json);
        var material = await _catalog.LookupAsync("materials");
        var color = await _catalog.LookupAsync("colors");
        var product = await _catalog.CreateAsync(_catalog.Body() with { TagIds = [tag], MaterialId = material });
        (await _owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(Version(product), [color], [], [new(color, null, 2)]))).Ok();
        Assert.Contains("ramadan", await SearchTextAsync(Id(product)), StringComparison.Ordinal);

        (await _owner.PutAsync($"/lookups/tags/{tag}", new LookupBody("عيد", "Eid edit"))).Ok();
        (await _owner.PutAsync($"/lookups/materials/{material}", new LookupBody("حرير طبيعي", "Mulberry silk"))).Ok();
        (await _owner.PutAsync($"/lookups/colors/{color}", new LookupBody("فحمي", "Charcoal", Hex: "#36454F"))).Ok();
        (await _owner.PutAsync($"/categories/{_catalog.CategoryId}", new CategoryBody("قفاطين", "Kaftans"))).Ok();

        var text = await SearchTextAsync(Id(product));
        Assert.DoesNotContain("ramadan", text, StringComparison.Ordinal);
        Assert.All(NewNames, word => Assert.Contains(word, text.Split(' ')));
    }

    [Fact]
    public async Task Values_over_the_limits_are_refused_and_name_the_field()
    {
        var body = _catalog.Body();
        (string Field, ProductBody Body)[] limits =
        [
            ("nameAr", body with { NameAr = new string('ف', Product.MaxNameLength + 1) }),
            ("shortDescriptionEn", body with { ShortDescriptionEn = new string('a', Product.MaxShortDescriptionLength + 1) }),
            ("seoTitleAr", body with { SeoTitleAr = new string('ع', Product.MaxSeoTitleLength + 1) }),
            ("weightGrams", body with { WeightGrams = Product.MaxWeightGrams + 1 }),
            ("price", body with { Price = 10.005m }),
            ("videoUrl", body with { VideoUrl = "javascript:alert(1)" }),
        ];
        foreach (var (field, tooMuch) in limits)
        {
            var answer = await _owner.PostAsync("/products", tooMuch);

            answer.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
            Assert.True(answer.Json.GetProperty("errors").TryGetProperty(field, out _), $"{field}: {answer.Body}");
        }

        (await _owner.PostAsync("/products", _catalog.Body() with { CompareAtPrice = 1000 })).Refused(HttpStatusCode.BadRequest, "COMPARE_PRICE_INVALID");
        var missingCategory = await _owner.PostAsync("/products", _catalog.Body() with { CategoryId = 999 });
        missingCategory.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.True(missingCategory.Json.GetProperty("errors").TryGetProperty("categoryId", out _), missingCategory.Body);
    }

    [Fact]
    public async Task A_missing_product_is_not_found()
    {
        (await _owner.GetAsync("/products/999")).Refused(HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND");
        (await _owner.PostAsync("/products/999/publish")).Refused(HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND");
        (await _owner.DeleteAsync("/products/999")).Refused(HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND");
    }

    private Task<string> SearchTextAsync(int id) =>
        _api.WithDbAsync(db => db.Products.Where(row => row.Id == id).Select(row => row.SearchText).SingleAsync());

    private static List<string?> Strings(JsonElement item, string name) =>
        [.. item.GetProperty(name).EnumerateArray().Select(value => value.GetString())];
}
