using DarKhadija.Api.Commands;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Search;
using DarKhadija.Infrastructure.Persistence.Seeding;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Search;

/// <summary>T006: a product's words follow every change to it and to the names it uses (008 FR-002).</summary>
public sealed class ProductSearchTermsTests(Backing backing) : IAsyncLifetime
{
    private readonly StorefrontSpy _storefront = new();
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing, services: _storefront.Use);
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task A_new_product_has_its_words_and_an_edit_replaces_only_what_changed()
    {
        var product = await _catalog.CreateAsync(_catalog.Body() with { SearchKeywordsEn = "soiree" });

        var words = await WordsAsync(Id(product));
        Assert.Equal(SearchTermSource.Name, words["سهره"]);
        Assert.Equal(SearchTermSource.Keyword, words["soiree"]);
        Assert.Equal(SearchTermSource.Attribute, words["dresses"]);
        Assert.Equal(SearchTermSource.Description, words["ناعم"]);
        Assert.Equal(("فستان سهره", "evening dress"), await NamesAsync(Id(product)));

        (await _owner.PutAsync($"/products/{Id(product)}", _catalog.Body("Soft gown") with { RowVersion = Version(product) })).Ok();

        words = await WordsAsync(Id(product));
        Assert.DoesNotContain("evening", words.Keys);
        Assert.DoesNotContain("soiree", words.Keys);
        Assert.Equal(SearchTermSource.Name, words["gown"]);
        Assert.Equal(SearchTermSource.Name, words["soft"]); // It was only in the description.
        Assert.Equal(("فستان سهره", "soft gown"), await NamesAsync(Id(product)));
    }

    [Fact]
    public async Task A_copy_and_a_move_have_their_own_words()
    {
        var other = Id((await _owner.PostAsync("/categories", new CategoryBody("عبايات", "Abayas"))).Ok().Json);
        var third = Id((await _owner.PostAsync("/categories", new CategoryBody("قفاطين", "Kaftans"))).Ok().Json);
        var product = await _catalog.CreateAsync();

        var copy = (await _owner.PostAsync($"/products/{Id(product)}/duplicate")).Ok().Json;
        Assert.Equal(await WordsAsync(Id(product)), await WordsAsync(Id(copy)));

        (await _owner.PutAsync($"/products/{Id(product)}", _catalog.Body() with { CategoryId = other, RowVersion = Version(product) })).Ok();
        Assert.Contains("abayas", (await WordsAsync(Id(product))).Keys);
        Assert.DoesNotContain("dresses", (await WordsAsync(Id(product))).Keys);

        (await _owner.PostAsync("/products/bulk", new { ids = new[] { Id(product), Id(copy) }, action = "Move", categoryId = third })).Ok();
        foreach (var id in new[] { Id(product), Id(copy) })
        {
            var words = await WordsAsync(id);
            Assert.Equal(SearchTermSource.Attribute, words["kaftans"]);
            Assert.DoesNotContain("abayas", words.Keys);
            Assert.DoesNotContain("dresses", words.Keys);
        }
    }

    [Fact]
    public async Task Colours_follow_the_variants_and_every_rename_reaches_the_products()
    {
        var tag = Id((await _owner.PostAsync("/lookups/tags", new LookupBody("مجموعة رمضان", "Ramadan edit"))).Ok().Json);
        var material = await _catalog.LookupAsync("materials");
        var color = await _catalog.LookupAsync("colors");
        var product = await _catalog.CreateAsync(_catalog.Body() with { TagIds = [tag], MaterialId = material });
        var saved = (await _owner.PutAsync($"/products/{Id(product)}/variants",
            new VariantsBody(Version(product), [color], [], [new(color, null, 2)]))).Ok().Json;

        (await _owner.PutAsync($"/lookups/tags/{tag}", new LookupBody("عيد", "Eid edit"))).Ok();
        (await _owner.PutAsync($"/lookups/materials/{material}", new LookupBody("حرير طبيعي", "Mulberry silk"))).Ok();
        (await _owner.PutAsync($"/lookups/colors/{color}", new LookupBody("فحمي", "Charcoal", Hex: "#36454F"))).Ok();
        (await _owner.PutAsync($"/categories/{_catalog.CategoryId}", new CategoryBody("قفاطين", "Kaftans"))).Ok();

        var words = await WordsAsync(Id(product));
        Assert.Equal(SearchTermSource.Keyword, words["eid"]);
        Assert.All(["mulberry", "charcoal", "kaftans", "فحمي"], word => Assert.Equal(SearchTermSource.Attribute, words[word]));
        Assert.All(["ramadan", "dresses"], word => Assert.DoesNotContain(word, words.Keys));

        var current = (await _owner.GetAsync($"/products/{Id(saved)}")).Ok().Json;
        (await _owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(Version(current), [], [], [new(null, null, 1)]))).Ok();
        Assert.DoesNotContain("charcoal", (await WordsAsync(Id(product))).Keys);
    }

    [Fact]
    public async Task Deleting_a_product_removes_its_words_and_leaves_no_trace_of_words_in_the_audit_log()
    {
        var product = await _catalog.CreateAsync();
        var other = await _catalog.CreateAsync();

        (await _owner.DeleteAsync($"/products/{Id(product)}")).Ok();

        Assert.Empty(await WordsAsync(Id(product)));
        Assert.NotEmpty(await WordsAsync(Id(other)));
        Assert.All(await _api.AuditAsync(), entry =>
        {
            Assert.NotEqual(nameof(ProductSearchTerm), entry.EntityType);
            Assert.DoesNotContain("searchName", entry.ChangesJson ?? "", StringComparison.Ordinal);
        });
    }

    [Fact]
    public async Task The_server_command_fills_products_without_words()
    {
        var first = await _catalog.CreateAsync();
        var second = await _catalog.CreateAsync(_catalog.Body("Linen kaftan"));
        var expected = (await WordsAsync(Id(first)), await WordsAsync(Id(second)));
        await ForgetWordsAsync();
        _storefront.Clear();

        await using var output = new StringWriter();
        var exitCode = await AdminCommands.RunAsync(
            _api.Services, ["rebuild-search"], new AdminConsole(_ => null, _ => null, output), TestContext.Current.CancellationToken);

        Assert.Equal(0, exitCode);
        Assert.Contains("2 products", output.ToString(), StringComparison.Ordinal);
        Assert.Equal(expected.Item1, await WordsAsync(Id(first)));
        Assert.Equal(expected.Item2, await WordsAsync(Id(second)));
        Assert.Equal(("فستان سهره", "linen kaftan"), await NamesAsync(Id(second)));
        Assert.Contains(CacheTags.Catalog, _storefront.Tags);
    }

    [Fact]
    public async Task The_development_seeder_works_only_when_words_are_missing()
    {
        var product = await _catalog.CreateAsync();
        await ForgetWordsAsync();

        await SeedAsync();
        Assert.Contains("evening", (await WordsAsync(Id(product))).Keys);

        _storefront.Clear();
        await SeedAsync();
        Assert.Empty(_storefront.Tags); // Nothing was missing, so nothing was rebuilt.
    }

    /// <summary>As the products are right after the migration.</summary>
    private Task<int> ForgetWordsAsync() => _api.WithDbAsync(async db =>
    {
        await db.Products.ExecuteUpdateAsync(set => set
            .SetProperty(product => product.SearchNameAr, "").SetProperty(product => product.SearchNameEn, ""));
        return await db.ProductSearchTerms.ExecuteDeleteAsync();
    });

    private async Task SeedAsync()
    {
        await using var scope = _api.Services.CreateAsyncScope();
        await ActivatorUtilities.CreateInstance<SearchTermsSeeder>(scope.ServiceProvider).SeedAsync(TestContext.Current.CancellationToken);
    }

    private Task<Dictionary<string, SearchTermSource>> WordsAsync(int productId) => _api.WithDbAsync(db =>
        db.ProductSearchTerms.AsNoTracking().Where(term => term.ProductId == productId)
            .ToDictionaryAsync(term => term.Term, term => term.Source));

    private Task<(string Ar, string En)> NamesAsync(int productId) => _api.WithDbAsync(async db =>
    {
        var product = await db.Products.AsNoTracking().SingleAsync(product => product.Id == productId);
        return (product.SearchNameAr, product.SearchNameEn);
    });
}
