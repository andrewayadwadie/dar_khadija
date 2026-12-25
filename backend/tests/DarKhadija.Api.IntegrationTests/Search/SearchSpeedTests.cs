using System.Diagnostics;
using System.Globalization;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog.Products;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Search;

/// <summary>
/// T054: SC-001 and SC-003 on a shop as large as the spec allows. Filling it takes minutes, so it runs only with
/// SEARCH_SPEED=1, and alone. Every request asks something new, so no answer comes from the cache; only the lists that the whole
/// shop shares (its words, synonyms and filter options) are warm, as they are for all but one shopper in 5 minutes.
/// </summary>
public sealed class SearchSpeedTests(Backing backing, ITestOutputHelper output)
{
    internal const int Products = 20_000;

    private static ParallelOptions AFewAtATime => new() { MaxDegreeOfParallelism = 3, CancellationToken = Token };

    /// <summary>A quarter of the shop is dresses, so the commonest word finds thousands.</summary>
    private static readonly (string Ar, string En)[] Garments =
    [
        ("فستان", "Dress"), ("فستان", "Gown"), ("فستان", "Dress"), ("عباية", "Abaya"), ("عباية", "Abaya"), ("جلابية", "Jalabiya"),
        ("بلوزة", "Blouse"), ("قميص", "Shirt"), ("تنورة", "Skirt"), ("بنطلون", "Trousers"), ("جاكيت", "Jacket"), ("طرحة", "Scarf"),
    ];

    private static readonly (string Ar, string En)[] Fabrics =
    [
        ("ساتان", "satin"), ("شيفون", "chiffon"), ("مخمل", "velvet"), ("كتان", "linen"), ("قطن", "cotton"), ("حرير", "silk"),
        ("دانتيل", "lace"), ("كريب", "crepe"), ("تريكو", "knitted"), ("جينز", "denim"),
    ];

    private static readonly (string Ar, string En)[] Looks =
    [
        ("سهرة", "evening"), ("مطرز", "embroidered"), ("طويل", "long"), ("قصير", "short"), ("صيفي", "summer"), ("شتوي", "winter"),
        ("كاجوال", "casual"), ("رسمي", "formal"), ("مشجر", "floral"), ("واسع", "wide"), ("بحزام", "belted"), ("كلاسيكي", "classic"),
        ("مغربي", "Moroccan"), ("خطوبة", "engagement"), ("سادة", "plain"),
    ];

    /// <summary>What sets one collection apart from the next, so that the shop has thousands of different words.</summary>
    private static readonly string[] Syllables = ["نور", "ليا", "ريم", "سال", "دان", "مير", "هاد", "جود", "لين", "تال", "رزا", "شمس", "وفا"];

