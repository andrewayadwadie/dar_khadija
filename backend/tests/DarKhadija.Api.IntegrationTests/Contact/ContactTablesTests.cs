using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Contact;
using DarKhadija.Domain.ValueObjects;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Contact;

/// <summary>T006 (014, plan.md, Data): what the tables of the contact messages keep and refuse.</summary>
public sealed class ContactTablesTests(Backing backing) : IAsyncLifetime
{
    private static readonly Guid Key = Guid.NewGuid();

    private AdminApi _api = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => _api = await AdminApi.StartAsync(backing);

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task A_message_comes_back_as_it_was_saved_with_its_email()
    {
        await SaveAsync(Message());

        var message = await _api.WithDbAsync(db => db.ContactMessages.AsNoTracking().Include(row => row.Email).SingleAsync(Token));

        Assert.Equal((Key, null, "منى المصري", "مني المصري", "+442071234567"),
            (message.SendKey, message.CustomerId, message.Name, message.SearchName, message.Phone.Value));
        Assert.Equal((ContactMessageType.Complaint, "هل يتوفر\nالمقاس الكبير؟", Language.En, false),
            (message.Type, message.Message, message.Locale, message.IsChecked));
        Assert.Equal((ContactMessageStatus.New, _api.Clock.UtcNow), (message.Status, message.SentAt));
        Assert.Equal((message.Id, ContactEmailState.Waiting, null), (message.Email.MessageId, message.Email.State, message.Email.SentAt));
        Assert.Empty(await _api.AuditAsync()); // She is no admin.
    }

    [Fact]
    public async Task Its_email_leaves_the_version_alone_and_goes_with_it()
    {
        await SaveAsync(Message());
        var before = await VersionAsync();

        await _api.SaveAsync(async db =>
        {
            (await db.ContactMessageEmails.SingleAsync(Token)).MarkSent(_api.Clock.UtcNow);
            return await db.SaveChangesAsync(Token);
        });

        Assert.Equal(before, await VersionAsync());
        Assert.Equal(ContactEmailState.Sent, await _api.WithDbAsync(db => db.ContactMessageEmails.Select(email => email.State).SingleAsync(Token)));

        await _api.WithDbAsync(db => db.ContactMessages.ExecuteDeleteAsync(Token));
        Assert.Equal(0, await _api.WithDbAsync(db => db.ContactMessageEmails.CountAsync(Token)));
    }

    [Fact]
    public async Task A_key_is_used_once()
    {
        await SaveAsync(Message());

        var refused = await Assert.ThrowsAsync<DbUpdateException>(() => SaveAsync(Message()));

        Assert.Contains("IX_ContactMessages_SendKey", refused.InnerException!.Message, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("UPDATE ContactMessages SET HandledAt = SYSUTCDATETIME(), Status = 2", "CK_ContactMessages_Handled")]
    [InlineData("UPDATE ContactMessages SET HandledByAdminId = (SELECT MIN(Id) FROM AdminUsers), Status = 2", "CK_ContactMessages_Handled")]
    [InlineData("UPDATE ContactMessages SET HandledByAdminId = (SELECT MIN(Id) FROM AdminUsers), HandledAt = SYSUTCDATETIME()", "CK_ContactMessages_Handled")]
    [InlineData("UPDATE ContactMessageEmails SET State = 2", "CK_ContactMessageEmails_Sent")]
    [InlineData("UPDATE ContactMessageEmails SET SentAt = SYSUTCDATETIME()", "CK_ContactMessageEmails_Sent")]
    public async Task Half_a_change_is_refused(string change, string constraint)
    {
        await _api.AddOwnerAsync();
        await SaveAsync(Message());

        var refused = await Assert.ThrowsAsync<SqlException>(() => _api.WithDbAsync(db => db.Database.ExecuteSqlRawAsync(change, Token)));

        Assert.Contains(constraint, refused.Message, StringComparison.Ordinal);
    }

    private ContactMessage Message() => ContactMessage.Send(
        Key, null, ContactText.Create("منى المصري", "هل يتوفر\nالمقاس الكبير؟", null).Value, PhoneNumber.Create("+44 20 7123 4567").Value,
        ContactMessageType.Complaint, Language.En, isChecked: false, hasBrandEmail: true, _api.Clock.UtcNow);

    private Task<int> SaveAsync(ContactMessage message) => _api.SaveAsync(db =>
    {
        db.ContactMessages.Add(message);
        return db.SaveChangesAsync(Token);
    });

    private Task<byte[]> VersionAsync() => _api.WithDbAsync(db => db.ContactMessages.Select(row => row.RowVersion).SingleAsync(Token));
}
