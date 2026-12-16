using SkiaSharp;

namespace DarKhadija.Api.IntegrationTests.Fixtures;

/// <summary>Small test pictures: the left half is red and the right half is blue.</summary>
internal static class Pictures
{
    public static byte[] Png(int width, int height) => Encode(width, height, SKEncodedImageFormat.Png);

    public static byte[] Jpeg(int width, int height) => Encode(width, height, SKEncodedImageFormat.Jpeg);

    public static byte[] WebP(int width, int height) => Encode(width, height, SKEncodedImageFormat.Webp);

    /// <summary>A JPEG with the Exif block of a phone held upright: "turn me to the right", and a camera name.</summary>
    public static byte[] SidewaysJpeg(int width, int height, string camera)
    {
        var name = System.Text.Encoding.ASCII.GetBytes(camera + "\0");
        byte[] tiff =
        [
            (byte)'M', (byte)'M', 0, 42, 0, 0, 0, 8, // Big-endian; the list of fields starts at byte 8.
            0, 2,
            0x01, 0x10, 0, 2, 0, 0, 0, (byte)name.Length, 0, 0, 0, 38, // Camera model, at byte 38.
            0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, // Orientation 6.
            0, 0, 0, 0,
            .. name,
        ];
        byte[] exif = [.. "Exif\0\0"u8, .. tiff];
        var jpeg = Jpeg(width, height);
        var length = exif.Length + 2;
        return [.. jpeg[..2], 0xFF, 0xE1, (byte)(length >> 8), (byte)length, .. exif, .. jpeg[2..]];
    }

    /// <summary>Only the start of a PNG, with a size it does not have.</summary>
    public static byte[] PngThatClaims(int width, int height)
    {
        var png = Png(10, 10);
        System.Buffers.Binary.BinaryPrimitives.WriteInt32BigEndian(png.AsSpan(16), width);
        System.Buffers.Binary.BinaryPrimitives.WriteInt32BigEndian(png.AsSpan(20), height);
        System.Buffers.Binary.BinaryPrimitives.WriteUInt32BigEndian(png.AsSpan(29), Checksum(png.AsSpan(12, 17)));
        return png;
    }

    /// <summary>The CRC-32 of PNG: without it the header is refused before its size is read.</summary>
    private static uint Checksum(ReadOnlySpan<byte> bytes)
    {
        var sum = uint.MaxValue;
        foreach (var value in bytes)
        {
            sum ^= value;
            for (var bit = 0; bit < 8; bit++)
            {
                sum = (sum & 1) == 1 ? (sum >> 1) ^ 0xEDB88320 : sum >> 1;
            }
        }

        return ~sum;
    }

    private static byte[] Encode(int width, int height, SKEncodedImageFormat format)
    {
        using var surface = SKSurface.Create(new SKImageInfo(width, height));
        surface.Canvas.Clear(SKColors.Red);
        using var blue = new SKPaint { Color = SKColors.Blue };
        surface.Canvas.DrawRect(width / 2f, 0, width / 2f, height, blue);
        using var image = surface.Snapshot();
        using var data = image.Encode(format, 90);
        return data.ToArray();
    }
}