    private static readonly string[] EnglishSyllables = ["nour", "lia", "reem", "sal", "dan", "mir", "had", "joud", "leen", "tal", "roza", "shams", "wafa"];

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Suggestions_and_filtered_lists_are_quick_in_a_shop_of_20000_products()
    {
        Assert.SkipUnless(Environment.GetEnvironmentVariable("SEARCH_SPEED") == "1", "Set SEARCH_SPEED=1 to measure.");
        await using var api = await AdminApi.StartAsync(backing, settings: new() { ["Search:ReadsPer10Seconds"] = "100000" });
        var owner = await api.SignInAsOwnerAsync();
        var filling = Stopwatch.GetTimestamp();
        var shop = await FillAsync(api, owner);
        output.WriteLine($"{Products} products in {Stopwatch.GetElapsedTime(filling).TotalSeconds:0} s");

        // The batches of `admin rebuild-search`, a few at a time.
        var rebuilding = Stopwatch.GetTimestamp();
        var ids = await api.WithDbAsync(db => db.Products.OrderBy(product => product.Id).Select(product => product.Id).ToListAsync(Token));
        await Parallel.ForEachAsync(ids.Chunk(200), AFewAtATime, async (batch, token) =>
        {
            await using var scope = api.Services.CreateAsyncScope();
            var rebuilt = await scope.ServiceProvider.GetRequiredService<IDispatcher>().SendAsync(new RebuildSearchBatch(batch[0] - 1), token);
            Assert.Equal(batch.Length, rebuilt.Value.Count);
        });

        var words = await api.WithDbAsync(db => db.ProductSearchTerms.CountAsync(Token));
        var different = await api.WithDbAsync(db => db.ProductSearchTerms.Select(term => term.Term).Distinct().CountAsync(Token));
        output.WriteLine($"{words} words ({different} different) rebuilt in {Stopwatch.GetElapsedTime(rebuilding).TotalSeconds:0} s");

        using var shopper = api.CreateShopperClient();
        async Task<double> AskAsync(string path)
        {
            var start = Stopwatch.GetTimestamp();
            using var answer = await shopper.GetAsync(new Uri("/api/v1" + path, UriKind.Relative), Token);
            await answer.Content.ReadAsByteArrayAsync(Token);
            Assert.True(answer.IsSuccessStatusCode, $"{path}: {(int)answer.StatusCode}");
            return Stopwatch.GetElapsedTime(start).TotalMilliseconds;
        }

        // The first shopper after a change in the dashboard also reads the shared lists.
        output.WriteLine($"first search of all: {await AskAsync(Suggest("فستاااان زرقة")):0} ms");
        output.WriteLine($"first list of all: {await AskAsync(List(shop, 0, "") + "&page=2"):0} ms");
        foreach (var text in new[] { "معطف صوف", "linen shirt", "حقيبه" })
        {
            await AskAsync(Suggest(text));
        }

        await AskAsync(Facets(shop, 0) + "&onSale=true");

        async Task<double> MeasureAsync(string what, IEnumerable<string> paths)
        {
            var times = new List<(double Took, string Path)>();
            foreach (var path in paths.Distinct())
            {
                times.Add((await AskAsync(path), path));
            }

            times.Sort((one, other) => one.Took.CompareTo(other.Took));
            double At(double share) => times[(int)Math.Ceiling(times.Count * share) - 1].Took;
            output.WriteLine(string.Create(CultureInfo.InvariantCulture,
                $"{what}: {times.Count} requests, median {At(0.5):0} ms, p95 {At(0.95):0} ms, slowest {times[^1].Took:0} ms ({Uri.UnescapeDataString(times[^1].Path)})"));
            return At(0.95);
        }

        var broad = await MeasureAsync("suggest, one word", OneWord().Select(Suggest));
        var suggest = await MeasureAsync("suggest, all", Typed().Select(Suggest));
        var list = await MeasureAsync("list with 3 facet groups", Enumerable.Range(0, 120).Select(n => List(shop, n, "")));
        var found = await MeasureAsync(
            "list with 3 facet groups and a text",
            Typed(from: 300).Except(Typed()).Distinct().Take(120).Select((text, n) => List(shop, n, "&q=" + Uri.EscapeDataString(text))));
        var facets = await MeasureAsync("counts of 3 facet groups", Enumerable.Range(0, 60).Select(n => Facets(shop, n)));
        await MeasureAsync("counts of the whole shop", Enumerable.Range(0, 20).Select(n => $"/search/facets?minPrice={n}"));
        output.WriteLine($"p95 {broad:0} / {suggest:0} / {list:0} / {found:0} / {facets:0} ms");

        Assert.InRange(suggest, 0, 150); // SC-001
        Assert.InRange(list, 0, 300); // SC-003
        Assert.InRange(found, 0, 300);
        Assert.InRange(facets, 0, 300); // The drawer's button waits for these.
    }

    private static string Suggest(string text) => "/search/suggest?q=" + Uri.EscapeDataString(text);

    /// <summary>Two types, two colours and two sizes; each number is another choice or another order.</summary>
    private static string Filters(Shop shop, int n) =>
        $"types={shop.Types[n % shop.Types.Count].Slug}&types={shop.Types[(n + 1) % shop.Types.Count].Slug}" +
        $"&colors={shop.Colors[n % shop.Colors.Count].Slug}&colors={shop.Colors[(n + 1 + (n / shop.Colors.Count)) % shop.Colors.Count].Slug}" +
        $"&sizes={shop.Sizes[n % shop.Sizes.Count].Slug}&sizes={shop.Sizes[(n + 2) % shop.Sizes.Count].Slug}&minPrice={100 + n}";

    private static string List(Shop shop, int n, string more)
    {
        string[] sorts = ["recommended", "newest", "price_asc", "price_desc", "best_selling", "top_rated"];
        return $"/products?{Filters(shop, n)}&sort={sorts[n % sorts.Length]}{more}";
    }

    private static string Facets(Shop shop, int n) => "/search/facets?" + Filters(shop, n);

