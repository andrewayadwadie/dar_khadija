using System.Text.RegularExpressions;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.Search;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Catalog;

public enum ProductStatus
{
    Draft = 1,
    Active = 2,
    Archived = 3,
}

/// <summary>
/// Everything she types on the product form besides prices. A draft may leave most of it empty; publishing
/// checks it (FR-010). Descriptions must already have passed IHtmlSanitizer.
/// </summary>
public sealed record ProductContent(
    string? NameAr, string? NameEn, string? ShortDescriptionAr, string? ShortDescriptionEn,
    string? DescriptionHtmlAr, string? DescriptionHtmlEn,
    int CategoryId, int ProductTypeId, int AgeGroupId, int? MaterialId, int? FitId, int? SeasonId,
    string? CareAr, string? CareEn, string? ModelInfoAr, string? ModelInfoEn, WebAddress? VideoUrl,
    DateOnly? NewUntil, int? WeightGrams, string? SearchKeywordsAr, string? SearchKeywordsEn,
    string? SeoTitleAr, string? SeoTitleEn, string? SeoDescriptionAr, string? SeoDescriptionEn,
    IReadOnlyCollection<int> TagIds, IReadOnlyCollection<int> OccasionIds);

/// <summary>The price for every variant, what it used to cost, and what the shop paid (never shown to shoppers).</summary>
public sealed record ProductPrices(Money Price, Money? CompareAtPrice, Money? CostPrice);

/// <summary>One row of the colour × size matrix as she sent it.</summary>
public sealed record VariantRow(int? ColorId, int? SizeId, string? Sku, int StockQuantity, bool IsActive);

/// <summary>A product link to a visible tag.</summary>
public sealed class ProductTag
{
    private ProductTag()
    {
    }

    internal ProductTag(int tagId) => TagId = tagId;

    public int ProductId { get; private set; }

    public int TagId { get; private set; }
}

/// <summary>A product link to an occasion it suits.</summary>
public sealed class ProductOccasion
{
    private ProductOccasion()
    {
    }

    internal ProductOccasion(int occasionId) => OccasionId = occasionId;

    public int ProductId { get; private set; }

    public int OccasionId { get; private set; }
}

/// <summary>
/// A product with its variants and pictures (FR-004 to FR-006). It is shown to shoppers only when Active and
/// its category and that category's parent are active (FR-001a). Deleting only marks it.
/// </summary>
public sealed partial class Product : AuditableEntity<int>, IAggregateRoot, IAudited, ISoftDelete, IOrdered
{
    public const int MaxNameLength = 150;
    public const int MaxShortDescriptionLength = 300;
    public const int MaxDescriptionLength = 20_000;
    public const int MaxCareLength = 1000;
    public const int MaxModelInfoLength = 300;
    public const int MaxKeywordsLength = 500;
    public const int MaxSeoTitleLength = 70;
    public const int MaxSeoDescriptionLength = 200;
    public const int MaxWeightGrams = 50_000;

    /// <summary>Longer than <see cref="MaxNameLength"/>: normalising writes some single characters out as several.</summary>
    public const int MaxSearchNameLength = 300;

    private readonly List<ProductVariant> _variants = [];
    private readonly List<ProductImage> _images = [];
    private readonly List<ProductTag> _tags = [];
    private readonly List<ProductOccasion> _occasions = [];
    private readonly List<ProductSearchTerm> _searchTerms = [];

    private Product()
    {
    }

    public int CategoryId { get; private set; }

    public int ProductTypeId { get; private set; }

    public int AgeGroupId { get; private set; }

    public string? NameAr { get; private set; }

    public string? NameEn { get; private set; }

    public Slug Slug { get; private set; } = null!;

    public string? ShortDescriptionAr { get; private set; }

    public string? ShortDescriptionEn { get; private set; }

    public string? DescriptionHtmlAr { get; private set; }

    public string? DescriptionHtmlEn { get; private set; }

