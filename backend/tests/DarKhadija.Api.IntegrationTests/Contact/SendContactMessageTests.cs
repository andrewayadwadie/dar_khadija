using System.Net;
using System.Text;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Contact;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;

namespace DarKhadija.Api.IntegrationTests.Contact;

/// <summary>T013 (014, US1): a shopper sends a message from the contact page.</summary>
public sealed class SendContactMessageTests(Backing backing) : IAsyncLifetime
{
    private OrderSetup _shop = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private AdminApi Api => _shop.Api;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(backing, ContactSetup.NoLimits, services => services.WithoutOutboxJob());
        await Api.SetBrandEmailAsync();
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task A_guest_sends_a_message_and_gets_one_cookie()
    {
        var guest = new Shopper(Api);

        var sent = await guest.WriteAsync(
            " Zeinab Shaker ", "0155 555 5555", "OrderIssue", "dk 261223 4821", "  The zip broke.\r\nWhat now?  ", lang: "ar");

        Assert.Equal((HttpStatusCode.NoContent, "", "no-store"), (sent.Status, sent.Body, sent.CacheControl));
        Assert.StartsWith("guest_id=", Assert.Single(sent.SetCookies), StringComparison.Ordinal);
        var message = Assert.Single(await Api.MessagesAsync());
        Assert.Equal((null, "Zeinab Shaker", "zeinab shaker", "+201555555555"),
            (message.CustomerId, message.Name, message.SearchName, message.Phone.Value));
        Assert.Equal((ContactMessageType.OrderIssue, "DK-261223-4821", "The zip broke.\nWhat now?", Language.Ar),
            (message.Type, message.OrderNumber, message.Message, message.Locale));
        Assert.Equal((ContactMessageStatus.New, Api.Clock.UtcNow, null, null),
            (message.Status, message.SentAt, message.ReadAt, message.HandledByAdminId));
        Assert.False(message.IsChecked); // Until the check for people is built, in Phase 7.
        Assert.Equal(ContactEmailState.Waiting, message.Email.State);

        var id = guest.GuestId;
        (await guest.WriteAsync()).Ok();
        Assert.Equal(id, guest.GuestId);
        Assert.Equal([Language.Ar, Language.En], (await Api.MessagesAsync()).Select(row => row.Locale));
    }

    [Fact]
    public async Task A_customers_message_belongs_to_her_account_whatever_she_types()
    {
        var customer = await _shop.SignedInAsync();

        var sent = (await customer.WriteAsync("Her sister", "+44 20 7123 4567")).Ok();

        Assert.Empty(sent.SetCookies);
        var message = Assert.Single(await Api.MessagesAsync());
        var her = await Api.WithDbAsync(db => db.Customers.Select(row => row.Id).SingleAsync(Token));
        Assert.Equal((her, "Her sister", "+442071234567"), (message.CustomerId, message.Name, message.Phone.Value));
    }

    [Theory]
    [InlineData("01555555555", "+201555555555")]
    [InlineData("٠١٥٥٥٥٥٥٥٥٥", "+201555555555")]
    [InlineData("+20 2 2735 1234", "+20227351234")] // A landline in Cairo.
    [InlineData("00971 50 123 4567", "+971501234567")]
    public async Task Egyptian_mobiles_and_any_number_with_its_country_code_are_taken(string typed, string kept)
    {
        (await new Shopper(Api).WriteAsync(phone: typed)).Ok();

        Assert.Equal(kept, Assert.Single(await Api.MessagesAsync()).Phone.Value);
    }

    [Theory]
    [InlineData("")]
    [InlineData("02 2735 1234")] // Without +20 it could be anywhere.
    [InlineData("0155555555")]
    [InlineData("call me")]
    public async Task Any_other_number_is_refused(string phone)
    {
        var refused = await new Shopper(Api).WriteAsync(phone: phone);

        refused.Refused(HttpStatusCode.BadRequest, "PHONE_INVALID");
        Assert.Empty(refused.SetCookies);
        Assert.Empty(await Api.MessagesAsync());
    }

