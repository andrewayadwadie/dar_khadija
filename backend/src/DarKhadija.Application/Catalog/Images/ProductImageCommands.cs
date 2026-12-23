using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog.Products;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Catalog.Images;

/// <summary>One file of a multipart upload.</summary>
public sealed record ImageFile(Stream Content, long Length);

/// <summary>
/// Adds pictures at the end, in the order sent (FR-006). Each is stored as WebP at several widths with a tiny
/// blurred copy; one file that is not a JPEG, PNG or WebP of at most 10 MB refuses them all.
/// </summary>
public sealed record UploadProductImages(int ProductId, IReadOnlyList<ImageFile> Files) : ICommand<ProductView>, IPublicChange
{
    public const long MaxBytes = 10 * 1024 * 1024;

    public const int MaxFiles = 10;

    IReadOnlyCollection<string> IPublicChange.ChangedTags => ProductTags.Of(ProductId);
}

/// <summary>Alt text in both languages and the colour the picture shows, or none.</summary>
public sealed record DescribeProductImage(int ProductId, int ImageId, string? AltAr, string? AltEn, int? ColorId)
    : ICommand<ProductView>, IPublicChange
{
    IReadOnlyCollection<string> IPublicChange.ChangedTags => ProductTags.Of(ProductId);
}

/// <summary>The body of PATCH /products/{id}/images/{imageId}.</summary>
public sealed record DescribeImageBody(string? AltAr, string? AltEn, int? ColorId)
{
    public DescribeProductImage ToCommand(int productId, int imageId) => new(productId, imageId, AltAr, AltEn, ColorId);
}

/// <summary>Puts every picture in this order: the first is the cover, the second the hover picture.</summary>
public sealed record ReorderProductImages(int ProductId, string RowVersion, IReadOnlyList<int>? Ids)
    : ICommand<ProductView>, IPublicChange
{
    IReadOnlyCollection<string> IPublicChange.ChangedTags => ProductTags.Of(ProductId);
}

/// <summary>The body of PUT /products/{id}/images/order.</summary>
public sealed record ReorderImagesBody(string? RowVersion, IReadOnlyList<int>? Ids)
{
    public ReorderProductImages ToCommand(int productId) => new(productId, RowVersion ?? "", Ids);
}

/// <summary>Takes a picture off now; its stored files are deleted in the background, unless an order shows them.</summary>
public sealed record DeleteProductImage(int ProductId, int ImageId) : ICommand<ProductView>, IPublicChange
{
    IReadOnlyCollection<string> IPublicChange.ChangedTags => ProductTags.Of(ProductId);
}

internal sealed class UploadProductImagesValidator : AbstractValidator<UploadProductImages>
{
    public UploadProductImagesValidator() => RuleFor(command => command.Files)
        .Must(files => files.Count is > 0 and <= UploadProductImages.MaxFiles)
        .WithMessage($"Send between 1 and {UploadProductImages.MaxFiles} pictures.");
}

internal sealed class DescribeProductImageValidator : AbstractValidator<DescribeProductImage>
{
    public DescribeProductImageValidator()
    {
        RuleFor(command => command.AltAr).MaximumLength(ProductImage.MaxAltLength);
        RuleFor(command => command.AltEn).MaximumLength(ProductImage.MaxAltLength);
    }
}

internal sealed class ReorderProductImagesValidator : AbstractValidator<ReorderProductImages>
{
    public ReorderProductImagesValidator()
    {
        RuleFor(command => command.RowVersion).RowVersion();
        RuleFor(command => command.Ids).NotNull();
    }
}

