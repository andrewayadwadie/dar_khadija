using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Contact;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Contact;

/// <summary>T014 (014, US1, FR-003): the brand gets one email about each message, also after its mail server was down.</summary>
public sealed class ContactEmailTests(Backing backing) : IAsyncLifetime
{
    private readonly FakeEmailSender _mail = new();
    private AdminApi _api = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(
            backing, services: services => services.WithoutOutboxJob().AddSingleton<IEmailSender>(_mail), settings: ContactSetup.NoLimits);
        await _api.SetBrandEmailAsync();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task The_running_job_emails_the_brand_within_ten_seconds()
    {
        using var job = _api.NewOutboxJob();
        await job.StartAsync(Token);
        (await new Shopper(_api).WriteAsync("منى المصري", message: "هل يتوفر المقاس الكبير؟", lang: "ar")).Ok();

        await Eventually.TrueAsync(async () => (await StateAsync()).State == ContactEmailState.Sent, TimeSpan.FromSeconds(10));
        await job.StopAsync(Token);

        var email = Assert.Single(_mail.Sent);
        Assert.Equal((ContactSetup.Brand, "رسالة جديدة من الموقع: استفسار، منى المصري"), (email.To.Value, email.Subject));
        Assert.Contains("هل يتوفر المقاس الكبير؟", email.Text, StringComparison.Ordinal);
        var id = Assert.Single(await _api.MessagesAsync()).Id;
        Assert.Contains($"https://dashboard.example.com/ar/messages/{id}", email.Text, StringComparison.Ordinal);
        Assert.Equal(_api.Clock.UtcNow, (await StateAsync()).SentAt);
    }

    [Fact]
    public async Task The_outbox_knows_only_an_id()
    {
        (await new Shopper(_api).WriteAsync()).Ok();

        var row = Assert.Single(await _api.OutboxAsync());
        var id = Assert.Single(await _api.MessagesAsync()).Id;
        Assert.Equal(("contact.message-received", $$"""{"messageId":{{id}}}"""), (row.Type, row.Payload));
    }

    [Fact]
    public async Task It_goes_to_the_address_of_the_moment_of_sending()
    {
        (await new Shopper(_api).WriteAsync()).Ok();
        await _api.SetBrandEmailAsync("new-brand@example.com");

        await _api.RunOutboxAsync();

        Assert.Equal("new-brand@example.com", Assert.Single(_mail.Sent).To.Value);
    }

    [Fact]
    public async Task While_the_mail_server_is_down_messages_are_saved_and_emailed_later()
    {
        _mail.Fails = true;
        (await new Shopper(_api).WriteAsync("First")).Ok();
        (await new Shopper(_api).WriteAsync("Second")).Ok();
        for (var hour = 0; hour < 20; hour++)
        {
            await _api.RunOutboxAsync();
            _api.Clock.Advance(TimeSpan.FromHours(1));
        }

        Assert.Equal((ContactEmailState.Waiting, null), await StateAsync());
        _mail.Fails = false;
        await _api.RunOutboxAsync();
        _api.Clock.Advance(TimeSpan.FromDays(1));
        await _api.RunOutboxAsync();

        Assert.Equal(2, _mail.Sent.Count);
        Assert.Equal(2, _mail.Sent.Select(email => email.Key).Distinct().Count());
        Assert.All(await _api.MessagesAsync(), message => Assert.Equal(ContactEmailState.Sent, message.Email.State));
    }

    [Fact]
    public async Task After_a_day_it_is_given_up_and_the_message_says_so()
    {
        _mail.Fails = true;
        (await new Shopper(_api).WriteAsync()).Ok();
        await _api.RunOutboxAsync();
        _api.Clock.Advance(TimeSpan.FromHours(24));

        await _api.RunOutboxAsync();

        Assert.Equal((ContactEmailState.Failed, null), await StateAsync());
        _mail.Fails = false;
        _api.Clock.Advance(TimeSpan.FromDays(1));
        Assert.Equal(0, await _api.RunOutboxAsync());
        Assert.Empty(_mail.Sent);
        Assert.Equal(ContactMessageStatus.New, Assert.Single(await _api.MessagesAsync()).Status);
    }

