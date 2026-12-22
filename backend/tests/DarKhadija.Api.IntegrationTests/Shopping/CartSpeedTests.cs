using System.Diagnostics;
using System.Globalization;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Api.IntegrationTests.Search;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Shopping;

/// <summary>
/// T049: SC-001 of 009, an add to a full bag in a shop as large as the spec allows. Filling the shop takes minutes, so it runs only
/// with CART_SPEED=1, and alone. Nothing about an add is cached: each one reads the variant, its price and the bag again.
/// </summary>
public sealed class CartSpeedTests(Backing backing, ITestOutputHelper output)
{
    private const int Shoppers = 8;
    private const int Lines = 30;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task An_add_to_a_bag_of_30_lines_is_quick_in_a_shop_of_20000_products()
    {
        Assert.SkipUnless(Environment.GetEnvironmentVariable("CART_SPEED") == "1", "Set CART_SPEED=1 to measure.");
        await using var api = await AdminApi.StartAsync(backing);
        await SearchSpeedTests.FillAsync(api, await api.SignInAsOwnerAsync());

        // The last choice of a product has 8 pieces, so its line can take more. Taken from all over the shop.
        var stocked = await api.WithDbAsync(db => db.ProductVariants
            .Where(variant => variant.StockQuantity == 8).OrderBy(variant => variant.Id).Select(variant => variant.Id).ToListAsync(Token));
        Assert.True(stocked.Count > SearchSpeedTests.Products / 2);
        var step = stocked.Count / (Shoppers * Lines);
        var bags = Enumerable.Range(0, Shoppers)
            .Select(shopper => Enumerable.Range(0, Lines).Select(line => stocked[((shopper * Lines) + line) * step]).ToList()).ToList();

        var first = Stopwatch.GetTimestamp();
        (await new Shopper(api).AddAsync(stocked[1])).Ok();
        output.WriteLine($"first add of all: {Stopwatch.GetElapsedTime(first).TotalMilliseconds:0} ms");

        List<double> filling = [], adding = [], reading = [];
        foreach (var bag in bags)
        {
            var shopper = new Shopper(api);
            foreach (var variant in bag)
            {
                filling.Add(await TimeAsync(() => shopper.AddAsync(variant)));
            }

            foreach (var variant in bag)
            {
                adding.Add(await TimeAsync(() => shopper.AddAsync(variant)));
            }

            for (var read = 0; read < 10; read++)
            {
                reading.Add(await TimeAsync(() => shopper.BagAsync()));
            }

            Assert.Equal(Lines, (await shopper.CartAsync()).Length);
        }

        Report("a new line, up to the 30th", filling);
        var p95 = Report("one more piece with 30 lines in the bag", adding);
        Report("reading a bag of 30 lines", reading);

        Assert.InRange(p95, 0, 150); // SC-001
    }

    private static async Task<double> TimeAsync(Func<Task<Answer>> ask)
    {
        var start = Stopwatch.GetTimestamp();
        var answer = await ask();
        var took = Stopwatch.GetElapsedTime(start).TotalMilliseconds;
        answer.Ok();
        return took;
    }

    private double Report(string what, List<double> times)
    {
        times.Sort();
        double At(double share) => times[(int)Math.Ceiling(times.Count * share) - 1];
        output.WriteLine(string.Create(CultureInfo.InvariantCulture,
            $"{what}: {times.Count} requests, median {At(0.5):0} ms, p95 {At(0.95):0} ms, slowest {times[^1]:0} ms"));
        return At(0.95);
    }
}
