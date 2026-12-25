using System.Net;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Reviews;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Scrutor;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Reviews;

/// <summary>T026 (013, US1, FR-012): what she sent as a guest is hers once she signs in, and stays signed as it was.</summary>
public sealed class ReviewMergeTests(Backing backing) : IAsyncLifetime
{
    private readonly Failure _failure = new();
    private OrderSetup _shop = null!;
    private int _dress;
    private int _scarf;
    private int _coat;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private AdminApi Api => _shop.Api;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, ReviewSetup.NoLimits, services =>
            services.AddSingleton(_failure).Decorate<ITokenService, TokensThatFailOnce>());
        _dress = Id(await _shop.Catalog.PublishedAsync());
        _scarf = Id(await _shop.Catalog.PublishedAsync(_shop.Catalog.Body("Silk scarf")));
        _coat = Id(await _shop.Catalog.PublishedAsync(_shop.Catalog.Body("Wool coat")));
    }

    public async ValueTask DisposeAsync()
    {
        await Api.AssertRatingsEqualReviewsAsync();
        await _shop.DisposeAsync();
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Her_reviews_come_along_also_when_she_saved_nothing_else(bool hasAccount)
    {
        if (hasAccount)
        {
            await SignInAsync(new Shopper(Api));
        }

        var shopper = new Shopper(Api);
        (await shopper.RateAsync(_dress, 4)).Ok();
        (await shopper.RateAsync(_scarf, 5, "Lovely colour")).Ok();
        var sent = await Api.ReviewsAsync();

        _shop.Storefront.Clear();
        await SignInAsync(shopper);

        Assert.Null(shopper.GuestId);
        await AssertHersAsync(sent);
        Assert.Empty(_shop.Storefront.Tags); // Shoppers see no difference.

        var scarf = (await shopper.MyReviewAsync(_scarf, "ar")).Ok();
        Assert.Equal(("عميلة ٠٠٠١", "Mona R."), (Name(scarf), scarf.Text("name"))); // Signed as she sent it, until she edits it.
        Assert.Equal("Mona R.", Name((await shopper.RateAsync(_scarf, 5, "Lovely colour")).Ok()));
        Assert.Equal("Customer 0001", Name((await shopper.MyReviewAsync(_dress)).Ok()));
    }

    [Fact]
    public async Task What_the_shop_decided_about_them_stays()
    {
        var shopper = new Shopper(Api);
        (await shopper.RateAsync(_dress, 5, "Soft fabric")).Ok();
        (await shopper.RateAsync(_scarf, 1, "Bad words")).Ok();
        (await shopper.RateAsync(_coat, 4, "Warm")).Ok();
        var waiting = await Api.ReviewsAsync();
        await Api.DecideAsync(waiting[0], ReviewStatus.Approved);
        await Api.FeatureAsync(waiting[0]);
        await Api.NoteAsync(waiting[0], "For the home page");
        await Api.DecideAsync(waiting[1], ReviewStatus.Declined);
        var decided = await Api.ReviewsAsync();

        _shop.Storefront.Clear();
        await SignInAsync(shopper);

        await AssertHersAsync(decided);
        Assert.Empty(_shop.Storefront.Tags);
        string?[] states = [.. (await Task.WhenAll(new[] { _dress, _scarf, _coat }.Select(product => shopper.MyReviewAsync(product))))
            .Select(answer => answer.Ok().Json.GetProperty("review").GetProperty("status").GetString())];
        Assert.Equal(["PUBLISHED", "NOT_PUBLISHED", "PENDING"], states);
    }

    [Fact]
    public async Task Where_both_rated_a_product_the_later_review_stays()
    {
        // On her laptop, as a guest: the dress before her account rates it, and the scarf after it.
        var laptop = new Shopper(Api);
        (await laptop.RateAsync(_dress, 1, "Too long for me")).Ok();
        var phone = new Shopper(Api);
        await SignInAsync(phone);
        (await phone.RateAsync(_dress, 5, "Soft fabric")).Ok();
        (await phone.RateAsync(_scarf, 2, "It shrank")).Ok();
        (await phone.RateAsync(_coat, 3)).Ok();
        Api.Clock.Advance(TimeSpan.FromMinutes(1));
        (await laptop.RateAsync(_scarf, 4, "Lovely colour")).Ok();
        foreach (var stars in new[] { 5, 5 })
        {
            (await new Shopper(Api).RateAsync(_dress, stars)).Ok(); // The dress shows its figures, the scarf does not.
        }

        var before = await Api.ReviewsAsync();
        await Api.DecideAsync(before.Single(review => review.Comment == "It shrank"), ReviewStatus.Approved);

        _shop.Storefront.Clear();
        await SignInAsync(laptop);

        var id = await Api.WithDbAsync(db => db.Customers.Select(customer => customer.Id).SingleAsync(Token));
        var hers = (await Api.ReviewsAsync()).Where(review => review.CustomerId == id).ToDictionary(review => review.ProductId);
        Assert.Equal(
            [(_dress, 5, "Soft fabric", "Mona R.", null), (_scarf, 4, "Lovely colour", null, 1), (_coat, 3, null, "Mona R.", null)],
            hers.Values.OrderBy(review => review.ProductId)
                .Select(review => (review.ProductId, (int)review.Rating, review.Comment, review.DisplayName, review.GuestNumber)));
        Assert.Equal(before.Single(review => review.Comment == "Lovely colour").Id, hers[_scarf].Id);
        Assert.Equal(before.Count - 2, (await Api.ReviewsAsync()).Count);
        Assert.Equal((3, 5m), ((await Api.RatingAsync(_dress)).Count, (await Api.RatingAsync(_dress)).Average));
        Assert.Equal((1, 4m), ((await Api.RatingAsync(_scarf)).Count, (await Api.RatingAsync(_scarf)).Average));
        Assert.Equal( // The stars of the dress, and a comment about the scarf that shoppers had read.
            ["best-sellers", "catalog", "home", $"product:{_dress}", "reviews"], _shop.Storefront.Tags.Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task A_repeated_sign_in_moves_them_once()
    {
        await SignInAsync(new Shopper(Api));
        foreach (var stars in new[] { 5, 5 })
        {
            (await new Shopper(Api).RateAsync(_dress, stars)).Ok();
        }

        var shopper = new Shopper(Api);
        (await shopper.RateAsync(_dress, 3, "Soft fabric")).Ok();
        (await shopper.RateAsync(_scarf, 4)).Ok();
        var guestId = shopper.GuestId;
        var sent = await Api.ReviewsAsync();

        // The database gives up after they moved, and the whole transaction runs once more.
        _failure.IsNext = true;
        await SignInAsync(shopper);
        Assert.False(_failure.IsNext);
        await AssertHersAsync(sent[2..], others: 2);

        // The answer never reached this browser, so it signs in as the same guest again.
        await SignInAsync(new Shopper(Api) { GuestId = guestId });
        await AssertHersAsync(sent[2..], others: 2);
        Assert.Equal(3, (await Api.RatingAsync(_dress)).Count);
    }

    [Fact]
    public async Task A_registration_that_fails_leaves_them_with_the_guest()
    {
        var guest = new Shopper(Api);
        (await guest.RateAsync(_dress, 4, "Soft fabric")).Ok();
        var token = (await guest.ProveAsync(_shop.Messages)).Text("registrationToken");
        await SignInAsync(new Shopper(Api)); // Someone else is faster with the same phone.

        (await guest.RegisterAsync(token)).Refused(HttpStatusCode.Conflict, "PHONE_TAKEN");

        Assert.Equal("Customer 0001", Name((await guest.MyReviewAsync(_dress)).Ok()));
        var review = Assert.Single(await Api.ReviewsAsync());
        Assert.Equal((null, true), (review.CustomerId, review.GuestKey is not null));
    }

    private static string? Name(Answer answer) => answer.Json.GetProperty("review").GetProperty("name").GetString();

    /// <summary>Everything about a review but whose it is.</summary>
    private static (int, int, byte, string?, ReviewStatus, int?, string?) Said(Review review) => (
        review.Id, review.ProductId, review.Rating, review.Comment, review.Status, review.GuestNumber, review.InternalNote);

    private static (DateTime, DateTime?, DateTime?, int?) Dates(Review review) =>
        (review.SentAt, review.FeaturedAt, review.ModeratedAt, review.ModeratedByAdminId);

    private Task<Answer> SignInAsync(Shopper shopper) => shopper.SignInAsync(Api, _shop.Messages);

    /// <summary>The only account has these reviews as they were, and no other one.</summary>
    /// <param name="sent">The reviews before she signed in.</param>
    /// <param name="others">How many reviews there are that are not hers.</param>
    private async Task AssertHersAsync(List<Review> sent, int others = 0)
    {
        var id = await Api.WithDbAsync(db => db.Customers.Select(customer => customer.Id).SingleAsync(Token));
        var all = await Api.ReviewsAsync();
        var hers = all.Where(review => review.CustomerId == id).ToList();
        Assert.Equal(sent.Select(Said), hers.Select(Said));
        Assert.Equal(sent.Select(Dates), hers.Select(Dates));
        Assert.All(hers, review => Assert.Null(review.GuestKey));
        Assert.Equal(others, all.Count - hers.Count);
    }

    private sealed class Failure
    {
        public bool IsNext { get; set; }
    }

    /// <summary>The session is what a sign-in makes last, and a timeout is what the database repeats a transaction for.</summary>
    private sealed class TokensThatFailOnce(ITokenService inner, Failure failure) : ITokenService
    {
        public AccessToken CreateAccessToken(int adminId, Guid sessionId) => inner.CreateAccessToken(adminId, sessionId);

        public AccessToken CreateCustomerToken(int customerId, Guid sessionId) => inner.CreateCustomerToken(customerId, sessionId);

        public string HashRefreshToken(string value) => inner.HashRefreshToken(value);

        public RawRefreshToken CreateRefreshToken()
        {
            if (failure.IsNext)
            {
                failure.IsNext = false;
                throw new TimeoutException("The database did not answer.");
            }

            return inner.CreateRefreshToken();
        }
    }
}
