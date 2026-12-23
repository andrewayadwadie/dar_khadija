using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Customers;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Serilog.Core;

namespace DarKhadija.Api.IntegrationTests.Customers;

/// <summary>T041 (US3, FR-007): the addresses that checkout (011) will offer her.</summary>
public sealed class AddressTests(Backing backing) : IAsyncLifetime
{
    private readonly FakeOtpSender _messages = new();

    private readonly LogCapture _logs = new();

    private AdminApi _api = null!;

    private Browser _owner = null!;

    /// <summary>Every governorate in order; the shop delivers to the first two, Cairo and Giza.</summary>
    private int[] _governorates = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    private int Cairo => _governorates[0];

    private int Giza => _governorates[1];

    private int Alexandria => _governorates[2];

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(
            backing, services: services => services.AddSingleton<IOtpSender>(_messages).AddSingleton<ILogEventSink>(_logs));
        _owner = await _api.SignInAsOwnerAsync();
        _governorates = await _owner.DeliverToAsync(0, 1);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task She_saves_an_address_and_reads_it_in_her_language()
    {
        var shopper = await SignedInAsync();
        Assert.Empty(Listed(await ListAsync(shopper)));

        var added = await shopper.SendAsync(HttpMethod.Post, "/me/addresses?lang=ar", new
        {
            label = " المنزل ", governorateId = Cairo, city = " مدينة نصر ", area = "الحي السابع", street = "شارع الطيران",
            building = "12", floor = "4", apartment = "9", landmark = "بجوار المسجد", extraPhone = "٠١١٩٨٧٦٥٤٣٢",
        });

        Assert.Equal("no-store", added.CacheControl);
        var address = Assert.Single(Listed(added));
        (string Field, string Value)[] expected =
        [
            ("label", "المنزل"), ("governorate", "القاهرة"), ("city", "مدينة نصر"), ("area", "الحي السابع"),
            ("street", "شارع الطيران"), ("building", "12"), ("floor", "4"), ("apartment", "9"), ("landmark", "بجوار المسجد"),
            ("extraPhone", "+201198765432"),
        ];
        Assert.All(expected, pair => Assert.Equal(pair.Value, address.GetProperty(pair.Field).GetString()));
        Assert.Equal(Cairo, address.GetProperty("governorateId").GetInt32());
        Assert.True(address.GetProperty("isDefault").GetBoolean());
        Assert.True(address.GetProperty("deliverable").GetBoolean());

        var english = await ListAsync(shopper);
        Assert.Equal("no-store", english.CacheControl);
        Assert.Equal("Cairo", Assert.Single(Listed(english)).GetProperty("governorate").GetString());

        // Where she lives is nobody else's business, not even the audit log's.
        Assert.DoesNotContain(await _api.AuditAsync(), entry => entry.EntityType.Contains("Address", StringComparison.Ordinal));
        Assert.DoesNotContain(_logs.Everything(), line =>
            line.Contains("الطيران", StringComparison.Ordinal) || line.Contains("1198765432", StringComparison.Ordinal));
    }

    [Fact]
    public async Task The_default_comes_first_and_then_the_newest()
    {
        var shopper = await SignedInAsync();
        foreach (var street in new[] { "one", "two", "three" })
        {
            await AddAsync(shopper, street);
        }

        Assert.Equal(["one*", "three", "two"], Streets(await ListAsync(shopper)));

        var second = await IdOfAsync(shopper, "two");
        Assert.Equal(["two*", "three", "one"], Streets(await MakeDefaultAsync(shopper, second)));
        Assert.Equal(["two*", "three", "one"], Streets(await MakeDefaultAsync(shopper, second))); // Twice is fine.
        Assert.Equal(["two*", "three", "one"], Streets(await ListAsync(shopper)));
    }

    [Fact]
    public async Task Deleting_the_default_makes_the_newest_other_one_the_default()
    {
        var shopper = await SignedInAsync();
        await AddAsync(shopper, "one");
        await AddAsync(shopper, "two");
        await AddAsync(shopper, "three");

        Assert.Equal(["three*", "two"], Streets(await DeleteAsync(shopper, await IdOfAsync(shopper, "one"))));
        Assert.Equal(["three*"], Streets(await DeleteAsync(shopper, await IdOfAsync(shopper, "two"))));
        Assert.Empty(Streets(await DeleteAsync(shopper, await IdOfAsync(shopper, "three"))));
        Assert.Equal(["four*"], Streets(await AddAsync(shopper, "four")));
    }

    [Fact]
    public async Task A_change_replaces_the_whole_address_and_keeps_its_place()
    {
        var shopper = await SignedInAsync();
        await AddAsync(shopper, "one", label: "Home", extraPhone: "01198765432");
        await AddAsync(shopper, "two");
        var id = await IdOfAsync(shopper, "one");

        var changed = await shopper.SendAsync(
            HttpMethod.Put, $"/me/addresses/{id}?lang=en", new { governorateId = Giza, city = "Dokki", street = "uno", building = "7" });

        Assert.Equal(["uno*", "two"], Streets(changed));
        var address = Listed(changed)[0];
        Assert.Equal(
            (id, "Giza", "Dokki", "7"),
            (address.GetProperty("id").GetInt32(), Text(address, "governorate"), Text(address, "city"), Text(address, "building")));
        Assert.Equal((null, null), (Text(address, "label"), Text(address, "extraPhone")));
    }