    public Money Price { get; private set; } = null!;

    public Money? CompareAtPrice { get; private set; }

    public Money? CostPrice { get; private set; }

    public ProductStatus Status { get; private set; }

    /// <summary>Set by the system on the first publish and kept after that (FR-004).</summary>
    public DateTime? PublishedAt { get; private set; }

    public DateOnly? NewUntil { get; private set; }

    public bool IsBestSeller { get; private set; }

    public int? BestSellerOrder { get; private set; }

    /// <summary>Its place in its category.</summary>
    public int DisplayOrder { get; private set; }

    public int? MaterialId { get; private set; }

    public int? FitId { get; private set; }

    public int? SeasonId { get; private set; }

    public string? CareAr { get; private set; }

    public string? CareEn { get; private set; }

    public string? ModelInfoAr { get; private set; }

    public string? ModelInfoEn { get; private set; }

    public WebAddress? VideoUrl { get; private set; }

    public int? WeightGrams { get; private set; }

    public string? SearchKeywordsAr { get; private set; }

    public string? SearchKeywordsEn { get; private set; }

    /// <summary>Normalised words for the dashboard's product list, rebuilt by the application on every change.</summary>
    [NotAudited]
    public string SearchText { get; private set; } = "";

    /// <summary>The whole name, normalised, so that search can tell an exact match (008).</summary>
    [NotAudited]
    public string SearchNameAr { get; private set; } = "";

    [NotAudited]
    public string SearchNameEn { get; private set; } = "";

    /// <summary>What shoppers gave it (013). Loaded only when asked for, and it leaves the product's row version alone.</summary>
    public ProductRating Rating { get; private set; } = null!;

    public int SoldCount { get; private set; }

    public string? SeoTitleAr { get; private set; }

    public string? SeoTitleEn { get; private set; }

    public string? SeoDescriptionAr { get; private set; }

    public string? SeoDescriptionEn { get; private set; }

    public bool IsDeleted { get; private set; }

    /// <summary>Goes up with every change to the variants or pictures, so the row version changes with them.</summary>
    [NotAudited]
    public int Revision { get; private set; }

    public byte[] RowVersion { get; private set; } = [];

    public IReadOnlyList<ProductVariant> Variants => _variants;

    /// <summary>In order: the cover first, then the hover picture.</summary>
    public IReadOnlyList<ProductImage> Images => [.. _images.OrderBy(image => image.DisplayOrder).ThenBy(image => image.Id)];

    public IReadOnlyCollection<int> TagIds => [.. _tags.Select(tag => tag.TagId)];

    public IReadOnlyCollection<int> OccasionIds => [.. _occasions.Select(occasion => occasion.OccasionId)];

    /// <summary>A draft, last in its category, with one variant without options.</summary>
    public static Result<Product> Create(ProductContent content, Slug slug, ProductPrices prices, int displayOrder)
    {
        ArgumentNullException.ThrowIfNull(slug);
        var product = new Product
        {
            Status = ProductStatus.Draft,
            Slug = slug,
            DisplayOrder = displayOrder,
            Rating = new ProductRating(),
        };
        var priced = product.SetPrices(prices);
        if (priced.IsFailure)
        {
            return priced.Error;
        }

        product.Apply(content);
        product._variants.Add(new ProductVariant(null, null, null));
        return product;
    }

    /// <summary>Refused when the product changed since <paramref name="version"/> was read (FR-012).</summary>
    public Result CheckVersion(IReadOnlyList<byte> version) =>
        version.SequenceEqual(RowVersion) ? Result.Success() : CatalogErrors.ProductChanged;

