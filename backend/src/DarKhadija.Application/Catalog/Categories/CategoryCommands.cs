using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog.Products;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Catalog.Categories;

/// <summary>The whole tree for the dashboard, inactive categories included, in order.</summary>
public sealed record ListCategoryTree : IQuery<IReadOnlyList<CategoryNode>>;

public sealed record GetCategory(int Id) : IQuery<CategoryView>;

/// <summary>Adds an active category at the end of its parent's list (of the top, with no parent).</summary>
public sealed record CreateCategory(
    string? NameAr, string? NameEn, string? Slug, int? ParentId,
    string? DescriptionAr, string? DescriptionEn, string? ImageUrl, string? BannerImageUrl,
    bool ShowOnHome, int? HomeProductsCount,
    string? SeoTitleAr, string? SeoTitleEn, string? SeoDescriptionAr, string? SeoDescriptionEn)
    : ICommand<CategoryView>, ICategoryFields, IPublicCatalogChange;

/// <summary>
/// Replaces a category's fields. A new parent puts it at the end of that parent's list; turning it off hides
/// it, its children and their products from shoppers (FR-001a).
/// </summary>
public sealed record UpdateCategory(
    int Id, string? NameAr, string? NameEn, string? Slug, int? ParentId,
    string? DescriptionAr, string? DescriptionEn, string? ImageUrl, string? BannerImageUrl,
    bool ShowOnHome, int? HomeProductsCount, bool IsActive,
    string? SeoTitleAr, string? SeoTitleEn, string? SeoDescriptionAr, string? SeoDescriptionEn)
    : ICommand<CategoryView>, ICategoryFields, IPublicChange
{
    /// <summary>
    /// Its own page, and the menus and listings. Pages of its children and products carry its tag too
    /// (005-007), so turning off a parent clears them as well.
    /// </summary>
    IReadOnlyCollection<string> IPublicChange.ChangedTags => [CacheTags.Catalog, CacheTags.Category(Id)];
}

/// <summary>Marks it deleted. Refused while it has child categories or products (FR-001a).</summary>
public sealed record DeleteCategory(int Id) : ICommand<Unit>, IPublicChange
{
    IReadOnlyCollection<string> IPublicChange.ChangedTags => [CacheTags.Catalog, CacheTags.Category(Id)];
}

/// <summary>Arranges the whole tree after a drag, or changes nothing (FR-002).</summary>
public sealed record ReorderCategories(IReadOnlyList<CategoryOrderItem> Items)
    : ICommand<IReadOnlyList<CategoryNode>>, IPublicCatalogChange;

/// <summary>The fields shared by adding and changing, so both are checked the same way.</summary>
internal interface ICategoryFields
{
    string? NameAr { get; }

    string? NameEn { get; }

    string? Slug { get; }

    string? DescriptionAr { get; }

    string? DescriptionEn { get; }

    string? ImageUrl { get; }

    string? BannerImageUrl { get; }

    bool ShowOnHome { get; }

    int? HomeProductsCount { get; }

    string? SeoTitleAr { get; }

    string? SeoTitleEn { get; }

    string? SeoDescriptionAr { get; }

    string? SeoDescriptionEn { get; }
}

internal abstract class CategoryFieldsValidator<T> : AbstractValidator<T>
    where T : ICategoryFields
{
    protected CategoryFieldsValidator(IFileStorage storage)
    {
        RuleFor(category => category.NameAr).NotEmpty().MaximumLength(Category.MaxNameLength);
        RuleFor(category => category.NameEn).NotEmpty().MaximumLength(Category.MaxNameLength);
        RuleFor(category => category.Slug)
            .Must(slug => string.IsNullOrWhiteSpace(slug) || Domain.ValueObjects.Slug.Create(slug.Trim()).IsSuccess)
            .WithMessage("Use lower-case Latin letters, digits and single hyphens, at most 200.");
        this.OptionalText(category => category.DescriptionAr, category => category.DescriptionEn, Category.MaxDescriptionLength);
        this.OptionalText(category => category.SeoTitleAr, category => category.SeoTitleEn, Category.MaxSeoTitleLength);
        this.OptionalText(
            category => category.SeoDescriptionAr, category => category.SeoDescriptionEn, Category.MaxSeoDescriptionLength);
        RuleFor(category => category.ImageUrl).OptionalPicture(storage);
        RuleFor(category => category.BannerImageUrl).OptionalPicture(storage);
        RuleFor(category => category.HomeProductsCount)
            .InclusiveBetween(Category.MinHomeProductsCount, Category.MaxHomeProductsCount);
    }
}

internal sealed class CreateCategoryValidator(IFileStorage storage) : CategoryFieldsValidator<CreateCategory>(storage);

