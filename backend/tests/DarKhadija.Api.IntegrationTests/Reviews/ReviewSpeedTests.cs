using System.Collections.Concurrent;
using System.Diagnostics;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Api.IntegrationTests.Orders;
using DarKhadija.Api.IntegrationTests.Search;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.Shopping;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Hybrid;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Reviews;

/// <summary>
/// T054: SC-004 of 013, in a shop with 20,000 products, 5,000 orders of 10,000 customers and 10,000 reviews, 500 of them of one
/// product. Filling it takes minutes, so it runs only with REVIEW_SPEED=1, and alone.
/// </summary>
public sealed class ReviewSpeedTests(Backing backing, ITestOutputHelper output)
{
    private const int Reviews = 10_000;
    private const int OfOneProduct = 500;

    /// <summary>The other reviews are of these many products.</summary>
    private const int Rated = 3_000;

    private const int Orders = 5_000;
    private const int Senders = 100;
    private const int AtOnce = 10;
    private const int Times = 20;
    private const int Batch = 500;

    private static readonly string[] Comments =
    [
        "القماش ناعم والخياطة متقنة، والمقاس مضبوط كما في الدليل.",
        "وصل الطلب في يومين والتغليف أنيق. اللون أفتح قليلاً من الصورة، لكن القصّة مريحة وتناسب العمل والمناسبات، وسأطلب لوناً آخر.",
        "جميلة جداً، وأنصح بطلب مقاس أكبر لمن تحب القصّة الواسعة.",
    ];

    private static readonly ParallelOptions AFewAtATime = new() { MaxDegreeOfParallelism = 4 };

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Rating_and_reading_are_quick_with_10000_reviews_and_500_of_one_product()
    {
        Assert.SkipUnless(Environment.GetEnvironmentVariable("REVIEW_SPEED") == "1", "Set REVIEW_SPEED=1 to measure.");
        await using var shop = await OrderSetup.StartAsync(
            backing, new(ReviewSetup.NoLimits) { ["Shopping:NewGuestsPer10Minutes"] = "10000" });
        var filling = Stopwatch.GetTimestamp();
        await SearchSpeedTests.FillAsync(shop.Api, shop.Owner);
        await shop.Api.WithDbAsync(db => db.ProductVariants.Where(variant => variant.Sku == null)
            .ExecuteUpdateAsync(set => set.SetProperty(variant => variant.Sku, variant => "SPEED-" + variant.Id), Token));
        await CheckoutSpeedTests.FillOrdersAsync(shop, Orders);
        var busy = await FillReviewsAsync(shop.Api);
        output.WriteLine($"filled in {Stopwatch.GetElapsedTime(filling).TotalSeconds:0} s");

        var (first95, again95) = await SendAsync(shop.Api, busy);
        await shop.Api.AssertRatingsEqualReviewsAsync(busy);
        var mine95 = await ReadHerOwnAsync(shop);
        var list95 = await ReadPublicAsync(shop.Api);
        var home95 = await ReadHomeAsync(shop.Api);
        var inbox95 = await ReadInboxAsync(new ReviewInbox(shop.Api, shop.Owner), busy);

        Assert.InRange(first95, 0, 300); // SC-004
        Assert.InRange(again95, 0, 300);
        Assert.InRange(list95, 0, 200);

        // The spec sets no limit for these. What a page is made of has no more time than /reviews.
        Assert.InRange(mine95, 0, 200);
        Assert.InRange(home95, 0, 200);
        Assert.InRange(inbox95, 0, 200);
    }

