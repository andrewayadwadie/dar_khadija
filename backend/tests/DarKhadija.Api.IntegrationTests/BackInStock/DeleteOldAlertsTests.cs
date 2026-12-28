using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.BackInStock;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Auth;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests.BackInStock;

/// <summary>T034 (016, FR-002): the daily cleaning deletes the numbers of alerts that are over.</summary>
public sealed class DeleteOldAlertsTests(Backing backing) : IAsyncLifetime
{
    private static readonly TimeSpan Second = TimeSpan.FromSeconds(1);

    private AdminApi _api = null!;

    private int _dress;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing, services: services => services.WithoutOutboxJob());
        var catalog = await CatalogSetup.StartAsync(await _api.SignInAsOwnerAsync());
        (_, _dress) = await catalog.StockedAsync(0);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Open_ones_leave_after_6_months_and_the_others_30_days_after_their_end()
    {
        var now = _api.Clock.UtcNow;
        var (asked, ended, longAgo) = (now.AddMonths(-6), now.AddDays(-30), now.AddYears(-2));
        (AlertState State, DateTime AskedAt, DateTime StateAt, bool Stays)[] all =
        [
            (AlertState.Open, asked, now, false), // Sold out again yesterday, but she asked long ago.
            (AlertState.Open, asked + Second, longAgo, true),
            (AlertState.Due, longAgo, longAgo, true),
            (AlertState.Sending, longAgo, longAgo, true),
            (AlertState.Sent, longAgo, ended, false),
            (AlertState.Sent, longAgo, ended + Second, true),
            (AlertState.Failed, longAgo, ended, false),
            (AlertState.Failed, longAgo, ended + Second, true),
        ];
        for (var place = 0; place < all.Length; place++)
        {
            var phone = PhoneNumber.CreateEgyptianMobile($"0100000000{place}").Value;
            await _api.WaitAsync(phone.Value, [_dress], askedAt: all[place].AskedAt);
            await _api.WithDbAsync(db => db.BackInStockAlerts.Where(alert => alert.Phone == phone).ExecuteUpdateAsync(
                set => set.SetProperty(alert => alert.State, all[place].State).SetProperty(alert => alert.StateAt, all[place].StateAt), Token));
        }

        // What one alert answers is what the query asks.
        var alerts = await _api.AlertsAsync();
        var over = await _api.WithDbAsync(db => db.BackInStockAlerts.WhichAreOver(now).OrderBy(alert => alert.Id).Select(alert => alert.Id).ToListAsync(Token));
        Assert.Equal(alerts.Where(alert => BackInStockAlert.IsOver(alert.State, alert.AskedAt, alert.StateAt, now)).Select(alert => alert.Id), over);

        await CleanAsync();

        Assert.Equal(alerts.Where((_, place) => all[place].Stays).Select(alert => alert.Id), (await _api.AlertsAsync()).Select(alert => alert.Id));
    }

    private Task CleanAsync() => _api.Services.GetServices<IHostedService>().OfType<AuditCleanupService>().Single().CleanAsync(Token);
}