internal sealed class UploadProductImagesHandler(IAppDbContext db, IImageProcessor images, IFileStorage storage)
    : ICommandHandler<UploadProductImages, ProductView>
{
    public async Task<Result<ProductView>> HandleAsync(UploadProductImages command, CancellationToken cancellationToken)
    {
        var product = await ProductStore.Whole(db.Products).FirstOrDefaultAsync(found => found.Id == command.ProductId, cancellationToken);
        if (product is null)
        {
            return CatalogErrors.ProductNotFound;
        }

        // All are read and drawn before any is stored, so a bad file leaves nothing behind.
        var processed = new List<ProcessedImage>(command.Files.Count);
        foreach (var file in command.Files)
        {
            if (file.Length is <= 0 or > UploadProductImages.MaxBytes)
            {
                return CatalogErrors.ImageInvalid;
            }

            var bytes = new byte[file.Length];
            file.Content.Position = 0; // The transaction may run this again after a lost connection.
            await file.Content.ReadExactlyAsync(bytes, cancellationToken);
            var drawn = await images.ProcessAsync(bytes, ImageProfile.Product, cancellationToken);
            if (drawn.IsFailure)
            {
                return CatalogErrors.ImageInvalid;
            }

            processed.Add(drawn.Value);
        }

        foreach (var image in processed)
        {
            // Random, so the name says nothing about the file and cannot be guessed.
            var key = $"products/{product.Id}/{Guid.NewGuid():N}";
            foreach (var variant in image.Variants)
            {
                await storage.SaveAsync(ProductImagePaths.Of(key, variant.Width), variant.Content, "image/webp", cancellationToken);
            }

            var largest = image.Variants[^1];
            product.AddImage(new ProductImage(
                key, storage.UrlOf(ProductImagePaths.Of(key, largest.Width)), largest.Width, largest.Height,
                [.. image.Variants.Select(variant => variant.Width)], image.Placeholder ?? ""));
        }

        await db.SaveChangesAsync(cancellationToken);
        return ProductView.Of(product, showCost: true);
    }
}

internal sealed class DescribeProductImageHandler(IAppDbContext db) : ICommandHandler<DescribeProductImage, ProductView>
{
    public async Task<Result<ProductView>> HandleAsync(DescribeProductImage command, CancellationToken cancellationToken)
    {
        var product = await ProductStore.Whole(db.Products).FirstOrDefaultAsync(found => found.Id == command.ProductId, cancellationToken);
        if (product is null)
        {
            return CatalogErrors.ProductNotFound;
        }

        var described = product.DescribeImage(command.ImageId, command.AltAr, command.AltEn, command.ColorId);
        if (described.IsFailure)
        {
            return described.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return ProductView.Of(product, showCost: true);
    }
}

internal sealed class ReorderProductImagesHandler(IAppDbContext db) : ICommandHandler<ReorderProductImages, ProductView>
{
    public async Task<Result<ProductView>> HandleAsync(ReorderProductImages command, CancellationToken cancellationToken)
    {
        var found = await new ProductStore(db).ForChangeAsync(command.ProductId, command.RowVersion, cancellationToken);
        if (found.IsFailure)
        {
            return found.Error;
        }

        var reordered = found.Value.ReorderImages(command.Ids!);
        if (reordered.IsFailure)
        {
            return reordered.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return ProductView.Of(found.Value, showCost: true);
    }
}

internal sealed class DeleteProductImageHandler(IAppDbContext db, IImageCleanup cleanup) : ICommandHandler<DeleteProductImage, ProductView>
{
    public async Task<Result<ProductView>> HandleAsync(DeleteProductImage command, CancellationToken cancellationToken)
    {
        var product = await ProductStore.Whole(db.Products).FirstOrDefaultAsync(found => found.Id == command.ProductId, cancellationToken);
        if (product is null)
        {
            return CatalogErrors.ProductNotFound;
        }

        var removed = product.RemoveImage(command.ImageId);
        if (removed.IsFailure)
        {
            return removed.Error;
        }

        await db.SaveChangesAsync(cancellationToken);

        // An order shows the picture she ordered by, for as long as there is the order (011).
        var url = removed.Value.Url;
        if (!await db.OrderItems.AnyAsync(item => item.ProductId == product.Id && item.ImageUrl == url, cancellationToken))
        {
            cleanup.Queue([.. removed.Value.StoredWidths.Select(width => ProductImagePaths.Of(removed.Value.StorageKey, width))]);
        }

        return ProductView.Of(product, showCost: true);
    }
}

/// <summary>Where each width of a product picture is stored.</summary>
public static class ProductImagePaths
{
    public static string Of(string storageKey, int width) =>
        FormattableString.Invariant($"{storageKey}-{width}.webp");
}
