using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Storefront.Products;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Storefront;

public sealed class ProductCardTests(Backing backing) : IAsyncLifetime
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
    public async Task Pictures_and_distinct_colours_are_bounded_ordered_and_localized()
    {
        var product = await _catalog.CreateAsync(_catalog.Body() with { CostPrice = 721, CompareAtPrice = 1800 });
        var id = Id(product);
        var colors = (await _owner.GetAsync("/lookups/colors")).Ok().Json.EnumerateArray().Take(6).Select(Id).Reverse().ToList();
        int[] sizes = [await _catalog.LookupAsync("sizes"), await _catalog.LookupAsync("sizes", 1)];
        var rows = colors.SelectMany(color => sizes.Select(size => new VariantRowBody(color, size, 3))).ToList();
        (await _owner.PutAsync($"/products/{id}/variants", new VariantsBody(Version(product), colors, sizes, rows))).Ok();
        var pictures = (await _owner.UploadManyAsync($"/products/{id}/images",
            [.. Enumerable.Range(1, 6).Select(index => ($"{index}.png", Pictures.Png(40 + index, 60), "image/png"))])).Ok().Json;
        var images = pictures.GetProperty("images").EnumerateArray().Reverse().ToList();
        (await _owner.PutAsync($"/products/{id}/images/order", new ImageOrderBody(Version(pictures), [.. images.Select(Id)]))).Ok();
        (await _owner.PatchAsync($"/products/{id}/images/{Id(images[0])}", new ImageDescriptionBody("الواجهة", "Front", null))).Ok();
        (await _owner.PostAsync($"/products/{id}/publish")).Ok();

        var ar = await ReadAsync(id);
        var en = await ReadAsync(id, Language.En);
        Assert.Equal(("فستان سهرة", "فساتين", "الواجهة", "أسود"), (ar.Name, ar.CategoryName, ar.Images[0].Alt, ar.Colors[0].Name));
        Assert.Equal(("Evening dress", "Dresses", "Front", "Black"), (en.Name, en.CategoryName, en.Images[0].Alt, en.Colors[0].Name));
        Assert.Equal(images.Take(5).Select(image => image.GetProperty("url").GetString()), ar.Images.Select(image => image.Url));
        Assert.Equal((46, 60), (ar.Images[0].Width, ar.Images[0].Height));
        Assert.StartsWith("data:image/", ar.Images[0].Lqip, StringComparison.Ordinal);
        Assert.Equal(["Black", "White", "Beige", "Rose"], en.Colors.Select(color => color.Name));
        Assert.Equal(2, ar.MoreColors);
        Assert.Equal([ProductBadge.Sale], ar.Badges);
        Assert.Null(ar.LowStockLeft);
        Assert.Equal(33, ar.DiscountPercent);
        Assert.True(ar.InStock);
        Assert.True(ar.HasVariants);
        Assert.Null(ar.DefaultVariantId);
        var json = JsonSerializer.Serialize(ar, JsonSerializerOptions.Web);
        Assert.DoesNotContain("costPrice", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("stockQuantity", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("variants\":[", json, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Low_stock_shows_the_total_left_and_at_most_two_badges_in_priority_order()
    {
        var product = await _catalog.CreateWithPictureAsync(_catalog.Body() with
        {
            CostPrice = 721,
            CompareAtPrice = 1800,
            NewUntil = new DateOnly(2026, 12, 31),
        });
        var id = Id(product);
        int[] sizes = [await _catalog.LookupAsync("sizes"), await _catalog.LookupAsync("sizes", 1)];
        (await _owner.PutAsync($"/products/{id}/variants", new VariantsBody(Version(product), [], sizes,
            [new(null, sizes[0], 1), new(null, sizes[1], 2)]))).Ok();
        (await _owner.PostAsync($"/products/{id}/publish")).Ok();

        var card = await ReadAsync(id);
        Assert.Equal([ProductBadge.Sale, ProductBadge.LowStock], card.Badges);
        Assert.Equal(3, card.LowStockLeft);
        var json = JsonSerializer.Serialize(card, JsonSerializerOptions.Web);
        Assert.DoesNotContain("costPrice", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("stockQuantity", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("\"quantity\"", json, StringComparison.OrdinalIgnoreCase);

        var current = (await _owner.GetAsync($"/products/{id}")).Ok().Json;
        var variant = Id(current.GetProperty("variants")[1]);
        (await _owner.PostAsync($"/variants/{variant}/stock-adjust", new { change = 38, reason = "Restock", note = (string?)null })).Ok();
        var restocked = await ReadAsync(id);
        Assert.Equal([ProductBadge.Sale, ProductBadge.New], restocked.Badges);
        Assert.Null(restocked.LowStockLeft);
    }

    [Fact]
    public async Task Only_an_available_choice_can_be_the_default_and_new_ends_at_Cairo_midnight()
    {
        var product = await _catalog.PublishedAsync(_catalog.Body() with { NewUntil = new DateOnly(2026, 12, 20) });
        var id = Id(product);
        var soldOut = await ReadAsync(id);
        Assert.False(soldOut.InStock);
        Assert.False(soldOut.HasVariants);
        Assert.Null(soldOut.DefaultVariantId);
        Assert.Equal([ProductBadge.SoldOut, ProductBadge.New], soldOut.Badges);
        Assert.Null(soldOut.LowStockLeft);

        var saved = (await _owner.PutAsync($"/products/{id}/variants",
            new VariantsBody(Version(product), [], [], [new(null, null, 5)]))).Ok().Json;
        var card = await ReadAsync(id, hour: 22);
        Assert.True(card.InStock);
        Assert.False(card.HasVariants);
        Assert.Equal(Id(saved.GetProperty("variants")[0]), card.DefaultVariantId);
        Assert.Empty(card.Badges);
    }

    private async Task<ProductCardView> ReadAsync(int id, Language language = Language.Ar, int hour = 21)
    {
        var utc = new DateTime(2026, 12, 20, hour, 59, 0, DateTimeKind.Utc);
        var cards = await _api.WithDbAsync(db => ProductCard.ReadAsync(db, [id], language, utc, TestContext.Current.CancellationToken));
        return cards[id];
    }
}
