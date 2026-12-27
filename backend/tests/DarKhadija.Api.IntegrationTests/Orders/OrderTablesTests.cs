using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Shopping;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Orders;

/// <summary>T011, T012: how orders are stored and locked, before any route uses them.</summary>
public sealed class OrderTablesTests(Backing backing) : IAsyncLifetime
{
    private const string Number = "DK-261223-0042";

    private AdminApi _api = null!;
    private CatalogSetup _catalog = null!;
    private int _cairo;
    private int _customer;
    private (int Product, int Variant) _dress;
    private (int Product, int Variant) _scarf;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        var owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(owner);
        _cairo = (await owner.DeliverToAsync(0))[0];
        _dress = await _catalog.StockedAsync(8);
        _scarf = await _catalog.StockedAsync(8, "Silk scarf");
        _customer = await CustomerAsync("01012345678");
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task An_order_comes_back_as_it_was_saved()
    {
        await PlaceAsync(Number, Guid.NewGuid());

        var order = await _api.WithDbAsync(db => db.Orders.AsNoTracking()
            .Include(found => found.Items).Include(found => found.History).SingleAsync(Token));

        Assert.Equal((Number, _customer, OrderStatus.Pending, Language.En), (order.Number, order.CustomerId, order.Status, order.Locale));
        Assert.Equal((299.50m, 50m, 349.50m, 349.50m), (order.Subtotal, order.ShippingFee, order.Total, order.AmountToCollect));
        Assert.Equal(("Mona Ahmed", "+201012345678", "+201198765432"), (order.RecipientName, order.RecipientPhone?.Value, order.ExtraPhone?.Value));
        Assert.Equal(("القاهرة", "Cairo"), (order.GovernorateName.Ar, order.GovernorateName.En));
        Assert.Equal([("DRESS", "أحمر", 100m), ("SCARF", null, 199.50m)],
            order.Items.OrderBy(item => item.Sku).Select(item => (item.Sku, item.ColorNameAr, item.LineTotal)));
        Assert.Equal(OrderEventKind.Placed, Assert.Single(order.History).Kind);
        Assert.Equal((_api.Clock.UtcNow, DateTimeKind.Utc), (order.PlacedAt, order.PlacedAt.Kind));
        Assert.DoesNotContain(await _api.AuditAsync(), entry => entry.EntityType == nameof(Order));
    }

    [Fact]
    public async Task A_number_and_a_key_are_used_once()
    {
        var key = Guid.NewGuid();
        await PlaceAsync(Number, key);

        await Assert.ThrowsAsync<DbUpdateException>(() => PlaceAsync(Number, Guid.NewGuid()));
        await Assert.ThrowsAsync<DbUpdateException>(() => PlaceAsync("DK-261223-0043", key));

        // Another customer's browser may make the same key.
        _customer = await CustomerAsync("01234567890");
        await PlaceAsync("DK-261223-0044", key);
        Assert.Equal(2, await _api.WithDbAsync(db => db.Orders.CountAsync(Token)));
    }

    [Fact]
    public async Task Only_an_erased_order_is_without_a_name_or_an_address()
    {
        await PlaceAsync(Number, Guid.NewGuid());

        await Assert.ThrowsAsync<SqlException>(() => _api.WithDbAsync(db =>
            db.Database.ExecuteSqlAsync($"UPDATE Orders SET RecipientName = NULL", Token)));
        await Assert.ThrowsAsync<SqlException>(() => _api.WithDbAsync(db =>
            db.Database.ExecuteSqlAsync($"UPDATE Orders SET ErasedAt = SYSUTCDATETIME()", Token)));
        await _api.WithDbAsync(db => db.Database.ExecuteSqlAsync(
            $"""
            UPDATE Orders SET ErasedAt = SYSUTCDATETIME(), RecipientName = NULL, RecipientPhoneE164 = NULL, City = NULL, Area = NULL,
                Street = NULL, Building = NULL, Floor = NULL, Apartment = NULL, Landmark = NULL, ExtraPhoneE164 = NULL,
                SearchName = NULL, CustomerNote = NULL
            """, Token));
    }

    [Fact]
    public async Task Stock_can_only_move_for_an_order_that_exists() =>
        await Assert.ThrowsAsync<DbUpdateException>(() => _api.SaveAsync(async db =>
        {
            var variant = await db.ProductVariants.SingleAsync(found => found.Id == _dress.Variant, Token);
            Assert.True(variant.AdjustStock(-1, StockReason.Order, null, orderId: 999).IsSuccess);
            return await db.SaveChangesAsync(Token);
        }));

