using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Application.Catalog;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Catalog;

/// <summary>T027: what shoppers may see, for 005-008 (FR-001a).</summary>
public sealed class ShopperVisibilityTests(Backing backing) : IAsyncLifetime
{
    private AdminApi _api = null!;
    private Browser _owner = null!;
    private CatalogSetup _catalog = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
        _catalog = await CatalogSetup.StartAsync(_owner);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Fact]
    public async Task Only_active_products_in_active_categories_are_shown()
    {
        var child = Id((await _owner.PostAsync("/categories", new CategoryBody("سهرة", "Evening", ParentId: _catalog.CategoryId))).Ok().Json);
        var shown = Id(await _catalog.PublishedAsync(_catalog.Body("Shown")));
        var inChild = Id(await _catalog.PublishedAsync(_catalog.Body("In child") with { CategoryId = child }));
        var draft = Id(await _catalog.CreateWithPictureAsync(_catalog.Body("Draft")));
        var archived = Id(await _catalog.PublishedAsync(_catalog.Body("Archived")));
        (await _owner.PostAsync($"/products/{archived}/archive")).Ok();
        var deleted = Id(await _catalog.PublishedAsync(_catalog.Body("Deleted")));
        (await _owner.DeleteAsync($"/products/{deleted}")).Ok();

        Assert.Equal([shown, inChild], await VisibleAsync());

        // Turning off the parent hides its child's products too.
        (await _owner.PutAsync($"/categories/{_catalog.CategoryId}", new CategoryBody("فساتين", "Dresses", IsActive: false))).Ok();
        Assert.Empty(await VisibleAsync());

        (await _owner.PutAsync($"/categories/{_catalog.CategoryId}", new CategoryBody("فساتين", "Dresses"))).Ok();
        (await _owner.PutAsync($"/categories/{child}", new CategoryBody("سهرة", "Evening", ParentId: _catalog.CategoryId, IsActive: false))).Ok();
        Assert.Equal([shown], await VisibleAsync());
        Assert.DoesNotContain(draft, await VisibleAsync());
    }

    private Task<List<int>> VisibleAsync() => _api.WithDbAsync(db => db.Products.AsNoTracking()
        .VisibleToShoppers(db.Categories)
        .OrderBy(product => product.Id)
        .Select(product => product.Id)
        .ToListAsync());
}
