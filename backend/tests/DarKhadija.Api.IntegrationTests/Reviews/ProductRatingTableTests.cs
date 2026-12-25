using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Reviews;

/// <summary>T005: how ratings and reviews are stored, before any route uses them (013).</summary>
public sealed class ProductRatingTableTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task A_new_product_has_a_row_without_ratings_and_the_audit_log_is_silent_about_it()
    {
        var product = Id(await _catalog.CreateAsync());

        var rating = await RatingAsync(product);

        Assert.Equal((0, 0m), (rating.Count, rating.Average));
        Assert.DoesNotContain(await _api.AuditAsync(), entry =>
            entry.EntityType == nameof(ProductRating) || entry.ChangesJson?.Contains("rating", StringComparison.OrdinalIgnoreCase) == true);
    }

    [Fact]
    public async Task Every_product_from_before_the_migration_gets_a_row_also_a_deleted_one()
    {
        var kept = Id(await _catalog.CreateAsync());
        var deleted = Id(await _catalog.CreateAsync());
        (await _owner.DeleteAsync($"/products/{deleted}")).Ok();

        await _api.WithDbAsync(async db =>
        {
            await db.Database.MigrateAsync("20261224212233_AddCustomerSearchName", Token);
            Assert.False(await db.Database.SqlQuery<bool>(
                $"SELECT CAST(CASE WHEN OBJECT_ID('ProductRatings') IS NULL THEN 0 ELSE 1 END AS bit) AS Value").SingleAsync(Token));
            await db.Database.MigrateAsync(Token);
            return true;
        });

        foreach (var product in new[] { kept, deleted })
        {
            Assert.Equal((0, 0m), ((await RatingAsync(product)).Count, (await RatingAsync(product)).Average));
        }
    }

    [Fact]
    public async Task A_rating_leaves_the_product_alone_so_an_open_editor_still_saves()
    {
        var body = _catalog.Body();
        var opened = await _catalog.CreateAsync(body);
        var id = Id(opened);
        var before = await ProductRowAsync(id);

        _api.Clock.Advance(TimeSpan.FromMinutes(5));
        await _api.SaveAsync(async db =>
        {
            var rating = await db.ProductRatings.SingleAsync(row => row.ProductId == id, Token);
            rating.Replace(new StarCounts(0, 0, 1, 0, 3));
            return await db.SaveChangesAsync(Token);
        });

        var after = await ProductRowAsync(id);
        Assert.Equal(before.UpdatedAt, after.UpdatedAt);
        Assert.Equal(before.RowVersion, after.RowVersion);
        (await _owner.PutAsync($"/products/{id}", body with { NameEn = "Changed meanwhile", RowVersion = Version(opened) })).Ok();
        var rating = await RatingAsync(id);
        Assert.Equal((0, 0, 1, 0, 3, 4, 4.5m),
            (rating.Star1, rating.Star2, rating.Star3, rating.Star4, rating.Star5, rating.Count, rating.Average));
    }

    [Fact]
    public async Task A_review_comes_back_as_it_was_saved()
    {
        var product = Id(await _catalog.CreateAsync());
        var customer = await CustomerAsync();
        var guest = GuestKey.Of(ShopperId.NewGuest());
        var number = await NextNumberAsync();
        await SaveAsync(
            Review.Send(product, ReviewAuthor.Customer(customer, "منى أحمد"), 5, ReviewComment.Create("قماش\nناعم").Value, _api.Clock.UtcNow),
            Review.Send(product, ReviewAuthor.Guest(guest, number), 2, null, _api.Clock.UtcNow));

        var hers = await _api.WithDbAsync(db => db.Reviews.AsNoTracking().SingleAsync(row => row.CustomerId == customer, Token));
        var guests = await _api.WithDbAsync(db => db.Reviews.AsNoTracking().SingleAsync(row => row.GuestKey == guest, Token));

        Assert.Equal((product, 5, "قماش\nناعم", ReviewStatus.Pending, "منى أ."),
            (hers.ProductId, hers.Rating, hers.Comment, hers.Status, hers.DisplayName));
        Assert.Equal((_api.Clock.UtcNow, DateTimeKind.Utc), (hers.SentAt, hers.SentAt.Kind));
        Assert.Equal((2, null, ReviewStatus.Approved, number), (guests.Rating, guests.Comment, guests.Status, guests.GuestNumber));
        Assert.Equal(32, await _api.WithDbAsync(db => db.Database.SqlQuery<int>(
            $"SELECT CAST(DATALENGTH(GuestKey) AS int) AS Value FROM Reviews WHERE GuestKey IS NOT NULL").SingleAsync(Token)));
    }

    [Fact]
    public async Task What_a_shopper_does_is_not_audited_and_what_an_admin_does_names_no_words()
    {
        var product = Id(await _catalog.CreateAsync());
        await SaveAsync(Review.Send(
            product, ReviewAuthor.Customer(await CustomerAsync(), "منى أحمد"), 5, ReviewComment.Create("قماش ناعم").Value, _api.Clock.UtcNow));

        Assert.DoesNotContain(await _api.AuditAsync(), entry => entry.EntityType == nameof(Review));
        var recorded = typeof(Review).GetProperties()
            .Where(property => !property.IsDefined(typeof(Domain.Auditing.NotAuditedAttribute), inherit: true)).ToList();
        Assert.Equal(["Comment", "DisplayName", "InternalNote"], recorded
            .Where(property => property.IsDefined(typeof(Domain.Auditing.AuditedWithoutValueAttribute), inherit: true))
            .Select(property => property.Name).Order());
        Assert.DoesNotContain(recorded, property => property.Name is "GuestKey" or "SentAt" or "ModeratedByAdminId" or "ModeratedAt");
    }

    [Fact]
    public async Task A_shopper_has_one_review_of_a_product()
    {
        var product = Id(await _catalog.CreateAsync());
        var other = Id(await _catalog.CreateAsync());
        var customer = ReviewAuthor.Customer(await CustomerAsync(), "منى أحمد");
        var guest = ReviewAuthor.Guest(GuestKey.Of(ShopperId.NewGuest()), 1);
        Review Stars(int of, ReviewAuthor author) => Review.Send(of, author, 4, null, _api.Clock.UtcNow);
        await SaveAsync(Stars(product, customer), Stars(product, guest), Stars(other, customer), Stars(other, guest));

        await Assert.ThrowsAsync<DbUpdateException>(() => SaveAsync(Stars(product, customer)));
        await Assert.ThrowsAsync<DbUpdateException>(() => SaveAsync(Stars(product, guest)));

        // What deleted accounts left belongs to nobody, and there may be many of it.
        await ExecuteAsync("UPDATE Reviews SET CustomerId = NULL, GuestKey = NULL, GuestNumber = NULL, DisplayName = NULL");
        Assert.Equal(4, await _api.WithDbAsync(db => db.Reviews.CountAsync(row => row.CustomerId == null, Token)));
    }

    [Fact]
    public async Task The_database_refuses_a_review_that_makes_no_sense()
    {
        var product = Id(await _catalog.CreateAsync());
        await SaveAsync(Review.Send(
            product, ReviewAuthor.Customer(await CustomerAsync(), "منى أحمد"), 5, ReviewComment.Create("قماش ناعم").Value, _api.Clock.UtcNow));
        const string key = "GuestKey = CAST(1 AS binary(32))";
        const string nobody = "CustomerId = NULL, Status = 2";
        (string Check, string Change)[] changes =
        [
            ("CK_Reviews_Rating", "Rating = 0"),
            ("CK_Reviews_Rating", "Rating = 6"),
            ("CK_Reviews_Pending", "Comment = NULL"),
            ("CK_Reviews_Featured", "FeaturedAt = SYSUTCDATETIME()"),
            ("CK_Reviews_Featured", "FeaturedAt = SYSUTCDATETIME(), Status = 3"),
            ("CK_Reviews_Featured", "FeaturedAt = SYSUTCDATETIME(), Status = 2, Comment = NULL"),
            ("CK_Reviews_Owner", key),
            ("CK_Reviews_Owner", $"{nobody}, DisplayName = NULL"),
            ("CK_Reviews_Owner", $"{nobody}, Comment = NULL"),
            ("CK_Reviews_Owner", $"{nobody}, Comment = NULL, DisplayName = NULL, GuestNumber = 5"),
            ("CK_Reviews_Owner", $"{nobody}, Comment = NULL, DisplayName = NULL, InternalNote = 'x'"),
            ("CK_Reviews_Name", "GuestNumber = 5"),
        ];

        foreach (var (check, change) in changes)
        {
            await AssertRefusedAsync(check, $"UPDATE Reviews SET {change}");
        }

        await ExecuteAsync("UPDATE Reviews SET FeaturedAt = SYSUTCDATETIME(), Status = 2");
        await ExecuteAsync($"UPDATE Reviews SET {nobody}, FeaturedAt = NULL, Comment = NULL, DisplayName = NULL");
    }

    [Fact]
    public async Task The_database_refuses_figures_that_do_not_add_up()
    {
        await _catalog.CreateAsync();
        string[] changes =
        [
            "Star5 = 1",
            "Count = 1, Average = 5",
            "Star5 = 1, Count = 1",
            "Average = 3",
            "Star5 = 2, Star4 = 1, Count = 2, Average = 4.67",
        ];

        foreach (var change in changes)
        {
            await AssertRefusedAsync("CK_ProductRatings_Count", $"UPDATE ProductRatings SET {change}");
        }

        await ExecuteAsync("UPDATE ProductRatings SET Star5 = 2, Star4 = 1, Count = 3, Average = 4.67");
    }

    [Fact]
    public async Task Guests_are_numbered_from_1()
    {
        Assert.Equal(1, await NextNumberAsync());
        Assert.Equal(2, await NextNumberAsync());
    }

    private Task<int> NextNumberAsync() => _api.WithDbAsync(async db =>
        (await db.Database.SqlQuery<int>($"SELECT NEXT VALUE FOR ReviewGuestNumbers AS Value").ToListAsync(Token)).Single());

    private Task<ProductRating> RatingAsync(int product) => _api.WithDbAsync(db =>
        db.ProductRatings.AsNoTracking().SingleAsync(row => row.ProductId == product, Token));

    private Task<(DateTime UpdatedAt, byte[] RowVersion)> ProductRowAsync(int product) => _api.WithDbAsync(async db =>
    {
        var row = await db.Products.AsNoTracking().SingleAsync(found => found.Id == product, Token);
        return (row.UpdatedAt, row.RowVersion);
    });

    private Task<int> CustomerAsync() => _api.SaveAsync(async db =>
    {
        var details = CustomerDetails.Create("منى أحمد", new DateOnly(1995, 5, 1), Gender.Female, null, new DateOnly(2026, 12, 25)).Value;
        var customer = Customer.Register(
            PhoneNumber.CreateEgyptianMobile("01012345678").Value, details, Language.Ar, new Agreement(false, false), _api.Clock.UtcNow).Value;
        db.Customers.Add(customer);
        await db.SaveChangesAsync(Token);
        return customer.Id;
    });

    private Task<int> SaveAsync(params Review[] reviews) => _api.SaveAsync(db =>
    {
        db.Reviews.AddRange(reviews);
        return db.SaveChangesAsync(Token);
    });

    private async Task AssertRefusedAsync(string check, string sql)
    {
        var refused = await Assert.ThrowsAsync<SqlException>(() => ExecuteAsync(sql));
        Assert.Contains(check, refused.Message, StringComparison.Ordinal);
    }

#pragma warning disable EF1002 // Every statement is written in this file.
    private Task<int> ExecuteAsync(string sql) => _api.WithDbAsync(db => db.Database.ExecuteSqlRawAsync(sql, Token));
#pragma warning restore EF1002
}
