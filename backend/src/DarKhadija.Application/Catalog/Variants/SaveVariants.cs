using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Catalog.Products;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Catalog.Variants;

/// <summary>One cell of the matrix. An empty SKU is made from the product id, colour and size.</summary>
public sealed record VariantRowInput(int? ColorId, int? SizeId, string? Sku, int StockQuantity, bool IsActive);

/// <summary>
/// Replaces the colour × size matrix (FR-005): one row for each chosen pair, or the one row without either.
/// Every stock change is recorded as a Correction (FR-009). Refused when the product changed since
/// <paramref name="RowVersion"/> was read (FR-012).
/// </summary>
public sealed record SaveVariants(
    int ProductId, string RowVersion, IReadOnlyList<int>? ColorIds, IReadOnlyList<int>? SizeIds,
    IReadOnlyList<VariantRowInput>? Rows)
    : ICommand<ProductView>, IPublicChange
{
    IReadOnlyCollection<string> IPublicChange.ChangedTags => ProductTags.Of(ProductId);
}

/// <summary>The body of PUT /products/{id}/variants.</summary>
public sealed record SaveVariantsBody(
    string? RowVersion, IReadOnlyList<int>? ColorIds, IReadOnlyList<int>? SizeIds, IReadOnlyList<VariantRowInput>? Rows)
{
    public SaveVariants ToCommand(int productId) => new(productId, RowVersion ?? "", ColorIds, SizeIds, Rows);
}

internal sealed class SaveVariantsValidator : AbstractValidator<SaveVariants>
{
    /// <summary>Enough for every colour and size a dress comes in.</summary>
    public const int MaxRows = 400;

    public SaveVariantsValidator()
    {
        RuleFor(command => command.RowVersion).RowVersion();
        RuleFor(command => command.Rows).NotNull().Must(rows => rows is null || rows.Count is > 0 and <= MaxRows)
            .WithMessage($"Send between 1 and {MaxRows} rows.");
        RuleFor(command => command.ColorIds).Must(ids => ids is null || ids.Distinct().Count() == ids.Count)
            .WithMessage("Pick each colour once.");
        RuleFor(command => command.SizeIds).Must(ids => ids is null || ids.Distinct().Count() == ids.Count)
            .WithMessage("Pick each size once.");
        RuleForEach(command => command.Rows).ChildRules(row =>
        {
            row.RuleFor(input => input.Sku).MaximumLength(ProductVariant.MaxSkuLength)
                .Matches("^[A-Za-z0-9-]*$").WithMessage("Use Latin letters, digits and hyphens.");

            // A negative quantity is left to the domain, which answers STOCK_NEGATIVE.
        });
    }
}

internal sealed class SaveVariantsHandler(IAppDbContext db, ICurrentAdmin current) : ICommandHandler<SaveVariants, ProductView>
{
    public async Task<Result<ProductView>> HandleAsync(SaveVariants command, CancellationToken cancellationToken)
    {
        var found = await new ProductStore(db).ForChangeAsync(command.ProductId, command.RowVersion, cancellationToken);
        if (found.IsFailure)
        {
            return found.Error;
        }

        var product = found.Value;
        var colorIds = command.ColorIds ?? [];
        var sizeIds = command.SizeIds ?? [];
        var colors = await db.Colors.AsNoTracking().Where(color => colorIds.Contains(color.Id))
            .ToDictionaryAsync(color => color.Id, color => color.Slug.Value, cancellationToken);
        if (colors.Count != colorIds.Count)
        {
            return CatalogErrors.Invalid("colorIds", "There is no such colour.");
        }

        var sizes = await db.Sizes.AsNoTracking().Where(size => sizeIds.Contains(size.Id))
            .ToDictionaryAsync(size => size.Id, size => size.Code, cancellationToken);
        if (sizes.Count != sizeIds.Count)
        {
            return CatalogErrors.Invalid("sizeIds", "There is no such size.");
        }

        var saved = product.SetVariants(
            colors, sizes,
            [.. command.Rows!.Select(row => new VariantRow(row.ColorId, row.SizeId, row.Sku, row.StockQuantity, row.IsActive))],
            current.Id);
        if (saved.IsFailure)
        {
            return saved.Error;
        }

        // SKUs are unique in the whole shop, not only in this product.
        var skus = product.Variants.Where(variant => variant.Sku is not null).Select(variant => variant.Sku!).ToList();
        if (await db.ProductVariants.AnyAsync(
                variant => variant.ProductId != product.Id && variant.Sku != null && skus.Contains(variant.Sku), cancellationToken))
        {
            return CatalogErrors.SkuTaken;
        }

        await ProductSearch.RebuildAsync(db, [product], cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        return ProductView.Of(product, showCost: true);
    }
}
