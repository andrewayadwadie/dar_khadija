using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Products;

public sealed record FacetOption(string Slug, string Name, int Count);

/// <param name="Parent">The main category's slug, for one that belongs to another.</param>
public sealed record FacetCategory(string Slug, string Name, int Count, string? Parent);

public sealed record FacetColor(string Slug, string Name, string Hex, int Count);

public sealed record FacetSize(string Code, int Count);

/// <summary>Whole pounds, at or outside the cheapest and the dearest product.</summary>
public sealed record FacetPrice(decimal Min, decimal Max);

/// <summary>What she can filter by, and how many products each choice would leave.</summary>
public sealed record ProductFacets(
    int Total, IReadOnlyList<FacetCategory> Categories, IReadOnlyList<FacetOption> Types, IReadOnlyList<FacetOption> Ages,
    IReadOnlyList<FacetColor> Colors, IReadOnlyList<FacetSize> Sizes, IReadOnlyList<FacetOption> Materials,
    IReadOnlyList<FacetOption> Occasions, IReadOnlyList<FacetOption> Seasons, IReadOnlyList<FacetOption> Fits,
    FacetPrice? Price, int InStock, int OnSale, int IsNew, int BestSeller, int Rating4plus);

/// <summary>
/// The counts beside the filters of a listing (008 FR-006). A group's counts use every filter except its own
/// choices, so she sees what another choice would give. An option nothing has is left out unless she chose it.
/// </summary>
public sealed record GetProductFacets(Language Language, ProductFilter Filter) : IQuery<ProductFacets>;

internal sealed class GetProductFacetsValidator : AbstractValidator<GetProductFacets>
{
    public GetProductFacetsValidator() => RuleFor(query => query.Filter).SetValidator(new ProductFilterValidator());
}