    [Fact]
    public async Task What_is_wrong_is_named_and_nothing_is_saved()
    {
        var shopper = await SignedInAsync();
        await AddAsync(shopper, "one");
        var id = await IdOfAsync(shopper, "one");
        var wrong = new { governorateId = 0, city = " ", street = "a\nb", building = new string('1', 21), extraPhone = "0223456789" };

        foreach (var refused in new[]
        {
            await shopper.SendAsync(HttpMethod.Post, "/me/addresses", wrong),
            await shopper.SendAsync(HttpMethod.Put, $"/me/addresses/{id}", wrong),
        })
        {
            refused.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
            Assert.Equal(
                ["building", "city", "extraPhone", "governorateId", "street"],
                refused.Json.GetProperty("errors").EnumerateObject().Select(error => error.Name).Order(StringComparer.Ordinal));
        }

        Assert.Equal(["one*"], Streets(await ListAsync(shopper)));
    }

    [Fact]
    public async Task An_eleventh_address_is_refused()
    {
        var shopper = await SignedInAsync();
        for (var count = 0; count < 9; count++)
        {
            await AddAsync(shopper, $"street {count}");
        }

        // Two at once for the last place.
        var last = await Task.WhenAll(Enumerable.Range(0, 2).Select(_ => PostAsync(shopper, "last")));

        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.Conflict], last.Select(answer => answer.Status).Order());
        last.Single(answer => answer.Status == HttpStatusCode.Conflict).Refused(HttpStatusCode.Conflict, "ADDRESS_LIMIT");
        Assert.Equal(10, Listed(await ListAsync(shopper)).Count);

        await DeleteAsync(shopper, await IdOfAsync(shopper, "last"));
        await AddAsync(shopper, "room again");
    }

    [Fact]
    public async Task Another_customers_address_does_not_exist_for_her()
    {
        var neighbour = await SignedInAsync("01234567890");
        await AddAsync(neighbour, "hers");
        await AddAsync(neighbour, "hers too");
        var id = await IdOfAsync(neighbour, "hers too");
        var shopper = await SignedInAsync();
        await AddAsync(shopper, "mine");

        foreach (var address in new[] { id, 999_999 })
        {
            (await shopper.SendAsync(HttpMethod.Put, $"/me/addresses/{address}", Body("stolen")))
                .Refused(HttpStatusCode.NotFound, "ADDRESS_NOT_FOUND");
            (await shopper.SendAsync(HttpMethod.Delete, $"/me/addresses/{address}"))
                .Refused(HttpStatusCode.NotFound, "ADDRESS_NOT_FOUND");
            (await shopper.SendAsync(HttpMethod.Post, $"/me/addresses/{address}/default"))
                .Refused(HttpStatusCode.NotFound, "ADDRESS_NOT_FOUND");
        }

        Assert.Equal(["mine*"], Streets(await ListAsync(shopper)));
        Assert.Equal(["hers*", "hers too"], Streets(await ListAsync(neighbour)));
    }

    [Fact]
    public async Task A_new_or_changed_address_needs_a_governorate_the_shop_delivers_to()
    {
        var shopper = await SignedInAsync();
        await AddAsync(shopper, "one");
        var id = await IdOfAsync(shopper, "one");

        foreach (var governorate in new[] { Alexandria, 999_999 })
        {
            (await shopper.SendAsync(HttpMethod.Post, "/me/addresses", Body("two", governorate)))
                .Refused(HttpStatusCode.Conflict, "GOVERNORATE_NOT_SERVED");
            (await shopper.SendAsync(HttpMethod.Put, $"/me/addresses/{id}", Body("uno", governorate)))
                .Refused(HttpStatusCode.Conflict, "GOVERNORATE_NOT_SERVED");
        }

        Assert.Equal(["one*"], Streets(await ListAsync(shopper)));
    }

    [Fact]
    public async Task An_address_stays_when_its_governorate_is_switched_off()
    {
        var shopper = await SignedInAsync();
        await AddAsync(shopper, "cairo");
        await AddAsync(shopper, "giza", Giza);

        await _owner.DeliverToAsync(1);

        // She is offered only what is served, but keeps what she saved.
        Assert.Equal([Giza], (await _api.ReadPublicAsync("/governorates")).EnumerateArray().Select(row => row.GetProperty("id").GetInt32()));
        var listed = await ListAsync(shopper);
        Assert.Equal(["cairo*", "giza"], Streets(listed));
        Assert.Equal([false, true], Listed(listed).Select(address => address.GetProperty("deliverable").GetBoolean()));
        Assert.Equal("Cairo", Text(Listed(listed)[0], "governorate"));

        var id = await IdOfAsync(shopper, "cairo");
        (await shopper.SendAsync(HttpMethod.Put, $"/me/addresses/{id}", Body("same place")))
            .Refused(HttpStatusCode.Conflict, "GOVERNORATE_NOT_SERVED");
        var moved = (await shopper.SendAsync(HttpMethod.Put, $"/me/addresses/{id}", Body("moved", Giza))).Ok();
        Assert.All(Listed(moved), address => Assert.True(address.GetProperty("deliverable").GetBoolean()));
    }

    [Fact]
    public async Task There_is_one_default_whatever_happens_at_once()
    {
        var shopper = await SignedInAsync();

        var first = await Task.WhenAll(Enumerable.Range(0, 4).Select(index => PostAsync(shopper, $"street {index}")));
        Assert.All(first, answer => answer.Ok());
        await AssertOneDefaultAsync(shopper);

        var ids = Listed(await ListAsync(shopper)).Select(address => address.GetProperty("id").GetInt32()).ToList();
        var chosen = await Task.WhenAll(ids.Concat(ids).Select(id => MakeDefaultAsync(shopper, id)));
        Assert.All(chosen, answer => answer.Ok());
        await AssertOneDefaultAsync(shopper);

        await Task.WhenAll(DeleteAsync(shopper, ids[0]), MakeDefaultAsync(shopper, ids[1]), DeleteAsync(shopper, ids[2]));
        await AssertOneDefaultAsync(shopper);
    }

    [Fact]
    public async Task Her_addresses_are_closed_to_everybody_else()
    {
        await SignedInAsync();
        Shopper[] others =
        [
            new(_api), new(_api) { SessionCookies = { ["dk_access"] = _owner.AccessToken!, ["dk_session"] = "1" } },
        ];
        (HttpMethod, string, object?)[] calls =
        [
            (HttpMethod.Get, "/me/addresses", null),
            (HttpMethod.Post, "/me/addresses", Body("one")),
            (HttpMethod.Put, "/me/addresses/1", Body("one")),
            (HttpMethod.Delete, "/me/addresses/1", null),
            (HttpMethod.Post, "/me/addresses/1/default", null),
        ];

        foreach (var shopper in others)
        {
            foreach (var (method, path, body) in calls)
            {
                var answer = await shopper.SendAsync(method, path, body);
                answer.Refused(HttpStatusCode.Unauthorized, "SESSION_ENDED");
                Assert.Equal("no-store", answer.CacheControl);
            }
        }
    }

    private static Task<Answer> ListAsync(Shopper shopper) => shopper.SendAsync(HttpMethod.Get, "/me/addresses?lang=en");

    private static Task<Answer> MakeDefaultAsync(Shopper shopper, int id) =>
        shopper.SendAsync(HttpMethod.Post, $"/me/addresses/{id}/default?lang=en");

    private static Task<Answer> DeleteAsync(Shopper shopper, int id) =>
        shopper.SendAsync(HttpMethod.Delete, $"/me/addresses/{id}?lang=en");

    private static List<JsonElement> Listed(Answer answer) => [.. answer.Ok().Json.EnumerateArray()];

    private static string? Text(JsonElement address, string field) =>
        address.TryGetProperty(field, out var value) ? value.GetString() : null;

    /// <summary>The streets in the order of the answer; the default has a star.</summary>
    private static string[] Streets(Answer answer) =>
        [.. Listed(answer).Select(address => Text(address, "street") + (address.GetProperty("isDefault").GetBoolean() ? "*" : ""))];

    private static async Task<int> IdOfAsync(Shopper shopper, string street) => Listed(await ListAsync(shopper))
        .Single(address => Text(address, "street") == street).GetProperty("id").GetInt32();

    private object Body(string street, int? governorateId = null, string? label = null, string? extraPhone = null) => new
    {
        label, governorateId = governorateId ?? Cairo, city = "Nasr City", street, building = "12", extraPhone,
    };

    private Task<Answer> PostAsync(Shopper shopper, string street, int? governorateId = null) =>
        shopper.SendAsync(HttpMethod.Post, "/me/addresses?lang=en", Body(street, governorateId));

    private async Task<Answer> AddAsync(
        Shopper shopper, string street, int? governorateId = null, string? label = null, string? extraPhone = null) =>
        (await shopper.SendAsync(HttpMethod.Post, "/me/addresses?lang=en", Body(street, governorateId, label, extraPhone))).Ok();

    private async Task AssertOneDefaultAsync(Shopper shopper)
    {
        Assert.Single(Streets(await ListAsync(shopper)), street => street.EndsWith('*'));
        Assert.Equal(1, await _api.WithDbAsync(db => db.CustomerAddresses.CountAsync(address => address.IsDefault, Token)));
    }

    private async Task<Shopper> SignedInAsync(string phone = CustomerSignIn.Mobile)
    {
        var shopper = new Shopper(_api);
        await shopper.SignInAsync(_api, _messages, phone);
        return shopper;
    }
}
