using System.Text.Json;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>A category and the lookups every product needs, made through the API.</summary>
internal sealed class CatalogSetup(Browser owner, int categoryId, int productTypeId, int ageGroupId)
{
    public int CategoryId => categoryId;

    public static async Task<CatalogSetup> StartAsync(Browser owner, string categoryEn = "Dresses")
    {
        var category = Id((await owner.PostAsync("/categories", new CategoryBody("فساتين", categoryEn))).Ok().Json);
        return new CatalogSetup(owner, category, await LookupAsync(owner, "product-types"), await LookupAsync(owner, "age-groups"));
    }

    /// <summary>The id of a seeded lookup, by its place in the list.</summary>
    public static async Task<int> LookupAsync(Browser owner, string kind, int index = 0) =>
        Id((await owner.GetAsync($"/lookups/{kind}")).Ok().Json[index]);

    public Task<int> LookupAsync(string kind, int index = 0) => LookupAsync(owner, kind, index);

    public ProductBody Body(string nameEn = "Evening dress") => new(categoryId, productTypeId, ageGroupId, NameEn: nameEn);

    public async Task<JsonElement> CreateAsync(ProductBody? body = null) =>
        (await owner.PostAsync("/products", body ?? Body())).Ok().Json;

    /// <summary>A complete product with one picture.</summary>
    public async Task<JsonElement> CreateWithPictureAsync(ProductBody? body = null)
    {
        var product = await CreateAsync(body);
        return (await owner.UploadManyAsync($"/products/{Id(product)}/images", ("a.png", Pictures.Png(40, 50), "image/png"))).Ok().Json;
    }

    public async Task<JsonElement> PublishedAsync(ProductBody? body = null)
    {
        var product = await CreateWithPictureAsync(body);
        return (await owner.PostAsync($"/products/{Id(product)}/publish")).Ok().Json;
    }

    /// <summary>A published product with one choice and this many pieces.</summary>
    public async Task<(int Product, int Variant)> StockedAsync(int stock, string nameEn = "Evening dress")
    {
        var product = await PublishedAsync(Body(nameEn));
        var variant = Id(product.GetProperty("variants")[0]);
        await AdjustStockAsync(variant, stock);
        return (Id(product), variant);
    }

    public async Task AdjustStockAsync(int variant, int change)
    {
        if (change != 0)
        {
            (await owner.PostAsync($"/variants/{variant}/stock-adjust", new { change, reason = "Correction", note = (string?)null })).Ok();
        }
    }

    /// <summary>One more than a bag holds, 8 pieces of each.</summary>
    public async Task<List<int>> ThirtyOneVariantsAsync()
    {
        var product = await CreateWithPictureAsync();
        List<int> colors = [];
        for (var index = 0; index < 7; index++)
        {
            colors.Add(await LookupAsync("colors", index));
        }

        List<int> sizes = [];
        for (var index = 0; index < 5; index++)
        {
            sizes.Add(await LookupAsync("sizes", index));
        }

        var saved = (await owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(Version(product), colors, sizes,
            [.. colors.SelectMany(color => sizes.Select(size => new VariantRowBody(color, size, 8)))]))).Ok().Json;
        (await owner.PostAsync($"/products/{Id(product)}/publish")).Ok();
        return saved.GetProperty("variants").EnumerateArray().Select(Id).Take(31).ToList();
    }

    /// <summary>
    /// A published product with one colour in three sizes: 8 pieces on sale, 8 pieces switched off, and 8 pieces
    /// taken out of the matrix.
    /// </summary>
    public async Task<(int Product, int OnSale, int Off, int Retired)> MixedAsync()
    {
        var product = await CreateWithPictureAsync();
        var color = await LookupAsync("colors");
        int[] sizes = [await LookupAsync("sizes"), await LookupAsync("sizes", 1), await LookupAsync("sizes", 2)];
        var first = (await owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(
            Version(product), [color], sizes,
            [new(color, sizes[0], 8), new(color, sizes[1], 8, IsActive: false), new(color, sizes[2], 8)]))).Ok().Json;
        var variants = first.GetProperty("variants").EnumerateArray()
            .ToDictionary(row => row.GetProperty("sizeId").GetInt32(), Id);
        (await owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(
            Version(first), [color], sizes[..2], [new(color, sizes[0], 8), new(color, sizes[1], 8, IsActive: false)]))).Ok();
        (await owner.PostAsync($"/products/{Id(product)}/publish")).Ok();
        return (Id(product), variants[sizes[0]], variants[sizes[1]], variants[sizes[2]]);
    }

    public static int Id(JsonElement item) => item.GetProperty("id").GetInt32();

    public static string Version(JsonElement product) => product.GetProperty("rowVersion").GetString()!;
}