internal sealed class GetProductFacetsHandler(IAppDbContext db, ICacheService cache, ISearchService search, IClock clock)
    : IQueryHandler<GetProductFacets, ProductFacets>
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(5);

    /// <summary>The rating the drawer offers.</summary>
    private const int Stars = 4;

    public async Task<Result<ProductFacets>> HandleAsync(GetProductFacets query, CancellationToken cancellationToken)
    {
        var found = await ProductSelection.FindAsync(db, cache, clock, query.Filter, cancellationToken);
        if (found.IsFailure)
        {
            return found.Error;
        }

        // The count of new products depends on the day in Cairo, whether or not she chose New.
        var selection = found.Value;
        var lang = query.Language == Language.En ? "en" : "ar";
        return await cache.GetOrCreateAsync(
            $"products:facets:{selection.Hash(CairoTime.DateAt(clock.UtcNow))}:{lang}",
            token => ReadAsync(query, selection, token),
            selection.Tags,
            Lifetime,
            cancellationToken);
    }

    private async Task<ProductFacets> ReadAsync(GetProductFacets query, ProductSelection selection, CancellationToken cancellationToken)
    {
        var selected = await selection.LoadAsync(search, cancellationToken);
        var (filter, options, language) = (query.Filter, selected.Options, query.Language);

        // Every group she chose nothing in counts the same products, so those are read once.
        var read = new Dictionary<FilterGroup, IReadOnlyList<Row>>();
        async Task<IReadOnlyList<Row>> RowsAsync(FilterGroup except)
        {
            var key = selected.IsChosen(except) ? except : FilterGroup.None;
            if (!read.TryGetValue(key, out var rows))
            {
                read[key] = rows = await ReadRowsAsync(selected, key, cancellationToken);
            }

            return rows;
        }

        async Task<IReadOnlyList<FacetOption>> CountAsync(
            FilterGroup group, IReadOnlyList<FilterOption> offered, IReadOnlyList<string> chosen, Func<Row, int?> of) =>
            Options(offered, chosen, Counts(await RowsAsync(group), of), language);

        var all = await RowsAsync(FilterGroup.None);
        var colors = await ColorCountsAsync(selected, cancellationToken);
        var prices = (await RowsAsync(FilterGroup.Price)).Select(row => row.Price.Amount).ToList();
        var wellRated = await WellRatedAsync(cancellationToken);
        return new ProductFacets(
            all.Count,
            Categories(options, filter.Categories, selection.Scope, Counts(await RowsAsync(FilterGroup.Category), row => row.CategoryId), language),
            await CountAsync(FilterGroup.Type, options.Types, filter.Types, row => row.ProductTypeId),
            await CountAsync(FilterGroup.Age, options.Ages, filter.Ages, row => row.AgeGroupId),
            [.. options.Colors
                .Select(color => new FacetColor(color.Slug, color.Name(language), color.Hex!, colors.GetValueOrDefault(color.Id)))
                .Where(color => color.Count > 0 || filter.Colors.Contains(color.Slug))],
            await SizesAsync(selected, filter.Sizes, cancellationToken),
            await CountAsync(FilterGroup.Material, options.Materials, filter.Materials, row => row.MaterialId),
            Options(options.Occasions, filter.Occasions, await OccasionCountsAsync(selected, cancellationToken), language),
            await CountAsync(FilterGroup.Season, options.Seasons, filter.Seasons, row => row.SeasonId),
            await CountAsync(FilterGroup.Fit, options.Fits, filter.Fits, row => row.FitId),
            prices.Count == 0 ? null : new FacetPrice(decimal.Floor(prices.Min()), decimal.Ceiling(prices.Max())),
            // A chosen colour or size is in stock already.
            selected.NeedsChoice(FilterGroup.InStock)
                ? (await RowsAsync(FilterGroup.InStock)).Count
                : await InStockCountAsync(selected, cancellationToken),
            (await RowsAsync(FilterGroup.OnSale)).Count(row => row.CompareAtPrice > row.Price),
            (await RowsAsync(FilterGroup.IsNew)).Count(row => row.NewUntil >= selected.Today),
            (await RowsAsync(FilterGroup.BestSeller)).Count(row => row.IsBestSeller),
            (await RowsAsync(FilterGroup.Rating)).Count(row => wellRated.Contains(row.Id)));
    }

    /// <summary>
    /// Every product with enough ratings and <see cref="Stars"/> or more. Read on its own: in the rows it would join the
    /// ratings once for every group she chose something in, and only one of them asks for it.
    /// </summary>
    private Task<HashSet<int>> WellRatedAsync(CancellationToken cancellationToken) => db.ProductRatings
        .Where(rating => rating.Count >= ProductFilter.MinRatings && rating.Average >= Stars)
        .Select(rating => rating.ProductId)
        .ToHashSetAsync(cancellationToken);

    private static async Task<IReadOnlyList<Row>> ReadRowsAsync(
        SelectedProducts selected, FilterGroup except, CancellationToken cancellationToken) =>
        await selected.Products(except).Select(product => new Row
        {
            Id = product.Id,
            CategoryId = product.CategoryId,
            ProductTypeId = product.ProductTypeId,
            AgeGroupId = product.AgeGroupId,
            MaterialId = product.MaterialId,
            SeasonId = product.SeasonId,
            FitId = product.FitId,
            Price = product.Price,
            CompareAtPrice = product.CompareAtPrice,
            NewUntil = product.NewUntil,
            IsBestSeller = product.IsBestSeller,
        }).ToListAsync(cancellationToken);

    private static Task<int> InStockCountAsync(SelectedProducts selected, CancellationToken cancellationToken)
    {
        var choices = selected.Choices(FilterGroup.InStock);
        return selected.Products(FilterGroup.InStock)
            .CountAsync(product => choices.Any(choice => choice.ProductId == product.Id), cancellationToken);
    }

    /// <summary>A product counts for a colour when it has it in stock, in a chosen size if there is one.</summary>
    private static Task<Dictionary<int, int>> ColorCountsAsync(SelectedProducts selected, CancellationToken cancellationToken) => (
        from choice in selected.Choices(FilterGroup.Color)
        where choice.ColorId != null
        join product in selected.ProductsOfAnyChoice(FilterGroup.Color) on choice.ProductId equals product.Id
        group choice.ProductId by choice.ColorId!.Value into color
        select new { color.Key, Count = color.Distinct().Count() })
        .ToDictionaryAsync(color => color.Key, color => color.Count, cancellationToken);

    /// <summary>By code, because two groups may have the same one.</summary>
    private async Task<IReadOnlyList<FacetSize>> SizesAsync(
        SelectedProducts selected, IReadOnlyList<string> chosen, CancellationToken cancellationToken)
    {
        var counts = await (
            from choice in selected.Choices(FilterGroup.Size)
            join size in db.Sizes on choice.SizeId equals size.Id
            join product in selected.ProductsOfAnyChoice(FilterGroup.Size) on choice.ProductId equals product.Id
            where size.IsActive
            group choice.ProductId by size.Code into code
            select new { code.Key, Count = code.Distinct().Count() })
            .ToDictionaryAsync(code => code.Key, code => code.Count, cancellationToken);
        var chosenCodes = chosen.Select(Domain.Catalog.Lookups.Size.Normalize).ToHashSet(StringComparer.Ordinal);
        return [.. selected.Options.Sizes.Select(size => size.Code).Distinct(StringComparer.Ordinal)
            .Select(code => new FacetSize(code, counts.GetValueOrDefault(code)))
            .Where(size => size.Count > 0 || chosenCodes.Contains(size.Code))];
    }

    private static Task<Dictionary<int, int>> OccasionCountsAsync(SelectedProducts selected, CancellationToken cancellationToken) =>
        selected.Products(FilterGroup.Occasion)
            .SelectMany(product => EF.Property<IEnumerable<Domain.Catalog.ProductOccasion>>(product, "_occasions"))
            .GroupBy(link => link.OccasionId)
            .Select(occasion => new { occasion.Key, Count = occasion.Count() })
            .ToDictionaryAsync(occasion => occasion.Key, occasion => occasion.Count, cancellationToken);

    /// <summary>A category page offers only its own children: the rest of the shop has nothing in it.</summary>
    private static IReadOnlyList<FacetCategory> Categories(
        FilterOptions options, IReadOnlyList<string> chosen, ProductListScope? scope, Dictionary<int, int> counts, Language language)
    {
        var byId = options.Categories.ToDictionary(category => category.Id);
        return [.. options.Categories
            .Where(category => scope is null || category.ParentId == scope.CategoryId)
            .Select(category => new FacetCategory(
                category.Slug,
                category.Name(language),
                options.Categories.Where(each => each.Id == category.Id || each.ParentId == category.Id)
                    .Sum(each => counts.GetValueOrDefault(each.Id)),
                category.ParentId is { } parent ? byId[parent].Slug : null))
            .Where(category => category.Count > 0 || chosen.Contains(category.Slug))];
    }

    private static IReadOnlyList<FacetOption> Options(
        IReadOnlyList<FilterOption> offered, IReadOnlyList<string> chosen, Dictionary<int, int> counts, Language language) =>
        [.. offered.Select(option => new FacetOption(option.Slug, option.Name(language), counts.GetValueOrDefault(option.Id)))
            .Where(option => option.Count > 0 || chosen.Contains(option.Slug))];

    private static Dictionary<int, int> Counts(IReadOnlyList<Row> rows, Func<Row, int?> of) =>
        rows.Select(of).OfType<int>().CountBy(id => id).ToDictionary();

    /// <summary>What one product counts for.</summary>
    private sealed class Row
    {
        public required int Id { get; init; }

        public required int CategoryId { get; init; }

        public required int ProductTypeId { get; init; }

        public required int AgeGroupId { get; init; }

        public required int? MaterialId { get; init; }

        public required int? SeasonId { get; init; }

        public required int? FitId { get; init; }

        public required Money Price { get; init; }

        public required Money? CompareAtPrice { get; init; }

        public required DateOnly? NewUntil { get; init; }

        public required bool IsBestSeller { get; init; }
    }
}
