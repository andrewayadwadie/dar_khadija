using DarKhadija.Application.Reviews.Storefront;
using DarKhadija.Application.Storefront.Products;
using DarKhadija.Domain.Settings;

namespace DarKhadija.Application.Storefront.Home;

public sealed record HomeView(IReadOnlyList<HomeSectionContent> Sections);

/// <summary>Only the fields used by this section are populated.</summary>
public sealed record HomeSectionContent(
    HomeSectionType Type, string? Title, string? Subtitle, string? ImageUrl, string? ButtonText, string? ButtonLink,
    IReadOnlyList<ProductCardView>? Products = null, IReadOnlyList<HomeCategoryRow>? Rows = null, IReadOnlyList<HomeCategoryTile>? Tiles = null,
    IReadOnlyList<PublicReview>? Reviews = null);

public sealed record HomeCategory(int Id, string Slug, string Name);

public sealed record HomeCategoryRow(HomeCategory Category, IReadOnlyList<ProductCardView> Products, int Total);

public sealed record HomeCategoryTile(int Id, string Slug, string Name, string? ImageUrl, int Total);
