using System.Net;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions.Auth;
using Microsoft.Extensions.DependencyInjection;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Shopping;

/// <summary>T004: adding to the bag, checked by the server as it is saved (009, FR-003, FR-009).</summary>
public sealed class CartWriteTests(Backing backing) : IAsyncLifetime
{
    private readonly FakeOtpSender _messages = new();
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;
    private Shopper _shopper = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing, services: services => services.AddSingleton<IOtpSender>(_messages));
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
        _shopper = new Shopper(_api);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Adding_again_sums_the_pieces_of_the_line()
    {
        var (_, first) = await _catalog.StockedAsync(40, "First dress");
        var (_, second) = await _catalog.StockedAsync(40, "Second dress");

        var added = (await _shopper.AddAsync(first, 2)).Ok();
        Assert.Equal("no-store", added.CacheControl);
        Assert.Equal((first, 2, 2), Line(added));
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        Assert.Equal((second, 1, 3), Line((await _shopper.AddAsync(second)).Ok()));
        Assert.Equal((first, 5, 6), Line((await _shopper.AddAsync(first, 3)).Ok()));

        Assert.Equal([(second, 1), (first, 5)], await _shopper.CartAsync());
    }

    [Fact]
    public async Task A_total_above_the_stock_is_refused_without_a_number_and_leaves_the_line()
    {
        var (_, variant) = await _catalog.StockedAsync(6);
        (await _shopper.AddAsync(variant, 4)).Ok();

        var refused = await _shopper.AddAsync(variant, 3);

        refused.Refused(HttpStatusCode.Conflict, "OUT_OF_STOCK");
        AssertNoNumber(refused);
        Assert.Equal([(variant, 4)], await _shopper.CartAsync());
        (await _shopper.AddAsync(variant, 2)).Ok();
    }

    [Fact]
    public async Task A_line_stops_at_ten_pieces()
    {
        var (_, plenty) = await _catalog.StockedAsync(40, "Plenty dress");
        var (_, few) = await _catalog.StockedAsync(3, "Few dress");
        (await _shopper.AddAsync(plenty, 9)).Ok();

        (await _shopper.AddAsync(plenty, 2)).Refused(HttpStatusCode.Conflict, "CART_LIMIT_QUANTITY");
        (await _shopper.AddAsync(few, 11)).Refused(HttpStatusCode.Conflict, "CART_LIMIT_QUANTITY");
        (await _shopper.AddAsync(plenty, int.MaxValue)).Refused(HttpStatusCode.Conflict, "CART_LIMIT_QUANTITY");

        Assert.Equal([(plenty, 9)], await _shopper.CartAsync());
        Assert.Equal((plenty, 10, 10), Line((await _shopper.AddAsync(plenty)).Ok()));
    }

    /// <summary>T016 (011, FR-012): "Buy now", back, and "Buy now" again must not buy two.</summary>
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task At_least_fills_the_line_and_never_adds_to_one_that_has_enough(bool signedIn)
    {
        if (signedIn)
        {
            await _shopper.SignInAsync(_api, _messages);
        }

        var (product, variant) = await _catalog.StockedAsync(8);
        Assert.Equal((variant, 1, 1), Line((await _shopper.AddAtLeastAsync(variant)).Ok()));
        Assert.Equal((variant, 1, 1), Line((await _shopper.AddAtLeastAsync(variant)).Ok()));
        Assert.Equal((variant, 3, 3), Line((await _shopper.AddAtLeastAsync(variant, 3)).Ok()));
        Assert.Equal((variant, 3, 3), Line((await _shopper.AddAtLeastAsync(variant, 2)).Ok()));
        Assert.Equal((variant, 4, 4), Line((await _shopper.AddAsync(variant)).Ok()));

        (await _shopper.AddAtLeastAsync(variant, 9)).Refused(HttpStatusCode.Conflict, "OUT_OF_STOCK");
        (await _shopper.AddAtLeastAsync(variant, 11)).Refused(HttpStatusCode.Conflict, "CART_LIMIT_QUANTITY");
        (await _shopper.AddAtLeastAsync(variant, 0)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

        // Two of her four are left. One piece can still be bought, so the bag says what changed, not this button.
        await _catalog.AdjustStockAsync(variant, -6);
        Assert.Equal((variant, 4, 4), Line((await _shopper.AddAtLeastAsync(variant)).Ok()));
        await _catalog.AdjustStockAsync(variant, -2);
        (await _shopper.AddAtLeastAsync(variant)).Refused(HttpStatusCode.Conflict, "OUT_OF_STOCK");
        (await _owner.PostAsync($"/products/{product}/archive")).Ok();
        (await _shopper.AddAtLeastAsync(variant)).Refused(HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND");
        Assert.Equal([(variant, 4)], await _shopper.CartAsync());
    }

    [Fact]
    public async Task At_least_cannot_make_a_31st_line()
    {
        var variants = await _catalog.ThirtyOneVariantsAsync();
        await _shopper.ImportAsync([], [.. variants[..30].Select(variant => (variant, 1))]);

        (await _shopper.AddAtLeastAsync(variants[30])).Refused(HttpStatusCode.Conflict, "CART_LIMIT_LINES");
        (await _shopper.AddAtLeastAsync(variants[0])).Ok();
    }

    [Fact]
    public async Task The_stock_is_read_live_and_not_from_a_cached_page()
    {
        var (product, variant) = await _catalog.StockedAsync(6);
        await _api.ReadPublicAsync($"/products/{product}/variants/availability");
        await _api.SaveAsync(async db =>
        {
            // Straight to the database, so nothing clears the cached answer.
            (await db.ProductVariants.FindAsync([variant], TestContext.Current.CancellationToken))!
                .AdjustStock(-5, Domain.Catalog.StockReason.Correction, null);
            return await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        });

        (await _shopper.AddAsync(variant, 2)).Refused(HttpStatusCode.Conflict, "OUT_OF_STOCK");
        (await _shopper.AddAsync(variant)).Ok();
    }

    [Fact]
    public async Task The_31st_line_is_refused_but_the_30_can_still_grow()
    {
        var variants = await _catalog.ThirtyOneVariantsAsync();
        foreach (var variant in variants[..30])
        {
            (await _shopper.AddAsync(variant)).Ok();
        }

        (await _shopper.AddAsync(variants[30])).Refused(HttpStatusCode.Conflict, "CART_LIMIT_LINES");

        Assert.Equal((variants[0], 2, 31), Line((await _shopper.AddAsync(variants[0])).Ok()));
        Assert.Equal(30, (await _shopper.CartAsync()).Length);
    }

    [Fact]
    public async Task Two_adds_at_once_keep_both_pieces()
    {
        var (_, variant) = await _catalog.StockedAsync(40);
        (await _shopper.AddAsync(variant, 2)).Ok();

        for (var round = 0; round < 4; round++)
        {
            await Task.WhenAll(AddOneAsync(), AddOneAsync());
        }

        Assert.Equal([(variant, 10)], await _shopper.CartAsync());

        async Task AddOneAsync() => (await new Shopper(_api) { GuestId = _shopper.GuestId }.AddAsync(variant)).Ok();
    }

    [Fact]
    public async Task Hidden_products_and_unknown_variants_are_not_found()
    {
        var draft = await _catalog.CreateAsync();
        var (archived, archivedVariant) = await _catalog.StockedAsync(4, "Archived dress");
        (await _owner.PostAsync($"/products/{archived}/archive")).Ok();

        foreach (var variant in new[] { Id(draft.GetProperty("variants")[0]), archivedVariant, int.MaxValue })
        {
            (await _shopper.AddAsync(variant)).Refused(HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND");
        }
    }

    [Fact]
    public async Task Variants_that_are_off_retired_or_sold_out_are_out_of_stock()
    {
        var (_, onSale, off, retired) = await _catalog.MixedAsync();
        var (_, soldOut) = await _catalog.StockedAsync(0, "Sold out dress");

        foreach (var variant in new[] { off, retired, soldOut })
        {
            var refused = await _shopper.AddAsync(variant);
            refused.Refused(HttpStatusCode.Conflict, "OUT_OF_STOCK");
            AssertNoNumber(refused);
        }

        (await _shopper.AddAsync(onSale)).Ok();
    }

    [Fact]
    public async Task Malformed_adds_are_validation_failures()
    {
        var (_, variant) = await _catalog.StockedAsync(4);

        (await _shopper.AddAsync(variant, 0)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _shopper.AddAsync(variant, -2)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _shopper.AddAsync(0)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _shopper.SendAsync(HttpMethod.Post, "/cart/items", new { variantId = variant }))
            .Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    [Fact]
    public async Task Without_redis_the_bag_is_unavailable_and_the_shop_still_answers()
    {
        var parts = backing.Redis.Split(',')[0].Split(':');
        using var forwarder = new TcpForwarder($"{parts[0]},{parts[1]}");
        forwarder.Open();
        await using var api = await AdminApi.StartAsync(backing, $"127.0.0.1:{forwarder.Port},connectTimeout=500");
        var (product, variant) = await (await CatalogSetup.StartAsync(await api.SignInAsOwnerAsync())).StockedAsync(8);
        var shopper = new Shopper(api);
        (await shopper.AddAsync(variant)).Ok();
        forwarder.Close();

        (await shopper.AddAsync(variant)).Refused(HttpStatusCode.ServiceUnavailable, "SERVICE_UNAVAILABLE");
        (await new Shopper(api).AddAsync(variant)).Refused(HttpStatusCode.ServiceUnavailable, "SERVICE_UNAVAILABLE");
        (await shopper.SaveFavoriteAsync(product)).Refused(HttpStatusCode.ServiceUnavailable, "SERVICE_UNAVAILABLE");
        (await shopper.SendAsync(HttpMethod.Get, "/shopper")).Refused(HttpStatusCode.ServiceUnavailable, "SERVICE_UNAVAILABLE");
        await api.ReadPublicAsync($"/products/{product}/variants/availability");
    }

    private static (int VariantId, int Quantity, int ItemsCount) Line(Answer added) => (
        added.Json.GetProperty("variantId").GetInt32(),
        added.Json.GetProperty("quantity").GetInt32(),
        added.Json.GetProperty("itemsCount").GetInt32());

    private static void AssertNoNumber(Answer refused)
    {
        Assert.All(refused.Json.EnumerateObject(), field =>
            Assert.True(field.Name is "type" or "title" or "status" or "detail" or "code" or "traceId" or "instance", field.Name));
        Assert.DoesNotMatch(@"\d", refused.Text("detail") ?? "");
    }
}
