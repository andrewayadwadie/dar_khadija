using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;

namespace DarKhadija.Api.IntegrationTests.Shopping;

public sealed class CartShippingTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;
    private Shopper _shopper = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
        _shopper = new Shopper(_api);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task The_next_bag_read_uses_the_fees_and_threshold_saved_in_the_dashboard()
    {
        var (_, variant) = await _catalog.StockedAsync(10);
        (await _shopper.AddAsync(variant)).Ok();

        var initial = (await _shopper.BagAsync()).Ok().Json;
        Assert.Null(Shipping(initial).From);
        Assert.False(Shipping(initial).IsFree);

        await SaveRatesAsync(1500, 90, 50, 70);
        var estimate = (await _shopper.BagAsync()).Ok().Json;
        var subtotal = estimate.GetProperty("subtotal").GetDecimal();
        Assert.Equal((50m, false), Shipping(estimate));
        AssertProgress(estimate, 1500, 1500 - subtotal);

        await SaveRatesAsync(subtotal, 90, 80, 70);
        var free = (await _shopper.BagAsync()).Ok().Json;
        Assert.Equal((70m, true), Shipping(free));
        AssertProgress(free, subtotal, 0);

        await SaveRatesAsync(null, 90, 80, 70);
        var changed = (await _shopper.BagAsync()).Ok().Json;
        Assert.Equal((70m, false), Shipping(changed));
        AssertMissingOrNull(changed, "freeShipping");

        var empty = (await _shopper.RemoveAsync(variant)).Ok().Json;
        AssertMissingOrNull(empty, "shipping");
        AssertMissingOrNull(empty, "freeShipping");
    }

    private async Task SaveRatesAsync(decimal? threshold, params decimal[] fees)
    {
        var shipping = (await _owner.GetAsync("/settings")).Ok().Json.GetProperty("shipping");
        GovernorateBody[] governorates = [.. shipping.GetProperty("governorates").EnumerateArray()
            .Select((row, index) => index < fees.Length
                ? new GovernorateBody(row.GetProperty("id").GetInt32(), fees[index], 1, 3, IsActive: true)
                : new GovernorateBody(row.GetProperty("id").GetInt32(), ShippingFee: 10))];
        var body = new ShippingBody(threshold, Version: shipping.GetProperty("version").GetInt32())
        {
            Governorates = governorates,
        };
        (await _owner.PutAsync("/settings/shipping", body)).Ok();
    }

    private static (decimal? From, bool IsFree) Shipping(JsonElement cart)
    {
        var shipping = cart.GetProperty("shipping");
        return (shipping.TryGetProperty("from", out var from) && from.ValueKind != JsonValueKind.Null
            ? from.GetDecimal()
            : null, shipping.GetProperty("isFree").GetBoolean());
    }

    private static void AssertProgress(JsonElement cart, decimal threshold, decimal remaining)
    {
        var progress = cart.GetProperty("freeShipping");
        Assert.Equal(threshold, progress.GetProperty("threshold").GetDecimal());
        Assert.Equal(remaining, progress.GetProperty("remaining").GetDecimal());
    }

    private static void AssertMissingOrNull(JsonElement cart, string property) =>
        Assert.True(!cart.TryGetProperty(property, out var value) || value.ValueKind == JsonValueKind.Null);
}
