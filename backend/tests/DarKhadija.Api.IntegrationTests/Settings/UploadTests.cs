using System.Net;
using System.Text;
using DarKhadija.Api.IntegrationTests.Fixtures;
using DarKhadija.Domain.Admins;
using DarKhadija.Domain.Auditing;
using SkiaSharp;

namespace DarKhadija.Api.IntegrationTests.Settings;

public sealed class UploadTests(Backing backing) : IAsyncLifetime
{
    private const string Path = "/uploads/images";

    private AdminApi _api = null!;
    private Browser _owner = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await AdminApi.StartAsync(backing);
        _owner = await _api.SignInAsOwnerAsync();
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Theory]
    [InlineData("jpeg")]
    [InlineData("png")]
    [InlineData("webp")]
    public async Task Picture_is_stored_as_webp_in_every_size_under_a_random_name(string kind)
    {
        var picture = kind switch
        {
            "jpeg" => Pictures.Jpeg(2000, 1000),
            "png" => Pictures.Png(2000, 1000),
            _ => Pictures.WebP(2000, 1000),
        };

        var answer = (await _owner.UploadAsync(Path, picture, "Khadija at home.jpg", "image/jpeg")).Ok();

        Assert.Matches($@"\A{AdminApi.ImagesAddress}/images/[0-9a-f]{{32}}/1600\.webp\z", answer.Text("url"));
        Assert.Equal("1600", answer.Text("width"));
        Assert.Equal("800", answer.Text("height"));
        Assert.Equal([(480, 240), (960, 480), (1600, 800)], Stored().Select(SizeOf));
        Assert.All(Stored(), file => Assert.Equal("RIFF", Encoding.ASCII.GetString(file, 0, 4)));
    }

    [Fact]
    public async Task Small_picture_is_never_enlarged()
    {
        var answer = (await _owner.UploadAsync(Path, Pictures.Png(700, 350), "a.png", "image/png")).Ok();

        Assert.Equal("700", answer.Text("width"));
        Assert.Equal([(480, 240), (700, 350)], Stored().Select(SizeOf));
    }

    [Fact]
    public async Task Picture_is_turned_upright_and_its_hidden_data_is_gone()
    {
        var picture = Pictures.SidewaysJpeg(400, 200, "SecretCamera");
        Assert.Contains("SecretCamera", Encoding.Latin1.GetString(picture), StringComparison.Ordinal);

        var answer = (await _owner.UploadAsync(Path, picture, "a.jpg", "image/jpeg")).Ok();

        Assert.Equal("200", answer.Text("width"));
        Assert.Equal("400", answer.Text("height"));
        var stored = Assert.Single(Stored());
        var text = Encoding.Latin1.GetString(stored);
        Assert.DoesNotContain("SecretCamera", text, StringComparison.Ordinal);
        Assert.DoesNotContain("EXIF", text, StringComparison.OrdinalIgnoreCase);

        // Turned to the right, the red left half is on top.
        using var bitmap = SKBitmap.Decode(stored);
        Assert.True(bitmap.GetPixel(100, 50) is { Red: > 200, Blue: < 60 });
        Assert.True(bitmap.GetPixel(100, 350) is { Red: < 60, Blue: > 200 });
    }

    public static TheoryData<string, string> Refused() => new()
    {
        { "svg", "IMAGE_TYPE_NOT_SUPPORTED" },
        { "page", "IMAGE_TYPE_NOT_SUPPORTED" },
        { "gif", "IMAGE_TYPE_NOT_SUPPORTED" },
        { "empty", "IMAGE_TYPE_NOT_SUPPORTED" },
        { "half", "IMAGE_DAMAGED" },
        { "only-the-start", "IMAGE_DAMAGED" },
        { "too-large", "IMAGE_TOO_LARGE" },
        { "too-many-pixels", "IMAGE_TOO_MANY_PIXELS" },
        { "too-tall", "IMAGE_TOO_MANY_PIXELS" },
    };

    [Theory]
    [MemberData(nameof(Refused))]
    public async Task Other_files_are_refused_with_their_own_code(string kind, string code)
    {
        var file = kind switch
        {
            "svg" => "<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"u8.ToArray(),
            "page" => "<html><script>alert(1)</script></html>"u8.ToArray(),
            "gif" => "GIF89a-and-the-rest"u8.ToArray(),
            "empty" => [],
            "half" => Pictures.Png(600, 600)[..200],
            "only-the-start" => [0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3],
            "too-large" => [.. Pictures.Png(10, 10), .. new byte[8 * 1024 * 1024]],
            "too-many-pixels" => Pictures.PngThatClaims(8000, 5001),
            _ => Pictures.PngThatClaims(10, 20_000),
        };

        // The claim is always the same, so only the content decides.
        (await _owner.UploadAsync(Path, file, "photo.png", "image/png")).Refused(HttpStatusCode.BadRequest, code);

        Assert.Empty(Stored());
        Assert.Empty(await _api.AuditAsync(AuditActions.ImageUploaded));
    }

    [Fact]
    public async Task Exactly_8_megabytes_and_40_megapixels_are_accepted()
    {
        var picture = Pictures.Png(8000, 5000);
        byte[] padded = [.. picture, .. new byte[(8 * 1024 * 1024) - picture.Length]]; // Readers ignore what follows a PNG.

        Assert.Equal("1600", (await _owner.UploadAsync(Path, padded, "a.png", "image/png")).Ok().Text("width"));
    }

    [Fact]
    public async Task Request_without_a_file_is_refused()
    {
        using var form = new MultipartFormDataContent { { new StringContent("x"), "other" } };

        (await _owner.SendAsync(HttpMethod.Post, Path, form)).Refused(HttpStatusCode.BadRequest, "IMAGE_TYPE_NOT_SUPPORTED");
    }

    [Fact]
    public async Task Orders_staff_may_not_upload_and_a_manager_may_for_the_catalogue()
    {
        await _api.AddAdminAsync("staff@example.com", AdminRole.OrdersStaff);
        await _api.AddAdminAsync("manager@example.com", AdminRole.Manager);
        var staff = await _api.SignInAsync("staff@example.com");
        var manager = await _api.SignInAsync("manager@example.com");

        (await staff.UploadAsync(Path, Pictures.Png(10, 10), "a.png", "image/png"))
            .Refused(HttpStatusCode.Forbidden, "FORBIDDEN");
        Assert.Empty(Stored());

        (await manager.UploadAsync(Path, Pictures.Png(10, 10), "a.png", "image/png")).Ok(); // T018: catalog.write.
    }

    [Fact]
    public async Task Upload_leaves_an_audit_entry()
    {
        var url = (await _owner.UploadAsync(Path, Pictures.Png(10, 10), "a.png", "image/png")).Ok().Text("url")!;

        var entry = Assert.Single(await _api.AuditAsync(AuditActions.ImageUploaded));
        Assert.Equal(AuditCategory.Change, entry.Category);
        Assert.Equal("Image", entry.EntityType);
        Assert.Contains(entry.EntityId!, url, StringComparison.Ordinal);
        Assert.NotNull(entry.AdminUserId);
    }

    /// <summary>Every stored file, smallest picture first.</summary>
    private List<byte[]> Stored() => Directory.Exists(_api.UploadsFolder)
        ? [.. Directory.GetFiles(_api.UploadsFolder, "*", SearchOption.AllDirectories).Select(File.ReadAllBytes).OrderBy(file => SizeOf(file).Width)]
        : [];

    private static (int Width, int Height) SizeOf(byte[] file)
    {
        using var codec = SKCodec.Create(new MemoryStream(file));
        return (codec.Info.Width, codec.Info.Height);
    }
}
