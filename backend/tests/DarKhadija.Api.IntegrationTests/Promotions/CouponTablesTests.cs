using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Promotions;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Promotions;
using DarKhadija.Infrastructure.Persistence;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Promotions;

/// <summary>T011: how coupons are stored, locked and counted, before any route uses them (012).</summary>
public sealed class CouponTablesTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;
    private int _orders;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private DateTime Now => _shop.Api.Clock.UtcNow;

    private CouponTerms Terms => new()
    {
        Name = "Eid offer",
        Type = CouponType.Percentage,
        Value = 20,
        StartsAt = Now.AddDays(-1),
        Scope = CouponScope.All,
        IsActive = true,
    };

    public async ValueTask InitializeAsync() => _shop = await OrderSetup.StartAsync(backing);

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task A_coupon_comes_back_as_it_was_saved_and_the_audit_log_names_no_customer()
    {
        var mona = await CustomerAsync("01012345678");
        var id = await SaveAsync(Coupon.Create(
            Terms with
            {
                TitleAr = "عرض العيد",
                TitleEn = "Eid offer",
                MaxDiscount = 300,
                MinSubtotal = 1000,
                EndsAt = Now.AddDays(4),
                UsageLimit = 500,
                PerCustomerLimit = 1,
                Scope = CouponScope.Categories,
                CategoryIds = [12, 3],
                ExcludedProductIds = [7],
                OnlyChosenCustomers = true,
                CustomerIds = [mona],
            }, "eid20", Now).Value);

        var coupon = await _shop.Api.WithDbAsync(db => db.Coupons.AsNoTracking()
            .Include(found => found.Codes).Include(found => found.Customers).SingleAsync(found => found.Id == id, Token));

        Assert.Equal(("EID20", 1, "EID20"), (coupon.Code, coupon.CodesCount, Assert.Single(coupon.Codes).Code));
        Assert.Equal(("عرض العيد", "Eid offer", null), (coupon.Title?.Ar, coupon.Title?.En, coupon.Description));
        Assert.Equal((20m, 300m, 1000m, 500, 1), (coupon.Value, coupon.MaxDiscount, coupon.MinSubtotal, coupon.UsageLimit, coupon.PerCustomerLimit));
        Assert.Equal((Now.AddDays(4), DateTimeKind.Utc), (coupon.EndsAt, coupon.EndsAt?.Kind));
        Assert.Equal([3, 12], coupon.CategoryIds);
        Assert.Empty(coupon.ProductIds);
        Assert.Equal([7], coupon.ExcludedProductIds);
        Assert.Equal(mona, Assert.Single(coupon.Customers).CustomerId);

        var entry = Assert.Single(await _shop.Api.AuditAsync(), found => found.EntityType == nameof(Coupon));
        var changes = JsonElement.Parse(entry.ChangesJson!);
        Assert.Equal("[3,12]", changes.GetProperty("categoryIds").GetProperty("new").GetString());
        Assert.Empty(changes.GetProperty("customersChangedAt").EnumerateObject());
        Assert.False(changes.TryGetProperty("customers", out _));
    }

    [Fact]
    public async Task The_database_refuses_a_coupon_that_makes_no_sense()
    {
        await SaveAsync(Coupon.Create(Terms, "EID20", Now).Value);
        string[] changes =
        [
            "Value = NULL",
            "Value = 0",
            "Value = 101",
            "Type = 2, MaxDiscount = 5",
            "Type = 2, Value = NULL",
            "Type = 3",
            "Type = 3, Value = NULL, MaxDiscount = 5",
            "EndsAt = StartsAt",
            "Code = NULL",
            "CodesCount = 2",
            "CodePrefix = 'EID'",
            "Code = NULL, CodePrefix = 'EID', CodesCount = 1001",
            "Code = NULL, CodePrefix = 'EID', UsageLimit = 5",
        ];

        foreach (var change in changes)
        {
            await AssertRefusedAsync("CK_Coupons_", $"UPDATE Coupons SET {change}");
        }
    }

    [Fact]
    public async Task An_order_has_a_whole_coupon_or_none_and_never_more_discount_than_it_costs()
    {
        var coupon = await SaveAsync(Coupon.Create(Terms, "EID20", Now).Value);
        await PlaceAsync();

        await AssertRefusedAsync("CK_Orders_Discount", "UPDATE Orders SET Discount = 5");
        await AssertRefusedAsync("CK_Orders_Discount", $"UPDATE Orders SET CouponId = {coupon}");
        const string whole = "CouponCode = 'EID20', CouponType = 1, CouponValue = 20";
        await AssertRefusedAsync("CK_Orders_Discount", $"UPDATE Orders SET CouponId = {coupon}, {whole}, Discount = Subtotal + 1");
        await AssertRefusedAsync("CK_Orders_Discount", $"UPDATE Orders SET CouponId = {coupon}, {whole}, Discount = -1");
        await AssertRefusedAsync("CK_OrderItems_Discount", "UPDATE OrderItems SET Discount = LineTotal + 1");
        await ExecuteAsync($"UPDATE Orders SET CouponId = {coupon}, {whole}, Discount = Subtotal");
        await ExecuteAsync("UPDATE OrderItems SET Discount = LineTotal");
    }

    [Fact]
    public async Task A_code_is_there_once_over_all_coupons_and_batches()
    {
        var batch = Coupon.CreateBatch(Terms, "RMD", 3, Now).Value;
        await SaveAsync(batch);
        var taken = await Assert.ThrowsAsync<DbUpdateException>(() => SaveAsync(Coupon.Create(Terms, batch.Codes[1].Code, Now).Value));

        var error = _shop.Api.Services.GetRequiredService<IExceptionTranslator>().Translate(taken);

        Assert.Equal("COUPON_CODE_TAKEN", error?.Code);
        Assert.Equal(1, await _shop.Api.WithDbAsync(db => db.Coupons.CountAsync(Token)));
    }

    [Fact]
    public async Task Only_a_coupon_without_orders_can_be_deleted()
    {
        var mona = await CustomerAsync("01012345678");
        var chosen = Terms with { OnlyChosenCustomers = true, CustomerIds = [mona] };
        var unused = await SaveAsync(Coupon.Create(chosen, "SUMMER", Now).Value);
        var used = await SaveAsync(Coupon.Create(chosen, "EID20", Now).Value);
        await PlaceAsync();
        await UseAsync(used, "EID20", mona, OrderStatus.Cancelled);

        await ExecuteAsync($"DELETE FROM Coupons WHERE Id = {unused}");
        await AssertRefusedAsync("FK_Orders_Coupons", $"DELETE FROM Coupons WHERE Id = {used}");

        Assert.Equal(["EID20"], await _shop.Api.WithDbAsync(db => db.CouponCodes.Select(code => code.Code).ToListAsync(Token)));
        Assert.Equal([used], await _shop.Api.WithDbAsync(db => db.CouponCustomers.Select(row => row.CouponId).ToListAsync(Token)));
    }

    [Fact]
    public async Task A_coupon_is_locked_and_leaves_others_free()
    {
        var held = await SaveAsync(Coupon.Create(Terms, "EID20", Now).Value);
        var free = await SaveAsync(Coupon.Create(Terms, "SUMMER", Now).Value);
        await using var scope = _shop.Api.Services.CreateAsyncScope();
        await using var other = _shop.Api.Services.CreateAsyncScope();

        await scope.ServiceProvider.GetRequiredService<AppDbContext>().ExecuteInTransactionAsync<bool>(async _ =>
        {
            var locks = scope.ServiceProvider.GetRequiredService<ICouponLocks>();
            Assert.Null(await locks.LockAsync(999, Token));
            Assert.Equal("EID20", (await locks.LockAsync(held, Token))!.Code);

            var db = other.ServiceProvider.GetRequiredService<AppDbContext>();
            await Assert.ThrowsAsync<SqlException>(() => TryLockAsync(db, held));
            await TryLockAsync(db, free);
            return true;
        }, Token);
    }

    [Fact]
    public async Task Every_order_with_the_coupon_that_was_not_cancelled_is_a_use()
    {
        var mona = await CustomerAsync("01012345678");
        var sara = await CustomerAsync("01234567890");
        var batch = Coupon.CreateBatch(Terms with { PerCustomerLimit = 1, FirstOrderOnly = true }, "RMD", 5, Now).Value;
        var id = await SaveAsync(batch);
        var other = await SaveAsync(Coupon.Create(Terms, "EID20", Now).Value);
        List<string> codes = [.. batch.Codes.Select(code => code.Code)];
        await PlaceAsync();
        await UseAsync(id, codes[0], mona, OrderStatus.Pending);
        await UseAsync(id, codes[1], mona, OrderStatus.Returned);
        await UseAsync(id, codes[2], mona, OrderStatus.Cancelled);
        await UseAsync(other, "EID20", sara, OrderStatus.Cancelled);

        Assert.Equal(new CouponUsage(2, IsCodeUsed: true), await UsageAsync(codes[1], null));
        Assert.Equal(new CouponUsage(2, IsCodeUsed: false, new CustomerCouponUsage(false, HasOrdered: true, 2)), await UsageAsync(codes[2], mona));
        Assert.Equal(new CouponUsage(2, IsCodeUsed: false, new CustomerCouponUsage(false, HasOrdered: false, 0)), await UsageAsync(codes[3], sara));
        Assert.Equal([(id, 2), (other, 0)], await _shop.Api.WithDbAsync(async db =>
            (await db.Coupons.WithUses(db).OrderBy(row => row.Coupon.Id).ToListAsync(Token)).Select(row => (row.Coupon.Id, row.Uses)).ToList()));

        Task<CouponUsage> UsageAsync(string code, int? customer) => _shop.Api.WithDbAsync(async db =>
            await CouponUses.CountAsync(db, await db.Coupons.SingleAsync(coupon => coupon.Id == id, Token), code, customer, Token));
    }

    [Fact]
    public async Task A_code_finds_its_coupon()
    {
        var batch = Coupon.CreateBatch(Terms, "RMD", 2, Now).Value;
        var id = await SaveAsync(batch);
        await SaveAsync(Coupon.Create(Terms, "EID20", Now).Value);

        Assert.Equal(id, (await FindAsync(batch.Codes[1].Code)).Coupon?.Id);
        Assert.Equal("EID20", (await FindAsync("EID20")).Coupon?.Code);
        Assert.Null((await FindAsync("EID2")).Coupon);

        Task<CouponCheck> FindAsync(string code) =>
            _shop.Api.WithDbAsync(db => CouponChecks.ReadAsync(db, code, customerId: null, Now, Token));
    }

    /// <summary>The filter of the list and the badge in its rows have the same rules, for every combination of them.</summary>
    [Fact]
    public async Task The_status_filter_finds_exactly_the_coupons_with_that_status()
    {
        var mona = await CustomerAsync("01012345678");
        await PlaceAsync();
        var start = Now.AddDays(1);
        var number = 0;
        foreach (var isArchived in new[] { false, true })
        foreach (var isActive in new[] { false, true })
        foreach (var isUsedUp in new[] { false, true })
        foreach (var isBatch in new[] { false, true })
        foreach (var hasEnd in new[] { false, true })
        {
            var terms = Terms with { StartsAt = start, EndsAt = hasEnd ? start.AddDays(1) : null, IsActive = isActive };
            var coupon = isBatch
                ? Coupon.CreateBatch(terms, "RMD", isUsedUp ? 1 : 2, Now).Value
                : Coupon.Create(terms with { UsageLimit = isUsedUp ? 1 : null }, $"CODE-{++number}", Now).Value;
            if (isArchived)
            {
                coupon.Archive(Now);
            }

            await UseAsync(await SaveAsync(coupon), coupon.Codes[0].Code, mona, OrderStatus.Pending);
        }

        foreach (var now in new[] { start.AddTicks(-1), start, start.AddDays(1).AddTicks(-1), start.AddDays(1) })
        {
            var all = await _shop.Api.WithDbAsync(db => db.Coupons.AsNoTracking().WithUses(db).ToListAsync(Token));
            foreach (var status in Enum.GetValues<CouponStatus>())
            {
                var found = await _shop.Api.WithDbAsync(db =>
                    db.Coupons.WithUses(db).InStatus(status, now).Select(row => row.Coupon.Id).ToListAsync(Token));

                Assert.Equal(
                    all.Where(row => row.Coupon.StatusAt(now, row.Uses) == status).Select(row => row.Coupon.Id).Order(),
                    found.Order());
            }

            // Every status is there at one of these times, so that nothing above compares two empty lists only.
            Assert.Equal(now < start.AddDays(1) ? 4 : 5, all.Select(row => row.Coupon.StatusAt(now, row.Uses)).Distinct().Count());
        }
    }

    private static async Task TryLockAsync(AppDbContext db, int id) => await db.Database.ExecuteSqlAsync(
        $"SET LOCK_TIMEOUT 200; DECLARE @id int; SELECT @id = Id FROM Coupons WITH (UPDLOCK, ROWLOCK) WHERE Id = {id}", Token);

    private Task<int> SaveAsync(Coupon coupon) => _shop.Api.SaveAsync(async db =>
    {
        db.Coupons.Add(coupon);
        await db.SaveChangesAsync(Token);
        return coupon.Id;
    });

    private Task<int> ExecuteAsync(string sql) => _shop.Api.WithDbAsync(db =>
#pragma warning disable EF1002, EF1003 // Written above, with nothing that anyone typed.
        db.Database.ExecuteSqlRawAsync(sql, Token));