    [Fact]
    public async Task Every_field_is_refused_past_its_limits()
    {
        var guest = new Shopper(Api);

        AssertWrong(await guest.WriteAsync(name: " "), "name");
        AssertWrong(await guest.WriteAsync(name: new string('z', 101)), "name");
        AssertWrong(await guest.WriteAsync(message: "Too short"), "message");
        AssertWrong(await guest.WriteAsync(message: new string('z', 2001)), "message");
        AssertWrong(await guest.WriteAsync(orderNumber: new string('z', 31)), "orderNumber");
        AssertWrong(await guest.WriteAsync(name: "", message: "", orderNumber: new string('z', 31)), "message", "name", "orderNumber");
        AssertWrong(await guest.WriteAsync(sendKey: Guid.Empty), "sendKey");
        AssertWrong(await guest.SendAsync(HttpMethod.Post, "/contact", new
        {
            sendKey = Guid.NewGuid(), name = "Zeinab", phone = ContactSetup.Phone, type = 9, message = ContactSetup.Text,
        }), "type");
        (await guest.WriteAsync(type: "Praise")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await guest.WriteAsync(type: null)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await guest.WriteAsync(name: null)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await guest.WriteAsync(phone: null)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await guest.WriteAsync(message: null)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");

        Assert.Null(guest.GuestId);
        Assert.Empty(await Api.MessagesAsync());

        (await guest.WriteAsync(name: new string('ز', 100), message: new string('ز', 2000), orderNumber: new string('ز', 30))).Ok();
        (await guest.WriteAsync(name: "Z", message: "0123456789")).Ok();
        Assert.Equal(2, (await Api.MessagesAsync()).Count);

        static void AssertWrong(Answer answer, params string[] fields)
        {
            answer.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
            Assert.Equal(fields, answer.Json.GetProperty("errors").EnumerateObject().Select(field => field.Name).Order());
        }
    }

    [Fact]
    public async Task An_order_number_is_taken_as_it_is_and_nobody_learns_whether_the_order_exists()
    {
        var known = await new Shopper(Api).WriteAsync(orderNumber: "DK-261223-4821");
        var strange = await new Shopper(Api).WriteAsync(orderNumber: "the blue one");

        Assert.Equal((known.Status, known.Body), (strange.Status, strange.Body));
        Assert.Equal(["DK-261223-4821", "the blue one"], (await Api.MessagesAsync()).Select(message => message.OrderNumber));
    }

    [Fact]
    public async Task Html_and_addresses_are_kept_as_text()
    {
        const string text = "<script>alert(1)</script> https://example.com/p/dress?a=1&b=2";

        (await new Shopper(Api).WriteAsync(message: text)).Ok();

        Assert.Equal(text, Assert.Single(await Api.MessagesAsync()).Message);
    }

    [Fact]
    public async Task A_sending_that_is_repeated_is_one_message()
    {
        var key = Guid.NewGuid();
        var guest = new Shopper(Api);
        (await guest.WriteAsync(sendKey: key)).Ok();

        (await guest.WriteAsync(sendKey: key)).Ok();
        (await new Shopper(Api).WriteAsync(sendKey: key)).Ok(); // The answer was lost, and her cookie with it.

        Assert.Single(await Api.MessagesAsync());
        Assert.Single(await Api.OutboxAsync());
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Two_sendings_at_the_same_moment_are_one_message(bool isCustomer)
    {
        var shopper = isCustomer ? await _shop.SignedInAsync() : new Shopper(Api);
        for (var round = 0; round < 5; round++)
        {
            var key = Guid.NewGuid();

            var answers = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => shopper.WriteAsync(sendKey: key)));

            Assert.All(answers, answer => Assert.Equal(HttpStatusCode.NoContent, answer.Status));
            Assert.Equal(round + 1, (await Api.MessagesAsync()).Count);
            Assert.Equal(round + 1, (await Api.OutboxAsync()).Count);
        }
    }

