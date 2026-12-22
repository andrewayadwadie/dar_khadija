using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Catalog.Products;

/// <summary>One product for the editor; the cost price only when <paramref name="ShowCost"/> (FR-004).</summary>
public sealed record GetProduct(int Id, bool ShowCost) : IQuery<ProductView>;

/// <summary>Adds a draft at the end of its category, with one variant without options (FR-004).</summary>
public sealed record CreateProduct(
    string? NameAr, string? NameEn, string? Slug,
    string? ShortDescriptionAr, string? ShortDescriptionEn, string? DescriptionHtmlAr, string? DescriptionHtmlEn,
    int CategoryId, int ProductTypeId, int AgeGroupId, int? MaterialId, int? FitId, int? SeasonId,
    decimal Price, decimal? CompareAtPrice, decimal? CostPrice, DateOnly? NewUntil,
    string? CareAr, string? CareEn, string? ModelInfoAr, string? ModelInfoEn, string? VideoUrl, int? WeightGrams,
    string? SearchKeywordsAr, string? SearchKeywordsEn,
    string? SeoTitleAr, string? SeoTitleEn, string? SeoDescriptionAr, string? SeoDescriptionEn,
    IReadOnlyList<int>? TagIds, IReadOnlyList<int>? OccasionIds)
    : ICommand<ProductView>, IProductFields;

/// <summary>
/// Replaces the form's fields when nobody changed the product since <paramref name="RowVersion"/> (FR-012).
/// Moved to another category, it goes to the end of that category.
/// </summary>
public sealed record UpdateProduct(
    int Id, string RowVersion,
    string? NameAr, string? NameEn, string? Slug,
    string? ShortDescriptionAr, string? ShortDescriptionEn, string? DescriptionHtmlAr, string? DescriptionHtmlEn,
    int CategoryId, int ProductTypeId, int AgeGroupId, int? MaterialId, int? FitId, int? SeasonId,
    decimal Price, decimal? CompareAtPrice, decimal? CostPrice, DateOnly? NewUntil,
    string? CareAr, string? CareEn, string? ModelInfoAr, string? ModelInfoEn, string? VideoUrl, int? WeightGrams,
    string? SearchKeywordsAr, string? SearchKeywordsEn,
    string? SeoTitleAr, string? SeoTitleEn, string? SeoDescriptionAr, string? SeoDescriptionEn,
    IReadOnlyList<int>? TagIds, IReadOnlyList<int>? OccasionIds)
    : ICommand<ProductView>, IProductFields, IPublicChange
{
    IReadOnlyCollection<string> IPublicChange.ChangedTags =>
        [CacheTags.Catalog, CacheTags.Product(Id), CacheTags.Category(CategoryId), CacheTags.BestSellers];
}

/// <summary>Shows it to shoppers when nothing FR-010 asks for is missing.</summary>
public sealed record PublishProduct(int Id) : ICommand<ProductView>, IPublicChange
{
    IReadOnlyCollection<string> IPublicChange.ChangedTags => ProductTags.Of(Id);
}

/// <summary>Hides it from shoppers (deactivating a product archives it).</summary>
public sealed record ArchiveProduct(int Id) : ICommand<ProductView>, IPublicChange
{
    IReadOnlyCollection<string> IPublicChange.ChangedTags => ProductTags.Of(Id);
}

/// <summary>Marks it deleted; its slug is free again and its orders keep pointing to it.</summary>
public sealed record DeleteProduct(int Id) : ICommand<Unit>, IPublicChange
{
    IReadOnlyCollection<string> IPublicChange.ChangedTags => ProductTags.Of(Id);
}

/// <summary>The cached reads a product change can touch, besides its category, which `catalog` covers.</summary>
internal static class ProductTags
{
    public static IReadOnlyCollection<string> Of(int id) => [CacheTags.Catalog, CacheTags.Product(id), CacheTags.BestSellers];
}

/// <summary>The fields shared by adding and changing, so both are checked the same way.</summary>
internal interface IProductFields
{
    string? NameAr { get; }

    string? NameEn { get; }

