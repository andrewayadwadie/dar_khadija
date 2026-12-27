using System.Globalization;
using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Contact;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.Shopping;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>
/// T036 (010, US3, FR-009): deleting her account takes effect at once and is final. T034 (011, FR-014): not while an
/// order is open, and her orders keep only what was sold. T027 (013, FR-011): of her reviews only the stars and dates stay.
/// T015 (014, FR-011): her messages go, also the ones she sent as a guest. T034 (016, FR-002): so do all alerts of her number.
/// </summary>
public sealed class DeleteAccountTests(Backing backing) : IAsyncLifetime
{
    /// <summary>Her phone, however it is written before them.</summary>
    private const string HerDigits = "1012345678";

    private OrderSetup _shop = null!;

    private AdminApi _api = null!;

    private FakeOtpSender _messages = null!;

    private CatalogSetup _catalog = null!;

    private readonly FakeEmailSender _mail = new();

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(
            backing, ContactSetup.NoLimits, services => services.WithoutOutboxJob().AddSingleton<IEmailSender>(_mail));
        (_api, _messages, _catalog) = (_shop.Api, _shop.Messages, _shop.Catalog);
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task It_erases_her_and_her_lists_and_signs_out_every_device()
    {
        var (product, variant) = await _catalog.StockedAsync(8);
        var neighbour = await SignedInAsync("01234567890");
        (await neighbour.AddAsync(variant)).Ok();
        (await neighbour.SaveFavoriteAsync(product)).Ok();
        (await SaveAddressAsync(neighbour, "01234567890")).Ok();
        var shopper = await SignedInAsync();
        var other = await SignedInAsync();
        (await shopper.AddAsync(variant, 2)).Ok();
        (await shopper.SaveFavoriteAsync(product)).Ok();
        (await shopper.RateAsync(product, 4)).Ok();
        (await SaveAddressAsync(shopper, CustomerSignIn.Mobile)).Ok();
        var alerts = await WaitingAsync();
        Assert.Contains("[dbo].[CustomerAddresses].[ExtraPhoneE164]", await ColumnsWithAsync(HerDigits));
        Assert.Contains("[dbo].[BackInStockAlerts].[Phone]", await ColumnsWithAsync(HerDigits));

        var challenge = await SendAsync(shopper);
        Assert.Equal("+201012345678", _messages.Phone);
        var deleted = await ConfirmAsync(shopper, challenge);

        Assert.Equal((HttpStatusCode.NoContent, "no-store"), (deleted.Status, deleted.CacheControl));
        Assert.Empty(shopper.SessionCookies);
        Assert.Equal(3, deleted.SetCookies.Count(cookie => cookie.StartsWith("dk_", StringComparison.Ordinal)));
        (await other.ProfileAsync()).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        (await other.RenewAsync()).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");

        Assert.Empty(await ColumnsWithAsync(HerDigits));
        var gone = await _api.WithDbAsync(db => db.Customers.AsNoTracking().SingleAsync(customer => customer.DeletedAt != null, Token));
        Assert.Equal((_api.Clock.UtcNow, null, null, null), (gone.DeletedAt, gone.DateOfBirth, gone.Gender, gone.Email));
        Assert.Equal((null, null), (gone.FullName, gone.SearchName));
        Assert.Equal((0, 0, 0, 0, 0), await RowsOfAsync(gone.Id));
        Assert.Equal(alerts, Assert.Single(await _api.AlertsAsync()).Id);

        // Nobody else lost anything.
        (await neighbour.ProfileAsync()).Ok();
        Assert.Equal([(variant, 1)], await neighbour.CartAsync());
        Assert.Equal([product], await neighbour.FavoritesAsync());
        Assert.Equal(1, (await neighbour.SendAsync(HttpMethod.Get, "/me/addresses")).Ok().Json.GetArrayLength());
    }

    [Fact]
    public async Task What_was_on_its_way_while_she_deleted_the_account_is_not_kept()
    {
        var (product, variant) = await _catalog.StockedAsync(8);
        var shopper = await SignedInAsync();
        (await ConfirmAsync(shopper, await SendAsync(shopper))).Ok();
        var id = await _api.WithDbAsync(db => db.Customers.Select(customer => customer.Id).SingleAsync(Token));

        // The session was still good when these calls came in, and then they waited for the deletion.
        await using var scope = _api.Services.CreateAsyncScope();
        var her = ShopperId.Customer(id);
        var saved = await scope.ServiceProvider.GetRequiredService<ICartStore>()
            .SaveAsync(her, new CartLine(variant, 1, 100, _api.Clock.UtcNow), 0, Token);
        await scope.ServiceProvider.GetRequiredService<ICartStore>().SaveCouponAsync(her, "EID20", Token);
        await scope.ServiceProvider.GetRequiredService<IFavoritesStore>().SaveAsync(her, [product], _api.Clock.UtcNow, Token);

        Assert.NotEqual(CartSaveOutcome.Saved, saved.Outcome);
        Assert.Equal((0, 0, 0, 0, 0), await RowsOfAsync(id));
    }