    /// <summary>
    /// Replaces the form's fields. Moved to another category, it goes to <paramref name="placeInNewCategory"/>,
    /// the end of that category's list.
    /// </summary>
    public Result Change(ProductContent content, Slug slug, ProductPrices prices, int placeInNewCategory)
    {
        ArgumentNullException.ThrowIfNull(content);
        ArgumentNullException.ThrowIfNull(slug);
        var priced = SetPrices(prices);
        if (priced.IsFailure)
        {
            return priced;
        }

        if (content.CategoryId != CategoryId)
        {
            DisplayOrder = placeInNewCategory;
        }

        Slug = slug;
        Apply(content);
        return Status == ProductStatus.Active ? Publishable() : Result.Success();
    }

    public Result SetPrices(ProductPrices prices)
    {
        ArgumentNullException.ThrowIfNull(prices);
        if (prices.CompareAtPrice is { } compareAt && compareAt.Amount <= prices.Price.Amount)
        {
            return CatalogErrors.CompareAtPriceInvalid;
        }

        Price = prices.Price;
        CompareAtPrice = prices.CompareAtPrice;
        CostPrice = prices.CostPrice;
        return Result.Success();
    }

    /// <summary>Shows it to shoppers when nothing FR-010 asks for is missing. The first publish sets the date.</summary>
    public Result Publish(DateTime now)
    {
        var publishable = Publishable();
        if (publishable.IsFailure)
        {
            return publishable;
        }

        Status = ProductStatus.Active;
        PublishedAt ??= now;
        return Result.Success();
    }

    /// <summary>Hides it from shoppers; it keeps its best-seller place (FR-015).</summary>
    public void Archive() => Status = ProductStatus.Archived;

    /// <summary>
    /// Flagged, it goes to <paramref name="nextPlace"/>, the end of the best sellers; unflagged, it leaves the list.
    /// Asking again for what it already is changes nothing, so it keeps its place.
    /// </summary>
    public void MarkBestSeller(bool isBestSeller, int nextPlace)
    {
        if (isBestSeller == IsBestSeller)
        {
            return;
        }

        IsBestSeller = isBestSeller;
        BestSellerOrder = isBestSeller ? nextPlace : null;
    }

    /// <summary>
    /// A draft copy, last in the same category (FR-014): the same fields, tags and occasions, and the same
    /// colours and sizes without stock or SKUs, which the application makes once the copy has an id. It has no
    /// publish date, no pictures (their files are copied by the application) and is not a best seller.
    /// </summary>
    public Product Duplicate(Slug slug, int displayOrder)
    {
        ArgumentNullException.ThrowIfNull(slug);
        var copy = new Product
        {
            Status = ProductStatus.Draft,
            Slug = slug,
            DisplayOrder = displayOrder,
            Price = Price,
            CompareAtPrice = CompareAtPrice,
            CostPrice = CostPrice,
        };
        copy.Apply(new ProductContent(
            NameAr, NameEn, ShortDescriptionAr, ShortDescriptionEn, DescriptionHtmlAr, DescriptionHtmlEn,
            CategoryId, ProductTypeId, AgeGroupId, MaterialId, FitId, SeasonId,
            CareAr, CareEn, ModelInfoAr, ModelInfoEn, VideoUrl, NewUntil, WeightGrams,
            SearchKeywordsAr, SearchKeywordsEn, SeoTitleAr, SeoTitleEn, SeoDescriptionAr, SeoDescriptionEn,
            [.. TagIds], [.. OccasionIds]));
        foreach (var variant in _variants.Where(variant => !variant.IsRetired).OrderBy(variant => variant.Id))
        {
            var copied = new ProductVariant(variant.ColorId, variant.SizeId, null);
            copied.SetActive(variant.IsActive);
            copy._variants.Add(copied);
        }

        return copy;
    }

    /// <summary>Puts it at <paramref name="place"/> in another category; false when it is already there.</summary>
    public bool MoveToCategory(int categoryId, int place)
    {
        if (categoryId == CategoryId)
        {
            return false;
        }

        CategoryId = categoryId;
        DisplayOrder = place;
        return true;
    }

    void IOrdered.MoveTo(int position) => DisplayOrder = position;