    /// <summary>Every step of typing a word that finds a lot.</summary>
    private static IEnumerable<string> OneWord() =>
        from word in Garments.SelectMany(garment => new[] { garment.Ar, garment.En.ToLowerInvariant() })
            .Concat(Fabrics.SelectMany(fabric => new[] { fabric.Ar, fabric.En })).Distinct()
        from length in Enumerable.Range(2, word.Length - 1)
        select word[..length];

    /// <summary>What she types: a word on its way, two or three words, a mistake, the other language.</summary>
    /// <param name="from">For other texts of the same kinds: what a text found is cached.</param>
    private static IEnumerable<string> Typed(int from = 0)
    {
        for (var n = from; n < from + 240; n++)
        {
            var garment = Garments[n % Garments.Length];
            var fabric = Fabrics[n / 12 % Fabrics.Length];
            var look = Looks[n / 7 % Looks.Length];
            var collection = Name(n * 7, Syllables);
            yield return (n % 8) switch
            {
                0 => $"{garment.Ar} {look.Ar}",
                1 => $"{garment.Ar} {fabric.Ar} {look.Ar}",
                2 => $"{garment.En} {look.En}",
                3 => $"{garment.Ar} {look.Ar[..2]}",
                4 => $"{look.Ar} {collection}",
                5 => $"{garment.Ar[..2]}ظ{garment.Ar[3..]} {fabric.Ar}", // One letter wrong.
                6 => $"ال{garment.Ar} ال{fabric.Ar}",
                _ => $"{fabric.En[..3]} {garment.En[..3]}",
            };
        }
    }

    private static string Name(int n, string[] syllables) =>
        syllables[n % 13] + syllables[n / 13 % 13] + syllables[n / 169 % 13];

    internal sealed record Named(int Id, string Slug);

    internal sealed record Shop(IReadOnlyList<Named> Types, IReadOnlyList<Named> Colors, IReadOnlyList<Named> Sizes);

    /// <summary>
    /// Straight into the database and without the audit log: 20,000 saves through the API would take an hour. The speed test of the bag
    /// fills its shop with it too.
    /// </summary>
    internal static async Task<Shop> FillAsync(AdminApi api, Browser owner)
    {
        var categories = new List<int>();
        for (var main = 0; main < 6; main++)
        {
            var parent = Id((await owner.PostAsync("/categories", new CategoryBody($"قسم {main}", $"Department {main}"))).Ok().Json);
            categories.Add(parent);
            for (var child = 0; child < 3; child++)
            {
                categories.Add(Id((await owner.PostAsync(
                    "/categories", new CategoryBody($"فرع {main} {child}", $"Section {main} {child}", ParentId: parent))).Ok().Json));
            }
        }

        // The seeded lists, filled up to what a grown shop has.
        async Task<List<Named>> LookupsAsync(string kind, int atLeast)
        {
            var found = (await owner.GetAsync($"/lookups/{kind}")).Ok().Json.EnumerateArray()
                .Select(row => new Named(Id(row), row.GetProperty("slug").GetString()!)).ToList();
            while (found.Count < atLeast)
            {
                var slug = $"speed-{kind}-{found.Count}";
                found.Add(new Named(
                    Id((await owner.PostAsync($"/lookups/{kind}", new LookupBody(
                        $"اختيار {found.Count}", $"Choice {found.Count}", slug, Hex: kind == "colors" ? "#102030" : null))).Ok().Json),
                    slug));
            }

            return found;
        }

        var types = await LookupsAsync("product-types", 8);
        var ages = await LookupsAsync("age-groups", 1);
        var colors = await LookupsAsync("colors", 12);
        var materials = await LookupsAsync("materials", 8);
        var occasions = await LookupsAsync("occasions", 5);
        var seasons = await LookupsAsync("seasons", 3);
        var fits = await LookupsAsync("fits", 3);
        var tags = await LookupsAsync("tags", 30);
        var sizes = (await owner.GetAsync("/lookups/sizes")).Ok().Json.EnumerateArray()
            .Select(row => new Named(Id(row), row.GetProperty("code").GetString()!)).DistinctBy(size => size.Slug).Take(6).ToList();
        Assert.True(sizes.Count >= 4);

        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(api.ConnectionString, sql => sql.EnableRetryOnFailure()).Options;
        const int Batch = 500;
        await Parallel.ForEachAsync(Enumerable.Range(0, Products / Batch).Select(batch => batch * Batch), AFewAtATime, async (from, token) =>
        {
            await using var db = new AppDbContext(options);
            db.ChangeTracker.AutoDetectChangesEnabled = false;
            for (var n = from; n < from + Batch; n++)
            {
                db.Products.Add(Make(n, categories, types, ages, colors, materials, occasions, seasons, fits, tags, sizes, api.Clock.UtcNow));
            }

            await db.SaveChangesAsync(token);
        });

        // Written straight away like the ratings of FilterShop: reviews of 20,000 products would take too long.
        await api.WithDbAsync(db => db.ProductRatings.Where(rating => rating.ProductId % 3 == 0 && rating.ProductId % 40 != 0)
            .ExecuteUpdateAsync(set => set
                .SetProperty(rating => rating.Star5, rating => rating.ProductId % 40)
                .SetProperty(rating => rating.Count, rating => rating.ProductId % 40)
                .SetProperty(rating => rating.Average, rating => 3m + (rating.ProductId % 5 * 0.5m)), Token));
        return new Shop(types, colors, sizes);
    }

