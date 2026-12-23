using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Api.IntegrationTests.Search;

namespace DarKhadija.Api.IntegrationTests.Shopping;

/// <summary>
/// T049: SC-001 of 009, an add to a full bag in a shop as large as the spec allows. Filling the shop takes minutes, so it runs only
/// with CART_SPEED=1, and alone. Nothing about an add is cached: each one reads the variant, its price and the bag again.
/// </summary>
public sealed class CartSpeedTests(Backing backing, ITestOutputHelper output)
{
    private const int Shoppers = 8;
    private const int Lines = 30;

    [Fact]
    public async Task An_add_to_a_bag_of_30_lines_is_quick_in_a_shop_of_20000_products()
    {
        Assert.SkipUnless(Environment.GetEnvironmentVariable("CART_SPEED") == "1", "Set CART_SPEED=1 to measure.");
        await using var api = await AdminApi.StartAsync(backing);
        await SearchSpeedTests.FillAsync(api, await api.SignInAsOwnerAsync());
        var bags = await Speed.BagsAsync(api, Shoppers, Lines);
        output.WriteLine($"first add of all: {await Speed.TimeAsync(() => new Shopper(api).AddAsync(bags[0][0])):0} ms");

        List<double> filling = [], adding = [], reading = [];
        foreach (var bag in bags)
        {
            var shopper = new Shopper(api);
            foreach (var variant in bag)
            {
                filling.Add(await Speed.TimeAsync(() => shopper.AddAsync(variant)));
            }

            foreach (var variant in bag)
            {
                adding.Add(await Speed.TimeAsync(() => shopper.AddAsync(variant)));
            }

            for (var read = 0; read < 10; read++)
            {
                reading.Add(await Speed.TimeAsync(() => shopper.BagAsync()));
            }

            Assert.Equal(Lines, (await shopper.CartAsync()).Length);
        }

        output.Report("a new line, up to the 30th", filling);
        var p95 = output.Report("one more piece with 30 lines in the bag", adding);
        output.Report("reading a bag of 30 lines", reading);

        Assert.InRange(p95, 0, 150); // SC-001
    }
}
