using System.Text.Json;
using DarKhadija.Domain.Reviews;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>The reviews as the staff see and change them (013, US2). Like the dashboard, it sends the version that it read.</summary>
internal sealed class ReviewInbox(Browser admin)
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

    public static string VersionOf(JsonElement review) => review.GetProperty("version").GetString()!;
}
