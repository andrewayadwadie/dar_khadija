using DarKhadija.Domain.Catalog;

namespace DarKhadija.Application.Catalog.Categories;

/// <summary>Everything about one category, for the edit drawer.</summary>
public sealed record CategoryView(
    int Id, int? ParentId, string NameAr, string NameEn, string Slug,
    string? DescriptionAr, string? DescriptionEn, string? ImageUrl, string? BannerImageUrl,
    int DisplayOrder, bool ShowOnHome, int HomeProductsCount, bool IsActive,
    string? SeoTitleAr, string? SeoTitleEn, string? SeoDescriptionAr, string? SeoDescriptionEn)
{
    internal static CategoryView Of(Category category) => new(
        category.Id, category.ParentId, category.Name.Ar, category.Name.En, category.Slug.Value,
        category.Description?.Ar, category.Description?.En, category.ImageUrl?.Value, category.BannerImageUrl?.Value,
        category.DisplayOrder, category.ShowOnHome, category.HomeProductsCount, category.IsActive,
        category.SeoTitle?.Ar, category.SeoTitle?.En, category.SeoDescription?.Ar, category.SeoDescription?.En);
}

/// <summary>One category in the tree, with its children in order (top categories only have any).</summary>
public sealed record CategoryNode(
    int Id, string NameAr, string NameEn, string Slug, string? ImageUrl,
    int DisplayOrder, bool ShowOnHome, bool IsActive, int ProductCount, IReadOnlyList<CategoryNode> Children);

/// <summary>What the dashboard sends to add or change a category. An empty slug is made from the English name.</summary>
public sealed record CategoryBody(
    string? NameAr, string? NameEn, string? Slug, int? ParentId,
    string? DescriptionAr, string? DescriptionEn, string? ImageUrl, string? BannerImageUrl,
    bool ShowOnHome, int? HomeProductsCount, bool IsActive,
    string? SeoTitleAr, string? SeoTitleEn, string? SeoDescriptionAr, string? SeoDescriptionEn)
{
    public CreateCategory ToCreate() => new(
        NameAr, NameEn, Slug, ParentId, DescriptionAr, DescriptionEn, ImageUrl, BannerImageUrl,
        ShowOnHome, HomeProductsCount, SeoTitleAr, SeoTitleEn, SeoDescriptionAr, SeoDescriptionEn);

    public UpdateCategory ToUpdate(int id) => new(
        id, NameAr, NameEn, Slug, ParentId, DescriptionAr, DescriptionEn, ImageUrl, BannerImageUrl,
        ShowOnHome, HomeProductsCount, IsActive, SeoTitleAr, SeoTitleEn, SeoDescriptionAr, SeoDescriptionEn);
}

/// <summary>Where one category goes after a drag: its parent (none for the top) and its place there.</summary>
public sealed record CategoryOrderItem(int Id, int? ParentId, int DisplayOrder);
