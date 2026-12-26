using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Contact;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Contact;

/// <summary>T029 (014, US2): what the staff do with a message, together and without getting in each other's way.</summary>
public sealed class HandleMessageTests(Backing backing) : IAsyncLifetime
{
    private const string Second = "second@example.com";

    private const string Note = "Call her after six";

    private OrderSetup _shop = null!;

    private MessageInbox _inbox = null!;

    private MessageInbox _second = null!;

    private AdminApi Api => _shop.Api;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private static string OwnerName => $"Name of {AdminApi.OwnerEmail}";

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, ContactSetup.NoLimits, services => services.WithoutOutboxJob());
        await Api.SetBrandEmailAsync();
        await Api.AddAdminAsync(Second, AdminRole.OrdersStaff);
        _inbox = new MessageInbox(_shop.Owner);
        _second = new MessageInbox(await Api.SignInAsync(Second));
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task The_first_reading_is_noted_and_the_second_changes_nothing()
    {
        var id = await SendAsync();

        var first = (await _second.ReadAsync(id)).Ok().Json;
        var second = (await _inbox.ReadAsync(id)).Ok().Json;

        Assert.Equal((true, "New", null), (first.GetProperty("isRead").GetBoolean(), TextOf(first, "status"), TextOf(first, "handledBy")));
        Assert.Equal(MessageInbox.VersionOf(first), MessageInbox.VersionOf(second));
        Assert.Equal(["readAt"], await ChangedAsync());
        Assert.True((await _inbox.ItemsAsync())[0].GetProperty("isRead").GetBoolean());
        (await _inbox.ReadAsync(int.MaxValue)).Refused(HttpStatusCode.NotFound, "MESSAGE_NOT_FOUND");
    }

    [Fact]
    public async Task Two_who_open_it_at_the_same_moment_both_see_it()
    {
        var id = await SendAsync();

        var late = await WhileAsync(id, message => message.Read(Api.Clock.UtcNow), () => _second.ReadAsync(id));

        Assert.True(late.Ok().Json.GetProperty("isRead").GetBoolean());
        Assert.Equal(MessageInbox.VersionOf(await _inbox.OneAsync(id)), MessageInbox.VersionOf(late.Json));
    }

    [Fact]
    public async Task Replying_takes_a_new_message_and_no_other_one()
    {
        var id = await SendAsync();
        var takenAt = Api.Clock.UtcNow;

        var taken = (await _inbox.TakeAsync(id)).Ok().Json;
        Assert.Equal(("InProgress", OwnerName, takenAt), (
            TextOf(taken, "status"), TextOf(taken, "handledBy"), taken.GetProperty("handledAt").GetDateTime()));

        // A colleague replies too, a minute later. She reads who has it.
        Api.Clock.Advance(TimeSpan.FromMinutes(1));
        var again = (await _second.TakeAsync(id)).Ok().Json;
        Assert.Equal(taken.GetRawText(), again.GetRawText());

        foreach (var status in new[] { ContactMessageStatus.Replied, ContactMessageStatus.Closed, ContactMessageStatus.Spam })
        {
            var other = await SendAsync();
            var before = (await _inbox.SetStatusAsync(await _inbox.OneAsync(other), status)).Ok().Json;
            Assert.Equal(before.GetRawText(), (await _second.TakeAsync(other)).Ok().Json.GetRawText());
        }

        Assert.Equal(Enumerable.Repeat("handledByAdminId, status", 4), await ChangedAsync());
        (await _inbox.TakeAsync(int.MaxValue)).Refused(HttpStatusCode.NotFound, "MESSAGE_NOT_FOUND");
    }

    [Fact]
    public async Task Of_two_who_reply_at_the_same_moment_the_second_is_told()
    {
        var id = await SendAsync();
        var owner = await Api.FindAdminAsync(AdminApi.OwnerEmail);

        var late = await WhileAsync(id, message => message.Take(owner.Id, Api.Clock.UtcNow), () => _second.TakeAsync(id));

        late.Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");
        Assert.Equal(OwnerName, TextOf(await _second.OneAsync(id), "handledBy"));
    }

    [Fact]
    public async Task The_status_is_changed_by_hand_and_back_to_new_means_nobody_has_it()
    {
        var message = await _inbox.OneAsync(await SendAsync());

        message = (await _inbox.SetStatusAsync(message, ContactMessageStatus.Replied)).Ok().Json;
        Assert.Equal(("Replied", OwnerName), (TextOf(message, "status"), TextOf(message, "handledBy")));

        // Who answered her stays, whoever closes it.
        message = (await _second.SetStatusAsync(message, ContactMessageStatus.Closed)).Ok().Json;
        Assert.Equal(("Closed", OwnerName), (TextOf(message, "status"), TextOf(message, "handledBy")));

        message = (await _second.SetStatusAsync(message, ContactMessageStatus.New)).Ok().Json;
        Assert.Equal(("New", null, null), (TextOf(message, "status"), TextOf(message, "handledBy"), TextOf(message, "handledAt")));

        message = (await _second.SetStatusAsync(message, ContactMessageStatus.InProgress)).Ok().Json;
        Assert.Equal($"Name of {Second}", TextOf(message, "handledBy"));

        // The status it has already is no change.
        var same = (await _inbox.SetStatusAsync(message, ContactMessageStatus.InProgress)).Ok().Json;
        Assert.Equal(message.GetRawText(), same.GetRawText());
        Assert.Equal(
            ["handledByAdminId, status", "status", "handledByAdminId, status", "handledByAdminId, status"], await ChangedAsync());
    }

    [Fact]
    public async Task Spam_can_only_become_new_again()
    {
        var message = await _inbox.OneAsync(await SendAsync());
        var spam = (await _inbox.SetStatusAsync(message, ContactMessageStatus.Spam)).Ok().Json;
        Assert.Empty(await _inbox.ItemsAsync());

        foreach (var status in new[] { ContactMessageStatus.InProgress, ContactMessageStatus.Replied, ContactMessageStatus.Closed })
        {
            (await _inbox.SetStatusAsync(spam, status)).Refused(HttpStatusCode.Conflict, "MESSAGE_IS_SPAM");
        }

        Assert.Equal(spam.GetRawText(), (await _inbox.OneAsync(CatalogSetup.Id(spam))).GetRawText());
        var back = (await _inbox.SetStatusAsync(spam, ContactMessageStatus.New)).Ok().Json;
        Assert.Equal(("New", null), (TextOf(back, "status"), TextOf(back, "handledBy")));
        Assert.Single(await _inbox.ItemsAsync());
    }

    [Fact]
    public async Task A_note_is_for_the_staff_and_is_taken_out_when_it_is_empty()
    {
        var message = await _inbox.OneAsync(await SendAsync());

        message = (await _inbox.NoteAsync(message, $"  {Note}\r\n+20 100 000 0000 ")).Ok().Json;
        Assert.Equal($"{Note}\n+20 100 000 0000", TextOf(message, "internalNote"));
        Assert.Equal("New", TextOf(message, "status"));

        (await _inbox.NoteAsync(message, new string('x', 501))).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        message = (await _inbox.NoteAsync(message, new string('x', 500))).Ok().Json;
        message = (await _inbox.NoteAsync(message, "  ")).Ok().Json;
        Assert.Null(TextOf(message, "internalNote"));
        Assert.Equal(["internalNote", "internalNote", "internalNote"], await ChangedAsync());
    }

    [Fact]
    public async Task A_change_of_a_message_that_changed_meanwhile_is_refused()
    {
        var id = await SendAsync();
        var read = await _inbox.OneAsync(id);
        (await _second.NoteAsync(read, Note)).Ok();

        (await _inbox.NoteAsync(read, "Mine")).Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");
        (await _inbox.SetStatusAsync(read, ContactMessageStatus.Closed)).Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");
        (await _inbox.SetStatusAsync(read, ContactMessageStatus.New)).Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");

        var now = await _inbox.OneAsync(id);
        Assert.Equal((Note, "New"), (TextOf(now, "internalNote"), TextOf(now, "status")));

        // At the very same moment too.
        var late = await WhileAsync(id, message => message.WriteNote("First", Api.Clock.UtcNow), () => _second.NoteAsync(now, "Second"));
        late.Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");
        Assert.Equal("First", TextOf(await _inbox.OneAsync(id), "internalNote"));
    }

    [Fact]
    public async Task What_makes_no_sense_is_refused()
    {
        var id = await SendAsync();
        var version = MessageInbox.VersionOf(await _inbox.OneAsync(id));
        foreach (var (path, body) in new (string, object)[]
                 {
                     ("status", new { version }), ("status", new { status = "Lost", version }), ("status", new { status = 9, version }),
                     ("status", new { status = "Closed" }), ("status", new { status = "Closed", version = "1" }),
                     ("note", new { note = Note }), ("note", new { note = Note, version = "not a version" }),
                     ("note", new { note = "bell \u0007", version }),
                 })
        {
            (await _shop.Owner.PutAsync($"/messages/{id}/{path}", body)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        }

        (await _shop.Owner.PutAsync($"/messages/{int.MaxValue}/status", new { status = "Closed", version }))
            .Refused(HttpStatusCode.NotFound, "MESSAGE_NOT_FOUND");
        (await _shop.Owner.PutAsync($"/messages/{int.MaxValue}/note", new { note = Note, version }))
            .Refused(HttpStatusCode.NotFound, "MESSAGE_NOT_FOUND");
        Assert.Empty(await ChangedAsync());
    }

    [Fact]
    public async Task Every_change_leaves_one_entry_and_nothing_personal_in_it_or_in_a_log()
    {
        var id = await SendAsync();
        await _inbox.ItemsAsync(new { q = "zephyr" });
        await _inbox.OneAsync(id);
        (await _inbox.CountAsync()).Ok();
        Assert.Empty(await ChangedAsync());

        (await _inbox.ReadAsync(id)).Ok();
        var message = (await _inbox.TakeAsync(id)).Ok().Json;
        message = (await _inbox.NoteAsync(message, Note)).Ok().Json;
        (await _inbox.SetStatusAsync(message, ContactMessageStatus.Replied)).Ok();

        Assert.Equal(["readAt", "handledByAdminId, status", "internalNote", "status"], await ChangedAsync());
        var owner = await Api.FindAdminAsync(AdminApi.OwnerEmail);
        Assert.All(await EntriesAsync(), entry => Assert.Equal((AuditActions.Updated, $"{id}", owner.Id), (entry.Action, entry.EntityId, entry.AdminUserId)));
        Assert.Contains("""{"internalNote":{}}""", (await EntriesAsync()).Select(entry => entry.ChangesJson));
        Assert.Contains("""{"status":{"old":"InProgress","new":"Replied"}}""", (await EntriesAsync()).Select(entry => entry.ChangesJson));

        string[] personal = ["Zephyr", "1555555555", "evening dress", "DK-261223", Note, "asks again"];
        var (audited, logs) = (await Api.AuditAsync(), _shop.Logs.Everything());
        Assert.NotEmpty(logs);
        Assert.All(personal, text =>
        {
            Assert.DoesNotContain(audited, entry => entry.ChangesJson?.Contains(text, StringComparison.OrdinalIgnoreCase) == true);
            Assert.DoesNotContain(logs, line => line.Contains(text, StringComparison.OrdinalIgnoreCase));
        });
    }

    [Fact]
    public async Task All_three_roles_may_and_a_shopper_may_not()
    {
        foreach (var role in Enum.GetValues<AdminRole>())
        {
            var email = $"{role}-of-messages@example.com".ToUpperInvariant();
            await Api.AddAdminAsync(email, role);
            var inbox = new MessageInbox(await Api.SignInAsync(email));
            var id = await SendAsync();

            (await inbox.ReadAsync(id)).Ok();
            var message = (await inbox.TakeAsync(id)).Ok().Json;
            message = (await inbox.NoteAsync(message, Note)).Ok().Json;
            message = (await inbox.SetStatusAsync(message, ContactMessageStatus.Replied)).Ok().Json;
            Assert.Equal((Note, "Replied"), (TextOf(message, "internalNote"), TextOf(message, "status")));
        }

        var hers = await SendAsync();
        var version = MessageInbox.VersionOf(await _inbox.OneAsync(hers));
        var shopper = await _shop.SignedInAsync();
        foreach (var (method, path, body) in new (HttpMethod, string, object?)[]
                 {
                     (HttpMethod.Post, "take", null), (HttpMethod.Put, "status", new { status = "Closed", version }),
                     (HttpMethod.Put, "note", new { note = Note, version }),
                 })
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await shopper.SendAsync(method, $"/admin/messages/{hers}/{path}", body)).Status);
        }

        Assert.Equal(version, MessageInbox.VersionOf(await _inbox.OneAsync(hers)));
    }

    private static string? TextOf(JsonElement item, string field) => item.GetProperty(field).GetString();

    private async Task<int> SendAsync()
    {
        (await new Shopper(Api).WriteAsync("Zephyr Quill", orderNumber: "DK-261223-4821", message: "Zephyr asks again.")).Ok();
        return await Api.WithDbAsync(db => db.ContactMessages.MaxAsync(sent => sent.Id, Token));
    }

    /// <summary>
    /// Changes the message and holds it until the request, which has read it as it was before, waits to write it. Gives
    /// the answer to that request back.
    /// </summary>
    private async Task<Answer> WhileAsync(int id, Action<ContactMessage> change, Func<Task<Answer>> request)
    {
        Task<Answer>? late = null;
        await Api.SaveAsync(async db =>
        {
            change(await db.ContactMessages.SingleAsync(message => message.Id == id, Token));
            await db.SaveChangesAsync(Token);
            late = Task.Run(request, Token);
            await Eventually.TrueAsync(async () => await RowWaits.CountAsync(db) == 1, TimeSpan.FromSeconds(30));
            return true;
        });
        return await late!;
    }

    private async Task<List<AuditLog>> EntriesAsync() =>
        (await Api.AuditAsync()).FindAll(entry => entry.EntityType == nameof(ContactMessage));

    /// <summary>The fields each entry names, the oldest entry first.</summary>
    private async Task<List<string>> ChangedAsync() =>
    [
        .. (await EntriesAsync()).Select(entry => string.Join(
            ", ", JsonSerializer.Deserialize<JsonElement>(entry.ChangesJson!).EnumerateObject().Select(field => field.Name))),
    ];
}