    /// <summary>Everybody rates the product that has the most to count again: guests, first one after the other and then ten at a time.</summary>
    private async Task<(double First, double Again)> SendAsync(AdminApi api, int product)
    {
        List<double> sending = [], changing = [];
        foreach (var number in Enumerable.Range(0, Senders))
        {
            var guest = new Shopper(api);
            sending.Add(await Speed.TimeAsync(() => guest.RateAsync(product, (number % 5) + 1, Comments[number % Comments.Length])));
            changing.Add(await Speed.TimeAsync(() => guest.RateAsync(product, 5, $"{Comments[number % Comments.Length]} {number}")));
        }

        // Without a limit: they wait for each other's turn, and the calls, the API and the database share one computer.
        var together = new ConcurrentBag<double>();
        await Parallel.ForEachAsync(
            Enumerable.Range(0, Senders), new ParallelOptions { MaxDegreeOfParallelism = AtOnce, CancellationToken = Token },
            async (number, _) => together.Add(await Speed.TimeAsync(() => new Shopper(api).RateAsync(product, (number % 5) + 1, Comments[0]))));

        var first = output.Report("a guest rates the product with 500 reviews", sending);
        var again = output.Report("she changes it", changing);
        output.Report($"rating it, {AtOnce} at a time", [.. together]);
        return (first, again);
    }

    private async Task<double> ReadHerOwnAsync(OrderSetup shop)
    {
        var customer = await shop.SignedInAsync("01012345678");
        foreach (var product in await shop.Api.WithDbAsync(db => db.Reviews.Select(review => review.ProductId).Distinct().Take(15).ToListAsync(Token)))
        {
            (await customer.RateAsync(product, 4, Comments[0])).Ok();
        }

        List<double> reading = [];
        for (var time = 0; time < Times * 2; time++)
        {
            var page = (time % 2) + 1;
            reading.Add(await Speed.TimeAsync(() => customer.SendAsync(HttpMethod.Get, $"/me/reviews?lang=ar&page={page}")));
        }

        return output.Report("a page of her own reviews", reading);
    }

    /// <summary>Every address is new, so no answer comes from the cache.</summary>
    private async Task<double> ReadPublicAsync(AdminApi api)
    {
        var shopper = new Shopper(api);
        List<double> pages = [], deep = [];
        foreach (var language in new[] { "ar", "en" })
        {
            foreach (var stars in new[] { "", "&stars=5", "&stars=4", "&stars=3", "&stars=1" })
            {
                for (var page = 1; page <= Times; page++)
                {
                    var path = $"/reviews?lang={language}{stars}&page={page}";
                    pages.Add(await Speed.TimeAsync(() => shopper.SendAsync(HttpMethod.Get, path)));
                }
            }

            for (var page = 400; page < 400 + Times; page++)
            {
                var path = $"/reviews?lang={language}&page={page}";
                deep.Add(await Speed.TimeAsync(() => shopper.SendAsync(HttpMethod.Get, path)));
            }
        }

        var first = output.Report("a page of /reviews, not cached", pages);
        return Math.Max(first, output.Report("a page far down", deep));
    }

    /// <summary>The whole home page each time, because its reviews have no address of their own.</summary>
    private async Task<double> ReadHomeAsync(AdminApi api)
    {
        var shopper = new Shopper(api);
        var cache = api.Services.GetRequiredService<HybridCache>();
        Assert.NotEmpty(await api.HomeReviewsAsync("ar"));
        List<double> reading = [];
        for (var time = 0; time < Times * 2; time++)
        {
            await cache.RemoveByTagAsync([CacheTags.Home, CacheTags.Reviews], Token);
            reading.Add(await Speed.TimeAsync(() => shopper.SendAsync(HttpMethod.Get, "/home?lang=ar")));
        }

        return output.Report("the home page with its reviews, not cached", reading);
    }

    /// <summary>What the staff wait for. Gives the slowest 95th percentile back.</summary>
    private async Task<double> ReadInboxAsync(ReviewInbox inbox, int busy)
    {
        async Task<double> MeasureAsync(string what, Func<int, string> query, Func<string, Task<Answer>> read)
        {
            List<double> times = [];
            for (var page = 1; page <= Times; page++)
            {
                var asked = query(page);
                times.Add(await Speed.TimeAsync(() => read(asked)));
            }

            return output.Report(what, times);
        }

        return new[]
        {
            await MeasureAsync("the inbox: those that wait", page => $"status=Pending&page={page}", inbox.ReadAsync),
            await MeasureAsync("the inbox: all of them, stars alone too", page => $"withComment=false&page={page}", inbox.ReadAsync),
            await MeasureAsync("the inbox: one star of one product", page => $"productId={busy}&stars={(page % 5) + 1}", inbox.ReadAsync),
            await MeasureAsync("the counts of its tabs", page => $"stars={(page % 5) + 1}", inbox.CountAsync),
        }.Max();
    }

