using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>Waiting for a sold-out size, as the product page does it (016, US2).</summary>
internal static class AlertSetup
{
    private static CancellationToken Token => TestContext.Current.CancellationToken;

    /// <summary>What one tap sends: signed in, or with a number she confirmed today.</summary>
    public static Task<Answer> AskAlertAsync(this Shopper shopper, int variantId, string locale = "Ar") =>
        shopper.SendAsync(HttpMethod.Post, "/back-in-stock", new { variantId, locale });

    public static Task<Answer> SendAlertCodeAsync(this Shopper shopper, string phone = CustomerSignIn.Mobile, string locale = "Ar") =>
        shopper.SendAsync(HttpMethod.Post, "/back-in-stock/code", new { phone, locale });

    public static Task<Answer> ConfirmAlertAsync(
        this Shopper shopper, int variantId, string? challengeId, string code, string locale = "Ar") =>
        shopper.SendAsync(HttpMethod.Post, "/back-in-stock/confirm", new { variantId, challengeId, code, locale });

    public static Task<Answer> CancelAlertAsync(this Shopper shopper, int variantId) =>
        shopper.SendAsync(HttpMethod.Delete, $"/back-in-stock/{variantId}");

    public static Task<Answer> ReadAlertsAsync(this Shopper shopper, int productId) =>
        shopper.SendAsync(HttpMethod.Get, $"/back-in-stock?productId={productId}");

    /// <summary>The variants of this product she waits for, and whether one tap is enough for another.</summary>
    public static async Task<(int[] Variants, bool HasProvenPhone)> WaitsForAsync(this Shopper shopper, int productId)
    {
        var answer = (await shopper.ReadAlertsAsync(productId)).Ok();
        Assert.Equal("no-store", answer.CacheControl);
        return (
            [.. answer.Json.GetProperty("variantIds").EnumerateArray().Select(id => id.GetInt32())],
            answer.Json.GetProperty("hasProvenPhone").GetBoolean());
    }

    /// <summary>A guest's two steps: her number, then the code.</summary>
    public static async Task ProveAndAskAsync(
        this Shopper shopper, FakeOtpSender messages, int variantId, string phone = CustomerSignIn.Mobile, string locale = "Ar")
    {
        var challenge = (await shopper.SendAlertCodeAsync(phone, locale)).Ok().Text("challengeId");
        (await shopper.ConfirmAlertAsync(variantId, challenge, messages.Code, locale)).Ok();
    }

    /// <summary>Every alert, the oldest first.</summary>
    public static Task<List<BackInStockAlert>> AlertsAsync(this AdminApi api) =>
        api.WithDbAsync(db => db.BackInStockAlerts.AsNoTracking().OrderBy(alert => alert.Id).ToListAsync(Token));

    /// <summary>Straight into the database: this number has asked for these variants, now unless told otherwise.</summary>
    public static Task WaitAsync(
        this AdminApi api, string phone, IEnumerable<int> variantIds, Language locale = Language.Ar, DateTime? askedAt = null) =>
        api.WithDbAsync(db =>
        {
            db.BackInStockAlerts.AddRange(variantIds.Select(variant => BackInStockAlert.Ask(
                variant, PhoneNumber.CreateEgyptianMobile(phone).Value, locale, askedAt ?? api.Clock.UtcNow)));
            return db.SaveChangesAsync(Token);
        });

    /// <summary>As if this had happened to the alerts of these variants. What may follow what is not asked here.</summary>
    public static Task SetAlertsAsync(this AdminApi api, AlertState state, DateTime stateAt, params int[] variantIds) =>
        api.WithDbAsync(db => db.BackInStockAlerts.Where(alert => variantIds.Contains(alert.VariantId)).ExecuteUpdateAsync(
            set => set.SetProperty(alert => alert.State, state).SetProperty(alert => alert.StateAt, stateAt), Token));

    /// <summary>Sells what is left of these, without an order. Tests of waiting begin like that.</summary>
    public static Task SellOutAsync(this AdminApi api, params int[] variantIds) => api.SetStockAsync(0, variantIds);

    /// <summary>Straight in the database. Whoever asks next minute cannot tell how the pieces came back.</summary>
    public static Task SetStockAsync(this AdminApi api, int stock, params int[] variantIds) =>
        api.WithDbAsync(db => db.ProductVariants.Where(variant => variantIds.Contains(variant.Id)).ExecuteUpdateAsync(
            set => set.SetProperty(variant => variant.StockQuantity, stock), Token));
}
