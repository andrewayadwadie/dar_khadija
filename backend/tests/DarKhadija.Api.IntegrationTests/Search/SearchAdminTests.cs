using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Api.IntegrationTests.Search;

/// <summary>T046: the search report, popular searches and synonyms (008 US4, FR-012, FR-013).</summary>
public sealed class SearchAdminTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private Browser _owner = null!;

    private static CancellationToken Token => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task The_report_counts_the_ways_to_write_a_text_together_and_lists_those_without_results()
    {
        await LoggedAsync(("فستان سهره", 4), ("فستان سهرة", 5), ("Abaya", 3), ("كرسي", 0), ("كرسى", 0), ("sofa", 0), ("فُستان سهرة", 5));

        var report = await ReportAsync("");

        Assert.Equal(7, report.GetProperty("total").GetInt32());
        Assert.Equal(
            [("فُستان سهرة", 3, 4.7m), ("كرسى", 2, 0m), ("Abaya", 1, 3m), ("sofa", 1, 0m)],
            report.GetProperty("top").EnumerateArray().Select(row =>
                (row.GetProperty("query").GetString(), row.GetProperty("count").GetInt32(), row.GetProperty("averageResults").GetDecimal())));
        Assert.Equal([("كرسى", 2), ("sofa", 1)], ZeroResults(report));
    }

    [Fact]
    public async Task Each_list_has_the_20_texts_searched_most()
    {
        var texts = Enumerable.Range(0, 25).Select(index => ($"text{(char)('a' + index)}", 0)).ToList();
        await LoggedAsync([.. texts, .. texts.TakeLast(1)]);

        var report = await ReportAsync("");

        Assert.Equal(26, report.GetProperty("total").GetInt32());
        Assert.Equal(20, report.GetProperty("top").GetArrayLength());
        Assert.Equal(20, report.GetProperty("zeroResults").GetArrayLength());
        Assert.Equal(("texty", 2), ZeroResults(report)[0]);
    }

    [Fact]
    public async Task The_days_of_the_report_are_days_in_Cairo()
    {
        var day = new DateOnly(2026, 12, 10);
        var start = CairoTime.StartOf(day);
        await LoggedAsync("before", start.AddSeconds(-1));
        await LoggedAsync("first", start);
        await LoggedAsync("last", start.AddDays(1).AddSeconds(-1));
        await LoggedAsync("after", start.AddDays(1));

        Assert.Equal(["first", "last"], await QueriesAsync("?from=2026-12-10&to=2026-12-10"));
        Assert.Equal(["after", "first", "last"], await QueriesAsync("?from=2026-12-10"));
        Assert.Equal(["before", "first", "last"], await QueriesAsync("?to=2026-12-10"));
        (await _owner.GetAsync("/insights/search?from=2026-12-11&to=2026-12-10")).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
    }

    [Fact]
    public async Task Synonyms_find_each_other_at_once_and_no_longer_when_they_are_gone()
    {
        var shop = await FilterShop.StartAsync(_api, _owner);
        var arabic = await shop.AddAsync("Plain", body => body with { NameAr = "عباية سوداء" });
        var english = await shop.AddAsync("Kaftan", body => body with { NameAr = "قطعة" });
        Assert.Equal([arabic], await shop.IdsAsync("q=عبايه"));
        Assert.Equal([english], await shop.IdsAsync("q=kaftan"));

        var group = (await _owner.PostAsync("/search-synonyms", GroupOf("العباية", "Kaftan"))).Ok().Json;

        Assert.Equal(["العباية", "Kaftan"], Words(group));
        foreach (var text in new[] { "عباية", "العبايه", "kaftan", "KAFTAN" })
        {
            Assert.Equal([arabic, english], await shop.IdsAsync($"q={text}"));
        }

        Assert.Equal([arabic], await shop.IdsAsync("q=kaftan سوداء"));
        Assert.Equal(JsonValueKind.Null, (await _api.ReadPublicAsync("/products?q=kaftan")).GetProperty("didYouMean").ValueKind);

        var id = CatalogSetup.Id(group);
        Assert.Equal(["عباية", "cloak"], Words((await _owner.PutAsync($"/search-synonyms/{id}", GroupOf("عباية", "cloak"))).Ok().Json));
        Assert.Equal([arabic], await shop.IdsAsync("q=cloak"));
        Assert.Equal([english], await shop.IdsAsync("q=kaftan"));

        (await _owner.DeleteAsync($"/search-synonyms/{id}")).Ok();
        Assert.Empty(await shop.IdsAsync("q=cloak"));
        Assert.Empty((await _owner.GetAsync("/search-synonyms")).Ok().Json.EnumerateArray());
        (await _owner.DeleteAsync($"/search-synonyms/{id}")).Refused(HttpStatusCode.NotFound, "SYNONYM_GROUP_NOT_FOUND");
    }

    [Fact]
    public async Task A_word_stands_in_one_group_only()
    {
        (await _owner.PostAsync("/search-synonyms", GroupOf("عباية", "abaya"))).Ok();
        var bags = CatalogSetup.Id((await _owner.PostAsync("/search-synonyms", GroupOf("شنطة", "bag"))).Ok().Json);

        foreach (var taken in new[]
        {
            await _owner.PostAsync("/search-synonyms", GroupOf("cloak", "العبايه")),
            await _owner.PutAsync($"/search-synonyms/{bags}", GroupOf("شنطة", "العبايه")),
        })
        {
            taken.Refused(HttpStatusCode.Conflict, "SYNONYM_WORD_TAKEN");
            Assert.Equal("العبايه", taken.Json.GetProperty("errors").GetProperty("words")[0].GetString());
        }

        (await _owner.PostAsync("/search-synonyms", GroupOf("one"))).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.Equal(
            [["شنطة", "bag"], ["عباية", "abaya"]],
            (await _owner.GetAsync("/search-synonyms")).Ok().Json.EnumerateArray().Select(Words));
    }

    [Fact]
    public async Task Popular_searches_reach_the_shop_at_once_in_their_order_and_language()
    {
        Assert.Empty(await PopularAsync("ar"));

        await SaveAsync(("فستان سهرة", "Evening dress"), ("عباية", "Abaya"));
        Assert.Equal(["فستان سهرة", "عباية"], await PopularAsync("ar"));
        Assert.Equal(["Evening dress", "Abaya"], await PopularAsync("en"));

        await SaveAsync(("عباية", "Abaya"), ("طرحة", "Scarf"), ("فستان سهرة", "Evening dress"));
        Assert.Equal(["عباية", "طرحة", "فستان سهرة"], await PopularAsync("ar"));
        Assert.Equal(
            ["Abaya", "Scarf", "Evening dress"],
            (await _owner.GetAsync("/popular-searches")).Ok().Json.EnumerateArray().Select(item => item.GetProperty("textEn").GetString()));

        await SaveAsync();
        Assert.Empty(await PopularAsync("ar"));
    }

    [Fact]
    public async Task A_popular_search_needs_both_languages_and_five_different_ones_are_the_most()
    {
        await SaveAsync(("عباية", "Abaya"));
        var six = Enumerable.Range(1, 6).Select(number => ($"فستان {number}", $"Dress {number}")).ToArray();
        foreach (var items in new (string, string)[][] { [("عباية", "")], [("ع", "Abaya")], [("عباية", "A1"), ("عبايه", "B2")], [("فستان", "Dress"), ("طرحة", "dress")], six })
        {
            (await PutAsync(items)).Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        }

        Assert.Equal(["عباية"], await PopularAsync("ar"));
        await SaveAsync(six[..5]);
    }

    [Fact]
    public async Task What_shoppers_typed_is_never_suggested()
    {
        await LoggedAsync([.. Enumerable.Repeat(("secretword", 0), 30)]);

        foreach (var query in new[] { "", "?q=secretword", "?q=secretwor" })
        {
            var suggested = await _api.ReadPublicAsync("/search/suggest" + query);
            Assert.DoesNotContain("secretword", suggested.GetRawText(), StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task Staff_read_and_do_not_write_and_changes_are_in_the_audit_log()
    {
        await _api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
        var staff = await _api.SignInAsync("staff@example.com");
        foreach (var path in new[] { "/insights/search", "/popular-searches", "/search-synonyms" })
        {
            (await staff.GetAsync(path)).Ok();
        }

        (await staff.PutAsync("/popular-searches", new { items = Array.Empty<object>() })).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
        (await staff.PostAsync("/search-synonyms", GroupOf("عباية", "abaya"))).Refused(HttpStatusCode.Forbidden, "FORBIDDEN");

        await SaveAsync(("عباية", "Abaya"));
        await SaveAsync(("طرحة", "Scarf"), ("عباية", "Abaya"));
        var group = CatalogSetup.Id((await _owner.PostAsync("/search-synonyms", GroupOf("عباية", "abaya"))).Ok().Json);
        (await _owner.PutAsync($"/search-synonyms/{group}", GroupOf("عباية", "cloak"))).Ok();

        var changes = (await _api.AuditAsync()).Where(entry => entry.Category == AuditCategory.Change)
            .Where(entry => entry.EntityType is nameof(PopularSearch) or nameof(SearchSynonym)).ToList();
        Assert.Equal(
            [
                ("Created", "PopularSearch"), ("Updated", "PopularSearch"), ("Created", "PopularSearch"),
                ("Created", "SearchSynonym"), ("Created", "SearchSynonym"), ("Deleted", "SearchSynonym"), ("Created", "SearchSynonym"),
            ],
            changes.Select(entry => (entry.Action, entry.EntityType)));
        Assert.Contains("cloak", changes[^1].ChangesJson, StringComparison.Ordinal);
    }

    /// <summary>Straight into the table, a second apart.</summary>
    private Task<int> LoggedAsync(params (string Text, int Results)[] searches) => _api.SaveAsync(async db =>
    {
        foreach (var (text, results) in searches)
        {
            db.SearchLogs.Add(SearchLog.Create(text, results, Language.Ar, _api.Clock.UtcNow)!);
            await db.SaveChangesAsync(Token); // One by one, so that they keep their order.
        }

        return searches.Length;
    });

    private Task<int> LoggedAsync(string text, DateTime at) => _api.SaveAsync(async db =>
    {
        db.SearchLogs.Add(SearchLog.Create(text, 1, Language.En, at)!);
        return await db.SaveChangesAsync(Token);
    });

    private async Task<JsonElement> ReportAsync(string query) => (await _owner.GetAsync("/insights/search" + query)).Ok().Json;

    private async Task<IEnumerable<string?>> QueriesAsync(string query) =>
        (await ReportAsync(query)).GetProperty("top").EnumerateArray().Select(row => row.GetProperty("query").GetString());

    private static List<(string?, int)> ZeroResults(JsonElement report) => [.. report.GetProperty("zeroResults").EnumerateArray()
        .Select(row => (row.GetProperty("query").GetString(), row.GetProperty("count").GetInt32()))];

    private static IEnumerable<string?> Words(JsonElement group) =>
        group.GetProperty("words").EnumerateArray().Select(word => word.GetString());

    private Task<Answer> PutAsync(params (string Ar, string En)[] items) =>
        _owner.PutAsync("/popular-searches", new { items = items.Select(item => new { textAr = item.Ar, textEn = item.En }) });

    private async Task SaveAsync(params (string Ar, string En)[] items) => (await PutAsync(items)).Ok();

    private async Task<IEnumerable<string?>> PopularAsync(string lang) =>
        (await _api.ReadPublicAsync($"/search/suggest?lang={lang}")).GetProperty("popular").EnumerateArray().Select(text => text.GetString());

    private static object GroupOf(params string[] words) => new { words };
}