    internal void PlaceAmongBestSellers(int place) => BestSellerOrder = place;

    public void UpdateSearchText(string searchText) => SearchText = searchText ?? "";

    /// <summary>
    /// Replaces what shoppers find it by. Only the words that differ change, so a save writes few rows. Its
    /// current words must be loaded.
    /// </summary>
    public void UpdateSearchWords(ProductSearchWords words)
    {
        ArgumentNullException.ThrowIfNull(words);
        SearchNameAr = Cut(words.NameAr);
        SearchNameEn = Cut(words.NameEn);

        _searchTerms.RemoveAll(term => !words.Terms.ContainsKey(term.Term));
        var current = _searchTerms.ToDictionary(term => term.Term, StringComparer.Ordinal);
        foreach (var (word, source) in words.Terms)
        {
            if (current.TryGetValue(word, out var term))
            {
                term.FoundIn(source);
            }
            else
            {
                _searchTerms.Add(new ProductSearchTerm(word, source));
            }
        }

        static string Cut(string name) => name.Length <= MaxSearchNameLength ? name : name[..MaxSearchNameLength];
    }

    /// <summary>What publishing still needs, as stable keys the dashboard translates.</summary>
    public IReadOnlyList<string> MissingForPublish()
    {
        var missing = new List<string>();
        if (string.IsNullOrWhiteSpace(NameAr))
        {
            missing.Add("nameAr");
        }

        if (string.IsNullOrWhiteSpace(NameEn))
        {
            missing.Add("nameEn");
        }

        if (!HasText(DescriptionHtmlAr))
        {
            missing.Add("descriptionAr");
        }

        if (!HasText(DescriptionHtmlEn))
        {
            missing.Add("descriptionEn");
        }

        if (Price.Amount <= 0)
        {
            missing.Add("price");
        }

        if (_images.Count == 0)
        {
            missing.Add("image");
        }

        if (!_variants.Exists(variant => variant.IsActive))
        {
            missing.Add("variant");
        }

        return missing;
    }

    /// <summary>
    /// Replaces the matrix (FR-005). The rows must be every pair of the chosen colours and sizes once, or the
    /// one row without either. A removed variant that ever had stock stays, turned off with its stock taken to
    /// 0, because its movements point to it; one that never had stock goes. Every stock change is a Correction.
    /// </summary>
    /// <param name="colorSlugs">The slug of each chosen colour, for SKUs she leaves empty.</param>
    /// <param name="sizeCodes">The code of each chosen size.</param>
    public Result SetVariants(
        IReadOnlyDictionary<int, string> colorSlugs, IReadOnlyDictionary<int, string> sizeCodes,
        IReadOnlyList<VariantRow> rows, int? adminUserId)
    {
        ArgumentNullException.ThrowIfNull(colorSlugs);
        ArgumentNullException.ThrowIfNull(sizeCodes);
        ArgumentNullException.ThrowIfNull(rows);

        IEnumerable<int?> colors = colorSlugs.Count == 0 ? [null] : colorSlugs.Keys.Select(id => (int?)id);
        IEnumerable<int?> sizes = sizeCodes.Count == 0 ? [null] : sizeCodes.Keys.Select(id => (int?)id);
        var wanted = colors.SelectMany(color => sizes.Select(size => (color, size))).ToHashSet();
        var sent = rows.Select(row => (row.ColorId, row.SizeId)).ToList();
        if (sent.Count != wanted.Count || !wanted.SetEquals(sent))
        {
            return CatalogErrors.Invalid("rows", "Send one row for each chosen colour and size.");
        }

        if (rows.Any(row => row.StockQuantity < 0))
        {
            return CatalogErrors.StockNegative;
        }

        var typed = rows.Where(row => !string.IsNullOrWhiteSpace(row.Sku)).Select(row => Normalize(row.Sku)).ToList();
        if (typed.Count != typed.Distinct(StringComparer.Ordinal).Count())
        {
            return CatalogErrors.SkuTaken;
        }

        var byPair = _variants.ToDictionary(variant => (variant.ColorId, variant.SizeId));
        foreach (var removed in _variants.Where(variant => !wanted.Contains((variant.ColorId, variant.SizeId))).ToList())
        {
            if (removed.HasStockHistory)
            {
                removed.AdjustStock(-removed.StockQuantity, StockReason.Correction, adminUserId, "Removed from the matrix");
                removed.Retire();
            }
            else
            {
                _variants.Remove(removed);
            }
        }

        foreach (var row in rows)
        {
            if (!byPair.TryGetValue((row.ColorId, row.SizeId), out var variant))
            {
                variant = new ProductVariant(row.ColorId, row.SizeId, null);
                _variants.Add(variant);
            }

            if (!string.IsNullOrWhiteSpace(row.Sku))
            {
                variant.Rename(Normalize(row.Sku));
            }

            variant.SetActive(row.IsActive);
            var adjusted = variant.AdjustStock(row.StockQuantity - variant.StockQuantity, StockReason.Correction, adminUserId);
            if (adjusted.IsFailure)
            {
                return adjusted;
            }
        }

        // Pictures of a colour no longer offered keep no colour.
        var offered = rows.Select(row => row.ColorId).ToHashSet();
        foreach (var image in _images.Where(image => image.ColorId is { } color && !offered.Contains(color)))
        {
            image.Describe(image.AltAr, image.AltEn, null);
        }

        Revision++;
        if (Status == ProductStatus.Active && !_variants.Exists(variant => variant.IsActive))
        {
            return CatalogErrors.NotPublishable(["variant"]);
        }

        return AssignMissingSkus(colorSlugs, sizeCodes);
    }