    string? Slug { get; }

    string? ShortDescriptionAr { get; }

    string? ShortDescriptionEn { get; }

    string? DescriptionHtmlAr { get; }

    string? DescriptionHtmlEn { get; }

    int CategoryId { get; }

    int ProductTypeId { get; }

    int AgeGroupId { get; }

    int? MaterialId { get; }

    int? FitId { get; }

    int? SeasonId { get; }

    decimal Price { get; }

    decimal? CompareAtPrice { get; }

    decimal? CostPrice { get; }

    DateOnly? NewUntil { get; }

    string? CareAr { get; }

    string? CareEn { get; }

    string? ModelInfoAr { get; }

    string? ModelInfoEn { get; }

    string? VideoUrl { get; }

    int? WeightGrams { get; }

    string? SearchKeywordsAr { get; }

    string? SearchKeywordsEn { get; }

    string? SeoTitleAr { get; }

    string? SeoTitleEn { get; }

    string? SeoDescriptionAr { get; }

    string? SeoDescriptionEn { get; }

    IReadOnlyList<int>? TagIds { get; }

    IReadOnlyList<int>? OccasionIds { get; }
}

internal abstract class ProductFieldsValidator<T> : AbstractValidator<T>
    where T : IProductFields
{
    /// <summary>Well above any dress; an amount past it is a typing slip.</summary>
    public const decimal MaxPrice = 10_000_000m;

    public const int MaxLinks = 50;

    protected ProductFieldsValidator()
    {
        RuleFor(product => product.NameAr).MaximumLength(Product.MaxNameLength);
        RuleFor(product => product.NameEn).MaximumLength(Product.MaxNameLength);
        RuleFor(product => product.Slug)
            .Must(slug => string.IsNullOrWhiteSpace(slug) || Domain.ValueObjects.Slug.Create(slug.Trim()).IsSuccess)
            .WithMessage("Use lower-case Latin letters, digits and single hyphens, at most 200.");
        RuleFor(product => product.ShortDescriptionAr).MaximumLength(Product.MaxShortDescriptionLength);
        RuleFor(product => product.ShortDescriptionEn).MaximumLength(Product.MaxShortDescriptionLength);
        RuleFor(product => product.DescriptionHtmlAr).MaximumLength(Product.MaxDescriptionLength);
        RuleFor(product => product.DescriptionHtmlEn).MaximumLength(Product.MaxDescriptionLength);
        RuleFor(product => product.CategoryId).GreaterThan(0);
        RuleFor(product => product.ProductTypeId).GreaterThan(0);
        RuleFor(product => product.AgeGroupId).GreaterThan(0);
        RuleFor(product => product.Price).InclusiveBetween(0, MaxPrice).PrecisionScale(18, 2, ignoreTrailingZeros: true);
        RuleFor(product => product.CompareAtPrice).InclusiveBetween(0, MaxPrice).PrecisionScale(18, 2, ignoreTrailingZeros: true);
        RuleFor(product => product.CostPrice).InclusiveBetween(0, MaxPrice).PrecisionScale(18, 2, ignoreTrailingZeros: true);
        RuleFor(product => product.CareAr).MaximumLength(Product.MaxCareLength);
        RuleFor(product => product.CareEn).MaximumLength(Product.MaxCareLength);
        RuleFor(product => product.ModelInfoAr).MaximumLength(Product.MaxModelInfoLength);
        RuleFor(product => product.ModelInfoEn).MaximumLength(Product.MaxModelInfoLength);
        RuleFor(product => product.VideoUrl).OptionalWebAddress();
        RuleFor(product => product.WeightGrams).InclusiveBetween(1, Product.MaxWeightGrams);
        RuleFor(product => product.SearchKeywordsAr).MaximumLength(Product.MaxKeywordsLength);
        RuleFor(product => product.SearchKeywordsEn).MaximumLength(Product.MaxKeywordsLength);
        RuleFor(product => product.SeoTitleAr).MaximumLength(Product.MaxSeoTitleLength);
        RuleFor(product => product.SeoTitleEn).MaximumLength(Product.MaxSeoTitleLength);
        RuleFor(product => product.SeoDescriptionAr).MaximumLength(Product.MaxSeoDescriptionLength);
        RuleFor(product => product.SeoDescriptionEn).MaximumLength(Product.MaxSeoDescriptionLength);
        RuleFor(product => product.TagIds).Must(ids => ids is null || ids.Count <= MaxLinks)
            .WithMessage($"Pick at most {MaxLinks}.");
        RuleFor(product => product.OccasionIds).Must(ids => ids is null || ids.Count <= MaxLinks)
            .WithMessage($"Pick at most {MaxLinks}.");
    }
}

