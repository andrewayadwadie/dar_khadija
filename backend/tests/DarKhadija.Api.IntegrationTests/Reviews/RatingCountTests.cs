using System.Collections.Concurrent;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Reviews;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Reviews;

/// <summary>
/// T014 (013, FR-002, SC-003): the figures of a product are always those of its reviews, also when many arrive together,
/// when accounts come and go (T028) and while an admin decides (T036), and shoppers see a change at once. Outside the random
/// run a decision goes straight to the desk, which answers with the tags.
/// </summary>
public sealed class RatingCountTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;
    private int _product;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private AdminApi Api => _shop.Api;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, new(ReviewSetup.NoLimits) { ["Otp:SendsPerPhone"] = "1000" });
        (_product, _) = await _shop.Catalog.StockedAsync(9);
    }

    public async ValueTask DisposeAsync()
    {
        await Api.AssertRatingsEqualReviewsAsync();
        await _shop.DisposeAsync();
    }

    [Fact]
    public async Task Stars_changes_and_deletions_are_in_the_figures_at_once()
    {
        var shoppers = await RatedByAsync(5, 5, 4, 1);
        await AssertFiguresAsync([1, 0, 0, 1, 2], 3.75m);

        (await shoppers[3].RateAsync(_product, 3)).Ok();
        await AssertFiguresAsync([0, 0, 1, 1, 2], 4.25m);

        (await shoppers[2].DeleteReviewAsync(_product)).Ok();
        await AssertFiguresAsync([0, 0, 1, 0, 2], 4.33m);

        foreach (var shopper in shoppers)
        {
            (await shopper.DeleteReviewAsync(_product)).Ok();
        }

        await AssertFiguresAsync([0, 0, 0, 0, 0], 0);
    }

    [Fact]
    public async Task A_declined_review_counts_again_once_she_writes_another_comment()
    {
        await RatedByAsync(5, 5);
        var third = new Shopper(Api);
        (await third.RateAsync(_product, 1, "Bad words")).Ok();
        await AssertFiguresAsync([1, 0, 0, 0, 2], 3.67m);

        await Api.DecideAsync((await Api.ReviewsAsync())[^1], ReviewStatus.Declined);
        await AssertFiguresAsync([0, 0, 0, 0, 2], 5);

        (await third.RateAsync(_product, 2, "Too long for me")).Ok();
        await AssertFiguresAsync([0, 1, 0, 0, 2], 4);
    }

    [Theory]
    [InlineData(0, false)]
    [InlineData(1, false)]
    [InlineData(2, true)] // The third one shows the figures.
    [InlineData(3, true)]
    [InlineData(4, true)]
    public async Task One_more_rating_tells_the_shop_what_shoppers_see_change(int before, bool isShown)
    {
        await RatedByAsync([.. Enumerable.Repeat(4, before)]);

        var guest = new Shopper(Api);
        await AssertTagsAsync(isShown ? [.. ProductTags, "reviews"] : ["reviews"], () => guest.RateAsync(_product, 5));

        // Taking it back changes the same places.
        await AssertTagsAsync(isShown ? [.. ProductTags, "reviews"] : ["reviews"], () => guest.DeleteReviewAsync(_product));
        await AssertTagsAsync([], () => guest.DeleteReviewAsync(_product));
    }

    [Fact]
    public async Task Another_number_of_stars_tells_the_product_page_and_the_same_number_tells_nobody()
    {
        var shoppers = await RatedByAsync(5, 5, 5);

        await AssertTagsAsync([.. ProductTags, "reviews"], () => shoppers[0].RateAsync(_product, 4));
        await AssertTagsAsync([], () => shoppers[0].RateAsync(_product, 4));
        await AssertTagsAsync([], () => shoppers[0].RateAsync(_product, 4, "Soft fabric")); // It waits for an admin.
    }

    [Fact]
    public async Task The_bars_change_also_when_the_rounded_average_does_not()
    {
        // 4.0025 and 4.0000 of 400 ratings are both shown as 4.00, but one more has 4 stars.
        await Api.SaveAsync(async db =>
        {
            var now = Api.Clock.UtcNow;
            db.Reviews.AddRange(Enumerable.Range(1, 399).Select(number => Review.Send(
                _product, ReviewAuthor.Guest(GuestKey.Of(Domain.Shopping.ShopperId.NewGuest()), 1000 + number), 4, null, now)));
            return await db.SaveChangesAsync(Token);
        });
        var guest = new Shopper(Api);
        (await guest.RateAsync(_product, 5)).Ok();
        Assert.Equal((400, 4.00m), ((await Api.RatingAsync(_product)).Count, (await Api.RatingAsync(_product)).Average));

        await AssertTagsAsync([.. ProductTags, "reviews"], () => guest.RateAsync(_product, 4));

        Assert.Equal((400, 4.00m), ((await Api.RatingAsync(_product)).Count, (await Api.RatingAsync(_product)).Average));
    }

    [Fact]
    public async Task A_comment_that_shoppers_read_tells_the_reviews_and_the_home_page()
    {
        var guest = new Shopper(Api);
        (await guest.RateAsync(_product, 4, "Soft fabric")).Ok();
        var review = Assert.Single(await Api.ReviewsAsync());

        Assert.Equal(CommentTags, (await Api.DecideAsync(review, ReviewStatus.Approved)).Order());
        Assert.Equal(CommentTags, (await Api.FeatureAsync(review)).Order());
        Assert.Empty(await Api.FeatureAsync(review)); // It is featured already.
        Assert.Equal(CommentTags, (await Api.FeatureAsync(review, isFeatured: false)).Order());

        // Its date changes with the same words, so it moves to the top of the list.
        Api.Clock.Advance(TimeSpan.FromMinutes(1));
        await AssertTagsAsync(CommentTags, () => guest.RateAsync(_product, 4, "Soft fabric"));

        await AssertTagsAsync(CommentTags, () => guest.RateAsync(_product, 4, "Soft, but it shrank"));
        await AssertTagsAsync([], () => guest.RateAsync(_product, 4, "It shrank"));

        await Api.DecideAsync(review, ReviewStatus.Approved);
        await AssertTagsAsync(CommentTags, () => guest.DeleteReviewAsync(_product));
    }

    [Fact]
    public async Task Declining_a_comment_that_nobody_saw_changes_only_the_stars()
    {
        (await new Shopper(Api).RateAsync(_product, 1, "Bad words")).Ok();

        var tags = await Api.DecideAsync(Assert.Single(await Api.ReviewsAsync()), ReviewStatus.Declined);

        Assert.Equal(["reviews"], tags);
    }

    [Fact]
    public async Task Twenty_shoppers_at_once_are_all_counted()
    {
        List<Func<Task<Answer>>> calls = [.. Enumerable.Range(0, 20).Select(number =>
        {
            var shopper = new Shopper(Api, $"10.1.0.{number + 1}");
            return (Func<Task<Answer>>)(() => shopper.RateAsync(_product, (number % 5) + 1, number % 2 == 0 ? "Soft fabric" : null));
        })];

        Assert.All(await AtOnceAsync(calls), answer => answer.Ok());

        await AssertFiguresAsync([4, 4, 4, 4, 4], 3);
        Assert.Equal(Enumerable.Range(1, 20), (await Api.ReviewsAsync()).Select(review => review.GuestNumber!.Value).Order());
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task One_shopper_who_sends_many_times_at_once_has_one_review(bool isCustomer)
    {
        var shopper = isCustomer ? await _shop.SignedInAsync() : new Shopper(Api) { GuestId = Guid.NewGuid().ToString("N") };

        var answers = await AtOnceAsync(
            [.. Enumerable.Range(1, 5).Select(stars => (Func<Task<Answer>>)(() => shopper.RateAsync(_product, stars)))]);

        Assert.All(answers, answer => answer.Ok());
        var review = Assert.Single(await Api.ReviewsAsync());
        Assert.Equal((1, (decimal)review.Rating), ((await Api.RatingAsync(_product)).Count, (await Api.RatingAsync(_product)).Average));
    }

    [Fact]
    public async Task Whoever_rates_one_product_never_waits_for_another_product()
    {
        var other = Id(await _shop.Catalog.PublishedAsync(_shop.Catalog.Body("Silk scarf")));
        (await new Shopper(Api).RateAsync(other, 5, "Lovely colour")).Ok();
        var guest = (await RatedByAsync(4))[0];
        var customer = await _shop.SignedInAsync();

        await Api.SaveAsync(async db =>
        {
            // Somebody is changing her review of the scarf and has not finished.
            await db.Database.ExecuteSqlAsync($"UPDATE Reviews SET Rating = 4 WHERE ProductId = {other}", Token);
            await db.Database.ExecuteSqlAsync($"UPDATE ProductRatings SET Star5 = 0, Star4 = 1, Average = 4 WHERE ProductId = {other}", Token);

            foreach (var call in (Func<Task<Answer>>[])
                [
                    () => new Shopper(Api).RateAsync(_product, 5, "Soft fabric"),
                    () => customer.RateAsync(_product, 3),
                    () => guest.RateAsync(_product, 2, "It shrank"),
                    () => guest.MyReviewAsync(_product),
                    () => guest.DeleteReviewAsync(_product),
                ])
            {
                (await call().WaitAsync(TimeSpan.FromSeconds(10), Token)).Ok();
            }

            return true;
        });
    }

    [Fact]
    public async Task A_rating_never_waits_for_an_admin_who_saves_the_product_nor_refuses_it()
    {
        var body = _shop.Catalog.Body("Open in the editor");
        var id = Id(await _shop.Catalog.PublishedAsync(body));
        var opened = (await _shop.Owner.GetAsync($"/products/{id}")).Ok().Json;

        (await new Shopper(Api).RateAsync(id, 5)).Ok();

        (await _shop.Owner.PutAsync($"/products/{id}", body with { NameEn = "Changed meanwhile", RowVersion = Version(opened) })).Ok();
        Assert.Equal(1, (await Api.RatingAsync(id)).Count);
    }

    [Fact]
    public async Task After_any_mix_of_events_the_figures_equal_the_reviews()
    {
        var random = new Random(13013);
        int[] products = [_product, Id(await _shop.Catalog.PublishedAsync()), Id(await _shop.Catalog.PublishedAsync())];
        List<Shopper> shoppers = [.. Enumerable.Range(0, 5).Select(_ => new Shopper(Api))];
        string[] phones = [CustomerSignIn.Mobile, "01012345679"];
        shoppers.Add(await _shop.SignedInAsync(phones[0]));
        shoppers.Add(await _shop.SignedInAsync(phones[1]));
        Api.Clock.Advance(TimeSpan.FromMinutes(1));

        var inbox = new ReviewInbox(_shop.Api, _shop.Owner);
        ConcurrentBag<JsonElement> decisions = [];
        List<Review> seen = [];
        var moves = 0;
        for (var round = 0; round < 20; round++)
        {
            // One shopper signs in or deletes her account, while the others go on and an admin decides about what she read
            // before: some of it is another text by then, or gone.
            var mover = shoppers[random.Next(shoppers.Count)];
            List<Func<Task>> events = [.. shoppers.Where(shopper => shopper != mover)
                .Select(shopper => Event(random, shopper, products[random.Next(products.Length)]))];
            (await _shop.Owner.RefreshAsync()).Ok(); // A sign-in is shorter than this run.

            // How many reviews there are depends on who was first, so the admin has chances of their own. The shoppers' stay
            // the same in every run.
            var admin = new Random(round);
            var status = Enum.GetValues<ReviewStatus>()[admin.Next(3)];
            var read = (await inbox.ItemsAsync("withComment=false")).Where(_ => admin.Next(2) == 0).ToArray();
            if (read.Length > 0)
            {
                events.Add(async () => decisions.Add((await inbox.DecideAsync(status, read)).Ok().Json));
            }

            events.Add(mover.SessionCookies.Count == 0
                ? () => EnterAsync(mover, phones[moves++ % phones.Length])
                : () => LeaveAsync(mover));

            await Task.WhenAll(events.Select(happen => Task.Run(happen, Token)));
            await Api.AssertRatingsEqualReviewsAsync();
            seen.AddRange(await Api.ReviewsAsync());
            Api.Clock.Advance(TimeSpan.FromMinutes(1));
        }

        // It is no use when nothing moved: some reviews were a customer's, and some were left by a deleted account. In any
        // round, because the last customer may have just gone.
        Assert.Contains(seen, review => review.CustomerId is not null);
        Assert.Contains(seen, review => review is { CustomerId: null, GuestKey: null });
        Assert.InRange(moves, 3, 20);
        Assert.Contains(decisions, decision => decision.GetProperty("updated").GetArrayLength() > 0);
        Assert.Contains(decisions, decision => decision.GetProperty("skipped").GetArrayLength() > 0);
        Assert.Contains(seen, review => review is { Status: ReviewStatus.Declined, ModeratedByAdminId: not null });
    }

    private static string[] CommentTags => ["home", "reviews"];

    private string[] ProductTags => ["best-sellers", "catalog", $"product:{_product}"];

    private static Func<Task> Event(Random random, Shopper shopper, int product)
    {
        var (stars, kind) = (random.Next(1, 6), random.Next(6));
        return async () =>
        {
            var answer = await (kind switch
            {
                0 => shopper.DeleteReviewAsync(product),
                1 or 2 => shopper.RateAsync(product, stars),
                3 => shopper.RateAsync(product, stars, "Soft fabric"),
                _ => shopper.RateAsync(product, stars, $"Soft fabric {stars}"),
            });
            if (answer.Code == "SESSION_ENDED")
            {
                await shopper.RenewAsync(); // Without an account she goes on as a guest, like her browser does.
                return;
            }

            answer.Ok();
        };
    }

    /// <summary>One at a time, because the last message is the only one a test reads.</summary>
    private async Task EnterAsync(Shopper shopper, string phone)
    {
        var proven = await shopper.ProveAsync(_shop.Messages, phone);
        if (proven.Text("status") == "registrationRequired")
        {
            (await shopper.RegisterAsync(proven.Text("registrationToken"))).Ok();
        }
    }

    private async Task LeaveAsync(Shopper shopper)
    {
        var sent = await shopper.SendAsync(HttpMethod.Post, "/me/deletion/code");
        if (sent.Code == "SESSION_ENDED")
        {
            await shopper.RenewAsync();
            return;
        }

        (await shopper.SendAsync(
            HttpMethod.Post, "/me/deletion", new { challengeId = sent.Ok().Text("challengeId"), code = _shop.Messages.Code })).Ok();
    }

    /// <summary>One new guest for each number of stars.</summary>
    private async Task<List<Shopper>> RatedByAsync(params int[] stars)
    {
        List<Shopper> shoppers = [];
        foreach (var value in stars)
        {
            var shopper = new Shopper(Api);
            (await shopper.RateAsync(_product, value)).Ok();
            shoppers.Add(shopper);
        }

        return shoppers;
    }

    /// <summary>Every call stands in front of the product's rating row before the first of them may go on.</summary>
    private async Task<Answer[]> AtOnceAsync(List<Func<Task<Answer>>> calls)
    {
        Task<Answer[]>? all = null;
        await Api.SaveAsync(async db =>
        {
            await db.Database.ExecuteSqlAsync(
                $"SELECT ProductId FROM ProductRatings WITH (UPDLOCK, ROWLOCK) WHERE ProductId = {_product}", Token);
            all = Task.WhenAll(calls.Select(call => Task.Run(call, Token)));
            await Eventually.TrueAsync(async () => await RowWaits.CountAsync(db) == calls.Count, TimeSpan.FromSeconds(30));
            return true;
        });
        return await all!;
    }

    private async Task AssertTagsAsync(string[] expected, Func<Task<Answer>> call)
    {
        _shop.Storefront.Clear();
        (await call()).Ok();
        Assert.Equal(expected.Order(), _shop.Storefront.Tags.Order());
    }

    private async Task AssertFiguresAsync(int[] stars, decimal average)
    {
        var rating = await Api.RatingAsync(_product);
        Assert.Equal<IEnumerable<int>>(stars, [rating.Star1, rating.Star2, rating.Star3, rating.Star4, rating.Star5]);
        Assert.Equal((stars.Sum(), average), (rating.Count, rating.Average));
    }
}
