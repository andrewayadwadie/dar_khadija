using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Notifications;
using DarKhadija.Application.Storefront.Shopping;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Notifications;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.BackInStock;

/// <summary>
/// Tells a number that its size is back (016, FR-002), once, with the same care as <see cref="SendOrderNotification"/>: that
/// WhatsApp is asked is noted before, and an alert found in that state waits for its report before anybody asks again.
/// </summary>
internal sealed class SendBackInStock(IAppDbContext db, INotificationSender sender, IClock clock) : OutboxHandler<SizeIsBack>
{
    protected override async Task<Result<Unit>> HandleAsync(SizeIsBack happened, CancellationToken cancellationToken)
    {
        if (await ReadAsync(happened, cancellationToken) is not { } alert
            || BackInStockAlert.Next(alert.State, AlertEvent.Started) is null)
        {
            return new Unit(); // She took it back, it went, or it waits for the size once more.
        }

        var now = clock.UtcNow;
        if (BackInStockAlert.WaitForReport(alert.State, alert.StateAt, now) is { } left)
        {
            return NotificationErrors.Unsure(left);
        }

        // Whoever changed it since it was read, another server or a report, decides about it.
        var mine = Find(happened).Where(row => row.State == alert.State && row.StateAt == alert.StateAt);
        if (alert.IsBlocked)
        {
            return Done(await mine.ExecuteDeleteAsync(cancellationToken));
        }

        if (!alert.IsSellable)
        {
            return Done(await mine.NoteAsync(AlertEvent.SoldOutAgain, now, cancellationToken));
        }

        var texts = await CartView.DescribeAsync(db, [alert.VariantId], cancellationToken);
        if (await mine.NoteAsync(AlertEvent.Started, now, cancellationToken) == 0)
        {
            return NotificationErrors.NotSent;
        }

        var answer = await sender.SendAsync(
            alert.Phone, Write(texts[alert.VariantId], alert.Locale), MessageMark.ForAlert(happened.AlertId), cancellationToken);
        return await NoteAsync(happened, answer);
    }

    protected override Task GiveUpAsync(SizeIsBack happened, CancellationToken cancellationToken) =>
        Find(happened).NoteAsync(AlertEvent.GivenUp, clock.UtcNow, cancellationToken);

    /// <summary>The link opens the product with this colour and size chosen, as its page writes them into the address.</summary>
    private static WhatsAppMessage Write(CartLineText text, Language language)
    {
        string?[] choice = [text.Color is { } color ? $"color={color.Id}" : null, text.Size is { } size ? $"size={Uri.EscapeDataString(size)}" : null];
        var chosen = string.Join('&', choice.OfType<string>());
        return WhatsAppTexts.BackInStock(
            text.NameIn(language), WhatsAppTexts.Choice(text.Color?.Name.In(language), text.Size, language),
            chosen.Length == 0 ? text.Slug : $"{text.Slug}?{chosen}", language);
    }

    /// <summary>Tried again when somebody else had it at the same moment.</summary>
    private static Result<Unit> Done(int changed) => changed == 0 ? NotificationErrors.NotSent : new Unit();

    /// <summary>Also while the API is stopping: what is not noted now waits ten minutes for a report.</summary>
    private async Task<Result<Unit>> NoteAsync(SizeIsBack happened, SendingAnswer answer)
    {
        var (row, now) = (Find(happened), clock.UtcNow);
        switch (answer)
        {
            case { Outcome: SendingOutcome.Taken }:
                await row.NoteAsync(AlertEvent.Taken, now, CancellationToken.None, answer.ProviderId);
                return new Unit();
            case { Outcome: SendingOutcome.Refused, HasNoWhatsApp: true }:
                await row.NoteAsync(AlertEvent.Refused, now, CancellationToken.None);
                return new Unit();
            case { Outcome: SendingOutcome.Unsure }:
                return NotificationErrors.Unsure(NotificationRules.ReportWithin);
            default:
                await row.NoteAsync(AlertEvent.PutBack, now, CancellationToken.None);
                return NotificationErrors.NotSent;
        }
    }

    private IQueryable<BackInStockAlert> Find(SizeIsBack happened) => db.BackInStockAlerts.Where(row => row.Id == happened.AlertId);

    private Task<Alert?> ReadAsync(SizeIsBack happened, CancellationToken cancellationToken)
    {
        var sellable = db.VariantsSellableNow();
        return Find(happened).Select(row => new Alert(
            row.VariantId, row.Phone, row.Locale, row.State, row.StateAt, sellable.Contains(row.VariantId),
            db.Customers.Any(customer => customer.Phone == row.Phone && customer.IsBlocked))).SingleOrDefaultAsync(cancellationToken);
    }

    /// <param name="IsBlocked">The number belongs to an account that may not sign in.</param>
    private sealed record Alert(
        int VariantId, PhoneNumber Phone, Language Locale, AlertState State, DateTime StateAt, bool IsSellable, bool IsBlocked);
}
