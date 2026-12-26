using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Customers;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Contact;
using DarKhadija.Domain.Orders;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DarKhadija.Api.IntegrationTests.Contact;

/// <summary>T028 (014, US2): the staff find, count and open what shoppers sent.</summary>
public sealed class MessageInboxTests(Backing backing) : IAsyncLifetime
{
    private readonly FakeEmailSender _mail = new();

    private OrderSetup _shop = null!;

    private MessageInbox _inbox = null!;

    private AdminApi Api => _shop.Api;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _shop = await OrderSetup.StartAsync(
            backing, ContactSetup.NoLimits, services => services.WithoutOutboxJob().AddSingleton<IEmailSender>(_mail));
        await Api.SetBrandEmailAsync();
        _inbox = new MessageInbox(_shop.Owner);
    }

    public ValueTask DisposeAsync() => _shop.DisposeAsync();

    [Fact]
    public async Task Messages_are_filtered_by_status_and_topic_and_spam_is_only_in_its_own_list()
    {
        // The two of each status are sent at the same moment, so only their ids tell which one came last.
        foreach (var status in Enum.GetValues<ContactMessageStatus>())
        {
            Api.Clock.Advance(TimeSpan.FromSeconds(1));
            foreach (var type in new[] { "Inquiry", "Complaint" })
            {
                var id = await SendAsync($"{status} {type}", type: type);
                if (status is not ContactMessageStatus.New)
                {
                    await Api.HandleAsync(id, (message, admin) => message.SetStatus(status, admin, Api.Clock.UtcNow));
                }
            }
        }

        string[] all =
        [
            "Closed Complaint", "Closed Inquiry", "Replied Complaint", "Replied Inquiry", "InProgress Complaint", "InProgress Inquiry",
            "New Complaint", "New Inquiry",
        ];
        Assert.Equal(all, await _inbox.NamesAsync());
        Assert.Equal(["New Complaint", "New Inquiry"], await _inbox.NamesAsync(new { status = "New" }));
        Assert.Equal(["Spam Complaint", "Spam Inquiry"], await _inbox.NamesAsync(new { status = "Spam" }));
        Assert.Equal(all.Where(name => name.EndsWith("Inquiry", StringComparison.Ordinal)), await _inbox.NamesAsync(new { type = "Inquiry" }));
        Assert.Equal(["Spam Complaint"], await _inbox.NamesAsync(new { status = "Spam", type = "Complaint" }));
        Assert.Equal(["Closed Complaint"], await _inbox.NamesAsync(new { status = "Closed", type = "Complaint", q = "closed" }));
        Assert.Empty(await _inbox.NamesAsync(new { status = "New", q = "closed" }));
        Assert.Empty(await _inbox.NamesAsync(new { q = "spam" }));
        Assert.Empty(await _inbox.NamesAsync(new { type = "OrderIssue" }));

        var last = await _inbox.SearchAsync(new { page = 3, pageSize = 3 });
        Assert.Equal(all[6..], last.Ok().Json.GetProperty("items").EnumerateArray().Select(message => message.GetProperty("name").GetString()));
        Assert.Equal(("no-store", 3, 3, 8), (
            last.CacheControl, last.Json.GetProperty("page").GetInt32(), last.Json.GetProperty("pageSize").GetInt32(),
            last.Json.GetProperty("total").GetInt32()));
        Assert.Equal(24, (await _inbox.SearchAsync(new { })).Ok().Json.GetProperty("pageSize").GetInt32());

        var counts = await _inbox.CountAsync();
        Assert.Equal("no-store", counts.Ok().CacheControl);
        Assert.Equal("""{"new":2,"inProgress":2,"replied":2,"closed":2,"spam":2,"emailsFail":false}""", counts.Body);
    }

    [Fact]
    public async Task An_empty_inbox_counts_nothing_and_warns_of_nothing()
    {
        Assert.Empty(await _inbox.ItemsAsync());
        Assert.Equal(
            """{"new":0,"inProgress":0,"replied":0,"closed":0,"spam":0,"emailsFail":false}""", (await _inbox.CountAsync()).Ok().Body);
    }

    [Fact]
    public async Task A_message_is_found_however_its_phone_number_or_name_is_typed()
    {
        await SendAsync("فاطمة أحمد", "01012345678", orderNumber: "DK-261223-4821");
        await SendAsync("Zoë Müller", "+49 151 23456789", orderNumber: "dk 261224 0007");
        await SendAsync("Mona", "01155555555", orderNumber: "the blue one");

        string[] forFatma =
        [
            "01012345678", "+201012345678", "00201012345678", "201012345678", "1012345678", "0101 234 5678", InArabicDigits("01012345678"),
            "DK-261223-4821", "dk 261223 4821", "2612234821", "DK-261223", "261223", InArabicDigits("261223-4821"),
            "فاطمة أحمد", "فاطمه احمد", "أحمد فاطمة", "فاط",
        ];
        string[] forZoe = ["+4915123456789", "0049 151 23456789", "+49 151 234 567 89", "DK-261224-0007", "261224", "ZOË", "müller zoë", "zo"];
        string[] forNone =
        [
            "01099999999", "0101234567", "+4915123456780", "DK-261225", "99", "nobody", "فاطمة منى", "%", "_", "[a-z]",
            "'; DROP TABLE ContactMessages --",
        ];
        Assert.All(await FindAsync(forFatma), found => Assert.Equal((found.Typed, "فاطمة أحمد"), (found.Typed, found.Names)));
        Assert.All(await FindAsync(forZoe), found => Assert.Equal((found.Typed, "Zoë Müller"), (found.Typed, found.Names)));
        Assert.All(await FindAsync(forNone), found => Assert.Equal((found.Typed, ""), (found.Typed, found.Names)));
        Assert.Equal(["Zoë Müller", "فاطمة أحمد"], await _inbox.NamesAsync(new { q = "DK-2612" })); // Every order of that month.
        Assert.Equal(3, (await _inbox.NamesAsync(new { q = "  " })).Length);

        // Who was looked for is nobody else's business, and nobody changed anything.
        string[] typed = [.. forFatma, .. forZoe.Except(["zo"]), "nobody", "DROP TABLE"];
        var logs = _shop.Logs.Everything();
        Assert.NotEmpty(logs);
        Assert.All(typed, text => Assert.DoesNotContain(logs, line => line.Contains(text, StringComparison.OrdinalIgnoreCase)));
        Assert.DoesNotContain(await Api.AuditAsync(), entry => entry.EntityType == nameof(ContactMessage));
    }

    [Fact]
    public async Task What_makes_no_sense_as_a_search_is_refused()
    {
        foreach (var filter in new object[]
                 {
                     new { status = "Lost" }, new { status = 9 }, new { type = "Praise" }, new { type = 9 }, new { page = 0 },
                     new { pageSize = 0 }, new { pageSize = 101 }, new { q = new string('x', 101) },
                 })
        {
            (await _inbox.SearchAsync(filter)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        }
    }

    [Fact]
    public async Task A_row_tells_what_is_needed_to_choose_a_message()
    {
        var text = "First line\r\n\r\n  second line " + new string('x', 200);
        var id = await SendAsync("Zeinab Shaker", orderNumber: "DK-261223-4821", message: text, type: "OrderIssue");
        await SendAsync("Short", message: "0123456789", token: null);

        var rows = await _inbox.ItemsAsync();
        Assert.Equal(("0123456789", false), (TextOf(rows[0], "excerpt"), rows[0].GetProperty("isChecked").GetBoolean()));
        var row = rows[1];
        Assert.Equal(
            [
                "id", "name", "phone", "type", "orderNumber", "excerpt", "status", "isRead", "isChecked", "email", "handledBy", "sentAt",
            ],
            row.EnumerateObject().Select(field => field.Name));
        Assert.Equal((id, "Zeinab Shaker", "+201555555555", "OrderIssue", "DK-261223-4821"), (
            CatalogSetup.Id(row), TextOf(row, "name"), TextOf(row, "phone"), TextOf(row, "type"), TextOf(row, "orderNumber")));
        Assert.Equal(("New", false, true, "Waiting", null), (
            TextOf(row, "status"), row.GetProperty("isRead").GetBoolean(), row.GetProperty("isChecked").GetBoolean(),
            TextOf(row, "email"), TextOf(row, "handledBy")));

        // The start of the text on one line, and a sign that there is more.
        var excerpt = TextOf(row, "excerpt")!;
        Assert.StartsWith("First line second line xxx", excerpt, StringComparison.Ordinal);
        Assert.EndsWith("x…", excerpt, StringComparison.Ordinal);
        Assert.InRange(excerpt.Length, 100, 161);

        await Api.HandleAsync(id, (message, admin) =>
        {
            message.Read(Api.Clock.UtcNow);
            message.Take(admin, Api.Clock.UtcNow);
        });
        row = (await _inbox.ItemsAsync(new { status = "InProgress" }))[0];
        Assert.Equal((true, OwnerName), (row.GetProperty("isRead").GetBoolean(), TextOf(row, "handledBy")));
    }

    [Fact]
    public async Task An_excerpt_never_ends_in_half_a_sign()
    {
        // Whatever the length of an excerpt is, one of these two would be cut in the middle of a sign.
        await SendAsync("Even", message: string.Concat(Enumerable.Repeat("👗", 200)));
        await SendAsync("Odd", message: "x" + string.Concat(Enumerable.Repeat("👗", 200)));

        Assert.All(await _inbox.ItemsAsync(), row => Assert.DoesNotContain('\uFFFD', TextOf(row, "excerpt")!));
    }

    [Fact]
    public async Task One_message_tells_everything_the_staff_need()
    {
        var customer = await _shop.SignedInAsync();
        var sentAt = Api.Clock.UtcNow;
        (await customer.WriteAsync("Zeinab Shaker", orderNumber: "the blue one", message: "One\n<b>two</b>", type: "Complaint", lang: "ar")).Ok();
        var id = (await Api.MessagesAsync())[^1].Id;

        var message = await _inbox.OneAsync(id);

        Assert.Equal(
            [
                "id", "version", "name", "phone", "type", "orderNumber", "order", "message", "locale", "isChecked", "hasAccount", "status",
                "isRead", "handledBy", "handledAt", "internalNote", "email", "sentAt",
            ],
            message.EnumerateObject().Select(field => field.Name));
        Assert.Equal((id, "Zeinab Shaker", "+201555555555", "Complaint", "the blue one", "One\n<b>two</b>", "Ar"), (
            CatalogSetup.Id(message), TextOf(message, "name"), TextOf(message, "phone"), TextOf(message, "type"),
            TextOf(message, "orderNumber"), TextOf(message, "message"), TextOf(message, "locale")));
        Assert.Equal((true, true, "New", false), (
            message.GetProperty("isChecked").GetBoolean(), message.GetProperty("hasAccount").GetBoolean(), TextOf(message, "status"),
            message.GetProperty("isRead").GetBoolean()));
        Assert.All(
            ["order", "handledBy", "handledAt", "internalNote"],
            (string field) => Assert.Equal(JsonValueKind.Null, message.GetProperty(field).ValueKind));
        Assert.Equal(sentAt, message.GetProperty("sentAt").GetDateTime());
        Assert.False((await _inbox.OneAsync(await SendAsync("Guest"))).GetProperty("hasAccount").GetBoolean());

        (await _inbox.OpenAsync(int.MaxValue)).Refused(HttpStatusCode.NotFound, "MESSAGE_NOT_FOUND");
    }

    [Fact]
    public async Task The_order_she_names_is_linked_with_a_warning_when_her_phone_is_not_on_it()
    {
        var (_, dress) = await _shop.Catalog.StockedAsync(8);
        var mona = await _shop.BuyerAsync(CustomerSignIn.Mobile, (dress, 1));
        var number = (await mona.PlaceAsync(
            await mona.SeenAsync(_shop.Cairo), recipient: new { name = "Heba", phone = "01155555555" })).Created().Text("orderNumber")!;
        var order = Assert.Single(await _shop.OrdersAsync());
        var fatma = await _shop.SignedInAsync("01234567890", ip: "10.1.0.2");
        var typed = number.Replace('-', ' ').ToLowerInvariant();

        Assert.Equal((order.Id, number, false), await OrderOfAsync(await SendAsync(phone: CustomerSignIn.Mobile, orderNumber: typed)));
        Assert.Equal((order.Id, number, false), await OrderOfAsync(await SendAsync(phone: "+201198765432", orderNumber: number)));
        var ofHeba = await SendAsync(phone: "01155555555", orderNumber: number);
        Assert.Equal((order.Id, number, false), await OrderOfAsync(ofHeba));
        Assert.Equal((order.Id, number, false), await OrderOfAsync(await SendAsync(phone: "01555555555", orderNumber: number, from: mona.Shopper)));

        var ofStranger = await SendAsync(phone: "01555555555", orderNumber: number);
        Assert.Equal((order.Id, number, true), await OrderOfAsync(ofStranger));
        Assert.Equal((order.Id, number, true), await OrderOfAsync(await SendAsync(phone: "01234567890", orderNumber: number, from: fatma)));

        Assert.Null(await OrderOfAsync(await SendAsync(orderNumber: "DK-991231-0000")));
        Assert.Null(await OrderOfAsync(await SendAsync(orderNumber: number[..9])));
        Assert.Null(await OrderOfAsync(await SendAsync(orderNumber: "the blue one")));

        // Once she deleted her account, nothing is left that could prove whose order it was.
        await _shop.MoveAsync(number, OrderStatus.Cancelled, CancelReason.NoAnswer);
        await _shop.EraseAsync(number);
        Assert.Equal((order.Id, number, true), await OrderOfAsync(ofHeba));
        Assert.Equal((order.Id, number, true), await OrderOfAsync(ofStranger));
    }

    [Fact]
    public async Task Every_message_tells_how_its_email_went()
    {
        var sent = await SendAsync("Sent");
        await Api.RunOutboxAsync();
        var sentAt = Api.Clock.UtcNow;
        _mail.Fails = true;
        var failed = await SendAsync("Failed");
        await Api.RunOutboxAsync();
        await LaterAsync(TimeSpan.FromHours(24));
        await Api.RunOutboxAsync();
        var waiting = await SendAsync("Waiting");
        await Api.SetBrandEmailAsync(null);
        var noAddress = await SendAsync("NoAddress");

        Assert.Equal(
            ["NoAddress", "Waiting", "Failed", "Sent"], (await _inbox.ItemsAsync()).Select(message => TextOf(message, "email")));
        Assert.Equal(("Sent", sentAt), await EmailOfAsync(sent));
        Assert.Equal(("Failed", null), await EmailOfAsync(failed));
        Assert.Equal(("Waiting", null), await EmailOfAsync(waiting));
        Assert.Equal(("NoAddress", null), await EmailOfAsync(noAddress));

        async Task<(string?, DateTime?)> EmailOfAsync(int id)
        {
            var email = (await _inbox.OneAsync(id)).GetProperty("email");
            Assert.Equal(["state", "sentAt"], email.EnumerateObject().Select(field => field.Name));
            return (TextOf(email, "state"), TextOf(email, "sentAt") is null ? null : email.GetProperty("sentAt").GetDateTime());
        }
    }

    [Fact]
    public async Task The_inbox_warns_while_emails_are_not_getting_through()
    {
        await SendAsync("Sent");
        await Api.RunOutboxAsync();
        await LaterAsync(TimeSpan.FromHours(2));
        Assert.False(await EmailsFailAsync());

        // The server is down for a while.
        _mail.Fails = true;
        await SendAsync("Late");
        await Api.RunOutboxAsync();
        await LaterAsync(TimeSpan.FromMinutes(59));
        Assert.False(await EmailsFailAsync());
        await LaterAsync(TimeSpan.FromMinutes(2));
        Assert.True(await EmailsFailAsync());
        var spam = await SendAsync("Just now"); // Nobody knows yet how this one goes.
        Assert.True(await EmailsFailAsync());
        await Api.HandleAsync(spam, (message, admin) => message.SetStatus(ContactMessageStatus.Spam, admin, Api.Clock.UtcNow));
        Assert.True(await EmailsFailAsync());

        _mail.Fails = false;
        await LaterAsync(TimeSpan.FromHours(1));
        await Api.RunOutboxAsync();
        Assert.False(await EmailsFailAsync());

        // It is down for so long that one is given up, and the next one goes.
        _mail.Fails = true;
        await SendAsync("Failed");
        await Api.RunOutboxAsync();
        await LaterAsync(TimeSpan.FromHours(24));
        await Api.RunOutboxAsync();
        Assert.True(await EmailsFailAsync());
        _mail.Fails = false;
        await SendAsync("Next");
        await Api.RunOutboxAsync();
        Assert.False(await EmailsFailAsync()); // At once, and not an hour later.
        await LaterAsync(TimeSpan.FromHours(2));
        Assert.False(await EmailsFailAsync());
    }

    [Fact]
    public async Task Without_a_brand_email_no_email_fails()
    {
        await Api.SetBrandEmailAsync(null);
        await SendAsync();
        await LaterAsync(TimeSpan.FromHours(2));

        Assert.False(await EmailsFailAsync());
    }

    [Fact]
    public async Task Messages_are_read_only_by_admins_who_may()
    {
        var id = await SendAsync();
        var shopper = await _shop.SignedInAsync();
        await using var api = await AdminApi.StartAsync(backing, services: services => OnlyPermissions.Use(services, Permissions.OrdersRead));

        foreach (var (method, path) in new[]
                 {
                     (HttpMethod.Post, "/messages/search"), (HttpMethod.Get, "/messages/counts"), (HttpMethod.Get, $"/messages/{id}"),
                     (HttpMethod.Post, $"/messages/{id}/read"),
                 })
        {
            var body = method == HttpMethod.Post ? new { } : null;
            Assert.Equal(HttpStatusCode.Unauthorized, (await Api.NewBrowser().SendAsync(method, path, body)).Status);
            Assert.Equal(HttpStatusCode.Forbidden, (await api.NewBrowser().SendAsync(method, path, body)).Status);
            Assert.Equal(HttpStatusCode.Unauthorized, (await shopper.SendAsync(method, "/admin" + path, body)).Status);
        }
    }

    private static string OwnerName => $"Name of {AdminApi.OwnerEmail}";

    private static string? TextOf(JsonElement item, string field) => item.GetProperty(field).GetString();

    private static string InArabicDigits(string text) =>
        string.Concat(text.Select(character => char.IsAsciiDigit(character) ? (char)('٠' + (character - '0')) : character));

    /// <param name="from">Another guest each time, unless a customer is named.</param>
    private async Task<int> SendAsync(
        string name = "Zeinab Shaker", string phone = ContactSetup.Phone, string type = "Inquiry", string? orderNumber = null,
        string message = ContactSetup.Text, Shopper? from = null, string? token = FakeHumanVerifier.Person)
    {
        (await (from ?? new Shopper(Api)).WriteAsync(name, phone, type, orderNumber, message, token: token)).Ok();
        return await Api.WithDbAsync(db => db.ContactMessages.MaxAsync(sent => sent.Id, Token));
    }

    /// <summary>Longer than the access token lasts, so the dashboard asks for another one.</summary>
    private async Task LaterAsync(TimeSpan time)
    {
        Api.Clock.Advance(time);
        (await _shop.Owner.RefreshAsync()).Ok();
    }

    private async Task<bool> EmailsFailAsync() => (await _inbox.CountAsync()).Ok().Json.GetProperty("emailsFail").GetBoolean();

    private async Task<List<(string Typed, string Names)>> FindAsync(string[] typed)
    {
        List<(string, string)> found = [];
        foreach (var q in typed)
        {
            found.Add((q, string.Join('|', await _inbox.NamesAsync(new { q }))));
        }

        return found;
    }

    private async Task<(int Id, string Number, bool IsOfAnotherPhone)?> OrderOfAsync(int id)
    {
        var order = (await _inbox.OneAsync(id)).GetProperty("order");
        return order.ValueKind == JsonValueKind.Null
            ? null
            : (CatalogSetup.Id(order), TextOf(order, "number")!, order.GetProperty("isOfAnotherPhone").GetBoolean());
    }
}
