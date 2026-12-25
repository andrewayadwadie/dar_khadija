using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Reviews;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Reviews;

/// <summary>T035 (013, US2, FR-005): what the staff decide, feature and note, and what they are refused.</summary>
public sealed class ModerateReviewTests(Backing backing) : IAsyncLifetime
{
    private const string Unread = "Hoda says it shrank";

    private OrderSetup _shop = null!;
    private ReviewInbox _inbox = null!;
    private int _product;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private AdminApi Api => _shop.Api;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, ReviewSetup.NoLimits);
        _inbox = new ReviewInbox(_shop.Api, _shop.Owner);
        _product = Id(await _shop.Catalog.PublishedAsync());
    }

    public async ValueTask DisposeAsync()
    {
        await Api.AssertRatingsEqualReviewsAsync();
        await _shop.DisposeAsync();
    }

    [Fact]
    public async Task Of_three_comments_one_is_approved_and_the_stars_of_the_declined_one_are_out()
    {
        await SentAsync((5, "one"), (4, "two"), (1, "three"));
        var waiting = await _inbox.ItemsAsync("status=Pending");
        var (three, two, one) = (waiting[0], waiting[1], waiting[2]);
        Api.Clock.Advance(TimeSpan.FromMinutes(5));

        AssertChanged((await _inbox.DecideAsync(ReviewStatus.Approved, one)).Ok(), one);
        AssertChanged((await _inbox.DecideAsync(ReviewStatus.Declined, three)).Ok(), three);

        Assert.Equal([Id(two)], (await _inbox.ItemsAsync("status=Pending")).Select(Id));
        var approved = await _inbox.OneAsync(Id(one));
        Assert.Equal(("Approved", $"Name of {AdminApi.OwnerEmail}", Api.Clock.UtcNow),
            (Text(approved, "status"), Text(approved, "moderatedBy"), approved.GetProperty("moderatedAt").GetDateTime()));
        var rating = await Api.RatingAsync(_product);
        Assert.Equal((2, 4.5m), (rating.Count, rating.Average));

        // It counts again once it is no longer declined.
        (await _inbox.DecideAsync(ReviewStatus.Pending, await _inbox.OneAsync(Id(three)))).Ok();
        Assert.Equal(3, (await Api.RatingAsync(_product)).Count);
        Assert.Equal(2, (await _inbox.ItemsAsync("status=Pending")).Count);
    }

    [Fact]
    public async Task Twenty_at_once_all_change_with_an_audit_entry_each_that_keeps_the_text_to_itself()
    {
        var other = Id(await _shop.Catalog.PublishedAsync(_shop.Catalog.Body("Silk scarf")));
        for (var number = 0; number < 20; number++)
        {
            (await new Shopper(Api).RateAsync(number % 2 == 0 ? _product : other, 4, $"{Unread} {number}")).Ok();
        }

        var before = (await Api.AuditAsync()).Count;
        var waiting = await _inbox.ItemsAsync();

        var done = (await _inbox.DecideAsync(ReviewStatus.Approved, [.. waiting])).Ok();

        AssertChanged(done, [.. waiting]);
        Assert.All(await Api.ReviewsAsync(), review => Assert.Equal(ReviewStatus.Approved, review.Status));
        var entries = (await Api.AuditAsync())[before..];
        Assert.Equal(waiting.Select(review => $"{Id(review)}").Order(), entries.Select(entry => entry.EntityId).Order());
        Assert.All(entries, entry =>
        {
            Assert.Equal((nameof(Review), "Updated", true), (entry.EntityType, entry.Action, entry.AdminUserId is not null));
            Assert.Contains("\"status\"", entry.ChangesJson, StringComparison.OrdinalIgnoreCase);
        });
        await AssertNowhereAsync(Unread, "Hoda");
    }

    [Fact]
    public async Task A_hundred_fit_into_one_decision_and_one_more_does_not()
    {
        await Api.SaveAsync(async db =>
        {
            db.Reviews.AddRange(Enumerable.Range(1, 101).Select(number => Review.Send(
                _product, ReviewAuthor.Guest(GuestKey.Of(Domain.Shopping.ShopperId.NewGuest()), number), 5,
                ReviewComment.Create($"Comment {number}").Value, Api.Clock.UtcNow)));
            return await db.SaveChangesAsync(Token);
        });
        var all = (await Api.ReviewsAsync()).ConvertAll(review => (review.Id, Convert.ToHexString(review.RowVersion)));

        Assert.Equal(HttpStatusCode.BadRequest, (await _inbox.DecideManyAsync(ReviewStatus.Approved, all)).Status);
        Assert.Equal(HttpStatusCode.BadRequest, (await _inbox.DecideManyAsync(ReviewStatus.Approved, [])).Status);
        Assert.Equal(HttpStatusCode.BadRequest, (await _inbox.DecideManyAsync(ReviewStatus.Approved, [all[0], all[0]])).Status);
        Assert.Equal(HttpStatusCode.BadRequest, (await _inbox.DecideManyAsync(ReviewStatus.Approved, [(all[0].Id, "old")])).Status);
        Assert.Equal(HttpStatusCode.BadRequest, (await _shop.Owner.PostAsync(
            "/reviews/status", new { reviews = new object?[] { null }, status = "Approved" })).Status);
        Assert.DoesNotContain(await Api.ReviewsAsync(), review => review.Status is not ReviewStatus.Pending);

        (await _inbox.DecideManyAsync(ReviewStatus.Declined, all[..100])).Ok();
        Assert.Equal(101, (await Api.ReviewsAsync()).Count);
        Assert.Equal(1, (await Api.RatingAsync(_product)).Count);
    }

    [Fact]
    public async Task What_no_longer_fits_is_left_out_with_its_reason_and_the_rest_changes()
    {
        var shoppers = await SentAsync((5, "stays"), (4, "is changed"), (3, "is deleted"), (2, null));
        var read = await _inbox.ItemsAsync("withComment=false");
        var (onlyStars, deleted, changed, stays) = (read[0], read[1], read[2], read[3]);
        (await shoppers[1].RateAsync(_product, 4, Unread)).Ok();
        (await shoppers[2].DeleteReviewAsync(_product)).Ok();
        (await _inbox.DecideAsync(ReviewStatus.Approved, stays)).Ok();
        stays = await _inbox.OneAsync(Id(stays));

        var answer = (await _inbox.DecideAsync(ReviewStatus.Pending, stays, changed, deleted, onlyStars)).Ok();

        AssertChanged(
            answer, [stays], (Id(changed), "REVIEW_CHANGED"), (Id(deleted), "REVIEW_NOT_FOUND"), (Id(onlyStars), "REVIEW_HAS_NO_COMMENT"));
        Assert.Equal("Pending", Text(await _inbox.OneAsync(Id(stays)), "status"));
        Assert.Null(Text(await _inbox.OneAsync(Id(changed)), "moderatedBy"));

        // Nothing is left to change.
        AssertChanged((await _inbox.DecideAsync(ReviewStatus.Approved, deleted)).Ok(), [], (Id(deleted), "REVIEW_NOT_FOUND"));

        // The stars alone can be declined, which takes them out of the average.
        AssertChanged((await _inbox.DecideAsync(ReviewStatus.Declined, onlyStars)).Ok(), onlyStars);
        Assert.Equal(2, (await Api.RatingAsync(_product)).Count);
    }

    [Theory]
    [InlineData(ReviewStatus.Pending)]
    [InlineData(ReviewStatus.Declined)]
    public async Task Leaving_the_approved_ones_ends_featuring(ReviewStatus status)
    {
        await SentAsync((5, "Soft fabric"));
        var review = await ApprovedAsync();
        review = (await _inbox.FeatureAsync(review)).Ok().Json;
        Assert.True(Is(review, "isFeatured"));

        (await _inbox.DecideAsync(status, review)).Ok();
        Assert.False(Is(await _inbox.OneAsync(Id(review)), "isFeatured"));

        (await _inbox.DecideAsync(ReviewStatus.Approved, await _inbox.OneAsync(Id(review)))).Ok();
        Assert.False(Is(await _inbox.OneAsync(Id(review)), "isFeatured"));
    }

    [Fact]
    public async Task Only_an_approved_comment_is_featured()
    {
        await SentAsync((5, "Soft fabric"), (4, null));
        var read = await _inbox.ItemsAsync("withComment=false");
        var (onlyStars, waiting) = (read[0], read[1]);

        (await _inbox.FeatureAsync(waiting)).Refused(HttpStatusCode.Conflict, "REVIEW_NOT_APPROVED");
        (await _inbox.FeatureAsync(onlyStars)).Refused(HttpStatusCode.Conflict, "REVIEW_NOT_APPROVED");

        var featured = (await _inbox.FeatureAsync(await ApprovedAsync())).Ok().Json;
        Assert.Equal((Id(waiting), true, "Soft fabric"), (Id(featured), Is(featured, "isFeatured"), Text(featured, "comment")));
        Assert.Equal(featured.GetRawText(), (await _inbox.OneAsync(Id(waiting))).GetRawText());

        Assert.False(Is((await _inbox.FeatureAsync(featured, isFeatured: false)).Ok().Json, "isFeatured"));
    }

    [Fact]
    public async Task A_note_is_for_the_staff_only()
    {
        var shopper = (await SentAsync((2, "It shrank")))[0];
        var review = Assert.Single(await _inbox.ItemsAsync());

        (await _inbox.NoteAsync(review, new string('a', 501))).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        review = (await _inbox.NoteAsync(review, " Hoda washed it hot\r\ncall her ")).Ok().Json;
        Assert.Equal(("Hoda washed it hot\ncall her", "Pending"), (Text(review, "internalNote"), Text(review, "status")));

        Assert.DoesNotContain("Hoda", (await shopper.MyReviewAsync(_product)).Ok().Body, StringComparison.Ordinal);
        Assert.Contains(await Api.AuditAsync(), entry => entry is { EntityType: nameof(Review), ChangesJson: { } changes }
            && changes.Contains("internalNote", StringComparison.OrdinalIgnoreCase));
        await AssertNowhereAsync("Hoda", "washed");

        review = (await _inbox.NoteAsync(review, "  ")).Ok().Json;
        Assert.Null(Text(review, "internalNote"));
    }

    [Fact]
    public async Task An_old_version_changes_nothing_and_a_review_that_is_gone_is_not_found()
    {
        var shopper = (await SentAsync((5, "Soft fabric")))[0];
        var old = await ApprovedAsync();
        (await shopper.RateAsync(_product, 5, Unread)).Ok();

        (await _inbox.FeatureAsync(old)).Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");
        (await _inbox.NoteAsync(old, "Fine")).Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");
        Assert.Null(Assert.Single(await Api.ReviewsAsync()).InternalNote);

        (await shopper.DeleteReviewAsync(_product)).Ok();
        (await _inbox.FeatureAsync(old)).Refused(HttpStatusCode.NotFound, "REVIEW_NOT_FOUND");
        (await _inbox.NoteAsync(old, "Fine")).Refused(HttpStatusCode.NotFound, "REVIEW_NOT_FOUND");
    }

    [Fact]
    public async Task The_shop_hears_of_what_shoppers_see_change()
    {
        await SentAsync((5, "one"), (5, "two"), (5, "three"));
        string[] comments = ["home", "reviews"];
        string[] figures = ["best-sellers", "catalog", $"product:{_product}", "reviews"];
        var waiting = await _inbox.ItemsAsync();

        await AssertTagsAsync(comments, () => _inbox.DecideAsync(ReviewStatus.Approved, waiting[0], waiting[1]));
        await AssertTagsAsync(figures, () => _inbox.DecideAsync(ReviewStatus.Declined, waiting[2]));
        var shown = await _inbox.OneAsync(Id(waiting[0]));
        await AssertTagsAsync([], () => _inbox.NoteAsync(shown, "Fine"));
        shown = await _inbox.OneAsync(Id(shown));
        await AssertTagsAsync(comments, () => _inbox.FeatureAsync(shown));
        shown = await _inbox.OneAsync(Id(shown));
        await AssertTagsAsync([], () => _inbox.FeatureAsync(shown));
        shown = await _inbox.OneAsync(Id(shown));
        await AssertTagsAsync(comments, () => _inbox.DecideAsync(ReviewStatus.Pending, shown));
        await AssertTagsAsync([], () => _inbox.DecideAsync(ReviewStatus.Approved, shown)); // An old version.
    }

    [Fact]
    public async Task A_text_that_she_changes_while_the_decision_waits_is_not_published()
    {
        var shopper = (await SentAsync((5, "Soft fabric")))[0];
        var read = Assert.Single(await _inbox.ItemsAsync());

        var (sent, decided) = await InTurnAsync(
            () => shopper.RateAsync(_product, 5, Unread), () => _inbox.DecideAsync(ReviewStatus.Approved, read));

        sent.Ok();
        AssertChanged(decided.Ok(), [], (Id(read), "REVIEW_CHANGED"));
        var review = Assert.Single(await Api.ReviewsAsync());
        Assert.Equal((Unread, ReviewStatus.Pending), (review.Comment, review.Status));
    }

    [Fact]
    public async Task Of_two_decisions_at_once_the_first_one_stays()
    {
        await SentAsync((5, "Soft fabric"));
        var read = Assert.Single(await _inbox.ItemsAsync());

        var (first, second) = await InTurnAsync(
            () => _inbox.DecideAsync(ReviewStatus.Declined, read), () => _inbox.DecideAsync(ReviewStatus.Approved, read));

        AssertChanged(first.Ok(), read);
        AssertChanged(second.Ok(), [], (Id(read), "REVIEW_CHANGED"));
        Assert.Equal(ReviewStatus.Declined, Assert.Single(await Api.ReviewsAsync()).Status);
    }

    [Fact]
    public async Task The_orders_staff_neither_read_nor_change_reviews()
    {
        await SentAsync((5, "Soft fabric"));
        var read = Assert.Single(await _inbox.ItemsAsync());
        await Api.AddAdminAsync("orders@example.com", AdminRole.OrdersStaff);
        var staff = new ReviewInbox(Api, await Api.SignInAsync("orders@example.com"));

        Assert.All(
            [
                await staff.ReadAsync(), await staff.OpenAsync(Id(read)), await staff.CountAsync(), await staff.DecideAsync(ReviewStatus.Approved, read),
                await staff.FeatureAsync(read), await staff.NoteAsync(read, "Fine"),
            ],
            answer => Assert.Equal(HttpStatusCode.Forbidden, answer.Status));
        Assert.Equal(ReviewStatus.Pending, Assert.Single(await Api.ReviewsAsync()).Status);
    }

    private static string? Text(JsonElement item, string name) => item.GetProperty(name).GetString();

    private static bool Is(JsonElement item, string name) => item.GetProperty(name).GetBoolean();

    private static void AssertChanged(Answer answer, params JsonElement[] updated) => AssertChanged(answer, updated, []);

    private static void AssertChanged(Answer answer, JsonElement[] updated, params (int Id, string Code)[] skipped)
    {
        Assert.Equal(updated.Select(Id).Order(), answer.Json.GetProperty("updated").EnumerateArray().Select(id => id.GetInt32()).Order());
        Assert.Equal(skipped, answer.Json.GetProperty("skipped").EnumerateArray().Select(review => (Id(review), Text(review, "code")!)));
    }

    /// <summary>A guest for each, one minute after another.</summary>
    private async Task<List<Shopper>> SentAsync(params (int Stars, string? Comment)[] reviews)
    {
        List<Shopper> shoppers = [];
        foreach (var (stars, comment) in reviews)
        {
            Api.Clock.Advance(TimeSpan.FromMinutes(1));
            shoppers.Add(new Shopper(Api));
            (await shoppers[^1].RateAsync(_product, stars, comment)).Ok();
        }

        return shoppers;
    }

    /// <summary>The only one that waits, approved.</summary>
    private async Task<JsonElement> ApprovedAsync()
    {
        var waiting = Assert.Single(await _inbox.ItemsAsync("status=Pending"));
        (await _inbox.DecideAsync(ReviewStatus.Approved, waiting)).Ok();
        return await _inbox.OneAsync(Id(waiting));
    }

    /// <summary>Both stand in front of the product's rating row, in this order, before the first of them may go on.</summary>
    private async Task<(Answer First, Answer Second)> InTurnAsync(Func<Task<Answer>> first, Func<Task<Answer>> second)
    {
        List<Task<Answer>> calls = [];
        await Api.SaveAsync(async db =>
        {
            await db.Database.ExecuteSqlAsync(
                $"SELECT ProductId FROM ProductRatings WITH (UPDLOCK, ROWLOCK) WHERE ProductId = {_product}", Token);
            foreach (var call in new[] { first, second })
            {
                calls.Add(Task.Run(call, Token));
                await Eventually.TrueAsync(async () => await RowWaits.CountAsync(db) == calls.Count, TimeSpan.FromSeconds(30));
            }

            return true;
        });
        return (await calls[0], await calls[1]);
    }

    private async Task AssertTagsAsync(string[] expected, Func<Task<Answer>> call)
    {
        _shop.Storefront.Clear();
        (await call()).Ok();
        Assert.Equal(expected, _shop.Storefront.Tags.Order());
    }

    /// <summary>Neither in the audit log nor in the log files.</summary>
    private async Task AssertNowhereAsync(params string[] words)
    {
        var entries = await Api.AuditAsync();
        Assert.All(words, word =>
        {
            Assert.DoesNotContain(entries, entry => entry.ChangesJson?.Contains(word, StringComparison.OrdinalIgnoreCase) == true);
            Assert.DoesNotContain(_shop.Logs.Everything(), line => line.Contains(word, StringComparison.OrdinalIgnoreCase));
        });
    }
}