internal sealed class UpdateCategoryValidator(IFileStorage storage) : CategoryFieldsValidator<UpdateCategory>(storage);

internal sealed class ReorderCategoriesValidator : AbstractValidator<ReorderCategories>
{
    public ReorderCategoriesValidator() => RuleFor(command => command.Items).NotNull();
}

internal sealed class ListCategoryTreeHandler(IAppDbContext db) : IQueryHandler<ListCategoryTree, IReadOnlyList<CategoryNode>>
{
    public async Task<Result<IReadOnlyList<CategoryNode>>> HandleAsync(ListCategoryTree query, CancellationToken cancellationToken) =>
        Result.Success(await TreeAsync(db, cancellationToken));

    internal static async Task<IReadOnlyList<CategoryNode>> TreeAsync(IAppDbContext db, CancellationToken cancellationToken)
    {
        var all = await db.Categories.AsNoTracking()
            .OrderBy(category => category.DisplayOrder).ThenBy(category => category.Id)
            .ToListAsync(cancellationToken);
        // Counted as the delete check counts, so the number on the row is the one the refusal gives.
        var counts = await db.Products.AsNoTracking()
            .GroupBy(product => product.CategoryId)
            .Select(group => new { group.Key, Count = group.Count() })
            .ToDictionaryAsync(entry => entry.Key, entry => entry.Count, cancellationToken);
        var children = all.Where(category => category.ParentId is not null).ToLookup(category => category.ParentId!.Value);
        return [.. all.Where(category => category.ParentId is null)
            .Select(top => Node(top, counts, [.. children[top.Id].Select(child => Node(child, counts, []))]))];
    }

    private static CategoryNode Node(Category category, Dictionary<int, int> counts, IReadOnlyList<CategoryNode> children) => new(
        category.Id, category.Name.Ar, category.Name.En, category.Slug.Value, category.ImageUrl?.Value,
        category.DisplayOrder, category.ShowOnHome, category.IsActive, counts.GetValueOrDefault(category.Id), children);
}

internal sealed class GetCategoryHandler(IAppDbContext db) : IQueryHandler<GetCategory, CategoryView>
{
    public async Task<Result<CategoryView>> HandleAsync(GetCategory query, CancellationToken cancellationToken) =>
        await db.Categories.AsNoTracking().FirstOrDefaultAsync(category => category.Id == query.Id, cancellationToken) is { } found
            ? CategoryView.Of(found)
            : CatalogErrors.CategoryNotFound;
}

internal sealed class CreateCategoryHandler(IAppDbContext db) : ICommandHandler<CreateCategory, CategoryView>
{
    public async Task<Result<CategoryView>> HandleAsync(CreateCategory command, CancellationToken cancellationToken)
    {
        var categories = new CategoryStore(db);
        var parent = await categories.ParentAsync(command.ParentId, cancellationToken);
        if (parent.IsFailure)
        {
            return parent.Error;
        }

        var slug = await categories.ChooseSlugAsync(null, command, cancellationToken);
        if (slug.IsFailure)
        {
            return slug.Error;
        }

        var created = Category.Create(
            CategoryStore.Name(command), slug.Value, parent.Value,
            await categories.NextPlaceAsync(command.ParentId, cancellationToken), CategoryStore.Details(command));
        if (created.IsFailure)
        {
            return created.Error;
        }

        db.Categories.Add(created.Value);
        await db.SaveChangesAsync(cancellationToken);
        return CategoryView.Of(created.Value);
    }
}

