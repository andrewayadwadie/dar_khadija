using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Categories;

public sealed record CategoryCrumb(int Id, string Slug, string Name);

public sealed record CategoryPageChild(int Id, string Slug, string Name, string? ImageUrl, int Total);

public sealed record CategorySeo(string? Title, string? Description);

/// <summary>What the category page shows above its products (006 FR-002). Totals count visible products, as in GET /categories.</summary>
public sealed record CategoryPageView(
    int Id, string Slug, string Name, string? Description, int Total,
    IReadOnlyList<CategoryCrumb> Breadcrumbs, IReadOnlyList<CategoryPageChild> Children, CategorySeo Seo);

/// <summary>Either the category or, for an old slug of a visible category, the slug it has now.</summary>
public sealed record CategoryPageAnswer(CategoryPageView? Category, string? RedirectTo);

public sealed record GetCategoryPage(Language Language, string Slug) : IQuery<CategoryPageAnswer>;

internal sealed class GetCategoryPageValidator : AbstractValidator<GetCategoryPage>
{
    public GetCategoryPageValidator() =>
        RuleFor(query => query.Slug).Must(slug => Slug.Create(slug).IsSuccess).WithMessage("Use the category's slug.");
}

internal sealed class GetCategoryPageHandler(IAppDbContext db, ICacheService cache)
    : IQueryHandler<GetCategoryPage, CategoryPageAnswer>
{
    public async Task<Result<CategoryPageAnswer>> HandleAsync(GetCategoryPage query, CancellationToken cancellationToken)
    {
        // Every category save sends `catalog`, which also covers a slug that is unknown now and taken later.
        var lang = query.Language == Language.En ? "en" : "ar";
        var found = await cache.GetOrCreateAsync(
            $"category-page:{query.Slug}:{lang}",
            token => ReadAsync(Slug.Create(query.Slug).Value, query.Language, token),
            [CacheTags.Catalog],
            cancellationToken);
        return found.Category is null && found.RedirectTo is null ? CatalogErrors.CategoryNotFound : found;
    }

    private async Task<CategoryPageAnswer> ReadAsync(Slug slug, Language language, CancellationToken cancellationToken)
    {
        var visible = db.Categories.AsNoTracking().VisibleToShoppers();
        var category = await visible.SingleOrDefaultAsync(category => category.Slug == slug, cancellationToken);
        if (category is null)
        {
            var current = await (
                from redirect in db.SlugRedirects.AsNoTracking()
                where redirect.Owner == SlugOwner.Category && redirect.OldSlug == slug
                join moved in visible on redirect.EntityId equals moved.Id
                select moved.Slug).FirstOrDefaultAsync(cancellationToken);
            return new CategoryPageAnswer(null, current?.Value);
        }

        var products = db.Products.AsNoTracking().VisibleToShoppers(db.Categories);
        var parent = category.ParentId is { } parentId
            ? await visible.SingleAsync(item => item.Id == parentId, cancellationToken)
            : null;
        var children = await visible.Where(child => child.ParentId == category.Id)
            .OrderBy(child => child.DisplayOrder).ThenBy(child => child.Id)
            .Select(child => new { Category = child, Total = products.Count(product => product.CategoryId == child.Id) })
            .ToListAsync(cancellationToken);
        var own = await products.CountAsync(product => product.CategoryId == category.Id, cancellationToken);

        List<CategoryCrumb> breadcrumbs = [.. new[] { parent, category }.OfType<Category>()
            .Select(item => new CategoryCrumb(item.Id, item.Slug.Value, item.Name.In(language)))];
        var view = new CategoryPageView(
            category.Id, category.Slug.Value, category.Name.In(language), Text(category.Description, language),
            own + children.Sum(child => child.Total), breadcrumbs,
            [.. children.Select(child => new CategoryPageChild(child.Category.Id, child.Category.Slug.Value,
                child.Category.Name.In(language), child.Category.ImageUrl?.Value, child.Total))],
            new CategorySeo(Text(category.SeoTitle, language), Text(category.SeoDescription, language)));
        return new CategoryPageAnswer(view, null);
    }

    private static string? Text(LocalizedText? text, Language language) =>
        text?.In(language) is { Length: > 0 } value ? value : null;
}
