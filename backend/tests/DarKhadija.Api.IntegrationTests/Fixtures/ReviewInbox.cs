using System.Text.Json;
using DarKhadija.Domain.Reviews;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>The reviews as the staff see and change them (013, US2). Like the dashboard, it sends the version that it read.</summary>
internal sealed class ReviewInbox(AdminApi api, Browser admin)
{
    /// <param name="query">Without the question mark, such as "status=Pending&amp;stars=1".</param>
    public Task<Answer> ReadAsync(string query = "") => admin.GetAsync($"/reviews?{query}");

    public async Task<List<JsonElement>> ItemsAsync(string query = "") =>
        [.. (await ReadAsync(query)).Ok().Json.GetProperty("items").EnumerateArray()];

    public Task<Answer> OpenAsync(int id) => admin.GetAsync($"/reviews/{id}");

    /// <summary>As it is now, whatever its status is.</summary>
    public async Task<JsonElement> OneAsync(int id) => (await OpenAsync(id)).Ok().Json;

    public Task<Answer> CountAsync(string query = "") => admin.GetAsync($"/reviews/counts?{query}");

    public Task<Answer> DecideAsync(ReviewStatus status, params JsonElement[] reviews) =>
        DecideManyAsync(status, reviews.Select(review => (CatalogSetup.Id(review), VersionOf(review))));

    public Task<Answer> DecideManyAsync(ReviewStatus status, IEnumerable<(int Id, string Version)> reviews) =>
        admin.PostAsync("/reviews/status", new
        {
            reviews = reviews.Select(review => new { id = review.Id, version = review.Version }),
            status = $"{status}",
        });

    public Task<Answer> FeatureAsync(JsonElement review, bool isFeatured = true) =>
        admin.PutAsync($"/reviews/{CatalogSetup.Id(review)}/featured", new { isFeatured, version = VersionOf(review) });

    public Task<Answer> NoteAsync(JsonElement review, string? note) =>
        admin.PutAsync($"/reviews/{CatalogSetup.Id(review)}/note", new { note, version = VersionOf(review) });

    /// <summary>From another guest each time, a second after the one before.</summary>
    public async Task SendAsync(int product, int stars, string? comment)
    {
        api.Clock.Advance(TimeSpan.FromSeconds(1));
        (await new Shopper(api).RateAsync(product, stars, comment)).Ok();
    }

    /// <summary>The same, and an admin approves it.</summary>
    public async Task<int> PublishAsync(int product, int stars, string comment)
    {
        await SendAsync(product, stars, comment);
        return await DecideNewestAsync(ReviewStatus.Approved);
    }

    /// <summary>About the last comment that was sent. The cached answers are cleared as they are in the shop.</summary>
    public async Task<int> DecideNewestAsync(ReviewStatus status)
    {
        var review = (await ItemsAsync())[0];
        var decided = (await DecideAsync(status, review)).Ok();
        Assert.Equal(0, decided.Json.GetProperty("skipped").GetArrayLength());
        return CatalogSetup.Id(review);
    }

    public static string VersionOf(JsonElement review) => review.GetProperty("version").GetString()!;
}
