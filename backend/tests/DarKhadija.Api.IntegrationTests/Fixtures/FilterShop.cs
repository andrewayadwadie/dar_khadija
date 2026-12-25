using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>One stocked (or sold-out) choice of a product, by colour and size code.</summary>
public sealed record Choice(string? Color, string? Size, int Stock = 5, bool IsActive = true);

/// <summary>A shop for the filter and facet tests: lookups are named by slug, sizes by code.</summary>
internal sealed class FilterShop(AdminApi api, Browser owner, CatalogSetup catalog)
{
    private readonly Dictionary<string, int> _lookups = [];

    public CatalogSetup Catalog => catalog;

    public static async Task<FilterShop> StartAsync(AdminApi api)
    {
        ArgumentNullException.ThrowIfNull(api);
        return await StartAsync(api, await api.SignInAsOwnerAsync());
    }

    /// <summary>For a test that has signed the Owner in already.</summary>
    public static async Task<FilterShop> StartAsync(AdminApi api, Browser owner) =>
        new(api, owner, await CatalogSetup.StartAsync(owner));

    /// <summary>Makes a lookup of the kind, found again by its slug.</summary>
    public async Task<int> LookupAsync(string kind, string slug, string? hex = null)
    {
        if (!_lookups.TryGetValue($"{kind}/{slug}", out var id))
        {
            id = Id((await owner.PostAsync($"/lookups/{kind}", new LookupBody($"اسم {slug}", $"Name {slug}", slug, Hex: hex))).Ok().Json);
            _lookups.Add($"{kind}/{slug}", id);
        }

        return id;
    }

    public async Task DeactivateAsync(string kind, string slug, string? hex = null) =>
        (await owner.PutAsync($"/lookups/{kind}/{await LookupAsync(kind, slug, hex)}",
            new LookupBody($"اسم {slug}", $"Name {slug}", slug, IsActive: false, Hex: hex))).Ok();

    public async Task<int> CategoryAsync(string en, int? parent = null) =>
        Id((await owner.PostAsync("/categories", new CategoryBody($"قسم {en}", en, ParentId: parent))).Ok().Json);

    /// <summary>Published, with these choices; without any it has one that is in stock.</summary>
    public async Task<int> AddAsync(string name, Func<ProductBody, ProductBody>? change = null, params Choice[] choices)
    {
        ArgumentNullException.ThrowIfNull(choices);
        var body = catalog.Body(name) with { CostPrice = 9 };
        var product = await catalog.PublishedAsync(change?.Invoke(body) ?? body);
        var rows = new List<VariantRowBody>();
        foreach (var choice in choices.DefaultIfEmpty(new Choice(null, null)))
        {
            rows.Add(new VariantRowBody(
                choice.Color is null ? null : await ColorAsync(choice.Color),
                choice.Size is null ? null : await SizeAsync(choice.Size), choice.Stock, choice.IsActive));
        }

        int[] Ids(Func<VariantRowBody, int?> of) => [.. rows.Select(of).OfType<int>().Distinct()];
        var colors = Ids(row => row.ColorId);
        var sizes = Ids(row => row.SizeId);

        // The matrix must be whole: the choices a test leaves out are off.
        if (colors.Length > 0 && sizes.Length > 0)
        {
            rows.AddRange(
                from color in colors
                from size in sizes
                where !rows.Any(row => row.ColorId == color && row.SizeId == size)
                select new VariantRowBody(color, size, 0, IsActive: false));
        }

        (await owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(Version(product), colors, sizes, [.. rows]))).Ok();
        return Id(product);
    }

    public Task<int> RateAsync(int product, decimal average, int count) => RateAsync(api, product, average, count);

    /// <summary>Written straight to the table, so that a test can choose any average. Only the figures are right, not the single stars.</summary>
    public static Task<int> RateAsync(AdminApi api, int product, decimal average, int count) => api.WithDbAsync(db => db.ProductRatings
        .Where(row => row.ProductId == product)
        .ExecuteUpdateAsync(set => set
            .SetProperty(row => row.Star5, count).SetProperty(row => row.Count, count).SetProperty(row => row.Average, average)));

    public async Task BestSellerAsync(int product) =>
        (await owner.PatchAsync($"/products/{product}/best-seller", new { isBestSeller = true })).Ok();

    public async Task ArchiveAsync(int product) => (await owner.PostAsync($"/products/{product}/archive")).Ok();

    /// <summary>The listed products, in the order they were added.</summary>
    public async Task<List<int>> IdsAsync(string query) =>
        [.. (await api.ReadPublicAsync("/products?" + query)).GetProperty("items").EnumerateArray().Select(Id).Order()];

    public Task<JsonElement> FacetsAsync(string query) => api.ReadPublicAsync("/search/facets?" + query);

    private async Task<int> ColorAsync(string slug) => await LookupAsync("colors", slug, "#102030");

    private async Task<int> SizeAsync(string code)
    {
        if (!_lookups.TryGetValue($"sizes/{code}", out var id))
        {
            var sizes = (await owner.GetAsync("/lookups/sizes")).Ok().Json;
            id = Id(sizes.EnumerateArray().First(size => size.GetProperty("code").GetString() == code));
            _lookups.Add($"sizes/{code}", id);
        }

        return id;
    }
}
