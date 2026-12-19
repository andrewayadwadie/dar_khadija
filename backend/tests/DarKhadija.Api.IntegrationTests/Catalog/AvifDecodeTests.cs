using SkiaSharp;

namespace DarKhadija.Api.IntegrationTests.Catalog;

/// <summary>
/// T003: SkiaSharp 4.159 cannot read AVIF (nor write it), so uploads accept JPEG, PNG and WebP only (FR-006).
/// If an upgrade makes this fail, AVIF can be accepted: add its first bytes to ImageProcessor.IsSupported.
/// </summary>
public sealed class AvifDecodeTests
{
    private static readonly string Sample = Path.Combine(AppContext.BaseDirectory, "Catalog", "Fixtures", "sample.avif");

    [Fact]
    public void Skia_cannot_read_an_avif_file()
    {
        using var data = SKData.Create(Sample);
        using var codec = SKCodec.Create(data);

        Assert.Null(codec);
    }
}
