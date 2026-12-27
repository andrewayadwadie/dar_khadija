using System.Diagnostics;
using System.Globalization;
using System.Net;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.BackInStock;
using DarKhadija.Application.Storefront.Shopping;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.BackInStock;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using StackExchange.Redis;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.BackInStock;

/// <summary>
/// T033 (016, US2, FR-002): whoever waits for a size is told once when it can be bought again, however it came back, and
/// not before.
/// </summary>
public sealed class TellTests(Backing backing) : IAsyncLifetime
{
    private const string Mona = "201012345678";

    private static readonly TimeSpan Second = TimeSpan.FromSeconds(1);

    private OrderSetup _shop = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private AdminApi Api => _shop.Api;

    private FakeWhatsApp WhatsApp => Api.WhatsApp;

    private FakeClock Clock => Api.Clock;

    public async ValueTask InitializeAsync() =>
        _shop = await OrderSetup.StartAsync(backing, services: services => services.WithoutOutboxJob());

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task All_12_are_told_once_for_5_pieces()
    {
        var product = await _shop.Catalog.CreateWithPictureAsync();
        var (color, size) = (await _shop.Catalog.LookupAsync("colors"), await _shop.Catalog.LookupAsync("sizes"));
        var saved = (await _shop.Owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(
            Version(product), [color], [size], [new(color, size, 0)]))).Ok().Json;
        (await _shop.Owner.PostAsync($"/products/{Id(product)}/publish")).Ok();
        var variant = Id(saved.GetProperty("variants")[0]);

        // One with an account, one with a code, and ten more.
        var customer = await _shop.SignedInAsync();
        (await customer.AskAlertAsync(variant, "En")).Ok();
        var guest = new Shopper(Api);
        await guest.ProveAndAskAsync(_shop.Messages, variant, "01198765432");
        for (var other = 0; other < 10; other++)
        {
            await Api.WaitAsync($"0100000001{other}", [variant]);
        }

        Assert.Equal((0, 0), await LookAsync());
        await _shop.Catalog.AdjustStockAsync(variant, 5);
        Assert.Equal((12, 12), await LookAsync());

        Assert.Equal(12, WhatsApp.Taken.Select(message => message.To).Distinct().Count());
        Assert.All(WhatsApp.Taken, message => Assert.Equal("dk_back_in_stock", message.Template));
        var (colorAr, colorEn, code) = await Api.WithDbAsync(async db => (
            (await db.Colors.SingleAsync(row => row.Id == color, Token)).Name.Ar,
            (await db.Colors.SingleAsync(row => row.Id == color, Token)).Name.En,
            (await db.Sizes.SingleAsync(row => row.Id == size, Token)).Code));
        var hers = WhatsApp.Taken.Single(message => message.To == Mona);
        Assert.Equal(("en", $"evening-dress?color={color}&size={code}"), (hers.Language, hers.Button));
        Assert.Equal(["Evening dress", $"{colorEn}, {code}"], hers.Values);
        var arabic = WhatsApp.Taken.Single(message => message.To == "201198765432");
        Assert.Equal(("ar", hers.Button), (arabic.Language, arabic.Button));
        Assert.Equal(["فستان سهرة", $"{colorAr}، {code}"], arabic.Values);

