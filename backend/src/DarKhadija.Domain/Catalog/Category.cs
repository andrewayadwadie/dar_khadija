using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Catalog;

/// <summary>The fields of a category besides its name, slug and place in the tree.</summary>
/// <param name="HomeProductsCount">How many products its row on the home page shows: 4 to 24.</param>
public sealed record CategoryDetails(
    LocalizedText? Description, WebAddress? ImageUrl, WebAddress? BannerImageUrl,
    bool ShowOnHome, int HomeProductsCount, LocalizedText? SeoTitle, LocalizedText? SeoDescription);

/// <summary>
/// A shop section such as Dresses, with at most one level of children (FR-001, FR-002). An inactive category
/// hides itself, its children and all their products from shoppers (FR-001a). Deleting only marks it.
/// </summary>
public sealed class Category : AuditableEntity<int>, IAudited, IOrdered, ISoftDelete
{
    public const int MaxNameLength = 80;
    public const int MaxDescriptionLength = 1000;
    public const int MaxSeoTitleLength = 70;
    public const int MaxSeoDescriptionLength = 200;
    public const int DefaultHomeProductsCount = 8;
    public const int MinHomeProductsCount = 4;
    public const int MaxHomeProductsCount = 24;

    private Category()
    {
    }

    private Category(LocalizedText name, Slug slug, int? parentId, int displayOrder)
    {
        Name = name;
        Slug = slug;
        ParentId = parentId;
        DisplayOrder = displayOrder;
        IsActive = true;
    }

    public int? ParentId { get; private set; }

    public LocalizedText Name { get; private set; } = null!;

    public Slug Slug { get; private set; } = null!;

    public LocalizedText? Description { get; private set; }

    public WebAddress? ImageUrl { get; private set; }

    public WebAddress? BannerImageUrl { get; private set; }

    /// <summary>Its place among the categories with the same parent.</summary>
    public int DisplayOrder { get; private set; }

    public bool ShowOnHome { get; private set; }

    public int HomeProductsCount { get; private set; } = DefaultHomeProductsCount;

    public bool IsActive { get; private set; }

    public bool IsDeleted { get; private set; }

    public LocalizedText? SeoTitle { get; private set; }

    public LocalizedText? SeoDescription { get; private set; }

    public static Result<Category> Create(
        LocalizedText name, Slug slug, Category? parent, int displayOrder, CategoryDetails details)
    {
        ArgumentNullException.ThrowIfNull(name);
        ArgumentNullException.ThrowIfNull(slug);
        if (parent is { ParentId: not null })
        {
            return CatalogErrors.CategoryDepthExceeded;
        }

        var category = new Category(name, slug, parent?.Id, displayOrder);
        var detailed = category.Apply(details);
        return detailed.IsFailure ? detailed.Error : category;
    }

    public Result Change(LocalizedText name, Slug slug, CategoryDetails details)
    {
        ArgumentNullException.ThrowIfNull(name);
        ArgumentNullException.ThrowIfNull(slug);
        var detailed = Apply(details);
        if (detailed.IsFailure)
        {
            return detailed;
        }

        Name = name;
        Slug = slug;
        return Result.Success();
    }

    /// <summary>
    /// Moves it to the top (<paramref name="parent"/> null) or under a top category. One that has children
    /// stays at the top, so the tree never gets a third level.
    /// </summary>
    public Result Reparent(Category? parent, bool hasChildren)
    {
        if (parent is null)
        {
            ParentId = null;
            return Result.Success();
        }

        if (ReferenceEquals(parent, this) || (Id != 0 && parent.Id == Id))
        {
            return CatalogErrors.Invalid("parentId", "A category cannot be inside itself.");
        }

        if (parent.ParentId is not null || hasChildren)
        {
            return CatalogErrors.CategoryDepthExceeded;
        }

        ParentId = parent.Id;
        return Result.Success();
    }

    public void SetActive(bool isActive) => IsActive = isActive;

    /// <summary>Only for <see cref="CategoryTree.Arrange"/>, which has checked the depth of the whole tree.</summary>
    internal void PlaceUnder(int? parentId) => ParentId = parentId;

    public void MoveTo(int position) => DisplayOrder = position;

    private Result Apply(CategoryDetails details)
    {
        ArgumentNullException.ThrowIfNull(details);
        if (details.HomeProductsCount is < MinHomeProductsCount or > MaxHomeProductsCount)
        {
            return CatalogErrors.Invalid(
                "homeProductsCount", $"Show {MinHomeProductsCount} to {MaxHomeProductsCount} products on the home page.");
        }

        Description = details.Description;
        ImageUrl = details.ImageUrl;
        BannerImageUrl = details.BannerImageUrl;
        ShowOnHome = details.ShowOnHome;
        HomeProductsCount = details.HomeProductsCount;
        SeoTitle = details.SeoTitle;
        SeoDescription = details.SeoDescription;
        return Result.Success();
    }
}
