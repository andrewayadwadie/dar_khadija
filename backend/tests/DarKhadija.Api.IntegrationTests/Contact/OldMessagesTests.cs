using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Contact.Admin;
using DarKhadija.Domain.Contact;
using DarKhadija.Domain.ValueObjects;
using DarKhadija.Infrastructure.Auth;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests.Contact;

/// <summary>T030 (014, FR-009, FR-010): the daily cleaning deletes messages that nobody waits for any more.</summary>
public sealed class OldMessagesTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;

    private int _admin;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _admin = await _api.AddOwnerAsync();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Spam_leaves_after_30_days_and_what_is_finished_12_months_after_its_last_change()
    {
        var now = _api.Clock.UtcNow;
        var (spam, finished, second) = (now.AddDays(-30), now.AddMonths(-12), TimeSpan.FromSeconds(1));
        var longAgo = now.AddYears(-3);
        await KeepAsync(
            Message("New for years", longAgo),
            Message("In progress for years", longAgo, (ContactMessageStatus.InProgress, longAgo)),
            Message("New again for years", longAgo, (ContactMessageStatus.Spam, longAgo), (ContactMessageStatus.New, longAgo)),
            Message("Spam for 30 days", longAgo, (ContactMessageStatus.Spam, spam)),
            Message("Spam for longer", longAgo, (ContactMessageStatus.Spam, spam - second)),
            Message("Replied to 12 months ago", longAgo, (ContactMessageStatus.Replied, finished)),
            Message("Replied to before", longAgo, (ContactMessageStatus.Replied, finished - second)),
            Message("Closed 12 months ago", longAgo, (ContactMessageStatus.Replied, longAgo), (ContactMessageStatus.Closed, finished)),
            Message("Closed before", longAgo, (ContactMessageStatus.Closed, finished - second)),
            Noted(Message("Closed before with a new note", longAgo, (ContactMessageStatus.Closed, longAgo)), now),
            Noted(Message("Spam with a new note", longAgo, (ContactMessageStatus.Spam, spam - second)), now));

        // What one message answers is what the query asks.
        var all = await _api.MessagesAsync();
        var old = await _api.WithDbAsync(db => db.ContactMessages.WhichAreOld(now).OrderBy(message => message.Id)
            .Select(message => message.Id).ToListAsync(Token));
        Assert.Equal(all.Where(message => message.IsOld(now)).Select(message => message.Id), old);

        await CleanAsync();

        Assert.Equal(
            [
                "New for years", "In progress for years", "New again for years", "Spam for 30 days", "Replied to 12 months ago",
                "Closed 12 months ago", "Closed before with a new note",
            ],
            (await _api.MessagesAsync()).Select(message => message.Name));
        Assert.Equal(7, await _api.WithDbAsync(db => db.ContactMessageEmails.CountAsync(Token))); // Theirs only.
        Assert.DoesNotContain(await _api.AuditAsync(), entry => entry.EntityType == nameof(ContactMessage) && entry.AdminUserId is not null);
    }

    [Fact]
    public async Task More_than_one_batch_leaves_in_one_cleaning()
    {
        var before = _api.Clock.UtcNow.AddDays(-31);
        await KeepAsync(
        [
            .. Enumerable.Range(0, 1200).Select(number => Message($"Spam {number}", before, (ContactMessageStatus.Spam, before))),
            Message("New", before),
        ]);

        await CleanAsync();

        Assert.Equal("New", Assert.Single(await _api.MessagesAsync()).Name);
    }

    private static ContactMessage Noted(ContactMessage message, DateTime at)
    {
        Assert.True(message.WriteNote("Call her", at).IsSuccess);
        return message;
    }

    /// <param name="steps">What the staff did with it, and when.</param>
    private ContactMessage Message(string name, DateTime sentAt, params (ContactMessageStatus Status, DateTime At)[] steps)
    {
        var message = ContactMessage.Send(
            Guid.NewGuid(), null, ContactText.Create(name, ContactSetup.Text, null).Value, PhoneNumber.Create(ContactSetup.Phone).Value,
            ContactMessageType.Inquiry, Language.Ar, isChecked: true, hasBrandEmail: false, sentAt);
        foreach (var (status, at) in steps)
        {
            Assert.True(message.SetStatus(status, _admin, at).IsSuccess);
        }

        return message;
    }

    private Task<int> KeepAsync(params ContactMessage[] messages) => _api.SaveAsync(db =>
    {
        db.ContactMessages.AddRange(messages);
        return db.SaveChangesAsync(Token);
    });

    private Task CleanAsync() =>
        _api.Services.GetServices<IHostedService>().OfType<AuditCleanupService>().Single().CleanAsync(Token);
}