    /// <summary>
    /// Gives every variant without a SKU one made from the product id. Before the first save there is no id,
    /// so the application calls this again after it.
    /// </summary>
    public Result AssignMissingSkus(IReadOnlyDictionary<int, string> colorSlugs, IReadOnlyDictionary<int, string> sizeCodes)
    {
        ArgumentNullException.ThrowIfNull(colorSlugs);
        ArgumentNullException.ThrowIfNull(sizeCodes);
        if (Id == 0)
        {
            return Result.Success();
        }

        var taken = _variants.Where(variant => variant.Sku is not null).Select(variant => variant.Sku!).ToHashSet(StringComparer.Ordinal);
        foreach (var variant in _variants.Where(variant => variant.Sku is null))
        {
            var sku = SkuGenerator.Free(
                SkuGenerator.For(
                    Id,
                    variant.ColorId is { } color ? colorSlugs.GetValueOrDefault(color) : null,
                    variant.SizeId is { } size ? sizeCodes.GetValueOrDefault(size) : null),
                taken);
            variant.Rename(sku);
            taken.Add(sku);
        }

        return Result.Success();
    }

    /// <summary>Adds a picture at the end.</summary>
    public void AddImage(ProductImage image)
    {
        ArgumentNullException.ThrowIfNull(image);
        image.MoveTo(_images.Count == 0 ? 1 : _images.Max(existing => existing.DisplayOrder) + 1);
        _images.Add(image);
        Revision++;
    }

    /// <summary>Alt text in both languages, and the colour it shows: one of the product's own colours, or none.</summary>
    public Result DescribeImage(int imageId, string? altAr, string? altEn, int? colorId)
    {
        if (_images.Find(image => image.Id == imageId) is not { } image)
        {
            return CatalogErrors.ImageNotFound;
        }

        if (colorId is not null && !_variants.Exists(variant => variant.ColorId == colorId && variant.IsActive))
        {
            return CatalogErrors.Invalid("colorId", "Pick one of this product's colours.");
        }

        image.Describe(altAr, altEn, colorId);
        Revision++;
        return Result.Success();
    }