    [Fact]
    public async Task The_phone_registers_again_and_knows_nothing_of_before()
    {
        var (product, variant) = await _catalog.StockedAsync(8);
        var shopper = await SignedInAsync();
        (await shopper.AddAsync(variant, 2)).Ok();
        (await shopper.SaveFavoriteAsync(product)).Ok();
        (await SaveAddressAsync(shopper, CustomerSignIn.Mobile)).Ok();
        (await ConfirmAsync(shopper, await SendAsync(shopper))).Ok();
        Assert.Empty(await shopper.CartAsync()); // She browses on as a new guest.

        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        var proven = await shopper.ProveAsync(_messages);
        Assert.Equal("registrationRequired", proven.Text("status"));
        (await shopper.RegisterAsync(proven.Text("registrationToken"), fullName: "Somebody new")).Ok();

        Assert.Equal("Somebody new", (await shopper.ProfileAsync()).Ok().Text("fullName"));
        Assert.Empty(await shopper.CartAsync());
        Assert.Empty(await shopper.FavoritesAsync());
        Assert.Equal(0, (await shopper.SendAsync(HttpMethod.Get, "/me/addresses")).Ok().Json.GetArrayLength());
        Assert.Equal(2, await _api.WithDbAsync(db => db.Customers.CountAsync(Token)));
    }

    [Fact]
    public async Task Nothing_is_deleted_without_the_right_code()
    {
        var shopper = await SignedInAsync();
        var challenge = await SendAsync(shopper);

        (await ConfirmAsync(shopper, challenge, _messages.WrongCode)).Refused(HttpStatusCode.BadRequest, "OTP_INVALID");
        (await ConfirmAsync(shopper, challenge, "")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await shopper.SendAsync(HttpMethod.Post, "/me/phone", new { challengeId = challenge, code = _messages.Code }))
            .Refused(HttpStatusCode.Gone, "OTP_EXPIRED");
        _api.Clock.Advance(TimeSpan.FromMinutes(5));
        (await ConfirmAsync(shopper, challenge)).Refused(HttpStatusCode.Gone, "OTP_EXPIRED");

        (await shopper.ProfileAsync()).Ok();
    }

    [Fact]
    public async Task A_code_to_a_number_she_no_longer_has_deletes_nothing()
    {
        var shopper = await SignedInAsync();
        var toOldNumber = await SendAsync(shopper);
        var oldCode = _messages.Code;
        var change = (await shopper.SendAsync(HttpMethod.Post, "/me/phone/code", new { newPhone = "01198765432" })).Ok();
        (await shopper.SendAsync(HttpMethod.Post, "/me/phone", new { challengeId = change.Text("challengeId"), code = _messages.Code })).Ok();

        (await ConfirmAsync(shopper, toOldNumber, oldCode)).Refused(HttpStatusCode.Gone, "OTP_EXPIRED");

        (await shopper.ProfileAsync()).Ok();
    }

    [Fact]
    public async Task While_an_order_is_open_nothing_is_deleted()
    {
        var (_, variant) = await _catalog.StockedAsync(8);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (variant, 1));
        var beforeOrdering = await SendAsync(buyer.Shopper);
        var code = _messages.Code;
        var number = await buyer.OrderAsync(_shop);

        // She had the code already, so the deletion itself has to refuse too.
        (await ConfirmAsync(buyer.Shopper, beforeOrdering, code)).Refused(HttpStatusCode.Conflict, "ORDER_OPEN");
        foreach (var step in new[] { OrderStatus.Confirmed, OrderStatus.Preparing, OrderStatus.Shipped, OrderStatus.Delivered })
        {
            _api.Clock.Advance(TimeSpan.FromMinutes(1));
            (await buyer.Shopper.SendAsync(HttpMethod.Post, "/me/deletion/code")).Refused(HttpStatusCode.Conflict, "ORDER_OPEN");
            Assert.Equal(code, _messages.Code);
            await _shop.MoveAsync(number, step);
        }