internal sealed class CreateProductValidator : ProductFieldsValidator<CreateProduct>;

internal sealed class UpdateProductValidator : ProductFieldsValidator<UpdateProduct>
{
    public UpdateProductValidator() => RuleFor(product => product.RowVersion).RowVersion();
}

internal sealed class GetProductHandler(IAppDbContext db) : IQueryHandler<GetProduct, ProductView>
{
    public async Task<Result<ProductView>> HandleAsync(GetProduct query, CancellationToken cancellationToken) =>
        await ProductStore.Whole(db.Products.AsNoTracking()).FirstOrDefaultAsync(product => product.Id == query.Id, cancellationToken)
            is { } found
            ? ProductView.Of(found, query.ShowCost)
            : CatalogErrors.ProductNotFound;
}

internal sealed class CreateProductHandler(IAppDbContext db, IHtmlSanitizer sanitizer) : ICommandHandler<CreateProduct, ProductView>
{
    public async Task<Result<ProductView>> HandleAsync(CreateProduct command, CancellationToken cancellationToken)
    {
        var store = new ProductStore(db);
        var linked = await store.CheckLinksAsync(command, cancellationToken);
        if (linked.IsFailure)
        {
            return linked.Error;
        }

        var slug = await store.ChooseSlugAsync(null, command, cancellationToken);
        if (slug.IsFailure)
        {
            return slug.Error;
        }

        var created = Product.Create(
            ProductStore.Content(command, sanitizer), slug.Value, ProductStore.Prices(command),
            await store.NextPlaceAsync(command.CategoryId, cancellationToken));
        if (created.IsFailure)
        {
            return created.Error;
        }

        var product = created.Value;
        await ProductSearch.RebuildAsync(db, [product], cancellationToken);
        db.Products.Add(product);
        await db.SaveChangesAsync(cancellationToken);

        // The SKU is made from the id, which the first save gave.
        product.AssignMissingSkus(new Dictionary<int, string>(), new Dictionary<int, string>());
        await db.SaveChangesAsync(cancellationToken);
        return ProductView.Of(product, showCost: true);
    }
}

