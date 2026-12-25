using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.Shopping;

namespace DarKhadija.Domain.Tests.Reviews;

/// <summary>T002: every event of a review, from every status (013, plan.md, Rules).</summary>
public sealed class ReviewTests
{
    private const int Dress = 11;

    private const int Sara = 3;

    private const int Moderator = 7;

    private const string Nice = "قماش ناعم";

    private static readonly DateTime Noon = new(2026, 12, 25, 10, 0, 0, DateTimeKind.Utc);

    private static readonly DateTime Later = Noon.AddDays(2);

    private static readonly GuestKey SomeGuest = GuestKey.Of(ShopperId.NewGuest());

    private static readonly ReviewAuthor Customer = ReviewAuthor.Customer(Sara, "سارة محمد");

    private static readonly ReviewAuthor Guest = ReviewAuthor.Guest(SomeGuest, 42);

    public static TheoryData<ReviewStatus> EveryStatus => [ReviewStatus.Pending, ReviewStatus.Approved, ReviewStatus.Declined];

    private static ReviewComment? Text(string? typed) => ReviewComment.Create(typed).Value;

    private static Review Sent(ReviewAuthor? author = null, int rating = 4, string? comment = Nice) =>
        Review.Send(Dress, author ?? Customer, rating, Text(comment), Noon);

    /// <summary>With a comment, decided by an admin an hour after it was sent.</summary>
    private static Review Decided(ReviewStatus status, bool isFeatured = false, ReviewAuthor? author = null)
    {
        var review = Sent(author);
        Assert.True(review.Decide(status, Moderator, Noon.AddHours(1)).IsSuccess);
        Assert.True(review.Feature(isFeatured, Noon.AddHours(1)).IsSuccess);
        return review;
    }

    private static void AssertNobodyDecided(Review review) =>
        Assert.Equal((null, null, null), (review.ModeratedByAdminId, review.ModeratedAt, review.FeaturedAt));

    [Fact]
    public void A_customers_review_is_signed_with_her_name()
    {
        var review = Sent();

        Assert.Equal((Dress, Sara, null, "سارة م.", null), (review.ProductId, review.CustomerId, review.GuestKey, review.DisplayName, review.GuestNumber));
        Assert.Equal((4, Nice, Noon), (review.Rating, review.Comment, review.SentAt));
        AssertNobodyDecided(review);
    }

    [Fact]
    public void A_guests_review_is_signed_with_her_number()
    {
        var review = Sent(Guest);

        Assert.Equal((null, SomeGuest, null, 42), (review.CustomerId, review.GuestKey, review.DisplayName, review.GuestNumber));
    }

