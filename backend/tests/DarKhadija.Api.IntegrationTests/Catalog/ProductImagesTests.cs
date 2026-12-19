using System.Net;
using System.Text.Json;
using DarKhadija.Api.IntegrationTests.Fixtures;
using SkiaSharp;
using static DarKhadija.Api.IntegrationTests.Fixtures.CatalogSetup;

namespace DarKhadija.Api.IntegrationTests.Catalog;

/// <summary>T026: product pictures (US2: FR-006; plan.md, Key design points: Images).</summary>
public sealed class ProductImagesTests(Backing backing) : IAsyncLifetime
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
    public async Task Jpeg_png_and_webp_are_stored_as_webp_at_every_width_with_a_placeholder()
    {
        var product = await _catalog.CreateAsync();

        var saved = (await _owner.UploadManyAsync(
            $"/products/{Id(product)}/images",
            ("a.jpg", Pictures.Jpeg(2000, 2500), "image/jpeg"),
            ("b.png", Pictures.Png(1000, 1250), "image/png"),
            ("c.webp", Pictures.WebP(300, 400), "image/webp"))).Ok().Json;

        var images = Images(saved);
        Assert.Equal(3, images.Count);
        Assert.Equal([480, 960, 1200, 1600], Widths(images[0]));
        Assert.Equal([480, 960, 1000], Widths(images[1])); // Never enlarged.
        Assert.Equal([300], Widths(images[2]));
        Assert.Equal([1, 2, 3], images.Select(image => image.GetProperty("displayOrder").GetInt32()));
        Assert.Equal((1600, 2000), (images[0].GetProperty("width").GetInt32(), images[0].GetProperty("height").GetInt32()));
        Assert.StartsWith("data:image/webp;base64,", images[0].GetProperty("lqip").GetString(), StringComparison.Ordinal);

        var url = images[0].GetProperty("url").GetString()!;
        Assert.StartsWith($"{AdminApi.ImagesAddress}/products/{Id(product)}/", url, StringComparison.Ordinal);
        foreach (var width in Widths(images[0]))
        {
            var file = File(url.Replace("-1600.webp", $"-{width}.webp", StringComparison.Ordinal));
            Assert.True("RIFF"u8.SequenceEqual(file.AsSpan(0, 4)) && "WEBP"u8.SequenceEqual(file.AsSpan(8, 4)));
            using var codec = SKCodec.Create(new MemoryStream(file));
            Assert.Equal(width, codec.Info.Width);
        }
    }

    [Fact]
    public async Task The_location_and_camera_of_a_phone_picture_are_not_kept()
    {
        var product = await _catalog.CreateAsync();

        var saved = (await _owner.UploadManyAsync(
            $"/products/{Id(product)}/images", ("phone.jpg", Pictures.SidewaysJpeg(600, 400, "SecretPhone 9"), "image/jpeg"))).Ok().Json;

        var image = Images(saved)[0];
        Assert.Equal((400, 600), (image.GetProperty("width").GetInt32(), image.GetProperty("height").GetInt32())); // Turned upright.
        var file = File(image.GetProperty("url").GetString()!);
        Assert.Equal(-1, file.AsSpan().IndexOf("SecretPhone"u8));
        Assert.Equal(-1, file.AsSpan().IndexOf("Exif"u8));
    }

    public static TheoryData<string, string> Refused() => new()
    {
        { "avif", "image/avif" },
        { "exe", "image/png" },
        { "svg", "image/svg+xml" },
        { "large", "image/png" },
    };

    [Theory]
    [MemberData(nameof(Refused))]
    public async Task Anything_but_a_jpeg_png_or_webp_of_at_most_10_mb_is_refused(string kind, string type)
    {
        var product = await _catalog.CreateAsync();
        var file = kind switch
        {
            "avif" => await System.IO.File.ReadAllBytesAsync(Path.Combine(AppContext.BaseDirectory, "Catalog", "Fixtures", "sample.avif"), TestContext.Current.CancellationToken),
            "exe" => [(byte)'M', (byte)'Z', 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0, 0xFF, 0xFF],
            "svg" => "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"10\" height=\"10\"/>"u8.ToArray(),
            _ => [.. Pictures.Png(20, 20), .. new byte[(11 * 1024 * 1024) - Pictures.Png(20, 20).Length]],
        };

        var answer = await _owner.UploadManyAsync(
            $"/products/{Id(product)}/images", ("ok.png", Pictures.Png(20, 20), "image/png"), ($"x.{kind}", file, type));

        answer.Refused(HttpStatusCode.BadRequest, "IMAGE_INVALID");
        Assert.Contains("10 MB", answer.Text("detail"), StringComparison.Ordinal);
        Assert.Empty(Images((await _owner.GetAsync($"/products/{Id(product)}")).Ok().Json)); // Nothing of the good one either.
    }

    [Fact]
    public async Task Pictures_follow_her_order_and_an_old_or_wrong_order_is_refused()
    {
        var product = await ThreePicturesAsync();
        var ids = Images(product).Select(Id).ToList();

        var reordered = (await _owner.PutAsync($"/products/{Id(product)}/images/order", new ImageOrderBody(Version(product), [ids[2], ids[0], ids[1]]))).Ok().Json;
        Assert.Equal([ids[2], ids[0], ids[1]], Images(reordered).Select(Id));

        (await _owner.PutAsync($"/products/{Id(product)}/images/order", new ImageOrderBody(Version(reordered), [ids[0], ids[1]])))
            .Refused(HttpStatusCode.Conflict, "ORDER_OUT_OF_DATE");
        (await _owner.PutAsync($"/products/{Id(product)}/images/order", new ImageOrderBody(Version(product), ids)))
            .Refused(HttpStatusCode.Conflict, "CONCURRENCY_CONFLICT");
        Assert.Equal([ids[2], ids[0], ids[1]], Images((await _owner.GetAsync($"/products/{Id(product)}")).Ok().Json).Select(Id));
    }

    [Fact]
    public async Task Alt_text_and_colour_are_saved_and_the_colour_must_be_offered()
    {
        var product = await ThreePicturesAsync();
        var color = await _catalog.LookupAsync("colors");
        var other = await _catalog.LookupAsync("colors", 1);
        product = (await _owner.PutAsync($"/products/{Id(product)}/variants", new VariantsBody(Version(product), [color], [], [new(color, null, 1)]))).Ok().Json;
        var image = Id(Images(product)[0]);

        var saved = (await _owner.PatchAsync($"/products/{Id(product)}/images/{image}", new ImageDescriptionBody("فستان أسود", "Black dress", color))).Ok().Json;

        var described = Images(saved)[0];
        Assert.Equal(("فستان أسود", "Black dress", color), (described.GetProperty("altAr").GetString(), described.GetProperty("altEn").GetString(), described.GetProperty("colorId").GetInt32()));
        (await _owner.PatchAsync($"/products/{Id(product)}/images/{image}", new ImageDescriptionBody(null, null, other)))
            .Refused(HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        (await _owner.PatchAsync($"/products/{Id(product)}/images/999", new ImageDescriptionBody(null, null, null)))
            .Refused(HttpStatusCode.NotFound, "IMAGE_NOT_FOUND");
    }

    [Fact]
    public async Task A_deleted_picture_goes_now_and_its_files_soon_after()
    {
        var product = await ThreePicturesAsync();
        var gone = Images(product)[0];
        var url = gone.GetProperty("url").GetString()!;
        Assert.NotEmpty(File(url));

        var saved = (await _owner.DeleteAsync($"/products/{Id(product)}/images/{Id(gone)}")).Ok().Json;

        Assert.DoesNotContain(Images(saved), image => Id(image) == Id(gone));
        await Eventually.TrueAsync(() => Task.FromResult(!System.IO.File.Exists(PathOf(url))), TimeSpan.FromSeconds(10));
        Assert.All(Widths(gone), width => Assert.False(System.IO.File.Exists(PathOf(url.Replace("-1600.webp", $"-{width}.webp", StringComparison.Ordinal)))));
    }

    [Fact]
    public async Task A_product_shoppers_see_keeps_its_last_picture()
    {
        var product = await _catalog.PublishedAsync();

        var answer = await _owner.DeleteAsync($"/products/{Id(product)}/images/{Id(Images(product)[0])}");

        answer.Refused(HttpStatusCode.BadRequest, "PRODUCT_NOT_PUBLISHABLE");
    }

    private async Task<JsonElement> ThreePicturesAsync()
    {
        var product = await _catalog.CreateAsync();
        return (await _owner.UploadManyAsync(
            $"/products/{Id(product)}/images",
            ("a.png", Pictures.Png(1700, 2000), "image/png"), ("b.png", Pictures.Png(40, 40), "image/png"), ("c.png", Pictures.Png(50, 50), "image/png"))).Ok().Json;
    }

    private string PathOf(string url) => Path.Combine(_api.UploadsFolder, url[(AdminApi.ImagesAddress.Length + 1)..]);

    private byte[] File(string url) => System.IO.File.ReadAllBytes(PathOf(url));

    private static List<JsonElement> Images(JsonElement product) => [.. product.GetProperty("images").EnumerateArray()];

    private static List<int> Widths(JsonElement image) => [.. image.GetProperty("widths").EnumerateArray().Select(width => width.GetInt32())];
}
