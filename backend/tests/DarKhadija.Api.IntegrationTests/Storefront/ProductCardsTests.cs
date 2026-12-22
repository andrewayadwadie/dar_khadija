using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Storefront.Products;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Storefront;

/// <summary>007 T045: GET /products/cards?ids=, the cards of the "Recently viewed" row (US6, FR-007).</summary>
public sealed class ProductCardsTests(Backing backing) : IAsyncLifetime
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
    };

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
    public async Task Cards_keep_the_asked_order_and_leave_out_unknown_and_hidden_products()
    {
        var first = Id(await _catalog.PublishedAsync(_catalog.Body("First")));
        var second = Id(await _catalog.PublishedAsync(_catalog.Body("Second")));
        var third = Id(await _catalog.PublishedAsync(_catalog.Body("Third")));
        var draft = Id(await _catalog.CreateAsync(_catalog.Body("Draft")));
        var archived = Id(await _catalog.PublishedAsync(_catalog.Body("Archived")));
        (await _owner.PostAsync($"/products/{archived}/archive")).Ok();

        var cards = await CardsAsync($"{third},{draft},{first},999999,{archived},{second},{first}", "en");
        Assert.Equal([third, first, second], cards.Select(card => card.Id));
        Assert.Equal(["Third", "First", "Second"], cards.Select(card => card.Name));
        Assert.Equal("فستان سهرة", Assert.Single(await CardsAsync($"{first}")).Name);
        Assert.Empty(await CardsAsync($"{draft},999999"));

        var answer = await _api.ReadPublicAsync($"/products/cards?ids={first}");
        Assert.False(answer[0].TryGetProperty("costPrice", out _));
    }

    [Theory]
    [InlineData("")]
    [InlineData("1,,2")]
    [InlineData("1,x")]
    [InlineData("1.5")]
    [InlineData("0")]
    [InlineData("-3")]
    [InlineData("1,2,3,4,5,6,7,8,9,10,11,12,13")]
    [InlineData("99999999999")]
    public async Task Bad_or_too_many_ids_are_refused(string ids) =>
        Assert.Equal((HttpStatusCode.BadRequest, "VALIDATION_FAILED"),
            await _api.ReadPublicFailureAsync($"/products/cards?ids={Uri.EscapeDataString(ids)}"));

    [Fact]
    public async Task No_ids_are_refused() =>
        Assert.Equal((HttpStatusCode.BadRequest, "VALIDATION_FAILED"), await _api.ReadPublicFailureAsync("/products/cards"));

    [Fact]
    public async Task Twelve_ids_are_allowed() =>
        Assert.Empty(await CardsAsync(string.Join(',', Enumerable.Range(900_001, 12))));

    [Fact]
    public async Task A_grandfathered_cards_slug_keeps_its_page_and_the_batch_route_keeps_its_cards()
    {
        var legacy = Id(await _catalog.PublishedAsync(_catalog.Body("Legacy") with { Slug = "legacy-dress" }));
        await _api.WithDbAsync(db => db.Products.Where(product => product.Id == legacy)
            .ExecuteUpdateAsync(set => set.SetProperty(product => product.Slug, Slug.Create("cards").Value)));

        Assert.Equal(legacy, Assert.Single(await CardsAsync($"{legacy}")).Id);
        var detail = await _api.ReadPublicAsync("/products/by-slug/cards");
        Assert.Equal(legacy, Id(detail.GetProperty("product")));
    }

    [Fact]
    public async Task A_grandfathered_cards_alias_still_redirects_and_the_batch_route_keeps_its_cards()
    {
        var moved = await _catalog.PublishedAsync(_catalog.Body("Moved") with { Slug = "moved-dress" });
        (await _owner.PutAsync($"/products/{Id(moved)}", _catalog.Body("Moved") with
        {
            Slug = "moved-gown", RowVersion = Version(moved),
        })).Ok();
        await _api.WithDbAsync(db => db.SlugRedirects
            .Where(redirect => redirect.Owner == SlugOwner.Product && redirect.EntityId == Id(moved))
            .ExecuteUpdateAsync(set => set.SetProperty(redirect => redirect.OldSlug, Slug.Create("cards").Value)));

        Assert.Equal(Id(moved), Assert.Single(await CardsAsync($"{Id(moved)}")).Id);
        var alias = await _api.ReadPublicAsync("/products/by-slug/cards");
        Assert.Equal("moved-gown", alias.GetProperty("redirectTo").GetString());
    }

    private async Task<List<ProductCardView>> CardsAsync(string ids, string language = "ar") =>
        (await _api.ReadPublicAsync($"/products/cards?ids={ids}&lang={language}")).Deserialize<List<ProductCardView>>(Json)!;
}