        // Nobody waits any more, and nobody hears of it again.
        Assert.Empty((await customer.WaitsForAsync(Id(product))).Variants);
        Assert.Empty((await guest.WaitsForAsync(Id(product))).Variants);
        Assert.All(await Api.AlertsAsync(), alert => Assert.Equal((AlertState.Sent, Clock.UtcNow), (alert.State, alert.StateAt)));
        Assert.All(await Api.AlertsAsync(), alert => Assert.NotNull(alert.ProviderId));
        await Api.SellOutAsync(variant);
        await LookAsync();
        await _shop.Catalog.AdjustStockAsync(variant, 5);
        Assert.Equal((0, 0), await LookAsync());
    }

    [Fact]
    public async Task A_size_comes_back_by_more_than_its_stock()
    {
        // A cancelled order, by the shop and by her.
        var (_, dress) = await _shop.Catalog.StockedAsync(1);
        var buyer = await _shop.BuyerAsync("01112345678");
        await SoldAndBackAsync(dress, async number =>
            (await (await OrderDesk.OpenAsync(_shop, number)).MoveAsync(OrderStatus.Cancelled, CancelReason.OutOfStock)).Ok());
        await SoldAndBackAsync(dress, async number =>
            (await buyer.Shopper.SendAsync(HttpMethod.Post, $"/me/orders/{number}/cancel?lang=en", new { reason = "ChangedMind" })).Ok());

        // A return, but only of a piece that goes back on sale.
        await SoldAndBackAsync(dress, number => ReturnAsync(number, restock: false), isBack: false);
        await Api.SetStockAsync(1, dress);
        Assert.Equal((1, 1), await LookAsync());
        await SoldAndBackAsync(dress, number => ReturnAsync(number, restock: true));

        async Task SoldAndBackAsync(int variant, Func<string, Task> comesBack, bool isBack = true)
        {
            var before = WhatsApp.Taken.Count(IsAlert);
            (await buyer.Shopper.AddAsync(variant)).Ok();
            var number = await buyer.OrderAsync(_shop);
            await Api.WaitAsync(CustomerSignIn.Mobile, [variant]);
            await LookAsync();
            Assert.Equal(before, WhatsApp.Taken.Count(IsAlert));

            await comesBack(number);
            await LookAsync();
            Assert.Equal(before + (isBack ? 1 : 0), WhatsApp.Taken.Count(IsAlert));
        }

        async Task ReturnAsync(string number, bool restock)
        {
            var desk = await OrderDesk.OpenAsync(_shop, number);
            await desk.ReachAsync(OrderStatus.Delivered);
            (await desk.ReturnAsync([(await desk.ItemAsync(_shop, dress), restock)])).Ok();
        }
    }

    [Fact]
    public async Task Stock_alone_is_not_enough_while_shoppers_cannot_buy_it()
    {
        // The product is archived, and published again.
        var (archived, scarf) = await _shop.Catalog.StockedAsync(0, "Silk scarf");
        await Api.WaitAsync(CustomerSignIn.Mobile, [scarf]);
        (await _shop.Owner.PostAsync($"/products/{archived}/archive")).Ok();
        await Api.SetStockAsync(4, scarf);
        Assert.Equal((0, 0), await LookAsync());
        (await _shop.Owner.PostAsync($"/products/{archived}/publish")).Ok();
        Assert.Equal((1, 1), await LookAsync());

        // Its category is hidden, and shown again.
        var (_, dress) = await _shop.Catalog.StockedAsync(0);
        await Api.WaitAsync(CustomerSignIn.Mobile, [dress]);
        await ShowCategoryAsync(false);
        await Api.SetStockAsync(4, dress);
        Assert.Equal((0, 0), await LookAsync());
        await ShowCategoryAsync(true);
        Assert.Equal((1, 1), await LookAsync());

        // The size is off, and switched on in the matrix. One that was taken out of it stays away.
        var (mixed, onSale, off, retired) = await _shop.Catalog.MixedAsync();
        await Api.SellOutAsync(onSale);
        await Api.WaitAsync(CustomerSignIn.Mobile, [onSale, off, retired]);
        Assert.Equal((0, 0), await LookAsync());
        var product = (await _shop.Owner.GetAsync($"/products/{mixed}")).Ok().Json;
        var rows = product.GetProperty("variants").EnumerateArray()
            .Select(row => (Color: row.GetProperty("colorId").GetInt32(), Size: row.GetProperty("sizeId").GetInt32(), Stock: row.GetProperty("stockQuantity").GetInt32()))
            .ToList();
        (await _shop.Owner.PutAsync($"/products/{mixed}/variants", new VariantsBody(
            Version(product), [rows[0].Color], [.. rows.Select(row => row.Size)],
            [.. rows.Select(row => new VariantRowBody(row.Color, row.Size, row.Stock))]))).Ok();
        Assert.Equal((1, 1), await LookAsync());
        Assert.Equal(
            [(onSale, AlertState.Open), (off, AlertState.Sent), (retired, AlertState.Open)],
            (await Api.AlertsAsync()).TakeLast(3).Select(alert => (alert.VariantId, alert.State)));

        async Task ShowCategoryAsync(bool isActive) => (await _shop.Owner.PutAsync(
            $"/categories/{_shop.Catalog.CategoryId}", new CategoryBody("فساتين", "Dresses", IsActive: isActive))).Ok();
    }

    /// <summary>The query of the job and the rule of the bag, for every kind of variant.</summary>
    [Fact]
    public async Task What_the_job_finds_is_what_the_bag_takes()
    {
        await _shop.Catalog.MixedAsync();
        await _shop.Catalog.StockedAsync(0);
        await _shop.Catalog.StockedAsync(1);
        var (archived, _) = await _shop.Catalog.StockedAsync(3);
        (await _shop.Owner.PostAsync($"/products/{archived}/archive")).Ok();
        var draft = await _shop.Catalog.CreateAsync();
        await _shop.Catalog.AdjustStockAsync(Id(draft.GetProperty("variants")[0]), 2);

        var (found, bought, all) = await Api.WithDbAsync(async db =>
        {
            IAppDbContext shop = db;
            var seen = (await shop.VariantsShoppersSee().ToListAsync(Token)).Select(row => row.Variant).ToList();
            return (
                await shop.VariantsSellableNow().OrderBy(id => id).ToListAsync(Token),
                seen.Where(BagLineQuantity.IsSellable).Select(variant => variant.Id).Order().ToList(),
                await db.ProductVariants.CountAsync(Token));
        });

        Assert.Equal(bought, found);
        Assert.Equal((2, 7), (found.Count, all));
    }

    [Fact]
    public async Task Sold_out_again_before_it_was_sent_she_goes_on_waiting()
    {
        var (product, dress) = await _shop.Catalog.StockedAsync(0);
        var shopper = await _shop.SignedInAsync();
        (await shopper.AskAlertAsync(dress)).Ok();
        await Api.SetStockAsync(1, dress);
        Assert.Equal(1, await Api.FindReturnedSizesAsync());
        await Api.SellOutAsync(dress);
        await Api.RunOutboxAsync();

        Assert.Empty(WhatsApp.Calls);
        Assert.Equal(AlertState.Open, (await OnlyAsync()).State);
        Assert.Equal([dress], (await shopper.WaitsForAsync(product)).Variants);

        // WhatsApp was away, and meanwhile the last piece went.
        await Api.SetStockAsync(1, dress);
        WhatsApp.Answers.Enqueue(MetaAnswer.Away);
        Assert.Equal((1, 0), await LookAsync());
        Assert.Equal(AlertState.Due, (await OnlyAsync()).State);
        await Api.SellOutAsync(dress);
        Clock.Advance(TimeSpan.FromMinutes(5));
        await LookAsync();
        Assert.Equal(AlertState.Open, (await OnlyAsync()).State);

        await Api.SetStockAsync(1, dress);
        Assert.Equal((1, 1), await LookAsync());
        Assert.Equal(AlertState.Sent, (await OnlyAsync()).State);
        Assert.All(await Api.OutboxAsync(), row => Assert.NotNull(row.ProcessedAt));
    }

    [Fact]
    public async Task A_lost_answer_waits_for_the_report_and_is_sent_again_only_without_one()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(0);
        await Api.WaitAsync(CustomerSignIn.Mobile, [dress]);
        await Api.SetStockAsync(2, dress);
        WhatsApp.Answers.Enqueue(MetaAnswer.HungUp);
        Assert.Equal((1, 0), await LookAsync());
        var alert = await OnlyAsync();
        Assert.Equal(AlertState.Sending, alert.State);
        Clock.Advance(TimeSpan.FromMinutes(4));
        await Api.ReportAsync($"alert:{alert.Id}", "delivered");
        Assert.Equal(AlertState.Sent, (await OnlyAsync()).State);
        Clock.Advance(TimeSpan.FromHours(1));
        await LookAsync();
        Assert.Single(WhatsApp.Calls);

        // Without a report it is sent once more after ten minutes, and not earlier.
        await Api.WaitAsync("01198765432", [dress]);
        WhatsApp.Answers.Enqueue(MetaAnswer.HungUp);
        await LookAsync();
        Clock.Advance(TimeSpan.FromMinutes(10) - Second);
        Assert.Equal((0, 0), await LookAsync());
        Clock.Advance(Second);
        Assert.Equal((0, 1), await LookAsync());
        Assert.Equal(3, WhatsApp.Calls.Count);

        // The size is gone by then: nobody knows whether she was told, so she waits again.
        await Api.WaitAsync("01234567890", [dress]);
        WhatsApp.Answers.Enqueue(MetaAnswer.HungUp);
        await LookAsync();
        await Api.SellOutAsync(dress);
        Clock.Advance(TimeSpan.FromMinutes(10));
        await LookAsync();
        Assert.Equal(4, WhatsApp.Calls.Count);
        Assert.Equal(AlertState.Open, (await Api.AlertsAsync())[^1].State);
        Assert.All(await Api.OutboxAsync(), row => Assert.NotNull(row.ProcessedAt));
    }

    [Fact]
    public async Task A_number_without_whatsapp_is_asked_once_and_one_that_never_works_for_a_day()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(3);
        await Api.WaitAsync(CustomerSignIn.Mobile, [dress]);
        WhatsApp.Answers.Enqueue(MetaAnswer.Refuses(MetaAnswer.NoWhatsApp));
        await LookAsync();
        Clock.Advance(TimeSpan.FromDays(1));
        await LookAsync();
        Assert.Single(WhatsApp.Calls);
        Assert.Equal(AlertState.Failed, (await OnlyAsync()).State);
        Assert.Empty(_shop.Logs.Errors());

        await Api.WaitAsync("01198765432", [dress]);
        WhatsApp.Always = MetaAnswer.Refuses(MetaAnswer.TooMany, HttpStatusCode.TooManyRequests);
        for (var hour = 0; hour <= 25; hour++)
        {
            await LookAsync();
            Clock.Advance(TimeSpan.FromHours(1));
        }

        Assert.Equal(AlertState.Failed, (await Api.AlertsAsync())[^1].State);
        Assert.Contains(_shop.Logs.Errors(), line =>
            line.Contains(SizeIsBack.Type, StringComparison.Ordinal) && line.Contains("given up", StringComparison.Ordinal));
        Assert.Empty(WhatsApp.Taken);
    }

    [Fact]
    public async Task Two_servers_tell_everybody_once()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(3);
        for (var other = 0; other < 60; other++)
        {
            await Api.WaitAsync(string.Create(CultureInfo.InvariantCulture, $"010000001{other:00}"), [dress]);
        }

        var found = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => Api.FindReturnedSizesAsync()));
        Assert.Equal(60, found.Sum());
        Assert.Equal(60, (await Api.OutboxAsync()).Count);

        using var first = Api.NewOutboxJob();
        using var second = Api.NewOutboxJob();
        await Task.WhenAll(first.ProcessDueAsync(OutboxLane.Bulk, Token), second.ProcessDueAsync(OutboxLane.Bulk, Token));
        Assert.Equal((60, 60), (WhatsApp.Calls.Count, WhatsApp.Taken.Select(message => message.To).Distinct().Count()));
        Assert.All(await Api.AlertsAsync(), alert => Assert.Equal(AlertState.Sent, alert.State));
    }

    [Fact]
    public async Task Whoever_took_it_back_deleted_her_account_or_was_blocked_is_not_told()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(0);
        var (_, scarf) = await _shop.Catalog.StockedAsync(0, "Silk scarf");
        var shopper = await _shop.SignedInAsync();
        (await shopper.AskAlertAsync(dress)).Ok();
        await Api.SetStockAsync(3, dress);
        Assert.Equal(1, await Api.FindReturnedSizesAsync());
        (await shopper.CancelAlertAsync(dress)).Ok(); // Already due.
        await Api.RunOutboxAsync();
        Assert.Empty(WhatsApp.Calls);

        // Of her and a guest with a number of nobody, only the guest is told.
        (await shopper.AskAlertAsync(scarf)).Ok();
        await Api.WaitAsync("01198765432", [scarf]);
        await Api.WithDbAsync(db => db.BlockAsync(Clock.UtcNow));
        await Api.SetStockAsync(3, scarf);
        Assert.Equal((2, 1), await LookAsync());
        Assert.Equal("201198765432", Assert.Single(WhatsApp.Taken).To);
        Assert.Equal("+201198765432", (await OnlyAsync()).Phone.Value); // Hers is deleted unsent.
        Assert.All(await Api.OutboxAsync(), row => Assert.NotNull(row.ProcessedAt));
    }

    /// <summary>SC-005. WhatsApp takes a tenth of a second here; with a whole one it would be two minutes more.</summary>
    [Fact]
    public async Task Five_hundred_and_more_are_told_within_5_minutes()
    {
        const int Waiting = 520; // More than one batch.
        var (_, dress) = await _shop.Catalog.StockedAsync(0);
        await Api.WithDbAsync(db =>
        {
            db.BackInStockAlerts.AddRange(Enumerable.Range(0, Waiting).Select(other => BackInStockAlert.Ask(
                dress, PhoneNumber.CreateEgyptianMobile(string.Create(CultureInfo.InvariantCulture, $"01000001{other:000}")).Value,
                Language.Ar, Clock.UtcNow)));
            return db.SaveChangesAsync(Token);
        });
        await Api.SetStockAsync(5, dress);
        WhatsApp.Meanwhile = _ => Task.Delay(100, Token);

        var start = Stopwatch.GetTimestamp();
        var told = await LookAsync();
        var took = Stopwatch.GetElapsedTime(start);

        Assert.Equal((Waiting, Waiting), told);
        Assert.Equal(Waiting, WhatsApp.Taken.Select(message => message.To).Distinct().Count());
        Assert.InRange(took, TimeSpan.Zero, TimeSpan.FromMinutes(1.5));
    }

    [Fact]
    public async Task A_number_is_in_no_log_no_promise_no_audit_entry_and_no_key()
    {
        var (product, dress) = await _shop.Catalog.StockedAsync(0);
        var guest = new Shopper(Api);
        await guest.ProveAndAskAsync(_shop.Messages, dress);
        await guest.WaitsForAsync(product);
        Clock.Advance(TimeSpan.FromMinutes(1));
        var shopper = await _shop.SignedInAsync();
        (await shopper.AskAlertAsync(dress)).Ok();
        await Api.SetStockAsync(2, dress);
        foreach (var answer in (MetaAnswer[])[MetaAnswer.Refuses(MetaAnswer.TooMany), MetaAnswer.Away, MetaAnswer.HungUp, MetaAnswer.Refuses(MetaAnswer.NoWhatsApp)])
        {
            WhatsApp.Answers.Enqueue(answer);
            await LookAsync();
            Clock.Advance(TimeSpan.FromMinutes(10));
        }

        Assert.Equal(AlertState.Failed, (await OnlyAsync()).State);
        List<string> written =
        [
            .. _shop.Logs.Everything(), .. (await Api.OutboxAsync()).Select(row => row.Payload),
            .. (await Api.AuditAsync()).Select(entry => $"{entry.EntityType} {entry.ChangesJson}"),
        ];
        var redis = Api.Services.GetRequiredService<IConnectionMultiplexer>();
        var guests = 0;
        await foreach (var key in redis.GetServers()[0].KeysAsync(pattern: Shopper.Key(Api, "*").ToString()).WithCancellation(Token))
        {
            guests += key.ToString().Contains("proven-phone", StringComparison.Ordinal) ? 1 : 0;
            written.Add(key.ToString());
        }

        Assert.Equal(1, guests);
        Assert.All(written, text => Assert.DoesNotContain("1012345678", text, StringComparison.Ordinal));
        Assert.All(written, text => Assert.DoesNotContain(guest.GuestId!, text, StringComparison.Ordinal));
        Assert.DoesNotContain(written, text => text.Contains(nameof(BackInStockAlert), StringComparison.Ordinal));
    }

    [Fact]
    public async Task The_shop_looks_by_itself()
    {
        await using var api = await AdminApi.StartAsync(backing);

        Assert.Single(api.Services.GetServices<IHostedService>().OfType<BackInStockWatcher>());
    }

    private static bool IsAlert(SentMessage message) => message.Template == "dk_back_in_stock";

    /// <summary>A minute passes: the job looks, and the outbox sends.</summary>
    /// <returns>How many alerts were found, and how many messages about them WhatsApp took.</returns>
    private async Task<(int Found, int Told)> LookAsync()
    {
        var before = WhatsApp.Taken.Count(IsAlert);
        var found = await Api.FindReturnedSizesAsync();
        await Api.RunOutboxAsync();
        return (found, WhatsApp.Taken.Count(IsAlert) - before);
    }

    private async Task<BackInStockAlert> OnlyAsync() => Assert.Single(await Api.AlertsAsync());
}