internal sealed class UpdateCategoryHandler(IAppDbContext db) : ICommandHandler<UpdateCategory, CategoryView>
{
    public async Task<Result<CategoryView>> HandleAsync(UpdateCategory command, CancellationToken cancellationToken)
    {
        var category = await db.Categories.FirstOrDefaultAsync(found => found.Id == command.Id, cancellationToken);
        if (category is null)
        {
            return CatalogErrors.CategoryNotFound;
        }

        var categories = new CategoryStore(db);
        if (command.ParentId != category.ParentId)
        {
            var parent = await categories.ParentAsync(command.ParentId, cancellationToken);
            if (parent.IsFailure)
            {
                return parent.Error;
            }

            var hasChildren = await db.Categories.AnyAsync(child => child.ParentId == category.Id, cancellationToken);
            var moved = category.Reparent(parent.Value, hasChildren);
            if (moved.IsFailure)
            {
                return moved.Error;
            }

            category.MoveTo(await categories.NextPlaceAsync(command.ParentId, cancellationToken));
        }

        var slug = await categories.ChooseSlugAsync(category.Id, command, cancellationToken);
        if (slug.IsFailure)
        {
            return slug.Error;
        }

        var old = category.Slug;
        var changed = category.Change(CategoryStore.Name(command), slug.Value, CategoryStore.Details(command));
        if (changed.IsFailure)
        {
            return changed.Error;
        }

        category.SetActive(command.IsActive);
        await db.MovedAsync(SlugOwner.Category, category.Id, old, slug.Value, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);

        // Its products are found by its name too; read again now that the new one is saved.
        await ProductSearch.RefreshAsync(db, ProductSearch.InCategory(category.Id), cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        return CategoryView.Of(category);
    }
}

internal sealed class DeleteCategoryHandler(IAppDbContext db) : ICommandHandler<DeleteCategory, Unit>
{
    public async Task<Result<Unit>> HandleAsync(DeleteCategory command, CancellationToken cancellationToken)
    {
        var category = await db.Categories.FirstOrDefaultAsync(found => found.Id == command.Id, cancellationToken);
        if (category is null)
        {
            return CatalogErrors.CategoryNotFound;
        }

        if (await db.Categories.AnyAsync(child => child.ParentId == category.Id, cancellationToken)
            || await db.Products.AnyAsync(product => product.CategoryId == category.Id, cancellationToken))
        {
            return CatalogErrors.CategoryHasProducts;
        }

        db.Categories.Remove(category); // Marked deleted, not removed.
        db.SizeGuides.RemoveRange(await db.SizeGuides.Where(guide => guide.CategoryId == category.Id).ToListAsync(cancellationToken));
        await db.SaveChangesAsync(cancellationToken);
        return default(Unit);
    }
}

internal sealed class ReorderCategoriesHandler(IAppDbContext db) : ICommandHandler<ReorderCategories, IReadOnlyList<CategoryNode>>
{
    public async Task<Result<IReadOnlyList<CategoryNode>>> HandleAsync(ReorderCategories command, CancellationToken cancellationToken)
    {
        var all = await db.Categories.ToListAsync(cancellationToken);
        var arranged = CategoryTree.Arrange(
            all, [.. command.Items.Select(item => new CategoryPosition(item.Id, item.ParentId, item.DisplayOrder))]);
        if (arranged.IsFailure)
        {
            return arranged.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return Result.Success(await ListCategoryTreeHandler.TreeAsync(db, cancellationToken));
    }
}

/// <summary>Reads shared by the category commands.</summary>
internal sealed class CategoryStore(IAppDbContext db)
{
    /// <summary>No parent, or an existing top category: a child can't have children.</summary>
    public async Task<Result<Category?>> ParentAsync(int? parentId, CancellationToken cancellationToken)
    {
        if (parentId is null)
        {
            return Result.Success<Category?>(null);
        }

        var parent = await db.Categories.AsNoTracking().FirstOrDefaultAsync(found => found.Id == parentId, cancellationToken);
        return parent is null
            ? CatalogErrors.Invalid("parentId", "There is no such category.")
            : Result.Success<Category?>(parent);
    }

    public async Task<int> NextPlaceAsync(int? parentId, CancellationToken cancellationToken) =>
        (await db.Categories.Where(category => category.ParentId == parentId)
            .MaxAsync(category => (int?)category.DisplayOrder, cancellationToken) ?? 0) + 1;

    /// <summary>Unique among categories; an old slug of another category counts as taken (FR-011).</summary>
    public Task<Result<Slug>> ChooseSlugAsync(int? exceptId, ICategoryFields fields, CancellationToken cancellationToken) =>
        db.ChooseAsync(SlugOwner.Category, exceptId, fields.Slug, fields.NameEn, fields.NameAr, (candidates, token) => db.Categories
            .Where(category => category.Id != exceptId && candidates.Contains(category.Slug))
            .Select(category => category.Slug)
            .ToListAsync(token), cancellationToken);

    /// <summary>Only for fields the validator accepted.</summary>
    public static LocalizedText Name(ICategoryFields fields) =>
        LocalizedText.Create(fields.NameAr, fields.NameEn, Category.MaxNameLength).Value;

    /// <inheritdoc cref="Name"/>
    public static CategoryDetails Details(ICategoryFields fields) => new(
        SettingsRules.TextOrNull(fields.DescriptionAr, fields.DescriptionEn, Category.MaxDescriptionLength),
        SettingsRules.ValueOrNull(fields.ImageUrl, WebAddress.Create),
        SettingsRules.ValueOrNull(fields.BannerImageUrl, WebAddress.Create),
        fields.ShowOnHome,
        fields.HomeProductsCount ?? Category.DefaultHomeProductsCount,
        SettingsRules.TextOrNull(fields.SeoTitleAr, fields.SeoTitleEn, Category.MaxSeoTitleLength),
        SettingsRules.TextOrNull(fields.SeoDescriptionAr, fields.SeoDescriptionEn, Category.MaxSeoDescriptionLength));
}
