using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Reviews;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Reviews;

/// <summary>T012 (013, US1): a shopper rates a product, reads what she sent, changes it and takes it back.</summary>
public sealed class SendReviewTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;
    private int _product;
    private int _variant;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private AdminApi Api => _shop.Api;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing);
        (_product, _variant) = await _shop.Catalog.StockedAsync(9);
    }

    public async ValueTask DisposeAsync()
    {
        await Api.AssertRatingsEqualReviewsAsync();
        await _shop.DisposeAsync();
    }

    [Fact]
    public async Task A_guest_sends_stars_and_a_comment()
    {
        var guest = new Shopper(Api);

        var sent = (await guest.RateAsync(_product, 4, "  Soft fabric\r\nand a good cut ")).Ok();

        Assert.StartsWith("guest_id=", Assert.Single(sent.SetCookies), StringComparison.Ordinal);
        Assert.Equal("no-store", sent.CacheControl);
        AssertReview(sent, 4, "Soft fabric\nand a good cut", "PENDING", "Customer 0001");
        Assert.Equal(Api.Clock.UtcNow, Review(sent).GetProperty("sentAt").GetDateTime());
        Assert.False(Review(sent).GetProperty("isVerified").GetBoolean());
        var figures = sent.Json.GetProperty("rating");
        Assert.Equal((4m, 1), (figures.GetProperty("average").GetDecimal(), figures.GetProperty("count").GetInt32()));

        var stored = Assert.Single(await Api.ReviewsAsync());
        Assert.Equal((_product, null, 1, null, (byte)4, ReviewStatus.Pending),
            (stored.ProductId, stored.CustomerId, stored.GuestNumber, stored.DisplayName, stored.Rating, stored.Status));
        var rating = await Api.RatingAsync(_product);
        Assert.Equal((1, 4.00m), (rating.Count, rating.Average));
    }

    [Fact]
    public async Task A_guest_keeps_her_number_and_the_next_one_gets_another()
    {
        var other = Id(await _shop.Catalog.PublishedAsync(_shop.Catalog.Body("Silk scarf")));
        var first = new Shopper(Api);
        (await first.RateAsync(_product, 4)).Ok();
        var id = first.GuestId;

        AssertReview((await first.RateAsync(other, 5, "Lovely colour")).Ok(), 5, "Lovely colour", "PENDING", "Customer 0001");
        AssertReview((await new Shopper(Api).RateAsync(other, 3)).Ok(), 3, null, "COUNTED", "Customer 0002");

        Assert.Equal(id, first.GuestId);
        Assert.Equal("عميلة ٠٠٠١", Review((await first.MyReviewAsync(_product, "ar")).Ok()).GetProperty("name").GetString());
        Assert.Equal([1, 1, 2], (await Api.ReviewsAsync()).Select(review => review.GuestNumber!.Value));
    }

    [Fact]
    public async Task Sending_again_changes_the_one_review()
    {
        var guest = new Shopper(Api);
        (await guest.RateAsync(_product, 4, "Soft fabric")).Ok();
        await Api.DecideAsync(Assert.Single(await Api.ReviewsAsync()), ReviewStatus.Approved);
        Api.Clock.Advance(TimeSpan.FromMinutes(5));

        var sameText = (await guest.RateAsync(_product, 5, "Soft fabric ")).Ok();
        AssertReview(sameText, 5, "Soft fabric", "PUBLISHED", "Customer 0001");
        Assert.Equal(Api.Clock.UtcNow, Review(sameText).GetProperty("sentAt").GetDateTime());

        AssertReview((await guest.RateAsync(_product, 5, "It shrank")).Ok(), 5, "It shrank", "PENDING", "Customer 0001");
        AssertReview((await guest.RateAsync(_product, 2, "  \n ")).Ok(), 2, null, "COUNTED", "Customer 0001");

        Assert.Single(await Api.ReviewsAsync());
        Assert.Equal((1, 2m), ((await Api.RatingAsync(_product)).Count, (await Api.RatingAsync(_product)).Average));
    }

    [Fact]
    public async Task After_a_decline_only_another_comment_counts_again()
    {
        var guest = new Shopper(Api);
        (await guest.RateAsync(_product, 1, "Bad words")).Ok();
        await Api.DecideAsync(Assert.Single(await Api.ReviewsAsync()), ReviewStatus.Declined);

        AssertReview((await guest.RateAsync(_product, 2, "Bad words")).Ok(), 2, "Bad words", "NOT_PUBLISHED", "Customer 0001");
        Assert.Equal(0, (await Api.RatingAsync(_product)).Count);

        AssertReview((await guest.RateAsync(_product, 2, "Too long for me")).Ok(), 2, "Too long for me", "PENDING", "Customer 0001");
        Assert.Equal(1, (await Api.RatingAsync(_product)).Count);

        // Nothing is left to decide about, so the stars alone count too.
        await Api.DecideAsync(Assert.Single(await Api.ReviewsAsync()), ReviewStatus.Declined);
        AssertReview((await guest.RateAsync(_product, 3)).Ok(), 3, null, "COUNTED", "Customer 0001");
        Assert.Equal(1, (await Api.RatingAsync(_product)).Count);
    }

    [Fact]
    public async Task A_customer_signs_with_the_name_she_has_when_she_sends()
    {
        var customer = await _shop.SignedInAsync();
        Assert.Equal("Mona R.", (await customer.MyReviewAsync(_product)).Ok().Text("name"));

        var sent = (await customer.RateAsync(_product, 5, "Soft fabric")).Ok();
        AssertReview(sent, 5, "Soft fabric", "PENDING", "Mona R.");
        Assert.Empty(sent.SetCookies);

        await Api.WithDbAsync(db => db.Customers.ExecuteUpdateAsync(set => set.SetProperty(her => her.FullName, "منى المصري"), Token));
        var read = (await customer.MyReviewAsync(_product)).Ok();
        Assert.Equal(("Mona R.", "منى م."), (Review(read).GetProperty("name").GetString(), read.Text("name")));
        AssertReview((await customer.RateAsync(_product, 5, "Soft fabric")).Ok(), 5, "Soft fabric", "PENDING", "منى م.");

        var stored = Assert.Single(await Api.ReviewsAsync());
        Assert.Equal((true, null, null), (stored.CustomerId is not null, stored.GuestKey, stored.GuestNumber));
    }

    [Fact]
    public async Task What_she_bought_and_kept_makes_her_review_verified()
    {
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (_variant, 1));
        (await buyer.Shopper.RateAsync(_product, 5)).Ok();
        var desk = await OrderDesk.OpenAsync(_shop, await buyer.OrderAsync(_shop));

        await desk.ReachAsync(OrderStatus.Shipped);
        Assert.False(await IsVerifiedAsync(buyer.Shopper));

        (await desk.MoveAsync(OrderStatus.Delivered)).Ok();
        Assert.True(await IsVerifiedAsync(buyer.Shopper));
        Assert.True(Review((await buyer.Shopper.RateAsync(_product, 4)).Ok()).GetProperty("isVerified").GetBoolean());

        // Neither another customer nor another product has anything of this order.
        var other = Id(await _shop.Catalog.PublishedAsync(_shop.Catalog.Body("Silk scarf")));
        Assert.False(Review((await buyer.Shopper.RateAsync(other, 4)).Ok()).GetProperty("isVerified").GetBoolean());
        var friend = await _shop.SignedInAsync("01012345679");
        Assert.False(Review((await friend.RateAsync(_product, 4)).Ok()).GetProperty("isVerified").GetBoolean());

        (await desk.ReturnAsync([(await desk.ItemAsync(_shop, _variant), true)])).Ok();
        Assert.False(await IsVerifiedAsync(buyer.Shopper));
    }

    [Theory]
    [InlineData("Look at www.example.com", "REVIEW_COMMENT_HAS_LINK")]
    [InlineData("Write to me@example.com", "REVIEW_COMMENT_HAS_LINK")]
    [InlineData(null, "VALIDATION_FAILED")] // 1,001 characters.
    public async Task A_refused_comment_costs_no_try_and_starts_no_guest(string? comment, string code)
    {
        var guest = new Shopper(Api);
        comment ??= new string('x', 1001);

        for (var time = 0; time < 6; time++)
        {
            var refused = await guest.RateAsync(_product, 4, comment);
            refused.Refused(HttpStatusCode.BadRequest, code);
            Assert.Empty(refused.SetCookies);
            Assert.True(refused.Json.GetProperty("errors").TryGetProperty("comment", out _), refused.Body);
            Assert.DoesNotContain(comment, refused.Body, StringComparison.Ordinal);
        }

        Assert.Empty(await Api.ReviewsAsync());
        for (var time = 0; time < 5; time++)
        {
            (await guest.RateAsync(_product, 4, new string('x', 1000))).Ok();
        }
    }

    [Fact]
    public async Task Stars_are_from_1_to_5()
    {
        var guest = new Shopper(Api);

        foreach (var stars in new[] { 0, 6, -1, 256, 260 })
        {
            (await guest.RateAsync(_product, stars)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        }

        (await guest.SendAsync(HttpMethod.Put, $"/products/{_product}/my-review", new { comment = "Soft fabric" }))
            .Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await guest.RateAsync(0, 4)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await guest.MyReviewAsync(0)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await guest.DeleteReviewAsync(0)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.Empty(await Api.ReviewsAsync());
    }

    [Fact]
    public async Task Only_what_shoppers_see_can_be_rated()
    {
        var draft = Id(await _shop.Catalog.CreateAsync());
        var archived = Id(await _shop.Catalog.PublishedAsync());
        (await _shop.Owner.PostAsync($"/products/{archived}/archive")).Ok();
        var deleted = Id(await _shop.Catalog.PublishedAsync());
        (await _shop.Owner.DeleteAsync($"/products/{deleted}")).Ok();

        foreach (var product in new[] { draft, archived, deleted, int.MaxValue })
        {
            var refused = await new Shopper(Api).RateAsync(product, 4);
            refused.Refused(HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND");
            Assert.Empty(refused.SetCookies);
        }

        // A refusal draws no number either.
        AssertReview((await new Shopper(Api).RateAsync(_product, 4)).Ok(), 4, null, "COUNTED", "Customer 0001");
    }

    [Fact]
    public async Task A_review_of_a_product_that_was_hidden_later_can_be_read_and_deleted_but_not_changed()
    {
        var guest = new Shopper(Api);
        (await guest.RateAsync(_product, 4, "Soft fabric")).Ok();
        (await _shop.Owner.PostAsync($"/products/{_product}/archive")).Ok();

        (await guest.RateAsync(_product, 5, "Soft fabric")).Refused(HttpStatusCode.NotFound, "PRODUCT_NOT_FOUND");
        AssertReview((await guest.MyReviewAsync(_product)).Ok(), 4, "Soft fabric", "PENDING", "Customer 0001");

        (await guest.DeleteReviewAsync(_product)).Ok();
        Assert.Empty(await Api.ReviewsAsync());
    }

    [Fact]
    public async Task Deleting_removes_her_review_only_and_can_be_repeated()
    {
        var guest = new Shopper(Api);
        var other = new Shopper(Api);
        (await guest.RateAsync(_product, 1, "Bad")).Ok();
        (await other.RateAsync(_product, 5)).Ok();

        var deleted = await guest.DeleteReviewAsync(_product);
        Assert.Equal((HttpStatusCode.NoContent, "no-store"), (deleted.Status, deleted.CacheControl));
        Assert.Equal(HttpStatusCode.NoContent, (await guest.DeleteReviewAsync(_product)).Status);

        Assert.Equal(5, Assert.Single(await Api.ReviewsAsync()).Rating);
        Assert.Equal((1, 5m), ((await Api.RatingAsync(_product)).Count, (await Api.RatingAsync(_product)).Average));
        AssertNoReview(await guest.MyReviewAsync(_product), name: "");

        // Whoever sent nothing has nothing to delete, and is no guest for asking.
        var stranger = await new Shopper(Api).DeleteReviewAsync(_product);
        Assert.Equal(HttpStatusCode.NoContent, stranger.Status);
        Assert.Empty(stranger.SetCookies);

        // She may rate it again.
        (await guest.RateAsync(_product, 3)).Ok();
        Assert.Equal((2, 4m), ((await Api.RatingAsync(_product)).Count, (await Api.RatingAsync(_product)).Average));
    }

    [Fact]
    public async Task Reading_before_she_sent_anything_starts_no_guest()
    {
        var stranger = await new Shopper(Api).MyReviewAsync(_product);
        AssertNoReview(stranger, name: "");
        Assert.Equal("no-store", stranger.CacheControl);
        Assert.Empty(stranger.SetCookies);

        // A guest who only has a bag has no number yet.
        var guest = new Shopper(Api);
        (await guest.AddAsync(_variant)).Ok();
        AssertNoReview(await guest.MyReviewAsync(_product), name: "");

        var other = Id(await _shop.Catalog.PublishedAsync(_shop.Catalog.Body("Silk scarf")));
        (await guest.RateAsync(other, 4)).Ok();
        AssertNoReview(await guest.MyReviewAsync(_product), name: "Customer 0001");
        AssertNoReview(await guest.MyReviewAsync(_product, "ar"), name: "عميلة ٠٠٠١");
    }

    [Fact]
    public async Task A_browser_whose_session_ended_is_told_so_and_never_taken_for_a_guest()
    {
        var customer = await _shop.SignedInAsync();
        (await customer.RateAsync(_product, 4)).Ok();
        await Api.WithDbAsync(db => db.CustomerRefreshTokens.ExecuteDeleteAsync(Token));

        (await customer.MyReviewAsync(_product)).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        (await customer.RateAsync(_product, 1)).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        (await customer.DeleteReviewAsync(_product)).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");

        Assert.Equal(4, Assert.Single(await Api.ReviewsAsync()).Rating);
    }

    [Fact]
    public async Task A_customer_who_is_blocked_meanwhile_sends_and_deletes_nothing()
    {
        var customer = await _shop.SignedInAsync();
        (await customer.RateAsync(_product, 4)).Ok();

        // Both requests have passed the sign-in and wait for her row.
        Task<Answer>[] late = [];
        await Api.SaveAsync(async db =>
        {
            await db.Customers.ExecuteUpdateAsync(set => set.SetProperty(her => her.IsBlocked, true), Token);
            late = [Task.Run(() => customer.RateAsync(_product, 1), Token), Task.Run(() => customer.DeleteReviewAsync(_product), Token)];
            await Eventually.TrueAsync(async () => await RowWaits.CountAsync(db) == late.Length, TimeSpan.FromSeconds(30));
            return true;
        });

        Assert.All(await Task.WhenAll(late), answer => answer.Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED"));
        Assert.Equal(4, Assert.Single(await Api.ReviewsAsync()).Rating);
    }

    [Fact]
    public async Task Nothing_she_wrote_is_logged_or_audited()
    {
        const string ip = "10.7.7.7";
        var guest = new Shopper(Api, ip);
        var customer = await _shop.SignedInAsync(ip: "10.7.7.8");
        var audited = (await Api.AuditAsync()).Count;

        foreach (var shopper in new[] { guest, customer })
        {
            (await shopper.RateAsync(_product, 4, "Zephyr fabric")).Ok();
            (await shopper.RateAsync(_product, 4, "Zephyr at www.example.com")).Refused(HttpStatusCode.BadRequest, "REVIEW_COMMENT_HAS_LINK");
            (await shopper.MyReviewAsync(_product)).Ok();
        }

        var id = guest.GuestId!;
        (await guest.DeleteReviewAsync(_product)).Ok();

        Assert.Equal(audited, (await Api.AuditAsync()).Count);
        Assert.Contains(_shop.Logs.Everything(), line => line.Contains("SendReview", StringComparison.Ordinal));
        Assert.All(new[] { "Zephyr", "Mona R", CustomerSignIn.Name, id, ip, "10.7.7.8" }, secret =>
            Assert.DoesNotContain(_shop.Logs.Everything(), line => line.Contains(secret, StringComparison.OrdinalIgnoreCase)));
    }

    private static JsonElement Review(Answer answer) => answer.Json.GetProperty("review");

    private static void AssertReview(Answer answer, int stars, string? comment, string status, string name)
    {
        var review = Review(answer);
        Assert.Equal((stars, comment, status, name),
            (review.GetProperty("rating").GetInt32(), review.GetProperty("comment").GetString(),
                review.GetProperty("status").GetString(), review.GetProperty("name").GetString()));
    }

    private static void AssertNoReview(Answer answer, string name)
    {
        Assert.Equal(JsonValueKind.Null, Review(answer.Ok()).ValueKind);
        Assert.Equal(name, answer.Text("name"));
    }

    private async Task<bool> IsVerifiedAsync(Shopper shopper) =>
        Review((await shopper.MyReviewAsync(_product)).Ok()).GetProperty("isVerified").GetBoolean();
}
