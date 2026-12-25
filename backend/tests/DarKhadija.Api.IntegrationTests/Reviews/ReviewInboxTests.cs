using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Reviews;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Reviews;

/// <summary>T034 (013, US2): what the staff read in the inbox, and how they narrow it down.</summary>
public sealed class ReviewInboxTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;
    private ReviewInbox _inbox = null!;
    private int _dress;
    private int _scarf;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private AdminApi Api => _shop.Api;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, ReviewSetup.NoLimits);
        _inbox = new ReviewInbox(_shop.Api, _shop.Owner);
        _dress = Id(await _shop.Catalog.PublishedAsync(_shop.Catalog.Body("Evening dress")));
        _scarf = Id(await _shop.Catalog.PublishedAsync(_shop.Catalog.Body("Silk scarf")));
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task A_guests_comment_arrives_with_everything_the_staff_need()
    {
        (await new Shopper(Api).RateAsync(_dress, 4, "Soft fabric\nand a good cut")).Ok();

        var answer = (await _inbox.ReadAsync()).Ok();

        Assert.Equal((1, 50, 1), (Number(answer.Json, "page"), Number(answer.Json, "pageSize"), Number(answer.Json, "total")));
        var review = Assert.Single(answer.Json.GetProperty("items").EnumerateArray().ToList());
        Assert.Equal(
            (4, "Soft fabric\nand a good cut", "عميلة ٠٠٠١", "Customer 0001", "Pending"),
            (Number(review, "rating"), Text(review, "comment"), Text(review, "nameAr"), Text(review, "nameEn"), Text(review, "status")));
        Assert.Equal((true, false, false), (Is(review, "isGuest"), Is(review, "isVerified"), Is(review, "isFeatured")));
        Assert.Equal(Api.Clock.UtcNow, review.GetProperty("sentAt").GetDateTime());
        Assert.All(["internalNote", "moderatedBy", "moderatedAt"], empty => Assert.Equal(JsonValueKind.Null, review.GetProperty(empty).ValueKind));

        var product = review.GetProperty("product");
        Assert.Equal((_dress, "Evening dress", true, false),
            (Id(product), Text(product, "nameEn"), Is(product, "isVisible"), Is(product, "isDeleted")));
        Assert.StartsWith(AdminApi.ImagesAddress, Text(product.GetProperty("cover"), "url"), StringComparison.Ordinal);

        // Who she is stays in the database: neither her key nor an account is part of the answer.
        Assert.Equal(
            ["comment", "id", "internalNote", "isFeatured", "isGuest", "isVerified", "moderatedAt", "moderatedBy", "nameAr", "nameEn",
                "product", "rating", "sentAt", "status", "version"],
            review.EnumerateObject().Select(property => property.Name).Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task A_customers_name_is_the_same_in_both_languages_and_a_delivery_makes_her_verified()
    {
        var (coat, variant) = await _shop.Catalog.StockedAsync(4, "Wool coat");
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (variant, 1));
        (await buyer.Shopper.RateAsync(coat, 5, "Warm")).Ok();
        Assert.False(Is(Assert.Single(await _inbox.ItemsAsync()), "isVerified"));

        await (await OrderDesk.OpenAsync(_shop, await buyer.OrderAsync(_shop))).ReachAsync(OrderStatus.Delivered);

        var review = Assert.Single(await _inbox.ItemsAsync());
        Assert.Equal(("Mona R.", "Mona R.", false, true),
            (Text(review, "nameAr"), Text(review, "nameEn"), Is(review, "isGuest"), Is(review, "isVerified")));
    }

    [Fact]
    public async Task Each_filter_works_alone_and_with_the_others()
    {
        // The product, the stars, the comment and what was decided.
        (int Product, int Stars, string? Comment, ReviewStatus? Status)[] sent =
        [
            (_dress, 5, "one", null), (_dress, 1, "two", null), (_scarf, 5, "three", null), (_dress, 5, "four", ReviewStatus.Approved),
            (_scarf, 1, "five", ReviewStatus.Declined), (_dress, 5, null, null), (_scarf, 1, null, ReviewStatus.Declined),
        ];
        List<int> ids = [];
        foreach (var (product, stars, comment, status) in sent)
        {
            Api.Clock.Advance(TimeSpan.FromMinutes(1));
            (await new Shopper(Api).RateAsync(product, stars, comment)).Ok();
            var review = (await Api.ReviewsAsync())[^1];
            ids.Add(review.Id);
            if (status is { } decided)
            {
                await Api.DecideAsync(review, decided);
            }
        }

        // The newest comes first, and stars without a comment only when asked for.
        await AssertFoundAsync("", 4, 3, 2, 1, 0);
        await AssertFoundAsync("withComment=false", 6, 5, 4, 3, 2, 1, 0);
        await AssertFoundAsync("status=Pending", 2, 1, 0);
        await AssertFoundAsync("status=Pending&withComment=false", 2, 1, 0);
        await AssertFoundAsync("status=Approved", 3);
        await AssertFoundAsync("status=Approved&withComment=false", 5, 3);
        await AssertFoundAsync("status=Declined&withComment=false", 6, 4);
        await AssertFoundAsync("stars=1", 4, 1);
        await AssertFoundAsync($"productId={_scarf}", 4, 2);
        await AssertFoundAsync($"status=Pending&stars=5&productId={_dress}", 0);
        await AssertFoundAsync($"status=Declined&stars=1&productId={_scarf}&withComment=false", 6, 4);
        await AssertFoundAsync($"status=Approved&stars=1&productId={_dress}&withComment=false");

        await AssertCountsAsync("", 3, 1, 1);
        await AssertCountsAsync("withComment=true", 3, 1, 1);
        await AssertCountsAsync("withComment=false", 3, 2, 2);

        async Task AssertFoundAsync(string query, params int[] places)
        {
            var found = await _inbox.ItemsAsync(query);
            Assert.True(places.Select(place => ids[place]).SequenceEqual(found.Select(Id)), $"{query}: {string.Join(',', found.Select(Id))}");
        }
    }

    [Fact]
    public async Task One_review_is_read_as_the_list_shows_it_until_she_deletes_it()
    {
        var shopper = new Shopper(Api);
        (await shopper.RateAsync(_dress, 4, "Soft fabric")).Ok();
        var listed = Assert.Single(await _inbox.ItemsAsync());

        Assert.Equal(listed.GetRawText(), (await _inbox.OpenAsync(Id(listed))).Ok().Body);

        (await shopper.DeleteReviewAsync(_dress)).Ok();
        (await _inbox.OpenAsync(Id(listed))).Refused(HttpStatusCode.NotFound, "REVIEW_NOT_FOUND");
    }

    [Fact]
    public async Task Counts_are_there_without_any_review() => await AssertCountsAsync("", 0, 0, 0);

    [Fact]
    public async Task Pages_never_repeat_or_lose_a_review_of_the_same_moment()
    {
        for (var number = 0; number < 5; number++)
        {
            (await new Shopper(Api).RateAsync(_dress, 5, "Soft fabric")).Ok(); // The clock stands still.
        }

        List<int> seen = [];
        for (var page = 1; page <= 3; page++)
        {
            var answer = (await _inbox.ReadAsync($"page={page}&pageSize=2")).Ok().Json;
            Assert.Equal(5, Number(answer, "total"));
            seen.AddRange(answer.GetProperty("items").EnumerateArray().Select(Id));
        }

        Assert.Equal((await Api.ReviewsAsync()).Select(review => review.Id).Reverse(), seen);
        Assert.Empty(await _inbox.ItemsAsync("page=4&pageSize=2"));
    }

    [Fact]
    public async Task Reviews_of_hidden_and_deleted_products_stay_and_say_so()
    {
        (await new Shopper(Api).RateAsync(_dress, 5, "Soft fabric")).Ok();
        (await new Shopper(Api).RateAsync(_scarf, 4, "Lovely colour")).Ok();
        (await _shop.Owner.PostAsync($"/products/{_dress}/archive")).Ok();
        (await _shop.Owner.DeleteAsync($"/products/{_scarf}")).Ok();

        var products = (await _inbox.ItemsAsync()).ConvertAll(review => review.GetProperty("product"));

        Assert.Equal(
            [("Silk scarf", false, true), ("Evening dress", false, false)],
            products.Select(product => (Text(product, "nameEn")!, Is(product, "isVisible"), Is(product, "isDeleted"))));
        Assert.Equal(_scarf, Id(Assert.Single(await _inbox.ItemsAsync($"productId={_scarf}")).GetProperty("product")));
    }

    [Fact]
    public async Task A_product_in_a_hidden_category_is_hidden_too()
    {
        (await new Shopper(Api).RateAsync(_dress, 5, "Soft fabric")).Ok();
        await Api.WithDbAsync(db => db.Categories.ExecuteUpdateAsync(set => set.SetProperty(category => category.IsActive, false), Token));

        var product = Assert.Single(await _inbox.ItemsAsync()).GetProperty("product");

        Assert.Equal((false, false), (Is(product, "isVisible"), Is(product, "isDeleted")));
    }

    [Fact]
    public async Task A_deleted_account_leaves_stars_that_belong_to_nobody()
    {
        var customer = await _shop.SignedInAsync();
        (await customer.RateAsync(_dress, 2, "It shrank")).Ok();
        Api.Clock.Advance(TimeSpan.FromMinutes(1)); // Until then her phone gets no other code.
        var asked = (await customer.SendAsync(HttpMethod.Post, "/me/deletion/code")).Ok();
        (await customer.SendAsync(
            HttpMethod.Post, "/me/deletion", new { challengeId = asked.Text("challengeId"), code = _shop.Messages.Code })).Ok();

        Assert.Empty(await _inbox.ItemsAsync());
        var left = Assert.Single(await _inbox.ItemsAsync("withComment=false"));

        Assert.Equal((2, "Approved", null, null, null, false),
            (Number(left, "rating"), Text(left, "status"), Text(left, "nameAr"), Text(left, "nameEn"), Text(left, "comment"), Is(left, "isGuest")));
    }

    [Theory]
    [InlineData("status=Lost")]
    [InlineData("stars=0")]
    [InlineData("stars=6")]
    [InlineData("productId=0")]
    [InlineData("page=0")]
    [InlineData("pageSize=101")]
    public async Task A_filter_that_makes_no_sense_is_refused(string query) =>
        Assert.Equal(HttpStatusCode.BadRequest, (await _inbox.ReadAsync(query)).Status);

    private static string? Text(JsonElement item, string name) => item.GetProperty(name).GetString();

    private static int Number(JsonElement item, string name) => item.GetProperty(name).GetInt32();

    private static bool Is(JsonElement item, string name) => item.GetProperty(name).GetBoolean();

    private async Task AssertCountsAsync(string query, int pending, int approved, int declined)
    {
        var counts = (await _inbox.CountAsync(query)).Ok().Json;
        Assert.Equal((pending, approved, declined), (Number(counts, "pending"), Number(counts, "approved"), Number(counts, "declined")));
    }
}
