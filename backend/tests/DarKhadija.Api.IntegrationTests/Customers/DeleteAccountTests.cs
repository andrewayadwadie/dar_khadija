using System.Globalization;
using System.Net;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Shopping;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>T036 (US3, FR-009): deleting her account takes effect at once and is final.</summary>
public sealed class DeleteAccountTests(Backing backing) : IAsyncLifetime
{
    private readonly FakeOtpSender _messages = new();

    private AdminApi _api = null!;

    private CatalogSetup _catalog = null!;

    private int _cairo;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing, services: services => services.AddSingleton<IOtpSender>(_messages));
        var owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(owner);
        _cairo = (await owner.DeliverToAsync(0))[0];
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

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
        (await SaveAddressAsync(shopper, CustomerSignIn.Mobile)).Ok();
        Assert.Contains("[dbo].[CustomerAddresses].[ExtraPhoneE164]", await PersonalColumnsAsync());

        var challenge = await SendAsync(shopper);
        Assert.Equal("+201012345678", _messages.Phone);
        var deleted = await ConfirmAsync(shopper, challenge);

        Assert.Equal((HttpStatusCode.NoContent, "no-store"), (deleted.Status, deleted.CacheControl));
        Assert.Empty(shopper.SessionCookies);
        Assert.Equal(3, deleted.SetCookies.Count(cookie => cookie.StartsWith("dk_", StringComparison.Ordinal)));
        (await other.ProfileAsync()).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        (await other.RenewAsync()).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");

        Assert.Empty(await PersonalColumnsAsync());
        var gone = await _api.WithDbAsync(db => db.Customers.AsNoTracking().SingleAsync(customer => customer.DeletedAt != null, Token));
        Assert.Equal((_api.Clock.UtcNow, null, null, null), (gone.DeletedAt, gone.DateOfBirth, gone.Gender, gone.Email));
        Assert.Equal((0, 0, 0, 0), await RowsOfAsync(gone.Id));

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
        await scope.ServiceProvider.GetRequiredService<IFavoritesStore>().SaveAsync(her, [product], _api.Clock.UtcNow, Token);

        Assert.NotEqual(CartSaveOutcome.Saved, saved.Outcome);
        Assert.Equal((0, 0, 0, 0), await RowsOfAsync(id));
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
        HttpMethod.Post, "/me/addresses", new { governorateId = _cairo, city = "Nasr City", street = "Tayaran", building = "12", extraPhone });

    private Task<(int Sessions, int Bags, int Favourites, int Addresses)> RowsOfAsync(int customerId) => _api.WithDbAsync(async db => (
        await db.CustomerRefreshTokens.CountAsync(row => row.CustomerId == customerId, Token),
        await db.Set<Cart>().CountAsync(row => row.CustomerId == customerId, Token),
        await db.Set<Favorite>().CountAsync(row => row.CustomerId == customerId, Token),
        await db.CustomerAddresses.CountAsync(row => row.CustomerId == customerId, Token)));

    /// <summary>Every text column of the whole database that still holds her phone.</summary>
    private Task<List<string>> PersonalColumnsAsync() => _api.WithDbAsync(async db =>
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
            $"SELECT '{parts[0]}.{parts[1]}' AS Value WHERE EXISTS (SELECT 1 FROM {parts[0]} WHERE {parts[1]} LIKE '%1012345678%')"));
#pragma warning disable EF1002
        return await db.Database.SqlQueryRaw<string>(string.Join(" UNION ALL ", searches)).ToListAsync(Token);
#pragma warning restore EF1002
    });
}
