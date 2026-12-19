using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Uploads;
using DarKhadija.Domain.Common;
using SkiaSharp;

namespace DarKhadija.Infrastructure.Storage;

internal sealed class ImageProcessor : IImageProcessor, IDisposable
{
    private const int Quality = 82;

    /// <summary>WebP cannot be larger than this on either side.</summary>
    private const int MaxSide = 16_383;

    /// <summary>Wide enough to show the colours and shapes once blurred, small enough to send with the page.</summary>
    private const int PlaceholderWidth = 16;

    private const int PlaceholderQuality = 40;

    private static readonly SKSamplingOptions Smooth = new(SKFilterMode.Linear, SKMipmapMode.Linear);

    /// <summary>One 40-megapixel picture takes about 160 MB while it is open, so only two at a time.</summary>
    private readonly SemaphoreSlim _turns = new(2);

    public async Task<Result<IReadOnlyList<ImageVariant>>> ProcessAsync(
        ReadOnlyMemory<byte> file, CancellationToken cancellationToken)
    {
        var processed = await ProcessAsync(file, ImageProfile.Page, cancellationToken);
        return processed.IsSuccess ? Result.Success(processed.Value.Variants) : processed.Error;
    }

    public async Task<Result<ProcessedImage>> ProcessAsync(
        ReadOnlyMemory<byte> file, ImageProfile profile, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(profile);
        if (!IsSupported(file.Span))
        {
            return UploadErrors.NotSupported;
        }

        await _turns.WaitAsync(cancellationToken);
        try
        {
            return await Task.Run(() => Process(file, profile, cancellationToken), cancellationToken);
        }
        finally
        {
            _turns.Release();
        }
    }

    public void Dispose() => _turns.Dispose();

    /// <summary>The first bytes say what a file is. Its name and its declared type can say anything.</summary>
    private static bool IsSupported(ReadOnlySpan<byte> file) =>
        file.StartsWith((ReadOnlySpan<byte>)[0xFF, 0xD8, 0xFF]) // JPEG
        || file.StartsWith((ReadOnlySpan<byte>)[0x89, (byte)'P', (byte)'N', (byte)'G', 0x0D, 0x0A, 0x1A, 0x0A])
        || (file.Length > 12 && file.StartsWith("RIFF"u8) && file[8..].StartsWith("WEBP"u8));

    private static Result<ProcessedImage> Process(ReadOnlyMemory<byte> file, ImageProfile profile, CancellationToken cancellationToken)
    {
        using var data = SKData.CreateCopy(file.Span);
        using var codec = SKCodec.Create(data);
        if (codec is null)
        {
            return UploadErrors.Damaged;
        }

        // Known from the header, before any memory is taken for the picture itself.
        var (width, height) = (codec.Info.Width, codec.Info.Height);
        if ((long)width * height > UploadErrors.MaxPixels)
        {
            return UploadErrors.TooManyPixels;
        }

        // A phone stores the picture as the sensor saw it, with a note about how to turn it.
        var origin = codec.EncodedOrigin;
        var isOnItsSide = origin is SKEncodedOrigin.LeftTop or SKEncodedOrigin.RightTop
            or SKEncodedOrigin.RightBottom or SKEncodedOrigin.LeftBottom;
        if (isOnItsSide)
        {
            (width, height) = (height, width);
        }

        int[] widths = [.. profile.Widths.Select(target => Math.Min(target, width)).Distinct()]; // Never enlarged.
        if (HeightAt(widths[^1]) > MaxSide)
        {
            return UploadErrors.TooManyPixels;
        }

        using var colours = SKColorSpace.CreateSrgb();
        using var original = new SKBitmap();
        if (!original.TryAllocPixels(
                new SKImageInfo(codec.Info.Width, codec.Info.Height, SKColorType.Rgba8888, SKAlphaType.Premul, colours))
            || codec.GetPixels(original.Info, original.GetPixels()) != SKCodecResult.Success)
        {
            return UploadErrors.Damaged;
        }

        original.SetImmutable();
        using var picture = SKImage.FromBitmap(original);
        var variants = new List<ImageVariant>(widths.Length);
        foreach (var target in widths)
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (Draw(target, Quality) is not { } drawn)
            {
                return UploadErrors.Damaged;
            }

            variants.Add(drawn);
        }

        string? placeholder = null;
        if (profile.WithPlaceholder)
        {
            if (Draw(Math.Min(PlaceholderWidth, width), PlaceholderQuality) is not { } tiny)
            {
                return UploadErrors.Damaged;
            }

            placeholder = "data:image/webp;base64," + Convert.ToBase64String(tiny.Content.Span);
        }

        return new ProcessedImage(variants, placeholder);

        ImageVariant? Draw(int target, int quality)
        {
            var size = new SKImageInfo(target, HeightAt(target), SKColorType.Rgba8888, SKAlphaType.Premul, colours);
            using var surface = SKSurface.Create(size);
            surface.Canvas.Clear(SKColors.Transparent);
            surface.Canvas.Concat(Upright(origin, size.Width, size.Height));
            surface.Canvas.DrawImage(
                picture, isOnItsSide ? new SKRect(0, 0, size.Height, size.Width) : new SKRect(0, 0, size.Width, size.Height),
                Smooth);

            using var drawn = surface.Snapshot();
            using var encoded = drawn.Encode(SKEncodedImageFormat.Webp, quality);
            return encoded is null ? null : new ImageVariant(size.Width, size.Height, encoded.ToArray());
        }

        int HeightAt(int target) => Math.Max(1, (int)Math.Round((double)height * target / width));
    }

    /// <summary>Turns or mirrors the picture inside a result of this size.</summary>
    private static SKMatrix Upright(SKEncodedOrigin origin, int width, int height) => origin switch
    {
        // New x and y from the old ones: x' = a·x + b·y + c, y' = d·x + e·y + f.
        SKEncodedOrigin.TopRight => new SKMatrix(-1, 0, width, 0, 1, 0, 0, 0, 1),
        SKEncodedOrigin.BottomRight => new SKMatrix(-1, 0, width, 0, -1, height, 0, 0, 1),
        SKEncodedOrigin.BottomLeft => new SKMatrix(1, 0, 0, 0, -1, height, 0, 0, 1),
        SKEncodedOrigin.LeftTop => new SKMatrix(0, 1, 0, 1, 0, 0, 0, 0, 1),
        SKEncodedOrigin.RightTop => new SKMatrix(0, -1, width, 1, 0, 0, 0, 0, 1),
        SKEncodedOrigin.RightBottom => new SKMatrix(0, -1, width, -1, 0, height, 0, 0, 1),
        SKEncodedOrigin.LeftBottom => new SKMatrix(0, 1, 0, -1, 0, height, 0, 0, 1),
        _ => SKMatrix.Identity,
    };
}
