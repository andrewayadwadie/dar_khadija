using System.Globalization;
using DarKhadija.Domain.Catalog.Lookups;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;
using FluentValidation;

namespace DarKhadija.Application.Storefront.Products;

/// <summary>A listing that is not a category.</summary>
public enum ProductListKind
{
    /// <summary>Every visible published product, newest first, like the home new-arrivals row (FR-008).</summary>
    New,

    /// <summary>The products marked Best seller, in their dashboard order.</summary>
    BestSellers,
}

/// <summary>The filters whose counts are shown on their own. A group's counts ignore its own choices.</summary>
internal enum FilterGroup
{
    None,
    Category,
    Type,
    Age,
    Color,
    Size,
    Material,
    Occasion,
    Season,
    Fit,
    Price,
    Rating,
    InStock,
    OnSale,
    IsNew,
    BestSeller,
}

/// <summary>
/// Which products a listing shows: where they come from (a category, a collection, a tag, a text, or the whole shop),
/// then the filters of 008 FR-006. Values inside one list are alternatives; everything else must all hold. The
/// one definition for GET /products and GET /search/facets; <see cref="ProductSelection"/> applies it.
/// </summary>
public sealed record ProductFilter
{
    public const int MaxValues = 20;

    /// <summary>Fewer ratings than this do not count for the rating filter and the top-rated sort (006 US5).</summary>
    public const int MinRatings = 3;

    internal static readonly IReadOnlyDictionary<string, ProductListKind> Collections =
        new Dictionary<string, ProductListKind>(StringComparer.Ordinal)
        {
            ["new"] = ProductListKind.New,
            ["best-sellers"] = ProductListKind.BestSellers,
        };

    /// <summary>A category page: this category and its children.</summary>
    public string? Category { get; init; }

    /// <summary>As in the address: <c>new</c> or <c>best-sellers</c>.</summary>
    public string? Collection { get; init; }

    /// <summary>The exact slug of a tag. One that is unknown or inactive lists nothing (FR-011).</summary>
    public string? Tag { get; init; }

    /// <summary>As typed. Text that says nothing (<see cref="SearchPhrase.Parse"/>) is the same as none.</summary>
    public string? Text { get; init; }

    /// <summary>Slugs, each with its children.</summary>
    public IReadOnlyList<string> Categories { get; init; } = [];

    public IReadOnlyList<string> Types { get; init; } = [];

    public IReadOnlyList<string> Ages { get; init; } = [];

    /// <summary>With <see cref="Sizes"/>, one choice in stock must have both (FR-006a).</summary>
    public IReadOnlyList<string> Colors { get; init; } = [];

    /// <summary>Size codes, not slugs.</summary>
    public IReadOnlyList<string> Sizes { get; init; } = [];

    public IReadOnlyList<string> Materials { get; init; } = [];

    public IReadOnlyList<string> Occasions { get; init; } = [];

    public IReadOnlyList<string> Seasons { get; init; } = [];

    public IReadOnlyList<string> Fits { get; init; } = [];

    public decimal? MinPrice { get; init; }

    public decimal? MaxPrice { get; init; }

    public decimal? MinRating { get; init; }

    public bool? InStock { get; init; }

    public bool? OnSale { get; init; }

    public bool? IsNew { get; init; }

    public bool? BestSeller { get; init; }

    internal ProductListKind? Kind => Collection is null ? null : Collections[Collection];

    internal SearchPhrase? Phrase => SearchPhrase.Parse(Text);

    /// <summary>
    /// The same for two filters that mean the same: the order of values, repeats and a filter that is off do not
    /// count. The New filter depends on the day in Cairo.
    /// </summary>
    internal string Key(DateOnly today) => string.Join('|',
        Category, Collection, Tag, Phrase?.Text,
        Values(Categories), Values(Types), Values(Ages), Values(Colors), Values(Sizes.Select(Size.Normalize)),
        Values(Materials), Values(Occasions), Values(Seasons), Values(Fits),
        Number(MinPrice), Number(MaxPrice), Number(MinRating),
        InStock == true, OnSale == true, IsNew == true ? today.ToString("O", CultureInfo.InvariantCulture) : "", BestSeller == true);

    private static string Values(IEnumerable<string> values) =>
        string.Join(',', values.Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal));

    private static string Number(decimal? value) => value?.ToString("0.##", CultureInfo.InvariantCulture) ?? "";
}

internal sealed class ProductFilterValidator : AbstractValidator<ProductFilter>
{
    private const int MaxStars = 5;

    public ProductFilterValidator()
    {
        RuleFor(filter => filter.Category)
            .Must(IsSlug).When(filter => filter.Category is not null)
            .WithMessage("Use the category's slug.");
        RuleFor(filter => filter.Collection)
            .Must(collection => ProductFilter.Collections.ContainsKey(collection!)).When(filter => filter.Collection is not null)
            .WithMessage("Use new or best-sellers.");
        RuleFor(filter => filter.Category)
            .Must((filter, category) => category is null || filter.Collection is null)
            .WithMessage("Give a category or a collection, not both.");
        RuleFor(filter => filter.Tag)
            .Must(IsSlug).When(filter => filter.Tag is not null)
            .WithMessage("Use the tag's slug.");

        RuleFor(filter => filter.Categories).Must(AreSlugs).WithMessage(SlugsMessage);
        RuleFor(filter => filter.Types).Must(AreSlugs).WithMessage(SlugsMessage);
        RuleFor(filter => filter.Ages).Must(AreSlugs).WithMessage(SlugsMessage);
        RuleFor(filter => filter.Colors).Must(AreSlugs).WithMessage(SlugsMessage);
        RuleFor(filter => filter.Materials).Must(AreSlugs).WithMessage(SlugsMessage);
        RuleFor(filter => filter.Occasions).Must(AreSlugs).WithMessage(SlugsMessage);
        RuleFor(filter => filter.Seasons).Must(AreSlugs).WithMessage(SlugsMessage);
        RuleFor(filter => filter.Fits).Must(AreSlugs).WithMessage(SlugsMessage);
        RuleFor(filter => filter.Sizes)
            .Must(codes => Fits(codes) && codes.All(Size.IsCode))
            .WithMessage($"Use at most {ProductFilter.MaxValues} size codes.");

        RuleFor(filter => filter.MinPrice).Must(IsPrice).WithMessage(PriceMessage);
        RuleFor(filter => filter.MaxPrice).Must(IsPrice).WithMessage(PriceMessage);
        RuleFor(filter => filter.MinPrice)
            .Must((filter, min) => !(min > filter.MaxPrice))
            .WithMessage("The lowest price is above the highest.");
        RuleFor(filter => filter.MinRating).InclusiveBetween(1, MaxStars);
    }

    private static string SlugsMessage => $"Use at most {ProductFilter.MaxValues} slugs.";

    private static string PriceMessage => "Use an amount of zero or more with at most 2 decimals.";

    private static bool IsSlug(string? value) => Slug.Create(value).IsSuccess;

    private static bool AreSlugs(IReadOnlyList<string> values) => Fits(values) && values.All(IsSlug);

    private static bool Fits(IReadOnlyList<string> values) => values.Count <= ProductFilter.MaxValues;

    private static bool IsPrice(decimal? amount) => amount is null || Money.Create(amount.Value).IsSuccess;
}
