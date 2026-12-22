using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Catalog;

public static class CatalogErrors
{
    public static readonly Error SlugTaken = new("SLUG_TAKEN", "This slug is already used.", ErrorType.Conflict)
    {
        Fields = new Dictionary<string, string[]> { ["slug"] = ["This slug is already used."] },
    };

    public static readonly Error LookupKindNotFound = new(
        "LOOKUP_KIND_NOT_FOUND", "There is no such kind of list.", ErrorType.NotFound);

    public static readonly Error LookupNotFound = new("LOOKUP_NOT_FOUND", "There is no such item.", ErrorType.NotFound);

    public static readonly Error SizeTaken = new(
        "SIZE_TAKEN", "This size already exists in this group.", ErrorType.Conflict)
    {
        Fields = new Dictionary<string, string[]> { ["code"] = ["This size already exists in this group."] },
    };

    public static readonly Error CategoryNotFound = new("CATEGORY_NOT_FOUND", "There is no such category.", ErrorType.NotFound);

    public static readonly Error CategoryDepthExceeded = new(
        "CATEGORY_DEPTH_EXCEEDED", "Categories go two levels deep at most.", ErrorType.Conflict)
    {
        Fields = new Dictionary<string, string[]> { ["parentId"] = ["Categories go two levels deep at most."] },
    };

    /// <summary>Deleting would leave products or child categories without a home; deactivating is offered instead.</summary>
    public static readonly Error CategoryHasProducts = new(
        "CATEGORY_HAS_PRODUCTS", "Move its products and child categories out, or deactivate it instead.", ErrorType.Conflict);

    public static readonly Error ProductNotFound = new("PRODUCT_NOT_FOUND", "There is no such product.", ErrorType.NotFound);

    public static readonly Error ImageNotFound = new("IMAGE_NOT_FOUND", "This product has no such picture.", ErrorType.NotFound);

    /// <summary>The variant cannot fill the proposed bag line. It never says how many are left.</summary>
    public static readonly Error OutOfStock = new(
        "OUT_OF_STOCK", "This choice cannot fill that quantity now.", ErrorType.Conflict);

    public static readonly Error VariantNotFound = new("VARIANT_NOT_FOUND", "There is no such variant.", ErrorType.NotFound);

    /// <summary>Someone saved the product, its variants or its pictures since she opened it (FR-012).</summary>
    public static readonly Error ProductChanged = new(
        "CONCURRENCY_CONFLICT", "This product was changed by someone else. Reload and try again.", ErrorType.Conflict);

    public static readonly Error CompareAtPriceInvalid = new(
        "COMPARE_PRICE_INVALID", "The price before the discount must be above the price.", ErrorType.Validation)
    {
        Fields = new Dictionary<string, string[]> { ["compareAtPrice"] = ["The price before the discount must be above the price."] },
    };

    public static readonly Error SkuTaken = new("SKU_TAKEN", "This SKU is already used.", ErrorType.Conflict)
    {
        Fields = new Dictionary<string, string[]> { ["sku"] = ["This SKU is already used."] },
    };

    public static readonly Error StockNegative = new(
        "STOCK_NEGATIVE", "Stock cannot go below zero.", ErrorType.Validation)
    {
        Fields = new Dictionary<string, string[]> { ["stockQuantity"] = ["Stock cannot go below zero."] },
    };

    public static readonly Error ImageInvalid = new(
        "IMAGE_INVALID", "Each picture must be a JPEG, PNG or WebP file of at most 10 MB.", ErrorType.Validation);

    /// <summary>FR-010: what is still needed, as stable keys such as "nameEn" or "image".</summary>
    public static Error NotPublishable(IReadOnlyList<string> missing) => new(
        "PRODUCT_NOT_PUBLISHABLE", "The product is missing what shoppers need to see.", ErrorType.Validation)
    {
        Missing = missing,
    };

    public static readonly Error SizeGuideNotFound = new("SIZE_GUIDE_NOT_FOUND", "There is no such size guide.", ErrorType.NotFound);

    /// <summary>A category or a product type has one guide at most; she changes the one it has.</summary>
    public static readonly Error SizeGuideTaken = new(
        "SIZE_GUIDE_TAKEN", "This category or product type already has a size guide.", ErrorType.Conflict);

    /// <summary>FR-003: a lookup on products can't be deleted; she can turn it off instead.</summary>
    public static Error LookupInUse(int productCount) => new(
        "LOOKUP_IN_USE", "Products use this item. Turn it off instead to stop offering it.", ErrorType.Conflict)
    {
        ProductCount = productCount,
    };

    /// <summary>The same code as a request the validator refuses.</summary>
    public static Error Invalid(string field, string message) => new(
        "VALIDATION_FAILED", "One or more fields are invalid.", ErrorType.Validation)
    {
        Fields = new Dictionary<string, string[]> { [field] = [message] },
    };
}
