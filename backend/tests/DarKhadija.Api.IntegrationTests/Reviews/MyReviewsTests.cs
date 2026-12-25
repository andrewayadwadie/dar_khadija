using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Reviews;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Reviews;

/// <summary>T051 (013, US4, FR-016): a customer's own reviews in her account.</summary>
public sealed class MyReviewsTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;
    private ReviewInbox _inbox = null!;

    private AdminApi Api => _shop.Api;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, ReviewSetup.NoLimits);
        _inbox = new ReviewInbox(_shop.Api, _shop.Owner);
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task She_sees_her_own_four_states_with_the_newest_first()
    {
        var her = await _shop.SignedInAsync();
        var other = await _shop.SignedInAsync("01112345678", "10.1.0.2");
        var dress = await ProductAsync("Evening dress");
        await SendAsync(other, dress, 1, "Not hers");
        await SendAsync(her, await ProductAsync("Silk scarf"), 5, "Published");
        await _inbox.DecideNewestAsync(ReviewStatus.Approved);
        await SendAsync(her, await ProductAsync("Wool coat"), 2, "Not published");
        (await _inbox.NoteAsync(await _inbox.OneAsync(await _inbox.DecideNewestAsync(ReviewStatus.Declined)), "Rude words")).Ok();
        await SendAsync(her, await ProductAsync("Leather belt"), 4, null);
        await SendAsync(her, dress, 3, "Waiting\nfor the shop");

        var answer = await ReadAsync(her);

        Assert.Equal((1, 10, 4), (Number(answer.Json, "page"), Number(answer.Json, "pageSize"), Number(answer.Json, "total")));
        var reviews = Items(answer);
        Assert.Equal(
            [
                ("evening-dress", 3, "Waiting\nfor the shop", "PENDING"), ("leather-belt", 4, null, "COUNTED"),
                ("wool-coat", 2, "Not published", "NOT_PUBLISHED"), ("silk-scarf", 5, "Published", "PUBLISHED"),
            ],
            reviews.Select(item => (
                Text(item.GetProperty("product"), "slug"), Number(item.GetProperty("review"), "rating"),
                Text(item.GetProperty("review"), "comment"), Text(item.GetProperty("review"), "status"))));

        // Neither a note of the staff nor who decided. It is the same review as on the product's page.
        Assert.DoesNotContain("Rude words", answer.Body, StringComparison.Ordinal);
        Assert.Equal(["product", "review"], Fields(reviews[0]));
        Assert.Equal(["id", "imageUrl", "name", "slug"], Fields(reviews[0].GetProperty("product")));
        Assert.Equal(["comment", "isVerified", "name", "rating", "sentAt", "status"], Fields(reviews[0].GetProperty("review")));
        Assert.Equal(
            (await her.MyReviewAsync(dress)).Ok().Json.GetProperty("review").GetRawText(), reviews[0].GetProperty("review").GetRawText());
    }

    [Fact]
    public async Task A_product_has_its_first_picture_and_its_name_in_the_language_of_the_page()
    {
        var her = await _shop.SignedInAsync();
        var dress = await ProductAsync("Evening dress");
        await SendAsync(her, dress, 4, null);

        var english = Assert.Single(Items(await ReadAsync(her))).GetProperty("product");
        var arabic = Assert.Single(Items(await ReadAsync(her, "lang=ar"))).GetProperty("product");

        Assert.Equal((dress, "Evening dress", "فستان سهرة"), (Id(english), Text(english, "name"), Text(arabic, "name")));
        Assert.StartsWith(AdminApi.ImagesAddress, Text(english, "imageUrl"), StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_product_that_left_the_shop_keeps_her_review_without_a_link_and_she_can_delete_it()
    {
        var her = await _shop.SignedInAsync();
        var archived = await ProductAsync("Evening dress");
        var deleted = await ProductAsync("Silk scarf");
        await SendAsync(her, archived, 4, "Soft");
        await SendAsync(her, deleted, 5, "Light");
        (await _shop.Owner.PostAsync($"/products/{archived}/archive")).Ok();
        (await _shop.Owner.DeleteAsync($"/products/{deleted}")).Ok();

        var products = Items(await ReadAsync(her)).ConvertAll(item => item.GetProperty("product"));
        Assert.Equal([(deleted, "Silk scarf", null), (archived, "Evening dress", null)],
            products.Select(product => (Id(product), Text(product, "name"), Text(product, "slug"))));

        foreach (var product in new[] { archived, deleted })
        {
            (await her.DeleteReviewAsync(product)).Ok();
        }

        Assert.Empty(Items(await ReadAsync(her)));
    }

    [Fact]
    public async Task Ten_a_page()
    {
        var her = await _shop.SignedInAsync();
        List<int> products = [];
        for (var number = 0; number < 11; number++)
        {
            products.Insert(0, await ProductAsync($"Dress {number}"));
            await SendAsync(her, products[0], 5, null);
        }

        Assert.Equal(products.Take(10), await ProductsAsync("page=1"));
        Assert.Equal(products.Skip(10), await ProductsAsync("page=2"));
        Assert.Empty(await ProductsAsync("page=3"));
        (await her.SendAsync(HttpMethod.Get, "/me/reviews?page=0")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

        async Task<IEnumerable<int>> ProductsAsync(string query) =>
            Items(await ReadAsync(her, query)).Select(item => Id(item.GetProperty("product")));
    }

    [Fact]
    public async Task Reviews_of_a_guest_come_with_her_when_she_signs_in_and_a_guest_has_no_such_page()
    {
        var dress = await ProductAsync("Evening dress");
        var guest = new Shopper(Api);
        await SendAsync(guest, dress, 4, "Soft");
        (await guest.SendAsync(HttpMethod.Get, "/me/reviews")).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        (await new Shopper(Api).SendAsync(HttpMethod.Get, "/me/reviews")).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");

        var proven = await guest.ProveAsync(_shop.Messages, CustomerSignIn.Mobile);
        (await guest.RegisterAsync(proven.Text("registrationToken"))).Ok();

        var answer = await ReadAsync(guest);
        Assert.Equal("Customer 0001", Text(Assert.Single(Items(answer)).GetProperty("review"), "name"));
        Assert.Contains("no-store", answer.CacheControl, StringComparison.Ordinal);
    }

    private async Task<int> ProductAsync(string name) => Id(await _shop.Catalog.PublishedAsync(_shop.Catalog.Body(name)));

    private async Task SendAsync(Shopper shopper, int product, int stars, string? comment)
    {
        Api.Clock.Advance(TimeSpan.FromSeconds(1));
        (await shopper.RateAsync(product, stars, comment)).Ok();
    }

    private static async Task<Answer> ReadAsync(Shopper shopper, string query = "") =>
        (await shopper.SendAsync(HttpMethod.Get, $"/me/reviews?{(query.Contains("lang", StringComparison.Ordinal) ? "" : "lang=en&")}{query}")).Ok();

    private static List<JsonElement> Items(Answer answer) => [.. answer.Json.GetProperty("items").EnumerateArray()];

    private static IEnumerable<string> Fields(JsonElement item) =>
        item.EnumerateObject().Select(property => property.Name).Order(StringComparer.Ordinal);

    private static string? Text(JsonElement item, string name) => item.GetProperty(name).GetString();

    private static int Number(JsonElement item, string name) => item.GetProperty(name).GetInt32();
}
