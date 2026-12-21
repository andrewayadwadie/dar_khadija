using System.Text.Json.Serialization;
using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Products;

public sealed record GetVariantAvailability(Language Language, int ProductId) : IQuery<VariantAvailabilityView>;

public sealed record AvailableColor(int Id, string Name, string Hex, bool Available);

public sealed record AvailableSize(int Id, string Code, bool Available);

public sealed record VariantOptions(IReadOnlyList<AvailableColor> Colors, IReadOnlyList<AvailableSize> Sizes);

public sealed record VariantChoice(
    int Id, int? ColorId, int? SizeId, bool InStock,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] int? LowStockCount = null);

public sealed record VariantAvailabilityView(VariantOptions Options, IReadOnlyList<VariantChoice> Variants);

internal sealed class GetVariantAvailabilityValidator : AbstractValidator<GetVariantAvailability>
{
    public GetVariantAvailabilityValidator() => RuleFor(query => query.ProductId).GreaterThan(0);
}

internal sealed class GetVariantAvailabilityHandler(IAppDbContext db, ICacheService cache)
    : IQueryHandler<GetVariantAvailability, VariantAvailabilityView>
{
    public async Task<Result<VariantAvailabilityView>> HandleAsync(GetVariantAvailability query, CancellationToken cancellationToken)
    {
        var id = query.ProductId;
        var answer = await cache.GetOrCreateAsync(
            FormattableString.Invariant($"variant-availability:{id}:{query.Language}"),
            token => ReadAsync(query, token),
            [CacheTags.Product(id), CacheTags.Catalog, CacheTags.Settings],
            TimeSpan.FromMinutes(5),
            cancellationToken);
        return answer.Value is { } view ? view : CatalogErrors.ProductNotFound;
    }

    private async Task<AvailabilityLookup> ReadAsync(GetVariantAvailability query, CancellationToken cancellationToken)
    {
        var variants = await db.Products.AsNoTracking().VisibleToShoppers(db.Categories)
            .Where(product => product.Id == query.ProductId)
            .Select(product => product.Variants.Where(variant => variant.IsActive && !variant.IsRetired)
                .OrderBy(variant => variant.Id).ToList())
            .SingleOrDefaultAsync(cancellationToken);
        if (variants is null)
        {
            return new AvailabilityLookup(null);
        }

        var threshold = await db.SiteSettings.Select(settings => settings.LowStockThreshold).SingleAsync(cancellationToken);
        var choices = variants.Select(variant => new VariantChoice(
            variant.Id, variant.ColorId, variant.SizeId, variant.StockQuantity > 0, variant.LowStockCount(threshold))).ToList();
        var colorIds = choices.Select(choice => choice.ColorId).OfType<int>().ToHashSet();
        var sizeIds = choices.Select(choice => choice.SizeId).OfType<int>().ToHashSet();
        var availableColors = choices.Where(choice => choice.InStock).Select(choice => choice.ColorId).OfType<int>().ToHashSet();
        var availableSizes = choices.Where(choice => choice.InStock).Select(choice => choice.SizeId).OfType<int>().ToHashSet();
        var english = query.Language == Language.En;
        var colors = await db.Colors.Where(color => colorIds.Contains(color.Id))
            .OrderBy(color => color.DisplayOrder).ThenBy(color => color.Id)
            .Select(color => new AvailableColor(color.Id, english ? color.Name.En : color.Name.Ar, color.Hex, availableColors.Contains(color.Id)))
            .ToListAsync(cancellationToken);
        var sizes = await db.Sizes.Where(size => sizeIds.Contains(size.Id))
            .OrderBy(size => size.DisplayOrder).ThenBy(size => size.Id)
            .Select(size => new AvailableSize(size.Id, size.Code, availableSizes.Contains(size.Id)))
            .ToListAsync(cancellationToken);

        return new AvailabilityLookup(new VariantAvailabilityView(new VariantOptions(colors, sizes), choices));
    }

    private sealed record AvailabilityLookup(VariantAvailabilityView? Value);
}