    [Fact]
    public async Task A_browser_that_keeps_no_cookies_can_send()
    {
        for (var time = 0; time < 3; time++)
        {
            (await new Shopper(Api).WriteAsync()).Ok();
        }

        Assert.Equal(3, (await Api.MessagesAsync()).Count);
    }

    [Fact]
    public async Task A_browser_whose_session_ended_is_told_so_and_never_taken_for_a_guest()
    {
        var customer = await _shop.SignedInAsync();
        await Api.WithDbAsync(db => db.CustomerRefreshTokens.ExecuteDeleteAsync(Token));

        (await customer.WriteAsync()).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");

        Assert.Empty(await Api.MessagesAsync());
    }

    [Fact]
    public async Task A_customer_who_is_blocked_meanwhile_sends_nothing()
    {
        var customer = await _shop.SignedInAsync();

        // The request has passed the sign-in and waits for her row.
        Task<Answer>? late = null;
        await Api.SaveAsync(async db =>
        {
            await db.Customers.ExecuteUpdateAsync(set => set.SetProperty(her => her.IsBlocked, true), Token);
            late = Task.Run(() => customer.WriteAsync(), Token);
            await Eventually.TrueAsync(async () => await RowWaits.CountAsync(db) == 1, TimeSpan.FromSeconds(30));
            return true;
        });

        (await late!).Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
        Assert.Empty(await Api.MessagesAsync());
        Assert.Empty(await Api.OutboxAsync());
    }

    /// <summary>On a real server, because the test server does not enforce the limit.</summary>
    [Fact]
    public async Task A_body_over_32_KB_is_refused()
    {
        await using var api = new ApiFactory(Backing.DeadSql, Backing.DeadRedis) { EnvironmentName = Environments.Production };
        api.UseKestrel(0);
        using var client = api.CreateClient();
        using var body = new StringContent($$"""{ "message": "{{new string('x', 33 * 1024)}}" }""", Encoding.UTF8, "application/json");

        using var response = await client.PostAsync(new Uri("/api/v1/contact", UriKind.Relative), body, Token);

        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Nothing_she_wrote_is_logged_or_audited(bool savingFails)
    {
        const string ip = "10.7.7.7";
        var guest = new Shopper(Api, ip);
        var customer = await _shop.SignedInAsync(ip: "10.7.7.8");
        var audited = (await Api.AuditAsync()).Count;
        if (savingFails)
        {
            await Api.WithDbAsync(db => db.Database.ExecuteSqlAsync($"DROP TABLE ContactMessageEmails", Token));
        }

        foreach (var shopper in new[] { guest, customer })
        {
            var sent = await shopper.WriteAsync("Zephyr Quill", ContactSetup.Phone, orderNumber: "Zephyr-1", message: "Zephyr asks again.");
            Assert.Equal(savingFails ? HttpStatusCode.InternalServerError : HttpStatusCode.NoContent, sent.Status);
            Assert.DoesNotContain("Zephyr", sent.Body, StringComparison.OrdinalIgnoreCase);
            (await shopper.WriteAsync("Zephyr Quill", "not a Zephyr phone")).Refused(HttpStatusCode.BadRequest, "PHONE_INVALID");
        }

        Assert.Equal(audited, (await Api.AuditAsync()).Count);
        Assert.Contains(_shop.Logs.Everything(), line => line.Contains("SendContactMessage", StringComparison.Ordinal));
        var secrets = new List<string> { "Zephyr", "1555555555", CustomerSignIn.Name, ip, "10.7.7.8" };
        if (guest.GuestId is { } id)
        {
            secrets.Add(id);
        }

        Assert.All(secrets, secret =>
            Assert.DoesNotContain(_shop.Logs.Everything(), line => line.Contains(secret, StringComparison.OrdinalIgnoreCase)));
    }
}