    [Fact]
    public void A_comment_waits_for_an_admin_and_stars_alone_do_not()
    {
        Assert.Equal(ReviewStatus.Pending, Sent().Status);
        Assert.Equal(ReviewStatus.Approved, Sent(comment: null).Status);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(6)]
    [InlineData(-1)]
    [InlineData(260)]
    public void Stars_are_1_to_5(int rating)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => Sent(rating: rating));
        Assert.Throws<ArgumentOutOfRangeException>(() => Sent().SendAgain(Customer, rating, null, Later));
    }

    [Theory]
    [InlineData(ReviewStatus.Pending, true)]
    [InlineData(ReviewStatus.Approved, true)]
    [InlineData(ReviewStatus.Declined, false)]
    public void Only_a_declined_review_does_not_count(ReviewStatus status, bool counts) =>
        Assert.Equal(counts, Decided(status).Counts);

    [Fact]
    public void Only_an_approved_comment_is_published()
    {
        Assert.Equal(
            [ReviewStatus.Approved],
            new[] { ReviewStatus.Pending, ReviewStatus.Approved, ReviewStatus.Declined }.Where(status => Decided(status).IsPublished));
        Assert.False(Sent(comment: null).IsPublished); // Approved from the start, but there is nothing to read.
    }

    [Theory]
    [MemberData(nameof(EveryStatus))]
    public void Other_stars_with_the_same_comment_keep_the_decision(ReviewStatus status)
    {
        var review = Decided(status, isFeatured: status == ReviewStatus.Approved);
        var featured = review.FeaturedAt;

        review.SendAgain(Customer, 2, Text($"  {Nice} "), Later);

        Assert.Equal((2, Nice, status, Later), (review.Rating, review.Comment, review.Status, review.SentAt));
        Assert.Equal((Moderator, Noon.AddHours(1), featured), (review.ModeratedByAdminId, review.ModeratedAt, review.FeaturedAt));
    }

    [Theory]
    [MemberData(nameof(EveryStatus))]
    public void Another_comment_waits_again(ReviewStatus status)
    {
        var review = Decided(status, isFeatured: status == ReviewStatus.Approved);

        review.SendAgain(Customer, 5, Text("المقاس مضبوط"), Later);

        Assert.Equal((5, "المقاس مضبوط", ReviewStatus.Pending, Later), (review.Rating, review.Comment, review.Status, review.SentAt));
        AssertNobodyDecided(review);
        Assert.True(review.Counts);
    }

    [Theory]
    [MemberData(nameof(EveryStatus))]
    public void Without_its_comment_only_the_stars_are_left_and_they_count(ReviewStatus status)
    {
        var review = Decided(status, isFeatured: status == ReviewStatus.Approved);

        review.SendAgain(Customer, 3, null, Later);

        Assert.Equal((3, null, ReviewStatus.Approved, Later), (review.Rating, review.Comment, review.Status, review.SentAt));
        AssertNobodyDecided(review);
        Assert.True(review.Counts);
    }

    [Fact]
    public void A_first_comment_after_the_stars_waits()
    {
        var review = Sent(comment: null);

        review.SendAgain(Customer, 4, Text(Nice), Later);

        Assert.Equal((Nice, ReviewStatus.Pending), (review.Comment, review.Status));
    }

    [Fact]
    public void Declined_stars_sent_again_without_a_comment_stay_declined()
    {
        var review = Sent(comment: null);
        Assert.True(review.Decide(ReviewStatus.Declined, Moderator, Noon).IsSuccess);

        review.SendAgain(Customer, 5, null, Later);

        Assert.Equal((5, ReviewStatus.Declined, (int?)Moderator), (review.Rating, review.Status, review.ModeratedByAdminId));
    }

    [Fact]
    public void Sending_again_signs_with_her_present_name()
    {
        var review = Sent();

        review.SendAgain(ReviewAuthor.Customer(Sara, "سارة المصري علي"), 4, Text(Nice), Later);

        Assert.Equal(("سارة ع.", null), (review.DisplayName, review.GuestNumber));
    }

    [Fact]
    public void A_guest_keeps_her_number_when_she_sends_again()
    {
        var review = Sent(Guest);

        review.SendAgain(Guest, 1, Text("تغيّر اللون"), Later);

        Assert.Equal((SomeGuest, 42, null), (review.GuestKey, review.GuestNumber, review.DisplayName));
    }

    [Fact]
    public void Nobody_sends_again_what_another_shopper_sent()
    {
        Assert.Throws<InvalidOperationException>(() => Sent().SendAgain(ReviewAuthor.Customer(4, "منى أحمد"), 1, null, Later));
        Assert.Throws<InvalidOperationException>(() => Sent().SendAgain(Guest, 1, null, Later));
        Assert.Throws<InvalidOperationException>(() => Sent(Guest).SendAgain(Customer, 1, null, Later));
        Assert.Throws<InvalidOperationException>(() =>
            Sent(Guest).SendAgain(ReviewAuthor.Guest(GuestKey.Of(ShopperId.NewGuest()), 42), 1, null, Later));
    }

    [Theory]
    [MemberData(nameof(EveryStatus))]
    public void A_decision_says_who_made_it_and_when(ReviewStatus from)
    {
        foreach (var to in EveryStatus.Select(row => row.Data))
        {
            var review = Decided(from);

            Assert.True(review.Decide(to, 8, Later).IsSuccess);

            Assert.Equal((to, 8, Later), (review.Status, review.ModeratedByAdminId, review.ModeratedAt));
            Assert.Equal((4, Nice, Noon), (review.Rating, review.Comment, review.SentAt));
        }
    }

    [Fact]
    public void Stars_alone_cannot_wait_for_an_admin()
    {
        var review = Sent(comment: null);

        var refused = review.Decide(ReviewStatus.Pending, Moderator, Later);

        Assert.Equal("REVIEW_HAS_NO_COMMENT", refused.Error.Code);
        Assert.Equal((ReviewStatus.Approved, null), (review.Status, review.ModeratedByAdminId));
        Assert.True(review.Decide(ReviewStatus.Declined, Moderator, Later).IsSuccess);
        Assert.True(review.Decide(ReviewStatus.Approved, Moderator, Later).IsSuccess);
    }

    [Theory]
    [InlineData(ReviewStatus.Pending, false)]
    [InlineData(ReviewStatus.Declined, false)]
    [InlineData(ReviewStatus.Approved, true)]
    public void Leaving_approved_ends_featuring(ReviewStatus to, bool isFeatured)
    {
        var review = Decided(ReviewStatus.Approved, isFeatured: true);

        Assert.True(review.Decide(to, Moderator, Later).IsSuccess);

        Assert.Equal(isFeatured, review.FeaturedAt is not null);
    }

    [Theory]
    [InlineData(ReviewStatus.Pending)]
    [InlineData(ReviewStatus.Declined)]
    public void Only_an_approved_review_is_featured(ReviewStatus status)
    {
        var review = Decided(status);

        Assert.Equal("REVIEW_NOT_APPROVED", review.Feature(true, Later).Error.Code);
        Assert.Null(review.FeaturedAt);
        Assert.True(review.Feature(false, Later).IsSuccess);
    }

    [Fact]
    public void Stars_alone_are_never_featured() =>
        Assert.Equal("REVIEW_NOT_APPROVED", Sent(comment: null).Feature(true, Later).Error.Code);

    [Fact]
    public void Featuring_twice_keeps_its_place()
    {
        var review = Decided(ReviewStatus.Approved);

        Assert.True(review.Feature(true, Later).IsSuccess);
        Assert.True(review.Feature(true, Later.AddDays(1)).IsSuccess);
        Assert.Equal(Later, review.FeaturedAt);

        Assert.True(review.Feature(false, Later.AddDays(1)).IsSuccess);
        Assert.Null(review.FeaturedAt);
    }

    [Fact]
    public void A_note_of_the_staff_is_plain_text_and_can_be_taken_out()
    {
        var review = Sent();

        Assert.True(review.WriteNote("  اتصلنا بها\r\nوتم الحل ").IsSuccess);
        Assert.Equal("اتصلنا بها\nوتم الحل", review.InternalNote);

        var refused = review.WriteNote(new string('a', Review.MaxNoteLength + 1));
        Assert.Equal(["note"], refused.Error.Fields!.Keys);
        Assert.Equal("اتصلنا بها\nوتم الحل", review.InternalNote);

        Assert.True(review.WriteNote(" ").IsSuccess);
        Assert.Null(review.InternalNote);
    }

    [Theory]
    [MemberData(nameof(EveryStatus))]
    public void In_her_account_a_guests_review_keeps_its_number_status_and_dates(ReviewStatus status)
    {
        var review = Decided(status, isFeatured: status == ReviewStatus.Approved, author: Guest);
        var featured = review.FeaturedAt;

        review.JoinAccount(Sara);

        Assert.Equal((Sara, null, 42, null), (review.CustomerId, review.GuestKey, review.GuestNumber, review.DisplayName));
        Assert.Equal((4, Nice, status, Noon), (review.Rating, review.Comment, review.Status, review.SentAt));
        Assert.Equal((Moderator, Noon.AddHours(1), featured), (review.ModeratedByAdminId, review.ModeratedAt, review.FeaturedAt));
    }

    [Fact]
    public void Her_next_edit_replaces_the_number_by_her_name()
    {
        var review = Sent(Guest);
        review.JoinAccount(Sara);

        review.SendAgain(Customer, 4, Text(Nice), Later);

        Assert.Equal(("سارة م.", null, ReviewStatus.Pending), (review.DisplayName, review.GuestNumber, review.Status));
    }

    [Fact]
    public void Only_a_guests_review_joins_an_account()
    {
        var erased = Sent();
        erased.Erase();

        Assert.Throws<InvalidOperationException>(() => Sent().JoinAccount(4));
        Assert.Throws<InvalidOperationException>(() => erased.JoinAccount(4));
    }

    [Theory]
    [InlineData(ReviewStatus.Pending, ReviewStatus.Approved)]
    [InlineData(ReviewStatus.Approved, ReviewStatus.Approved)]
    [InlineData(ReviewStatus.Declined, ReviewStatus.Declined)]
    public void A_deleted_account_leaves_only_the_stars(ReviewStatus before, ReviewStatus after)
    {
        foreach (var isGuests in new[] { false, true })
        {
            var review = Decided(before, isFeatured: before == ReviewStatus.Approved, author: isGuests ? Guest : Customer);
            Assert.True(review.WriteNote("اتصلنا بها").IsSuccess);
            if (isGuests)
            {
                review.JoinAccount(Sara);
            }

            var counted = review.Counts;
            review.Erase();

            Assert.Equal((null, null, null, null), (review.CustomerId, review.GuestKey, review.DisplayName, review.GuestNumber));
            Assert.Equal((null, null, null), (review.Comment, review.InternalNote, review.FeaturedAt));
            Assert.Equal((Dress, 4, after, Noon), (review.ProductId, review.Rating, review.Status, review.SentAt));
            Assert.Equal(counted, review.Counts);
        }
    }

    [Fact]
    public void What_a_deleted_account_left_belongs_to_nobody_again()
    {
        var review = Sent();
        review.Erase();

        Assert.Throws<InvalidOperationException>(() => review.SendAgain(Customer, 5, null, Later));
        Assert.Equal("REVIEW_HAS_NO_COMMENT", review.WriteNote("اتصلنا بها").Error.Code);
        Assert.True(review.WriteNote(null).IsSuccess);
        Assert.True(review.Decide(ReviewStatus.Declined, Moderator, Later).IsSuccess);
    }
}
