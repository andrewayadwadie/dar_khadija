using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;

namespace DarKhadija.Application.Uploads;

/// <param name="Url">The largest size. The others are beside it, named after their width.</param>
public sealed record UploadedImage(string Url, int Width, int Height);

/// <summary>Makes the WebP sizes of a picture and stores them. Nothing refers to them yet.</summary>
public sealed record UploadImage(Stream Content, long Length) : ICommand<UploadedImage>;

public static class UploadErrors
{
    public const long MaxBytes = 8 * 1024 * 1024;

    public const long MaxPixels = 40_000_000;

    public static readonly Error TooLarge = new("IMAGE_TOO_LARGE", "The file must be at most 8 MB.", ErrorType.Validation);

    public static readonly Error TooManyPixels = new(
        "IMAGE_TOO_MANY_PIXELS", "The picture must be at most 40 megapixels.", ErrorType.Validation);

    public static readonly Error NotSupported = new(
        "IMAGE_TYPE_NOT_SUPPORTED", "The file must be a JPEG, PNG or WebP picture.", ErrorType.Validation);

    public static readonly Error Damaged = new("IMAGE_DAMAGED", "The picture could not be read.", ErrorType.Validation);
}

internal sealed class UploadImageHandler(
    IAppDbContext db, IImageProcessor images, IFileStorage storage, ICurrentAdmin current, IClock clock)
    : ICommandHandler<UploadImage, UploadedImage>
{
    public async Task<Result<UploadedImage>> HandleAsync(UploadImage command, CancellationToken cancellationToken)
    {
        if (command.Length > UploadErrors.MaxBytes)
        {
            return UploadErrors.TooLarge;
        }

        var file = new byte[command.Length];
        command.Content.Position = 0; // The transaction may run this again after a lost connection.
        await command.Content.ReadExactlyAsync(file, cancellationToken);

        var processed = await images.ProcessAsync(file, cancellationToken);
        if (processed.IsFailure)
        {
            return processed.Error;
        }

        // Random, so the name says nothing about the file or the admin and cannot be guessed.
        var name = Guid.NewGuid().ToString("N");
        foreach (var variant in processed.Value)
        {
            await storage.SaveAsync(PathOf(name, variant), variant.Content, "image/webp", cancellationToken);
        }

        db.AuditLogs.Add(new AuditLog(
            AuditCategory.Change, AuditActions.ImageUploaded, "Image", name, current.Id, current.Ip, clock.UtcNow));
        await db.SaveChangesAsync(cancellationToken);

        var largest = processed.Value[^1];
        return new UploadedImage(storage.UrlOf(PathOf(name, largest)), largest.Width, largest.Height);
    }

    private static string PathOf(string name, ImageVariant variant) => $"images/{name}/{variant.Width}.webp";
}
