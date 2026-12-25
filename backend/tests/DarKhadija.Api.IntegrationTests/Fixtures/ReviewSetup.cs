using System.Text.Json;
using DarKhadija.Application.Reviews;
using DarKhadija.Domain.Reviews;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>
/// What the tests of 013 read from the database, and what an admin does without signing one in: straight to the desk.
/// <see cref="ReviewInbox"/> takes the routes.
/// </summary>
internal static class ReviewSetup
{
    /// <summary>Limits that a test which is not about them never reaches.</summary>
    public static readonly Dictionary<string, string> NoLimits = new()
    {
        ["Reviews:SendsPerGuestPerHour"] = "10000",
        ["Reviews:SendsPerCustomerPerDay"] = "10000",
        ["Reviews:SendsPerAddressPerHour"] = "10000",
    };

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>Every review, the oldest first.</summary>
    public static Task<List<Review>> ReviewsAsync(this AdminApi api) =>
        api.WithDbAsync(db => db.Reviews.AsNoTracking().OrderBy(review => review.Id).ToListAsync(Token));

    public static Task<ProductRating> RatingAsync(this AdminApi api, int product) =>
        api.WithDbAsync(db => db.ProductRatings.AsNoTracking().SingleAsync(row => row.ProductId == product, Token));

    /// <summary>As the inbox does it, through the desk, which counts again.</summary>
    /// <returns>The tags of what shoppers see change.</returns>
    public static Task<IReadOnlyCollection<string>> DecideAsync(this AdminApi api, Review review, ReviewStatus status) =>
        api.ChangeAsync(review, (found, admin) => found.Decide(status, admin, api.Clock.UtcNow).IsSuccess);

    /// <inheritdoc cref="DecideAsync"/>
    public static Task<IReadOnlyCollection<string>> FeatureAsync(this AdminApi api, Review review, bool isFeatured = true) =>
        api.ChangeAsync(review, (found, _) => found.Feature(isFeatured, api.Clock.UtcNow).IsSuccess);

    /// <inheritdoc cref="DecideAsync"/>
    public static Task<IReadOnlyCollection<string>> NoteAsync(this AdminApi api, Review review, string note) =>
        api.ChangeAsync(review, (found, _) => found.WriteNote(note).IsSuccess);

    /// <summary>The section "What our customers say" of the home page. Null when it is left out.</summary>
    public static async Task<JsonElement?> ReviewsSectionAsync(this AdminApi api, string language = "ar")
    {
        var sections = (await api.ReadPublicAsync($"/home?lang={language}")).GetProperty("sections").EnumerateArray();
        JsonElement[] found = [.. sections.Where(section => section.GetProperty("type").GetString() == "CustomerReviews")];
        return found.Length == 0 ? null : Assert.Single(found);
    }

    public static async Task<List<JsonElement>> HomeReviewsAsync(this AdminApi api, string language = "ar") =>
        await api.ReviewsSectionAsync(language) is { } section ? [.. section.GetProperty("reviews").EnumerateArray()] : [];

    /// <summary>The figures of every product, or of this one, are what its reviews say now (SC-003).</summary>
    public static async Task AssertRatingsEqualReviewsAsync(this AdminApi api, int? product = null)
    {
        var reviews = await api.ReviewsAsync();
        var ratings = await api.WithDbAsync(db => db.ProductRatings.AsNoTracking()
            .Where(row => product == null || row.ProductId == product).ToListAsync(Token));
        Assert.NotEmpty(ratings);
        Assert.All(ratings, row =>
        {
            decimal[] stars = [.. reviews
                .Where(review => review.ProductId == row.ProductId && review.Status is not ReviewStatus.Declined)
                .Select(review => (decimal)review.Rating)];
            Assert.Equal(
                Enumerable.Range(1, 5).Select(value => stars.Count(star => star == value)),
                [row.Star1, row.Star2, row.Star3, row.Star4, row.Star5]);
            Assert.Equal(stars.Length, row.Count);
            Assert.Equal(stars.Length == 0 ? 0 : Math.Round(stars.Average(), 2, MidpointRounding.AwayFromZero), row.Average);
        });
    }

    private static async Task<IReadOnlyCollection<string>> ChangeAsync(
        this AdminApi api, Review review, Func<Review, int, bool> change)
    {
        await using var scope = api.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var desk = scope.ServiceProvider.GetRequiredService<ReviewDesk>();
        var changed = await db.ExecuteInTransactionAsync(
            async token =>
            {
                var admin = await db.AdminUsers.Select(found => found.Id).FirstAsync(token);
                return await desk.ChangeAsync(
                    [review.ProductId],
                    reviews => reviews.Where(found => found.Id == review.Id),
                    found =>
                    {
                        Assert.True(change(Assert.Single(found), admin));
                        return Task.FromResult(Domain.Common.Result.Success());
                    },
                    token);
            },
            Token);
        return changed.Value.Tags;
    }
}
