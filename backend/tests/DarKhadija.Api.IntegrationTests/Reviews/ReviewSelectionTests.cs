using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Reviews;
using DarKhadija.Domain.Reviews;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Reviews;

/// <summary>T017 (013): a rule that <see cref="Review"/> answers and a query asks is one rule.</summary>
public sealed class ReviewSelectionTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => _shop = await OrderSetup.StartAsync(backing, ReviewSetup.NoLimits);

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task What_counts_and_what_is_published_is_the_same_for_a_review_and_for_a_query()
    {
        var (product, _) = await _shop.Catalog.StockedAsync(1);
        foreach (var comment in new[] { "Soft fabric", null })
        {
            foreach (var status in Enum.GetValues<ReviewStatus>())
            {
                (await new Shopper(_shop.Api).RateAsync(product, 4, comment)).Ok();
                if (status is not ReviewStatus.Pending)
                {
                    await _shop.Api.DecideAsync((await _shop.Api.ReviewsAsync())[^1], status);
                }
            }
        }

        var all = await _shop.Api.ReviewsAsync();
        var (counted, published) = await _shop.Api.WithDbAsync(async db => (
            await db.Reviews.WhichCount().Select(review => review.Id).ToListAsync(Token),
            await db.Reviews.WhichArePublished().Select(review => review.Id).ToListAsync(Token)));

        Assert.Equal(all.Where(review => review.Counts).Select(review => review.Id), counted.Order());
        Assert.Equal(all.Where(review => review.IsPublished).Select(review => review.Id), published.Order());

        // Not by comparing empty lists: 6 reviews, of which 2 are declined and 1 is an approved comment.
        Assert.Equal((6, 4, 1), (all.Count, counted.Count, published.Count));
    }
}