#pragma warning restore EF1002, EF1003

    private async Task AssertRefusedAsync(string constraint, string sql) =>
        Assert.Contains(constraint, (await Assert.ThrowsAsync<SqlException>(() => ExecuteAsync(sql))).Message, StringComparison.Ordinal);

    private async Task<int> CustomerAsync(string phone)
    {
        await _shop.SignedInAsync(phone);
        return await _shop.Api.WithDbAsync(db => db.Customers.MaxAsync(customer => customer.Id, Token));
    }

    /// <summary>One order through the shop, without a coupon, for <see cref="UseAsync"/> to copy.</summary>
    private async Task PlaceAsync()
    {
        var (_, variant) = await _shop.Catalog.StockedAsync(8);
        await (await _shop.BuyerAsync("01555555555", (variant, 1))).OrderAsync(_shop);
    }

    /// <summary>An order with the coupon. Placing one takes the coupon from Phase 6 on.</summary>
    private Task<int> UseAsync(int coupon, string code, int customer, OrderStatus status) => _shop.Api.WithDbAsync(db =>
        db.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO Orders (Number, CustomerId, Status, CouponId, CouponCode, CouponType, CouponValue, Discount, ShippingDiscount,
                IdempotencyKey, PaymentMethod, Subtotal, ShippingFee, Total, AmountToCollect, RecipientName, RecipientPhoneE164,
                HasOtherRecipient, GovernorateId, GovernorateNameAr, GovernorateNameEn, City, Street, Building, SearchName, Locale,
                PlacedAt, CreatedAt, UpdatedAt)
            SELECT TOP 1 {$"DK-999999-{++_orders:0000}"}, {customer}, {(byte)status}, {coupon}, {code}, 1, 20, 0, 0,
                NEWID(), PaymentMethod, Subtotal, ShippingFee, Total, AmountToCollect, RecipientName, RecipientPhoneE164,
                HasOtherRecipient, GovernorateId, GovernorateNameAr, GovernorateNameEn, City, Street, Building, SearchName, Locale,
                PlacedAt, CreatedAt, UpdatedAt
            FROM Orders ORDER BY Id
            """, Token));
}