    private static Product Make(
        int n, List<int> categories, List<Named> types, List<Named> ages, List<Named> colors, List<Named> materials,
        List<Named> occasions, List<Named> seasons, List<Named> fits, List<Named> tags, List<Named> sizes, DateTime now)
    {
        // Steps that share no factor with the lists, so that every mix comes up.
        var (garment, fabric, look) = (Garments[n % Garments.Length], Fabrics[n / 5 % Fabrics.Length], Looks[n / 7 % Looks.Length]);
        var text = $"{garment.Ar} {fabric.Ar} {look.Ar} مريح للارتداء كل يوم وفي المناسبات، خياطة متقنة وتفاصيل هادئة من تشكيلة {Name(n, Syllables)}.";
        var content = new ProductContent(
            $"{garment.Ar} {fabric.Ar} {look.Ar} {Name(n, Syllables)}", $"{look.En} {fabric.En} {garment.En} {Name(n, EnglishSyllables)}",
            null, null, $"<p>{text}</p>",
            $"<p>A {look.En} {fabric.En} {garment.En} with careful stitching and quiet details, easy to wear every day.</p>",
            categories[n % categories.Count], types[n / 3 % types.Count].Id, ages[n % ages.Count].Id, materials[n / 5 % materials.Count].Id,
            fits[n % fits.Count].Id, seasons[n / 2 % seasons.Count].Id, null, null, null, null, null,
            n % 10 == 0 ? DateOnly.FromDateTime(now).AddDays(20) : null, 500, null, null, null, null, null, null,
            [tags[n % tags.Count].Id, tags[(n + 7) % tags.Count].Id], [occasions[n % occasions.Count].Id]);
        var price = 300 + (n * 37 % 4000);
        var product = Product.Create(
            content, Slug.Create($"speed-{n}").Value,
            new ProductPrices(Money.Create(price).Value, n % 5 == 0 ? Money.Create(price + 200).Value : null, null), n + 1).Value;

        // Two colours in three sizes; one choice in seven is sold out, and so is one product in twenty.
        var ofColors = new[] { colors[n % colors.Count], colors[(n + 1 + (n / colors.Count % 5)) % colors.Count] };
        var ofSizes = Enumerable.Range(0, 3).Select(step => sizes[(n + step) % sizes.Count]).ToList();
        var rows = ofColors.SelectMany(color => ofSizes, (color, size) => (color, size)).Select((pair, at) =>
            new VariantRow(pair.color.Id, pair.size.Id, null, n % 20 == 0 || (n + at) % 7 == 0 ? 0 : 3 + at, true)).ToList();
        Assert.True(product.SetVariants(
            ofColors.ToDictionary(color => color.Id, color => color.Slug), ofSizes.ToDictionary(size => size.Id, size => size.Slug), rows, null).IsSuccess);
        product.AddImage(new ProductImage($"speed/{n}", $"{AdminApi.ImagesAddress}/speed/{n}-1200.webp", 1200, 1600, [480, 960, 1200], "data:image/webp;base64,AAAA"));
        Assert.True(product.Publish(now.AddMinutes(-n)).IsSuccess);
        product.MarkBestSeller(n % 100 == 0, (n / 100) + 1);
        return product;
    }
}
