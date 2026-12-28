using System.Diagnostics;
using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Api.IntegrationTests.Search;

namespace DarKhadija.Api.IntegrationTests.Seo;

public sealed class SitemapTests(Backing backing, ITestOutputHelper output)
{
    private const string Index = "/seo/sitemap";
    private const string Products = Index + "/products?page=";

    [Fact]
    public async Task An_empty_shop_has_no_parts_for_products_and_rejects_invalid_page_numbers()
    {
        await using var api = await AdminApi.StartAsync(backing);
        var index = await api.ReadPublicAsync(Index);
        Assert.Empty(index.GetProperty("categories").EnumerateArray());
        Assert.Empty(index.GetProperty("pages").EnumerateArray());
        Assert.Equal(0, index.GetProperty("productPages").GetInt32());
        Assert.Empty((await api.ReadPublicAsync(Products + "1")).EnumerateArray());
        foreach (var page in new[] { "0", "-1", "2147483647" })
        {
            Assert.Equal(HttpStatusCode.BadRequest, (await api.ReadPublicFailureAsync(Products + page)).Status);
        }
    }

    [Fact]
    public async Task Only_visible_addresses_with_their_public_dates()
    {
        await using var api = await AdminApi.StartAsync(backing);
        var owner = await api.SignInAsOwnerAsync();
        var catalog = await CatalogSetup.StartAsync(owner);
        await catalog.PublishedAsync(catalog.Body() with { Slug = "evening" });
        await catalog.CreateAsync(catalog.Body("Draft"));
        (await owner.PostAsync("/categories", new CategoryBody("سهرة", "Child", ParentId: catalog.CategoryId))).Ok();
        var draft = new PageBody("من نحن", "About", "<p>قصتنا</p>", "<p>Our story</p>",
            """{"type":"doc"}""", """{"type":"doc"}""", Version: (await owner.GetAsync("/pages/about")).Text("version"));
        var saved = (await owner.PutAsync("/pages/about/draft", draft)).Ok();
        Assert.Empty((await api.ReadPublicAsync(Index)).GetProperty("pages").EnumerateArray());
        (await owner.PostAsync("/pages/about/publish", new { version = saved.Text("version") })).Ok();
        var index = await api.ReadPublicAsync(Index);
        Assert.Equal(1, index.GetProperty("productPages").GetInt32());
        var page = Assert.Single(index.GetProperty("pages").EnumerateArray());
        Assert.Equal("about", page.GetProperty("key").GetString());
        Assert.Equal(api.Clock.UtcNow, page.GetProperty("updatedAt").GetDateTime());
        Assert.Equal(["dresses", "child"], index.GetProperty("categories").EnumerateArray().Select(row => row.GetProperty("slug").GetString()));
        Assert.Equal(api.Clock.UtcNow, index.GetProperty("categories")[0].GetProperty("updatedAt").GetDateTime());
        var product = Assert.Single((await api.ReadPublicAsync(Products + "1")).EnumerateArray());
        Assert.Equal("evening", product.GetProperty("slug").GetString());
        Assert.Equal(api.Clock.UtcNow, product.GetProperty("updatedAt").GetDateTime());
        Assert.Empty((await api.ReadPublicAsync(Products + "2")).EnumerateArray());

        (await owner.PutAsync($"/categories/{catalog.CategoryId}", new CategoryBody("فساتين", "Dresses", IsActive: false))).Ok();
        var hidden = await api.ReadPublicAsync(Index);
        Assert.Empty(hidden.GetProperty("categories").EnumerateArray());
        Assert.Equal(0, hidden.GetProperty("productPages").GetInt32());
        Assert.Empty((await api.ReadPublicAsync(Products + "1")).EnumerateArray());
    }

    [Fact]
    public async Task Twenty_thousand_products_in_two_distinct_parts_under_one_second()
    {
        Assert.SkipUnless(Environment.GetEnvironmentVariable("SITEMAP_SPEED") == "1", "Set SITEMAP_SPEED=1 to measure.");
        await using var api = await AdminApi.StartAsync(backing);
        await SearchSpeedTests.FillAsync(api, await api.SignInAsOwnerAsync());
        var start = Stopwatch.GetTimestamp();
        var index = await api.ReadPublicAsync(Index);
        var first = await api.ReadPublicAsync(Products + "1");
        var second = await api.ReadPublicAsync(Products + "2");
        var elapsed = Stopwatch.GetElapsedTime(start);
        output.WriteLine($"Index and both parts in {elapsed.TotalMilliseconds:0} ms");
        Assert.Equal(2, index.GetProperty("productPages").GetInt32());
        Assert.Equal(10000, first.GetArrayLength());
        Assert.Equal(10000, second.GetArrayLength());
        Assert.Equal(20000, first.EnumerateArray().Concat(second.EnumerateArray())
            .Select(row => row.GetProperty("slug").GetString()).Distinct().Count());
        Assert.True(elapsed < TimeSpan.FromSeconds(1));
    }
}
