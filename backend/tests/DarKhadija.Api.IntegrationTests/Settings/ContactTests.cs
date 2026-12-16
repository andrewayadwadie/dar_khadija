using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Auditing;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Api.IntegrationTests.Settings;

public sealed class ContactTests(Backing backing) : IAsyncLifetime
{
    private static readonly ContactBody Contact = new(
        "hello@darkhadija.com", "٥ شارع النيل، القاهرة", "5 Nile Street, Cairo", "https://maps.example.com/dar",
        "يوميًا من ١٠ ص إلى ١٠ م", "Daily, 10 am to 10 pm");

    private static readonly PhoneBody Phone = new("المبيعات", "Sales", "010 1234 5678", IsWhatsApp: true, IsPrimaryWhatsApp: false);

    private static readonly LinkBody Link = new("Instagram", "https://www.instagram.com/darkhadija", IsActive: true);

    private AdminApi _api = null!;
    private Browser _owner = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task New_store_has_empty_settings()
    {
        var settings = (await _owner.GetAsync("/settings")).Ok().Json;
        Assert.Equal(1, settings.GetProperty("contact").GetProperty("version").GetInt32());
        Assert.Equal(JsonValueKind.Null, settings.GetProperty("contact").GetProperty("brandEmail").ValueKind);
        Assert.Empty(settings.GetProperty("phones").EnumerateArray());

        var shown = await _api.ReadPublicAsync("/settings/public");
        Assert.Equal("دار خديجة", shown.GetProperty("brandName").GetString());
        Assert.Equal(JsonValueKind.Null, shown.GetProperty("whatsApp").ValueKind);
        Assert.Equal(JsonValueKind.Null, shown.GetProperty("address").ValueKind);
        Assert.Empty(shown.GetProperty("socialLinks").EnumerateArray());
    }

    [Fact]
    public async Task Contact_details_are_public_at_once_in_the_language_asked_for()
    {
        await _api.ReadPublicAsync("/settings/public"); // Now both languages are in the cache.
        await _api.ReadPublicAsync("/settings/public", "en");

        var saved = (await _owner.PutAsync("/settings/contact", Contact)).Ok();

        Assert.Equal(2, saved.Json.GetProperty("contact").GetProperty("version").GetInt32());
        Assert.Equal(Contact.AddressAr, await AddressAsync("/settings/public"));
        Assert.Equal(Contact.AddressEn, await AddressAsync("/settings/public", "en-GB,en;q=0.9,ar;q=0.8"));
        Assert.Equal(Contact.AddressAr, await AddressAsync("/settings/public", "fr,ar;q=0.5,en;q=0.1"));
        Assert.Equal(Contact.AddressAr, await AddressAsync("/settings/public", "fr"));
        Assert.Equal(Contact.AddressEn, await AddressAsync("/settings/public?lang=en", "ar"));
        var shown = await _api.ReadPublicAsync("/settings/public", "en");
        Assert.Equal("Dar Khadija", shown.GetProperty("brandName").GetString());
        Assert.Equal(Contact.WorkingHoursEn, shown.GetProperty("workingHours").GetString());
        Assert.Equal(Contact.MapUrl, shown.GetProperty("mapUrl").GetString());
    }