    /// <summary>Half are a customer's and half a guest's. Four in five have a comment, and three in four of those are approved.</summary>
    /// <returns>The product that has <see cref="OfOneProduct"/> of them.</returns>
    private static async Task<int> FillReviewsAsync(AdminApi api)
    {
        var now = api.Clock.UtcNow;
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(api.ConnectionString, sql => sql.EnableRetryOnFailure()).Options;
        var admin = await api.WithDbAsync(db => db.AdminUsers.Select(found => found.Id).FirstAsync(Token));
        var customers = await api.WithDbAsync(db => db.Customers.AsNoTracking().OrderBy(customer => customer.Id).ToListAsync(Token));

        // What was ordered comes first, so some of the reviews are of a verified purchase. The home page has these products too.
        var sold = await api.WithDbAsync(db => db.OrderItems.Select(item => item.ProductId).Distinct().ToListAsync(Token));
        var products = await api.WithDbAsync(db => db.Products.OrderByDescending(product => sold.Contains(product.Id))
            .ThenBy(product => product.Id).Select(product => product.Id).Take(Rated + 1).ToListAsync(Token));

        await Parallel.ForEachAsync(Enumerable.Range(0, Reviews / Batch).Select(batch => batch * Batch), AFewAtATime, async (from, token) =>
        {
            await using var db = new AppDbContext(options);
            db.ChangeTracker.AutoDetectChangesEnabled = false;
            for (var n = from; n < from + Batch; n++)
            {
                db.Reviews.Add(Make(n, products[n < OfOneProduct ? 0 : 1 + (n * 7 % Rated)], customers, admin, now));
            }

            await db.SaveChangesAsync(token);
        });

        // The desk counts one product at a time, so here all of them are counted together.
        var counted = await api.WithDbAsync(db => db.Reviews.Where(review => review.Status != ReviewStatus.Declined)
            .GroupBy(review => review.ProductId)
            .Select(group => new
            {
                group.Key,
                One = group.Count(review => review.Rating == 1),
                Two = group.Count(review => review.Rating == 2),
                Three = group.Count(review => review.Rating == 3),
                Four = group.Count(review => review.Rating == 4),
                Five = group.Count(review => review.Rating == 5),
            })
            .ToDictionaryAsync(row => row.Key, row => new StarCounts(row.One, row.Two, row.Three, row.Four, row.Five), Token));
        await api.WithDbAsync(async db =>
        {
            foreach (var rating in await db.ProductRatings.Where(rating => products.Contains(rating.ProductId)).ToListAsync(Token))
            {
                rating.Replace(counted.GetValueOrDefault(rating.ProductId) ?? new StarCounts(0, 0, 0, 0, 0));
            }

            return await db.SaveChangesAsync(Token);
        });
        Assert.Equal(Reviews, await api.WithDbAsync(db => db.Reviews.CountAsync(Token)));
        return products[0];
    }

    private static Review Make(int n, int product, List<Customer> customers, int admin, DateTime now)
    {
        var customer = customers[n % customers.Count];
        var author = n % 2 == 0
            ? ReviewAuthor.Customer(customer.Id, customer.FullName!)
            : ReviewAuthor.Guest(GuestKey.Of(ShopperId.NewGuest()), n);
        var comment = n % 5 == 4 ? null : ReviewComment.Create($"{Comments[n % Comments.Length]} {n}").Value;
        var sent = now.AddMinutes(-n * 7);
        var review = Review.Send(product, author, 5 - (n / 3 % 5), comment, sent);
        if (comment is not null && n % 4 != 3)
        {
            Assert.True(review.Decide(n % 40 == 0 ? ReviewStatus.Declined : ReviewStatus.Approved, admin, sent.AddHours(5)).IsSuccess);
            if (n % 2_000 == 1)
            {
                Assert.True(review.Feature(true, sent.AddHours(6)).IsSuccess);
            }
        }

        return review;
    }
}