        (await buyer.Shopper.ProfileAsync()).Ok();
        (await ConfirmAsync(buyer.Shopper, await SendAsync(buyer.Shopper))).Ok();
        Assert.NotNull(Assert.Single(await _shop.OrdersAsync()).ErasedAt);
    }

    [Fact]
    public async Task Her_orders_keep_what_was_sold_and_nothing_about_her()
    {
        var (_, variant) = await _catalog.StockedAsync(8);
        var neighbour = await _shop.BuyerAsync("01234567890", (variant, 1));
        await neighbour.OrderAsync(_shop);
        var buyer = await _shop.BuyerAsync(CustomerSignIn.Mobile, (variant, 2));
        var number = (await buyer.PlaceAsync(
            await buyer.SeenAsync(_shop.Cairo), recipient: new { name = "Zeinab Shaker", phone = "01555555555" }, note: "Zeinab opens"))
            .Created().Text("orderNumber")!;
        await _shop.MoveAsync(number, OrderStatus.Confirmed, note: "Zeinab answered");
        await _shop.MoveAsync(number, OrderStatus.Cancelled, CancelReason.CustomerAsked, "Zeinab asked");
        await _api.SaveAsync(db => db.Database.ExecuteSqlAsync(
            $"UPDATE Orders SET AdminNote = 'Zeinab is polite' WHERE Number = {number}", Token));
        string[] personal = ["Zeinab", "1555555555", HerDigits];
        await Assert.AllAsync(personal, async text => Assert.NotEmpty(await ColumnsWithAsync(text)));

        (await ConfirmAsync(buyer.Shopper, await SendAsync(buyer.Shopper))).Ok();

        await Assert.AllAsync(personal, async text => Assert.Empty(await ColumnsWithAsync(text)));
        var orders = await _shop.OrdersAsync();
        var erased = Assert.Single(orders, order => order.Number == number);
        Assert.Equal((_api.Clock.UtcNow, OrderStatus.Cancelled, 2400m, 50m, 2450m), (
            erased.ErasedAt, erased.Status, erased.Subtotal, erased.ShippingFee, erased.Total));
        Assert.Equal((_shop.Cairo, "Cairo", null, null, null, null), (
            erased.GovernorateId, erased.GovernorateName.En, erased.City, erased.Street, erased.Landmark, erased.ExtraPhone));
        Assert.Equal(("Evening dress", 2), (Assert.Single(erased.Items).ProductName.En, erased.Items[0].Quantity));
        Assert.Equal([OrderStatus.Pending, OrderStatus.Confirmed, OrderStatus.Cancelled], erased.History.OrderBy(entry => entry.Id).Select(entry => entry.ToStatus));
        Assert.All(erased.History, entry => Assert.Null(entry.Note));

        var other = Assert.Single(orders, order => order.Number != number);
        Assert.Equal((null, CustomerSignIn.Name, OrderSetup.Street), (other.ErasedAt, other.RecipientName, other.Street));
    }

    [Fact]
    public async Task Her_reviews_keep_the_stars_and_nothing_about_her()
    {
        List<int> products = [];
        foreach (var name in new[] { "Dress", "Scarf", "Coat", "Skirt", "Blouse" })
        {
            products.Add(Id(await _catalog.PublishedAsync(_catalog.Body(name))));
        }

        // One was sent before she had an account, so it still has a guest's number.
        var shopper = new Shopper(_api);
        (await shopper.RateAsync(products[0], 3)).Ok();
        var token = (await shopper.ProveAsync(_messages)).Text("registrationToken");
        (await shopper.RegisterAsync(token, fullName: "Zeinab Shaker")).Ok();
        foreach (var (product, stars) in products.Skip(1).Zip([5, 4, 1, 5]))
        {
            (await shopper.RateAsync(product, stars, "Zeinab wears it")).Ok();
        }

        var sent = await _api.ReviewsAsync(); // The second one waits for an admin.
        await _api.DecideAsync(sent[2], ReviewStatus.Approved);
        await _api.DecideAsync(sent[3], ReviewStatus.Declined);
        await _api.DecideAsync(sent[4], ReviewStatus.Approved);
        await _api.FeatureAsync(sent[4]);
        await _api.NoteAsync(sent[4], "Zeinab said yes");
        Assert.Equal(
            ["Comment", "DisplayName", "InternalNote"],
            (await ColumnsWithAsync("Zeinab")).Where(column => column.Contains("[Reviews]", StringComparison.Ordinal))
                .Select(column => column.Split('[', ']')[^2]).Order());
        var figures = await FiguresAsync();
        var challenge = await SendAsync(shopper);

        _shop.Storefront.Clear();
        (await ConfirmAsync(shopper, challenge)).Ok();

        Assert.Equal(["home", "reviews"], _shop.Storefront.Tags.Order()); // Two comments that shoppers read are gone.
        Assert.Empty(await ColumnsWithAsync("Zeinab"));
        var left = await _api.ReviewsAsync();
        Assert.Equal(
            sent.Select(review => (review.Id, review.ProductId, review.Rating, review.SentAt)),
            left.Select(review => (review.Id, review.ProductId, review.Rating, review.SentAt)));
        Assert.Equal(
            [ReviewStatus.Approved, ReviewStatus.Approved, ReviewStatus.Approved, ReviewStatus.Declined, ReviewStatus.Approved],
            left.Select(review => review.Status));
        Assert.All(left, review => Assert.Equal((null, null, null, null, null, null, null), (
            review.CustomerId, review.GuestKey, review.GuestNumber, review.DisplayName, review.Comment, review.InternalNote,
            review.FeaturedAt)));
        Assert.Equal(figures, await FiguresAsync());
        await _api.AssertRatingsEqualReviewsAsync();

        // The phone registers again, and what is left belongs to nobody.
        await shopper.SignInAsync(_api, _messages);
        Assert.Equal("Mona R.", (await shopper.MyReviewAsync(products[1])).Ok().Text("name"));
        Assert.Equal(System.Text.Json.JsonValueKind.Null, (await shopper.MyReviewAsync(products[1])).Json.GetProperty("review").ValueKind);
        (await shopper.RateAsync(products[1], 1)).Ok();
        Assert.Equal((2, 3m), ((await _api.RatingAsync(products[1])).Count, (await _api.RatingAsync(products[1])).Average));
    }

    [Fact]
    public async Task Her_messages_go_whoever_she_was_when_she_sent_them()
    {
        await _api.SetBrandEmailAsync();
        foreach (var status in Enum.GetValues<ContactMessageStatus>())
        {
            (await new Shopper(_api).WriteAsync(phone: CustomerSignIn.Mobile, message: $"Zeinab as a guest, {status}")).Ok();
        }

        var shopper = await SignedInAsync();
        foreach (var status in Enum.GetValues<ContactMessageStatus>())
        {
            (await shopper.WriteAsync("Zeinab's sister", "01234567890", message: $"Zeinab with her account, {status}")).Ok();
        }

        foreach (var message in await _api.MessagesAsync())
        {
            var status = Enum.GetValues<ContactMessageStatus>().Single(value => message.Message.EndsWith($" {value}", StringComparison.Ordinal));
            await _api.HandleAsync(message.Id, (found, admin) =>
            {
                Assert.True(found.SetStatus(status, admin, _api.Clock.UtcNow).IsSuccess);
                Assert.True(found.WriteNote("Zeinab is polite", _api.Clock.UtcNow).IsSuccess);
            });
        }

        // A neighbour with an account and a guest, who wrote in the same minute.
        var neighbour = await SignedInAsync("01198765432");
        (await neighbour.WriteAsync("Neighbour", "01198765432")).Ok();
        (await new Shopper(_api).WriteAsync("Passer-by", "01112223334")).Ok();
        Assert.Equal(
            ["InternalNote", "Message", "Name", "SearchName"],
            (await ColumnsWithAsync("Zeinab")).Where(column => column.Contains("[ContactMessages]", StringComparison.Ordinal))
                .Select(column => column.Split('[', ']')[^2]).Order());

        (await ConfirmAsync(shopper, await SendAsync(shopper))).Ok();

        Assert.Empty(await ColumnsWithAsync("Zeinab"));
        Assert.Empty(await ColumnsWithAsync(HerDigits));
        Assert.Equal(["Neighbour", "Passer-by"], (await _api.MessagesAsync()).Select(message => message.Name));
        Assert.Equal(2, await _api.WithDbAsync(db => db.ContactMessageEmails.CountAsync(Token)));

        // Ten emails were still waiting. None of them goes out.
        Assert.Equal(12, await _api.RunOutboxAsync());
        Assert.Equal(2, _mail.Sent.Count);
        Assert.DoesNotContain(_mail.Sent, email => email.Text.Contains("Zeinab", StringComparison.Ordinal));
        Assert.All(await _api.OutboxAsync(), row => Assert.NotNull(row.ProcessedAt));
    }

    /// <summary>Her number waits for three sizes, one of them asked for as a guest and one that has been sent, and a neighbour's for one.</summary>
    /// <returns>The neighbour's alert.</returns>
    private async Task<int> WaitingAsync()
    {
        var (_, scarf) = await _catalog.StockedAsync(0, "Silk scarf");
        var (_, bag) = await _catalog.StockedAsync(0, "Small bag");
        var (_, belt) = await _catalog.StockedAsync(0, "Thin belt");
        await new Shopper(_api).ProveAndAskAsync(_messages, scarf, "01198765432");
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        await new Shopper(_api).ProveAndAskAsync(_messages, scarf);
        await _api.WaitAsync(CustomerSignIn.Mobile, [bag, belt]);
        await _api.SetAlertsAsync(AlertState.Sent, _api.Clock.UtcNow, belt);
        return (await _api.AlertsAsync())[0].Id;
    }

    private Task<List<(int, int, decimal)>> FiguresAsync() => _api.WithDbAsync(async db => (await db.ProductRatings.AsNoTracking()
        .OrderBy(row => row.ProductId).ToListAsync(Token)).ConvertAll(row => (row.ProductId, row.Count, row.Average)));

    private async Task<Shopper> SignedInAsync(string phone = CustomerSignIn.Mobile)
    {
        var shopper = new Shopper(_api);
        await shopper.SignInAsync(_api, _messages, phone);
        return shopper;
    }

    /// <summary>A minute later, because her phone has just had a code to sign in with.</summary>
    private async Task<string?> SendAsync(Shopper shopper)
    {
        _api.Clock.Advance(TimeSpan.FromMinutes(1));
        return (await shopper.SendAsync(HttpMethod.Post, "/me/deletion/code")).Ok().Text("challengeId");
    }

    private Task<Answer> ConfirmAsync(Shopper shopper, string? challengeId, string? code = null) =>
        shopper.SendAsync(HttpMethod.Post, "/me/deletion", new { challengeId, code = code ?? _messages.Code });

    private Task<Answer> SaveAddressAsync(Shopper shopper, string extraPhone) => shopper.SendAsync(
        HttpMethod.Post, "/me/addresses", new { governorateId = _shop.Cairo, city = "Nasr City", street = "Tayaran", building = "12", extraPhone });

    private Task<(int Sessions, int Bags, int Favourites, int Addresses, int Reviews)> RowsOfAsync(int customerId) => _api.WithDbAsync(async db => (
        await db.CustomerRefreshTokens.CountAsync(row => row.CustomerId == customerId, Token),
        await db.Set<Cart>().CountAsync(row => row.CustomerId == customerId, Token),
        await db.Set<Favorite>().CountAsync(row => row.CustomerId == customerId, Token),
        await db.CustomerAddresses.CountAsync(row => row.CustomerId == customerId, Token),
        await db.Reviews.CountAsync(row => row.CustomerId == customerId, Token)));

    /// <summary>Every text column of the whole database that holds this somewhere.</summary>
    /// <param name="text">Only words and digits of these tests, never user input.</param>
    private Task<List<string>> ColumnsWithAsync(string text) => _api.WithDbAsync(async db =>
    {
        var columns = await db.Database.SqlQuery<string>($"""
            SELECT QUOTENAME(c.TABLE_SCHEMA) + '.' + QUOTENAME(c.TABLE_NAME) + '|' + QUOTENAME(c.COLUMN_NAME) AS Value
            FROM INFORMATION_SCHEMA.COLUMNS c JOIN INFORMATION_SCHEMA.TABLES t
              ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME AND t.TABLE_TYPE = 'BASE TABLE'
            WHERE c.DATA_TYPE IN ('char', 'nchar', 'varchar', 'nvarchar')
            """).ToListAsync(Token);
        Assert.NotEmpty(columns);

        // The names come from the database itself, never from user input.
        var searches = columns.Select(column => column.Split('|')).Select(parts => string.Create(
            CultureInfo.InvariantCulture,
            $"SELECT '{parts[0]}.{parts[1]}' AS Value WHERE EXISTS (SELECT 1 FROM {parts[0]} WHERE {parts[1]} LIKE '%{text}%')"));
#pragma warning disable EF1002
        return await db.Database.SqlQueryRaw<string>(string.Join(" UNION ALL ", searches)).ToListAsync(Token);
#pragma warning restore EF1002
    });
}