internal sealed class UpdateProductHandler(IAppDbContext db, IHtmlSanitizer sanitizer) : ICommandHandler<UpdateProduct, ProductView>
{
    public async Task<Result<ProductView>> HandleAsync(UpdateProduct command, CancellationToken cancellationToken)
    {
        var store = new ProductStore(db);
        var found = await store.ForChangeAsync(command.Id, command.RowVersion, cancellationToken);
        if (found.IsFailure)
        {
            return found.Error;
        }

        var product = found.Value;
        var linked = await store.CheckLinksAsync(command, cancellationToken);
        if (linked.IsFailure)
        {
            return linked.Error;
        }

        var slug = await store.ChooseSlugAsync(product.Id, command, cancellationToken, product.Slug);
        if (slug.IsFailure)
        {
            return slug.Error;
        }

        var old = product.Slug;
        var place = command.CategoryId == product.CategoryId
            ? product.DisplayOrder
            : await store.NextPlaceAsync(command.CategoryId, cancellationToken);
        var changed = product.Change(ProductStore.Content(command, sanitizer), slug.Value, ProductStore.Prices(command), place);
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        await ProductSearch.RebuildAsync(db, [product], cancellationToken);
        await db.MovedAsync(SlugOwner.Product, product.Id, old, slug.Value, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        return ProductView.Of(product, showCost: true);
    }
}

internal sealed class PublishProductHandler(IAppDbContext db, IClock clock) : ICommandHandler<PublishProduct, ProductView>
{
    public async Task<Result<ProductView>> HandleAsync(PublishProduct command, CancellationToken cancellationToken)
    {
        var product = await ProductStore.Whole(db.Products).FirstOrDefaultAsync(found => found.Id == command.Id, cancellationToken);
        if (product is null)
        {
            return CatalogErrors.ProductNotFound;
        }

        var published = product.Publish(clock.UtcNow);
        if (published.IsFailure)
        {
            return published.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return ProductView.Of(product, showCost: true);
    }
}

internal sealed class ArchiveProductHandler(IAppDbContext db) : ICommandHandler<ArchiveProduct, ProductView>
{
    public async Task<Result<ProductView>> HandleAsync(ArchiveProduct command, CancellationToken cancellationToken)
    {
        var product = await ProductStore.Whole(db.Products).FirstOrDefaultAsync(found => found.Id == command.Id, cancellationToken);
        if (product is null)
        {
            return CatalogErrors.ProductNotFound;
        }

        product.Archive();
        await db.SaveChangesAsync(cancellationToken);
        return ProductView.Of(product, showCost: true);
    }
}

internal sealed class DeleteProductHandler(IAppDbContext db) : ICommandHandler<DeleteProduct, Unit>
{
    public async Task<Result<Unit>> HandleAsync(DeleteProduct command, CancellationToken cancellationToken)
    {
        var product = await db.Products.FirstOrDefaultAsync(found => found.Id == command.Id, cancellationToken);
        if (product is null)
        {
            return CatalogErrors.ProductNotFound;
        }

        // The product stays, so nothing else would remove its words. They are not audited.
        await db.ProductSearchTerms.Where(term => term.ProductId == product.Id).ExecuteDeleteAsync(cancellationToken);
        db.Products.Remove(product); // Marked deleted, not removed: orders (010) point to its variants.
        await db.SaveChangesAsync(cancellationToken);
        return default(Unit);
    }
}

/// <summary>Reads shared by the product, variant and picture commands.</summary>
internal sealed class ProductStore(IAppDbContext db)
{
    /// <summary>With its variants, pictures, tags and occasions.</summary>
    public static IQueryable<Product> Whole(IQueryable<Product> products) => products
        .Include(product => product.Variants)
        .Include(product => product.Images)
        .Include("_tags")
        .Include("_occasions");

    /// <summary>Tracked and whole, refused when someone changed it since <paramref name="version"/> was read.</summary>
    public async Task<Result<Product>> ForChangeAsync(int id, string version, CancellationToken cancellationToken)
    {
        var product = await Whole(db.Products).FirstOrDefaultAsync(found => found.Id == id, cancellationToken);
        if (product is null)
        {
            return CatalogErrors.ProductNotFound;
        }

        var current = product.CheckVersion(Convert.FromHexString(version));
        return current.IsSuccess ? product : current.Error;
    }

    /// <summary>Every lookup it points to exists; the field named says which one does not.</summary>
    public async Task<Result> CheckLinksAsync(IProductFields fields, CancellationToken cancellationToken)
    {
        if (!await db.Categories.AnyAsync(category => category.Id == fields.CategoryId, cancellationToken))
        {
            return CatalogErrors.Invalid("categoryId", "There is no such category.");
        }

        if (!await db.ProductTypes.AnyAsync(type => type.Id == fields.ProductTypeId, cancellationToken))
        {
            return CatalogErrors.Invalid("productTypeId", "There is no such product type.");
        }

        if (!await db.AgeGroups.AnyAsync(age => age.Id == fields.AgeGroupId, cancellationToken))
        {
            return CatalogErrors.Invalid("ageGroupId", "There is no such age group.");
        }

        if (fields.MaterialId is { } material && !await db.Materials.AnyAsync(found => found.Id == material, cancellationToken))
        {
            return CatalogErrors.Invalid("materialId", "There is no such material.");
        }

        if (fields.FitId is { } fit && !await db.Fits.AnyAsync(found => found.Id == fit, cancellationToken))
        {
            return CatalogErrors.Invalid("fitId", "There is no such fit.");
        }

        if (fields.SeasonId is { } season && !await db.Seasons.AnyAsync(found => found.Id == season, cancellationToken))
        {
            return CatalogErrors.Invalid("seasonId", "There is no such season.");
        }

        var tags = (fields.TagIds ?? []).Distinct().ToList();
        if (await db.Tags.CountAsync(tag => tags.Contains(tag.Id), cancellationToken) != tags.Count)
        {
            return CatalogErrors.Invalid("tagIds", "There is no such tag.");
        }

        var occasions = (fields.OccasionIds ?? []).Distinct().ToList();
        return await db.Occasions.CountAsync(occasion => occasions.Contains(occasion.Id), cancellationToken) != occasions.Count
            ? CatalogErrors.Invalid("occasionIds", "There is no such occasion.")
            : Result.Success();
    }

