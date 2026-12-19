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

    public static int Id(JsonElement item) => item.GetProperty("id").GetInt32();

    public static string Version(JsonElement product) => product.GetProperty("rowVersion").GetString()!;
}
