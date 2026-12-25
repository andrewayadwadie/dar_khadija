using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Reviews;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Reviews;

/// <summary>T045 (013, US3): what everybody reads on /reviews. <see cref="HomeReviewsTests"/> has the section of the home page.</summary>
public sealed class PublicReviewsTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;
    private ReviewInbox _inbox = null!;
    private int _dress;

    private AdminApi Api => _shop.Api;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, ReviewSetup.NoLimits);
        _inbox = new ReviewInbox(_shop.Api, _shop.Owner);
        _dress = Id(await _shop.Catalog.PublishedAsync(_shop.Catalog.Body("Evening dress")));
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task Without_any_review_the_list_is_empty()
    {
        var answer = await ReadAsync();

        Assert.Equal((0, 1, 12, 0), Paging(answer));
        Assert.Equal((0m, 0), Overall(answer));
    }

    [Fact]
    public async Task Twelve_a_page_with_the_newest_first()
    {
        List<int> ids = [];
        for (var number = 1; number <= 13; number++)
        {
            ids.Add(await _inbox.PublishAsync(_dress, 5, $"Comment {number}"));
        }

        ids.Reverse();
        var first = await ReadAsync();
        Assert.Equal((12, 1, 12, 13), Paging(first));
        Assert.Equal(ids.Take(12), Items(first).Select(Id));

        var second = await ReadAsync("page=2");
        Assert.Equal((1, 2, 12, 13), Paging(second));
        Assert.Equal(ids.Skip(12), Items(second).Select(Id));

        Assert.Equal((0, 3, 12, 13), Paging(await ReadAsync("page=3")));
    }

    [Fact]
    public async Task A_review_has_everything_that_a_card_shows_and_nothing_else()
    {
        await _inbox.PublishAsync(_dress, 4, "Soft fabric\n<b>and</b> a good cut");

        var english = Assert.Single(Items(await ReadAsync("lang=en")));
        var arabic = Assert.Single(Items(await ReadAsync("lang=ar")));

        Assert.Equal(
            (4, "Soft fabric\n<b>and</b> a good cut", "Customer 0001", false),
            (Number(english, "rating"), Text(english, "comment"), Text(english, "name"), Is(english, "isVerified")));
        Assert.Equal(Api.Clock.UtcNow, english.GetProperty("sentAt").GetDateTime());
        Assert.Equal(("evening-dress", "Evening dress"), ProductOf(english));

        // Her words stay as she wrote them. What the shop adds is in the language of the page.
        Assert.Equal(("Soft fabric\n<b>and</b> a good cut", "عميلة ٠٠٠١"), (Text(arabic, "comment"), Text(arabic, "name")));
        Assert.Equal(("evening-dress", "فستان سهرة"), ProductOf(arabic));

        // Not who she is, whether she has an account, or anything of the staff.
        Assert.Equal(["comment", "id", "isVerified", "name", "product", "rating", "sentAt"], Fields(english));
        Assert.Equal(["name", "slug"], Fields(english.GetProperty("product")));
    }

    [Fact]
    public async Task A_customer_is_named_and_verified_after_her_delivery()
    {
        var (coat, variant) = await _shop.Catalog.StockedAsync(4, "Wool coat");
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (variant, 1));
        await (await OrderDesk.OpenAsync(_shop, await buyer.OrderAsync(_shop))).ReachAsync(OrderStatus.Delivered);
        (await buyer.Shopper.RateAsync(coat, 5, "Warm")).Ok();
        await _inbox.DecideNewestAsync(ReviewStatus.Approved);

        var review = Assert.Single(Items(await ReadAsync("lang=ar")));

        Assert.Equal(("Mona R.", true), (Text(review, "name"), Is(review, "isVerified")));
    }

    [Fact]
    public async Task Only_approved_comments_on_products_that_shoppers_see()
    {
        var scarf = Id(await _shop.Catalog.PublishedAsync(_shop.Catalog.Body("Silk scarf")));
        var shown = await _inbox.PublishAsync(_dress, 5, "Shown");
        var hidden = await _inbox.PublishAsync(scarf, 1, "Shown until the scarf is archived");
        await _inbox.SendAsync(_dress, 5, "Waiting");
        await _inbox.SendAsync(_dress, 4, null);
        await _inbox.SendAsync(_dress, 1, "Declined");
        await _inbox.DecideNewestAsync(ReviewStatus.Declined);

        var before = await ReadAsync();
        Assert.Equal([hidden, shown], Items(before).Select(Id));
        Assert.Equal((3.75m, 4), Overall(before)); // 5, 1, 5 and 4. The declined star does not count.

        (await _shop.Owner.PostAsync($"/products/{scarf}/archive")).Ok();
        var after = await ReadAsync();
        Assert.Equal([shown], Items(after).Select(Id));
        Assert.Equal((4.67m, 3), Overall(after));
        Assert.Equal(1, Number(after.Json, "total"));
    }

    [Fact]
    public async Task The_stars_narrow_the_list_and_not_the_overall_figure()
    {
        var five = await _inbox.PublishAsync(_dress, 5, "Five");
        var two = await _inbox.PublishAsync(_dress, 2, "Two");
        var fiveAgain = await _inbox.PublishAsync(_dress, 5, "Five again");

        var filtered = await ReadAsync("stars=5");
        Assert.Equal([fiveAgain, five], Items(filtered).Select(Id));
        Assert.Equal(2, Number(filtered.Json, "total"));
        Assert.Equal([two], Items(await ReadAsync("stars=2")).Select(Id));
        Assert.Empty(Items(await ReadAsync("stars=1")));
        Assert.All(
            new[] { filtered, await ReadAsync("stars=1"), await ReadAsync() }, answer => Assert.Equal((4m, 3), Overall(answer)));
    }

    [Theory]
    [InlineData("stars=0")]
    [InlineData("stars=6")]
    [InlineData("page=0")]
    [InlineData("page=1000001")]
    public async Task An_impossible_page_or_number_of_stars_is_refused(string query) =>
        Assert.Equal((HttpStatusCode.BadRequest, "VALIDATION_FAILED"), await Api.ReadPublicFailureAsync($"/reviews?{query}"));

    [Fact]
    public async Task A_decision_and_a_change_of_hers_show_on_the_next_read()
    {
        var shopper = new Shopper(Api);
        (await shopper.RateAsync(_dress, 5, "First words")).Ok();
        await AssertShownAsync();

        await _inbox.DecideNewestAsync(ReviewStatus.Approved);
        await AssertShownAsync("First words");

        await _inbox.DecideNewestAsync(ReviewStatus.Pending);
        await AssertShownAsync();

        await _inbox.DecideNewestAsync(ReviewStatus.Approved);
        await AssertShownAsync("First words");

        // Another text waits for the staff again, and the one they approved is gone.
        (await shopper.RateAsync(_dress, 5, "Other words")).Ok();
        await AssertShownAsync();

        await _inbox.DecideNewestAsync(ReviewStatus.Approved);
        await AssertShownAsync("Other words");
        (await shopper.DeleteReviewAsync(_dress)).Ok();
        await AssertShownAsync();
        Assert.Equal((0m, 0), Overall(await ReadAsync()));

        async Task AssertShownAsync(params string[] comments)
        {
            foreach (var language in new[] { "ar", "en" })
            {
                Assert.Equal(comments, Items(await ReadAsync($"lang={language}")).Select(review => Text(review, "comment")));
                Assert.Equal(comments, (await Api.HomeReviewsAsync(language)).Select(review => Text(review, "comment")));
            }
        }
    }

    private async Task<Answer> ReadAsync(string query = "lang=en") => (await new Shopper(Api).SendAsync(HttpMethod.Get, $"/reviews?{query}")).Ok();

    private static List<JsonElement> Items(Answer answer) => [.. answer.Json.GetProperty("items").EnumerateArray()];

    private static (int Shown, int Page, int PageSize, int Total) Paging(Answer answer) =>
        (Items(answer).Count, Number(answer.Json, "page"), Number(answer.Json, "pageSize"), Number(answer.Json, "total"));

    private static (decimal Average, int Count) Overall(Answer answer)
    {
        var rating = answer.Json.GetProperty("rating");
        return (rating.GetProperty("average").GetDecimal(), Number(rating, "count"));
    }

    private static (string? Slug, string? Name) ProductOf(JsonElement review)
    {
        var product = review.GetProperty("product");
        return (Text(product, "slug"), Text(product, "name"));
    }

    private static IEnumerable<string> Fields(JsonElement item) =>
        item.EnumerateObject().Select(property => property.Name).Order(StringComparer.Ordinal);

    private static string? Text(JsonElement item, string name) => item.GetProperty(name).GetString();

    private static int Number(JsonElement item, string name) => item.GetProperty(name).GetInt32();

    private static bool Is(JsonElement item, string name) => item.GetProperty(name).GetBoolean();
}