    public async Task<int> NextPlaceAsync(int categoryId, CancellationToken cancellationToken) =>
        (await db.Products.Where(product => product.CategoryId == categoryId)
            .MaxAsync(product => (int?)product.DisplayOrder, cancellationToken) ?? 0) + 1;

    /// <summary>Unique among products; an old slug of another product counts as taken (FR-011).</summary>
    public Task<Result<Slug>> ChooseSlugAsync(
        int? exceptId, IProductFields fields, CancellationToken cancellationToken, Slug? current = null) =>
        ChooseSlugAsync(exceptId, fields.Slug, fields.NameEn, fields.NameAr, cancellationToken, current);

    /// <inheritdoc cref="ChooseSlugAsync(int?, IProductFields, CancellationToken, Slug?)"/>
    public Task<Result<Slug>> ChooseSlugAsync(
        int? exceptId, string? typed, string? nameEn, string? nameAr, CancellationToken cancellationToken, Slug? current = null) =>
        db.ChooseAsync(SlugOwner.Product, exceptId, typed, nameEn, nameAr, (candidates, token) => db.Products
            .Where(product => product.Id != exceptId && candidates.Contains(product.Slug))
            .Select(product => product.Slug)
            .ToListAsync(token), cancellationToken,
            candidate => SlugRules.CanAssignToProduct(candidate, string.IsNullOrWhiteSpace(typed) ? null : current));

    /// <summary>Only for fields the validator accepted. Both descriptions pass the sanitiser on every save.</summary>
    public static ProductContent Content(IProductFields fields, IHtmlSanitizer sanitizer) => new(
        fields.NameAr, fields.NameEn, fields.ShortDescriptionAr, fields.ShortDescriptionEn,
        Clean(fields.DescriptionHtmlAr, sanitizer), Clean(fields.DescriptionHtmlEn, sanitizer),
        fields.CategoryId, fields.ProductTypeId, fields.AgeGroupId, fields.MaterialId, fields.FitId, fields.SeasonId,
        fields.CareAr, fields.CareEn, fields.ModelInfoAr, fields.ModelInfoEn,
        SettingsRules.ValueOrNull(fields.VideoUrl, WebAddress.Create), fields.NewUntil, fields.WeightGrams,
        fields.SearchKeywordsAr, fields.SearchKeywordsEn,
        fields.SeoTitleAr, fields.SeoTitleEn, fields.SeoDescriptionAr, fields.SeoDescriptionEn,
        [.. (fields.TagIds ?? []).Distinct()], [.. (fields.OccasionIds ?? []).Distinct()]);

    /// <inheritdoc cref="Content"/>
    public static ProductPrices Prices(IProductFields fields) => new(
        Money.Create(fields.Price).Value,
        fields.CompareAtPrice is { } compareAt ? Money.Create(compareAt).Value : null,
        fields.CostPrice is { } cost ? Money.Create(cost).Value : null);

    private static string? Clean(string? html, IHtmlSanitizer sanitizer) =>
        string.IsNullOrWhiteSpace(html) ? null : sanitizer.Clean(html);
}
