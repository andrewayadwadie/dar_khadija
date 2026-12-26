using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Orders;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>T006 (015): what the database itself refuses about a block and a cost price.</summary>
public sealed class CustomerTablesTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;
    private int _mona;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private AdminApi Api => _shop.Api;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing);
        _mona = await Api.CustomerAsync("01012345678");
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task A_block_has_a_reason_an_admin_and_a_time_or_it_is_none()
    {
        await AssertRefusedAsync("CK_Customers_Blocked", "UPDATE Customers SET IsBlocked = 1");
        await AssertRefusedAsync("CK_Customers_Blocked", "UPDATE Customers SET BlockReason = N'Fake orders'");

        Assert.True((await BlockAsync()).IsBlocked);
        foreach (var column in new[] { "BlockReason", "BlockedAt", "BlockedByAdminId" })
        {
            await AssertRefusedAsync("CK_Customers_Blocked", $"UPDATE Customers SET {column} = NULL");
        }

        await AssertRefusedAsync("CK_Customers_Blocked", "UPDATE Customers SET IsBlocked = 0");
    }

    [Fact]
    public async Task A_block_comes_back_as_it_was_saved_and_goes_with_the_account()
    {
        var saved = await BlockAsync();
        Assert.Equal(("Fake orders", Api.Clock.UtcNow, DateTimeKind.Utc), (saved.BlockReason, saved.BlockedAt!.Value, saved.BlockedAt.Value.Kind));
        await AssertRefusedAsync("CK_Customers_Deleted", """
            UPDATE Customers SET DeletedAt = SYSUTCDATETIME(), FullName = NULL, SearchName = NULL, PhoneE164 = NULL, DateOfBirth = NULL,
                Gender = NULL, Email = NULL
            """);

        await Api.SaveAsync(async db =>
        {
            (await db.Customers.SingleAsync(Token)).Delete(Api.Clock.UtcNow);
            return await db.SaveChangesAsync(Token);
        });

        var deleted = await ReadAsync();
        Assert.Equal((false, null, null, null), (deleted.IsBlocked, deleted.BlockReason, deleted.BlockedAt, deleted.BlockedByAdminId));
    }

    [Fact]
    public async Task A_cost_price_is_not_negative()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        await Api.SellAsync(new Sale(_mona, _shop.Cairo, Api.Clock.UtcNow, OrderStatus.Pending, (dress, 1, 1200)));

        await AssertRefusedAsync("CK_OrderItems_Cost", "UPDATE OrderItems SET CostPrice = -0.01");
        await Api.WithDbAsync(db => db.Database.ExecuteSqlAsync($"UPDATE OrderItems SET CostPrice = 0", Token));
    }

    private async Task<Domain.Customers.Customer> BlockAsync()
    {
        await Api.SaveAsync(async db =>
        {
            var admin = await db.AdminUsers.Select(found => found.Id).FirstAsync(Token);
            Assert.True((await db.Customers.SingleAsync(Token)).Block("Fake orders", admin, Api.Clock.UtcNow).IsSuccess);
            return await db.SaveChangesAsync(Token);
        });
        return await ReadAsync();
    }

    private Task<Domain.Customers.Customer> ReadAsync() => Api.WithDbAsync(db => db.Customers.AsNoTracking().SingleAsync(Token));

    private async Task AssertRefusedAsync(string constraint, string change)
    {
        var refusal = await Assert.ThrowsAsync<SqlException>(() => Api.WithDbAsync(db => db.Database.ExecuteSqlRawAsync(change, Token)));
        Assert.Contains(constraint, refusal.Message, StringComparison.Ordinal);
    }
}