    [Fact]
    public async Task Without_a_brand_email_it_is_only_saved_also_when_one_is_set_later()
    {
        await _api.SetBrandEmailAsync(null);
        (await new Shopper(_api).WriteAsync()).Ok();
        Assert.Equal((ContactEmailState.NoAddress, null), await StateAsync());
        Assert.Empty(await _api.OutboxAsync());

        await _api.SetBrandEmailAsync();
        _api.Clock.Advance(TimeSpan.FromDays(1));
        await _api.RunOutboxAsync();

        Assert.Empty(_mail.Sent);
        Assert.Equal((ContactEmailState.NoAddress, null), await StateAsync());
    }

    [Fact]
    public async Task A_brand_email_that_was_taken_out_before_it_went_ends_the_waiting()
    {
        (await new Shopper(_api).WriteAsync()).Ok();
        await _api.SetBrandEmailAsync(null);

        await _api.RunOutboxAsync();

        Assert.Equal((ContactEmailState.NoAddress, null), await StateAsync());
        Assert.NotNull(Assert.Single(await _api.OutboxAsync()).ProcessedAt);
        Assert.Empty(_mail.Sent);
    }

    [Fact]
    public async Task A_message_that_was_deleted_before_its_email_is_not_sent()
    {
        (await new Shopper(_api).WriteAsync()).Ok();
        await _api.WithDbAsync(db => db.ContactMessages.ExecuteDeleteAsync(Token));

        await _api.RunOutboxAsync();

        Assert.Empty(_mail.Sent);
        Assert.NotNull(Assert.Single(await _api.OutboxAsync()).ProcessedAt);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task One_that_is_deleted_while_its_email_is_on_the_way_leaves_nothing_to_repeat(bool fails)
    {
        (await new Shopper(_api).WriteAsync()).Ok();
        _mail.Fails = fails;
        _mail.Meanwhile = () => _api.WithDbAsync(db => db.ContactMessages.ExecuteDeleteAsync(Token));

        await _api.RunOutboxAsync();
        _mail.Meanwhile = null;
        _api.Clock.Advance(TimeSpan.FromHours(1));
        await _api.RunOutboxAsync();

        Assert.Equal(fails ? 0 : 1, _mail.Sent.Count);
        Assert.NotNull(Assert.Single(await _api.OutboxAsync()).ProcessedAt);
    }

    [Fact]
    public async Task One_that_was_sent_but_not_noted_in_the_outbox_is_not_sent_again()
    {
        (await new Shopper(_api).WriteAsync()).Ok();
        await _api.RunOutboxAsync();
        await _api.WithDbAsync(db => db.Database.ExecuteSqlAsync($"UPDATE OutboxMessages SET ProcessedAt = NULL", Token));
        _api.Clock.Advance(TimeSpan.FromMinutes(2));

        Assert.Equal(1, await _api.RunOutboxAsync());

        Assert.Single(_mail.Sent);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Its_email_never_changes_the_version_a_colleague_has_read(bool fails)
    {
        _mail.Fails = fails;
        (await new Shopper(_api).WriteAsync()).Ok();
        var before = Assert.Single(await _api.MessagesAsync());

        await _api.RunOutboxAsync();
        _api.Clock.Advance(TimeSpan.FromDays(1));
        await _api.RunOutboxAsync();

        var after = Assert.Single(await _api.MessagesAsync());
        Assert.Equal(fails ? ContactEmailState.Failed : ContactEmailState.Sent, after.Email.State);
        Assert.Equal(before.RowVersion, after.RowVersion);
        Assert.Equal((before.UpdatedAt, before.ChangedAt), (after.UpdatedAt, after.ChangedAt));
    }

    private Task<(ContactEmailState State, DateTime? SentAt)> StateAsync() => _api.WithDbAsync(async db =>
    {
        var email = await db.ContactMessageEmails.AsNoTracking().OrderBy(row => row.MessageId).FirstAsync(Token);
        return (email.State, email.SentAt);
    });
}
