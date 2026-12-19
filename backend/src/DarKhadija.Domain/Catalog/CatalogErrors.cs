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

    /// <summary>The same code as a request the validator refuses.</summary>
    public static Error Invalid(string field, string message) => new(
        "VALIDATION_FAILED", "One or more fields are invalid.", ErrorType.Validation)
    {
        Fields = new Dictionary<string, string[]> { [field] = [message] },
    };
}
