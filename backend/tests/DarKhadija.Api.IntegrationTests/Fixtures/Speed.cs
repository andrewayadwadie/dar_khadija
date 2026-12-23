using System.Diagnostics;
using System.Globalization;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>What the opt-in speed tests of the bag and of signing in share.</summary>
internal static class Speed
{
    /// <summary>Different full bags, from all over a shop that <c>SearchSpeedTests.FillAsync</c> filled. Each piece has 8 in stock.</summary>
    public static async Task<List<List<int>>> BagsAsync(AdminApi api, int shoppers, int lines)
    {
        // The last choice of a product has 8 pieces, so its line can take more.
        var stocked = await api.WithDbAsync(db => db.ProductVariants
            .Where(variant => variant.StockQuantity == 8).OrderBy(variant => variant.Id).Select(variant => variant.Id)
            .ToListAsync(TestContext.Current.CancellationToken));
        var step = stocked.Count / (shoppers * lines);
        Assert.True(step > 1, $"Only {stocked.Count} variants for {shoppers} bags of {lines} lines.");
        return [.. Enumerable.Range(0, shoppers).Select(shopper =>
            Enumerable.Range(0, lines).Select(line => stocked[((shopper * lines) + line) * step]).ToList())];
    }

    public static async Task<double> TimeAsync(Func<Task<Answer>> ask)
    {
        var start = Stopwatch.GetTimestamp();
        var answer = await ask();
        var took = Stopwatch.GetElapsedTime(start).TotalMilliseconds;
        answer.Ok();
        return took;
    }

    /// <summary>Writes the times down and gives the 95th percentile back.</summary>
    public static double Report(this ITestOutputHelper output, string what, List<double> times)
    {
        times.Sort();
        double At(double share) => times[(int)Math.Ceiling(times.Count * share) - 1];
        output.WriteLine(string.Create(CultureInfo.InvariantCulture,
            $"{what}: {times.Count} requests, median {At(0.5):0} ms, p95 {At(0.95):0} ms, slowest {times[^1]:0} ms"));
        return At(0.95);
    }
}