    /// <summary>Puts every picture in this order, or none (the shared DisplayOrder rule).</summary>
    public Result ReorderImages(IReadOnlyList<int> ids)
    {
        ArgumentNullException.ThrowIfNull(ids);
        var ordered = Common.DisplayOrder.Apply(_images, [.. ids.Select((id, index) => new ItemPosition(id, index + 1))]);
        if (ordered.IsSuccess)
        {
            Revision++;
        }

        return ordered;
    }

    /// <summary>
    /// Takes a picture off; a product shoppers see keeps at least one. Its stored files are removed later by
    /// the application.
    /// </summary>
    public Result<ProductImage> RemoveImage(int imageId)
    {
        if (_images.Find(image => image.Id == imageId) is not { } image)
        {
            return CatalogErrors.ImageNotFound;
        }

        if (Status == ProductStatus.Active && _images.Count == 1)
        {
            return CatalogErrors.NotPublishable(["image"]);
        }

        _images.Remove(image);
        Revision++;
        return image;
    }

    private Result Publishable()
    {
        var missing = MissingForPublish();
        return missing.Count == 0 ? Result.Success() : CatalogErrors.NotPublishable(missing);
    }

    private void Apply(ProductContent content)
    {
        ArgumentNullException.ThrowIfNull(content);
        CategoryId = content.CategoryId;
        ProductTypeId = content.ProductTypeId;
        AgeGroupId = content.AgeGroupId;
        NameAr = Trimmed(content.NameAr);
        NameEn = Trimmed(content.NameEn);
        ShortDescriptionAr = Trimmed(content.ShortDescriptionAr);
        ShortDescriptionEn = Trimmed(content.ShortDescriptionEn);
        DescriptionHtmlAr = Trimmed(content.DescriptionHtmlAr);
        DescriptionHtmlEn = Trimmed(content.DescriptionHtmlEn);
        MaterialId = content.MaterialId;
        FitId = content.FitId;
        SeasonId = content.SeasonId;
        CareAr = Trimmed(content.CareAr);
        CareEn = Trimmed(content.CareEn);
        ModelInfoAr = Trimmed(content.ModelInfoAr);
        ModelInfoEn = Trimmed(content.ModelInfoEn);
        VideoUrl = content.VideoUrl;
        NewUntil = content.NewUntil;
        WeightGrams = content.WeightGrams;
        SearchKeywordsAr = Trimmed(content.SearchKeywordsAr);
        SearchKeywordsEn = Trimmed(content.SearchKeywordsEn);
        SeoTitleAr = Trimmed(content.SeoTitleAr);
        SeoTitleEn = Trimmed(content.SeoTitleEn);
        SeoDescriptionAr = Trimmed(content.SeoDescriptionAr);
        SeoDescriptionEn = Trimmed(content.SeoDescriptionEn);

        var tags = (content.TagIds ?? []).ToHashSet();
        _tags.RemoveAll(tag => !tags.Contains(tag.TagId));
        _tags.AddRange(tags.Except(_tags.Select(tag => tag.TagId)).Select(id => new ProductTag(id)));
        var occasions = (content.OccasionIds ?? []).ToHashSet();
        _occasions.RemoveAll(occasion => !occasions.Contains(occasion.OccasionId));
        _occasions.AddRange(occasions.Except(_occasions.Select(occasion => occasion.OccasionId)).Select(id => new ProductOccasion(id)));
    }

    private static string? Trimmed(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();

    private static string Normalize(string? sku) => sku!.Trim().ToUpperInvariant();

    /// <summary>Some words besides markup: "&lt;p&gt;&lt;/p&gt;" is not a description.</summary>
    private static bool HasText(string? html) =>
        !string.IsNullOrWhiteSpace(html) && !string.IsNullOrWhiteSpace(Markup().Replace(html, " ").Replace("&nbsp;", " ", StringComparison.Ordinal));

    [GeneratedRegex("<[^>]*>")]
    private static partial Regex Markup();
}