    [Fact]
    public async Task Many_variants_are_locked_in_the_order_of_their_ids_and_no_others()
    {
        var free = await _catalog.StockedAsync(8, "Leather bag");

        await HoldingAsync<IVariantLock>(
            async locks =>
            {
                var variants = await locks.LockAsync([_scarf.Variant, _dress.Variant, 999], Token);
                Assert.Equal([_dress.Variant, _scarf.Variant], variants.Select(variant => variant.Id));
            },
            async other =>
            {
                await Assert.ThrowsAsync<SqlException>(() => TryLockAsync(other, "ProductVariants", _dress.Variant));
                await Assert.ThrowsAsync<SqlException>(() => TryLockAsync(other, "ProductVariants", _scarf.Variant));
                await TryLockAsync(other, "ProductVariants", free.Variant);
            });
    }

    [Fact]
    public async Task An_order_is_locked_with_its_lines_and_leaves_others_free()
    {
        var order = await PlaceAsync(Number, Guid.NewGuid());
        var free = await PlaceAsync("DK-261223-0043", Guid.NewGuid());

        await HoldingAsync<IOrderLocks>(
            async locks =>
            {
                Assert.Null(await locks.LockAsync(999, Token));
                Assert.Equal(2, (await locks.LockAsync(order, Token))!.Items.Count);
            },
            async other =>
            {
                await Assert.ThrowsAsync<SqlException>(() => TryLockAsync(other, "Orders", order));
                await TryLockAsync(other, "Orders", free);
            });
    }

    /// <summary>Runs the second part while the first one's transaction is still open.</summary>
    private async Task HoldingAsync<TLocks>(Func<TLocks, Task> hold, Func<AppDbContext, Task> meanwhile) where TLocks : notnull
    {
        await using var scope = _api.Services.CreateAsyncScope();
        await using var other = _api.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<AppDbContext>().ExecuteInTransactionAsync<bool>(async _ =>
        {
            await hold(scope.ServiceProvider.GetRequiredService<TLocks>());
            await meanwhile(other.ServiceProvider.GetRequiredService<AppDbContext>());
            return true;
        }, Token);
    }

    private static async Task TryLockAsync(AppDbContext db, string table, int id)
    {
#pragma warning disable EF1002 // The table is one of two names above.
        await db.Database.ExecuteSqlRawAsync(
            $"SET LOCK_TIMEOUT 200; DECLARE @id int; SELECT @id = Id FROM {table} WITH (UPDLOCK, ROWLOCK) WHERE Id = {{0}}", [id], Token);
#pragma warning restore EF1002
    }

    private Task<int> CustomerAsync(string phone) => _api.SaveAsync(async db =>
    {
        var details = CustomerDetails.Create("Mona Ahmed", new DateOnly(1995, 5, 1), Gender.Female, null, new DateOnly(2026, 12, 23)).Value;
        var customer = Customer.Register(
            PhoneNumber.CreateEgyptianMobile(phone).Value, details, Language.En, new Agreement(false, false), _api.Clock.UtcNow).Value;
        db.Customers.Add(customer);
        await db.SaveChangesAsync(Token);
        return customer.Id;
    });

    private Task<int> PlaceAsync(string number, Guid key) => _api.SaveAsync(async db =>
    {
        var customer = await db.Customers.SingleAsync(found => found.Id == _customer, Token);
        var cairo = await db.Governorates.SingleAsync(found => found.Id == _cairo, Token);
        var variants = await db.ProductVariants.ToDictionaryAsync(variant => variant.Id, Token);
        var bag = CartPricing.Price(
            [new CartLine(_dress.Variant, 1, 100, _api.Clock.UtcNow), new CartLine(_scarf.Variant, 2, 99.75m, _api.Clock.UtcNow)],
            new Dictionary<int, CartOffer>
            {
                [_dress.Variant] = new(variants[_dress.Variant], 100, true),
                [_scarf.Variant] = new(variants[_scarf.Variant], 99.75m, true),
            },
            threshold: 5);
        var address = AddressDetails.Create(null, _cairo, "Cairo", null, "Tahrir", "12", null, null, null, "01198765432").Value;
        var order = Order.Place(
            new OrderRequest(number, key, "Call first", Language.En), customer,
            DeliveryDetails.Create(customer.FullName, customer.Phone!.Value, customer, address, cairo.Name).Value,
            CheckoutQuote.For(bag, cairo, null).Value,
            new Dictionary<int, OrderedProduct>
            {
                [_dress.Variant] = new(_dress.Product, "DRESS", LocalizedText.Create("فستان", "Dress", 200).Value,
                    LocalizedText.Create("أحمر", "Red", 50).Value, "M", "https://cdn.test/1.webp", 150, null),
                [_scarf.Variant] = new(_scarf.Product, "SCARF", LocalizedText.Create("وشاح", "Scarf", 200).Value, null, null, null, null, null),
            },
            _api.Clock.UtcNow).Value;
        db.Orders.Add(order);
        await db.SaveChangesAsync(Token);
        return order.Id;
    });
}