    [Fact]
    public async Task Brand_email_is_never_public()
    {
        (await _owner.PutAsync("/settings/contact", Contact)).Ok();

        Assert.DoesNotContain("hello@darkhadija.com", (await _api.ReadPublicAsync("/settings/public")).GetRawText(), StringComparison.Ordinal);
        Assert.DoesNotContain("mail", (await _api.ReadPublicAsync("/settings/public")).GetRawText(), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Empty_fields_clear_what_was_there()
    {
        (await _owner.PutAsync("/settings/contact", Contact)).Ok();

        (await _owner.PutAsync("/settings/contact", new ContactBody(BrandEmail: " ", AddressAr: "", Version: 2))).Ok();

        var contact = (await _owner.GetAsync("/settings")).Json.GetProperty("contact");
        Assert.All(["brandEmail", "addressAr", "addressEn", "mapUrl", "workingHoursAr", "workingHoursEn"],
            field => Assert.Equal(JsonValueKind.Null, contact.GetProperty(field).ValueKind));
        Assert.Null(await AddressAsync("/settings/public"));
    }

    public static TheoryData<ContactBody, string> WrongContact() => new()
    {
        { Contact with { BrandEmail = "hello" }, "brandEmail" },
        { Contact with { BrandEmail = new string('a', 250) + "@example.com" }, "brandEmail" },
        { Contact with { MapUrl = "http://maps.example.com" }, "mapUrl" },
        { Contact with { MapUrl = "javascript:alert(1)" }, "mapUrl" },
        { Contact with { MapUrl = "https://example.com/" + new string('a', 2048) }, "mapUrl" },
        { Contact with { AddressEn = null }, "addressEn" },
        { Contact with { AddressAr = " " }, "addressAr" },
        { Contact with { AddressAr = new string('ع', 301) }, "addressAr" },
        { Contact with { AddressEn = new string('a', 301) }, "addressEn" },
        { Contact with { WorkingHoursAr = new string('ع', 201) }, "workingHoursAr" },
        { Contact with { WorkingHoursEn = new string('a', 201) }, "workingHoursEn" },
    };

    [Theory]
    [MemberData(nameof(WrongContact))]
    public async Task Wrong_contact_detail_saves_nothing_and_names_the_field(ContactBody body, string field)
    {
        AssertField(await _owner.PutAsync("/settings/contact", body), field);

        var contact = (await _owner.GetAsync("/settings")).Json.GetProperty("contact");
        Assert.Equal(1, contact.GetProperty("version").GetInt32());
        Assert.Equal(JsonValueKind.Null, contact.GetProperty("brandEmail").ValueKind);
    }

    [Fact]
    public async Task Old_version_is_refused_but_another_tab_causes_no_conflict()
    {
        // Another tab was saved meanwhile. Its screens come later, so the database stands in for it.
        await _api.WithDbAsync(db => db.Database.ExecuteSqlAsync(
            $"UPDATE SiteSettings SET ShippingVersion = 7, SeoVersion = 4", TestContext.Current.CancellationToken));
        (await _owner.PutAsync("/settings/contact", Contact)).Ok();

        (await _owner.PutAsync("/settings/contact", Contact with { BrandEmail = "late@example.com" }))
            .Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");

        var contact = (await _owner.GetAsync("/settings")).Json.GetProperty("contact");
        Assert.Equal("hello@darkhadija.com", contact.GetProperty("brandEmail").GetString());
        Assert.Equal(2, contact.GetProperty("version").GetInt32());
    }

    [Fact]
    public async Task Two_saves_at_the_same_moment_keep_one_and_refuse_the_other()
    {
        var answers = await Task.WhenAll(Enumerable.Range(0, 4)
            .Select(number => _owner.PutAsync("/settings/contact", Contact with { BrandEmail = $"a{number}@example.com" })));

        Assert.Single(answers, answer => answer.Status == HttpStatusCode.OK);
        Assert.Equal(3, answers.Count(answer => answer.Code == "CONCURRENCY_CONFLICT"));
    }

    [Fact]
    public async Task Audit_entry_shows_only_what_changed()
    {
        (await _owner.PutAsync("/settings/contact", Contact)).Ok();
        (await _owner.PutAsync("/settings/contact", Contact with { AddressEn = "6 Nile Street", Version = 2 })).Ok();

        var entries = (await _api.AuditAsync(AuditActions.Updated)).FindAll(entry => entry.EntityType == "SiteSettings");
        Assert.Equal(2, entries.Count);
        Assert.Contains("addressAr", entries[0].ChangesJson, StringComparison.Ordinal);
        Assert.Equal(
            """{"addressEn":{"old":"5 Nile Street, Cairo","new":"6 Nile Street"}}""", entries[1].ChangesJson);
    }

    [Fact]
    public async Task Answer_holds_the_whole_tab_and_who_saved_it()
    {
        Assert.Equal(JsonValueKind.Null, (await _owner.GetAsync("/settings")).Json.GetProperty("contact").GetProperty("savedAt").ValueKind);

        var saved = (await _owner.PutAsync("/settings/contact", Contact with { Phones = [Phone], SocialLinks = [Link] })).Ok().Json;

        var owner = (await _owner.GetAsync("/auth/me")).Text("fullName");
        Assert.Equal(owner, saved.GetProperty("contact").GetProperty("savedBy").GetString());
        Assert.Equal(_api.Clock.UtcNow, saved.GetProperty("contact").GetProperty("savedAt").GetDateTime(), TimeSpan.FromSeconds(1));
        Assert.Equal("+201012345678", saved.GetProperty("phones")[0].GetProperty("number").GetString());
        Assert.Equal((await _owner.GetAsync("/settings")).Json.GetRawText(), saved.GetRawText());
    }

    [Fact]
    public async Task New_primary_number_is_public_at_once()
    {
        var (first, second) = (Phone with { IsPrimaryWhatsApp = true }, Phone with { Number = "٠١١٢٢٢٢٣٣٣٣", LabelEn = "Service" });
        var ids = await SavePhonesAsync(first, second);
        Assert.Equal("+201012345678", await WhatsAppAsync());

        // Both directions, because the database allows only one mark at any moment.
        (first, second) = (Phone with { Id = ids[0] }, second with { Id = ids[1] });
        Assert.Equal(ids, await SavePhonesAsync(first, second with { IsPrimaryWhatsApp = true }));
        Assert.Equal("+201122223333", await WhatsAppAsync());
        await SavePhonesAsync(first with { IsPrimaryWhatsApp = true }, second);
        Assert.Equal("+201012345678", await WhatsAppAsync());
        await SavePhonesAsync(first, second, Phone with { Number = "+966501234567", IsPrimaryWhatsApp = true });
        Assert.Equal("+966501234567", await WhatsAppAsync());

        var phones = (await _owner.GetAsync("/phones")).Json.EnumerateArray().ToList();
        Assert.Equal([1, 2, 3], phones.Select(phone => phone.GetProperty("displayOrder").GetInt32()));
        Assert.Single(phones, phone => phone.GetProperty("isPrimaryWhatsApp").GetBoolean());
    }

    [Fact]
    public async Task Deleting_or_unmarking_the_primary_number_leaves_none()
    {
        var ids = await SavePhonesAsync(Phone with { IsPrimaryWhatsApp = true }, Phone);
        await SavePhonesAsync(Phone with { Id = ids[0], IsWhatsApp = false }, Phone with { Id = ids[1] });
        Assert.Null(await WhatsAppAsync());

        await SavePhonesAsync(Phone with { Id = ids[0], IsPrimaryWhatsApp = true }, Phone with { Id = ids[1] });
        Assert.Equal([ids[1]], await SavePhonesAsync(Phone with { Id = ids[1] }));

        Assert.Null(await WhatsAppAsync());
        Assert.Single((await _api.ReadPublicAsync("/settings/public")).GetProperty("phones").EnumerateArray());
    }

    [Fact]
    public async Task Unchanged_primary_number_leaves_no_audit_entry()
    {
        var ids = await SavePhonesAsync(Phone with { IsPrimaryWhatsApp = true });

        await SavePhonesAsync(Phone with { Id = ids[0], IsPrimaryWhatsApp = true });

        Assert.DoesNotContain(await _api.AuditAsync(AuditActions.Updated), entry => entry.EntityType == "StorePhone");
    }

    /// <summary>Each is the second of its list, so the name must say which one is wrong.</summary>
    public static TheoryData<ContactBody, string> WrongLists() => new()
    {
        { Contact with { Phones = [Phone, Phone with { Number = "123" }] }, "phones[1].number" },
        { Contact with { Phones = [Phone, Phone with { LabelAr = "" }] }, "phones[1].labelAr" },
        { Contact with { Phones = [Phone, Phone with { LabelEn = " " }] }, "phones[1].labelEn" },
        { Contact with { Phones = [Phone, Phone with { LabelAr = new string('ع', 51) }] }, "phones[1].labelAr" },
        { Contact with { Phones = [Phone, Phone with { LabelEn = new string('a', 51) }] }, "phones[1].labelEn" },
        { Contact with { Phones = [Phone, Phone with { IsWhatsApp = false, IsPrimaryWhatsApp = true }] }, "phones[1].isPrimaryWhatsApp" },
        { Contact with { Phones = [Phone with { IsPrimaryWhatsApp = true }, Phone with { IsPrimaryWhatsApp = true }] }, "phones" },
        { Contact with { Phones = [Phone with { Id = 1 }, Phone with { Id = 1 }] }, "phones" },
        { Contact with { Phones = [Phone, null] }, "phones[1]" },
        { Contact with { SocialLinks = [Link, Link with { Url = "http://instagram.com" }] }, "socialLinks[1].url" },
        { Contact with { SocialLinks = [Link, Link with { Url = "javascript:alert(1)" }] }, "socialLinks[1].url" },
        { Contact with { SocialLinks = [Link, Link with { Url = "https://instagram.com@example.com" }] }, "socialLinks[1].url" },
        { Contact with { SocialLinks = [Link, Link with { Url = "https://example.com/" + new string('a', 2048) }] }, "socialLinks[1].url" },
        { Contact with { SocialLinks = [Link, Link with { Platform = "99" }] }, "socialLinks[1].platform" },
        { Contact with { SocialLinks = [Link with { Id = 1 }, Link with { Id = 1 }] }, "socialLinks" },
    };

    /// <summary>Taken as empty, a list that was left out would delete everything in it.</summary>
    [Fact]
    public async Task A_missing_list_is_refused_and_not_taken_as_empty()
    {
        foreach (var body in new[] { Contact with { Phones = null }, Contact with { SocialLinks = null } })
        {
            (await _owner.PutAsync("/settings/contact", body)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        }

        await AssertNothingSavedAsync();
    }

    [Theory]
    [MemberData(nameof(WrongLists))]
    public async Task One_wrong_row_saves_nothing_of_the_tab_and_names_the_field(ContactBody body, string field)
    {
        AssertField(await _owner.PutAsync("/settings/contact", body), field);

        await AssertNothingSavedAsync();
    }

    [Fact]
    public async Task Refusal_after_the_first_changes_undoes_them()
    {
        (await _owner.PutAsync("/settings/contact", Contact with { Phones = [Phone with { Id = 999 }] }))
            .Refused(HttpStatusCode.NotFound, "PHONE_NOT_FOUND");
        (await _owner.PutAsync("/settings/contact", Contact with { Phones = [Phone], SocialLinks = [Link with { Id = 999 }] }))
            .Refused(HttpStatusCode.NotFound, "SOCIAL_LINK_NOT_FOUND");
        (await _owner.PutAsync("/settings/contact", Contact with { Phones = [.. Enumerable.Repeat(Phone, 11)] }))
            .Refused(HttpStatusCode.Conflict, "PHONE_LIMIT_REACHED");
        (await _owner.PutAsync("/settings/contact", Contact with { Phones = [Phone], SocialLinks = [.. Enumerable.Repeat(Link, 21)] }))
            .Refused(HttpStatusCode.Conflict, "SOCIAL_LINK_LIMIT_REACHED");

        await AssertNothingSavedAsync();
    }

    [Fact]
    public async Task Full_lists_can_swap_an_item_in_one_save()
    {
        var ids = await SavePhonesAsync([.. Enumerable.Repeat(Phone, 10)]);

        var saved = await SavePhonesAsync([.. ids.Skip(1).Select(id => Phone with { Id = id }), Phone]);

        Assert.Equal(ids.Skip(1), saved.SkipLast(1));
        Assert.DoesNotContain(ids[0], saved);
    }

    [Fact]
    public async Task Old_version_changes_no_phone_and_no_link()
    {
        var ids = await SavePhonesAsync(Phone);

        (await _owner.PutAsync("/settings/contact", Contact with { Version = 1, SocialLinks = [Link] }))
            .Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");

        var settings = (await _owner.GetAsync("/settings")).Json;
        Assert.Equal(ids, settings.GetProperty("phones").EnumerateArray().Select(phone => phone.GetProperty("id").GetInt32()));
        Assert.Empty(settings.GetProperty("socialLinks").EnumerateArray());
    }

    [Fact]
    public async Task Inactive_link_is_kept_for_admins_and_hidden_from_shoppers()
    {
        var tikTok = new LinkBody("TikTok", "https://www.tiktok.com/@darkhadija", true);
        var ids = await SaveLinksAsync(Link, tikTok);
        Assert.Equal(["Instagram", "TikTok"], await PlatformsAsync());

        await SaveLinksAsync(Link with { Id = ids[0], IsActive = false }, tikTok with { Id = ids[1] });
        Assert.Equal(["TikTok"], await PlatformsAsync());
        Assert.Equal(2, (await _owner.GetAsync("/social-links")).Json.GetArrayLength());

        await SaveLinksAsync(tikTok with { Id = ids[1] });
        Assert.Equal(1, (await _owner.GetAsync("/social-links")).Json.GetArrayLength());
    }

    [Fact]
    public async Task New_order_is_public_at_once_and_keeps_the_ids()
    {
        var tikTok = Link with { Platform = "TikTok" };
        var ids = await SaveLinksAsync(Link, tikTok);
        Assert.Equal(["Instagram", "TikTok"], await PlatformsAsync());

        var reordered = await SaveLinksAsync(tikTok with { Id = ids[1] }, Link with { Id = ids[0] });

        Assert.Equal([ids[1], ids[0]], reordered);
        Assert.Equal(["TikTok", "Instagram"], await PlatformsAsync());
    }

    private static void AssertField(Answer answer, string field)
    {
        answer.Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.Equal([field], answer.Json.GetProperty("errors").EnumerateObject().Select(error => error.Name));
    }

    private Task<List<int>> SavePhonesAsync(params PhoneBody[] phones) =>
        SaveAsync(new ContactBody { Phones = phones }, "phones");

    private Task<List<int>> SaveLinksAsync(params LinkBody[] links) =>
        SaveAsync(new ContactBody { SocialLinks = links }, "socialLinks");

    /// <summary>Saves over whatever is there and returns the ids of the list, in order.</summary>
    private async Task<List<int>> SaveAsync(ContactBody body, string list)
    {
        var version = (await _owner.GetAsync("/settings")).Json.GetProperty("contact").GetProperty("version").GetInt32();
        var saved = (await _owner.PutAsync("/settings/contact", body with { Version = version })).Ok().Json;
        return [.. saved.GetProperty(list).EnumerateArray().Select(item => item.GetProperty("id").GetInt32())];
    }

    private async Task AssertNothingSavedAsync()
    {
        var settings = (await _owner.GetAsync("/settings")).Json;
        Assert.Equal(1, settings.GetProperty("contact").GetProperty("version").GetInt32());
        Assert.Equal(JsonValueKind.Null, settings.GetProperty("contact").GetProperty("brandEmail").ValueKind);
        Assert.Empty(settings.GetProperty("phones").EnumerateArray());
        Assert.Empty(settings.GetProperty("socialLinks").EnumerateArray());
    }

    private async Task<string?> WhatsAppAsync() =>
        (await _api.ReadPublicAsync("/settings/public")).GetProperty("whatsApp").GetString();

    private async Task<string?> AddressAsync(string path, string? acceptLanguage = null) =>
        (await _api.ReadPublicAsync(path, acceptLanguage)).GetProperty("address").GetString();

    private async Task<IEnumerable<string?>> PlatformsAsync() =>
        (await _api.ReadPublicAsync("/settings/public")).GetProperty("socialLinks").EnumerateArray()
            .Select(link => link.GetProperty("platform").GetString());
}
