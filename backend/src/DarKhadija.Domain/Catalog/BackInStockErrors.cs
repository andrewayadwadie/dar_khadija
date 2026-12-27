using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Catalog;

/// <summary>An unknown variant is <see cref="CatalogErrors.VariantNotFound"/>.</summary>
public static class BackInStockErrors
{
    /// <summary>It came back while the page was open.</summary>
    public static readonly Error InStock = new("VARIANT_IN_STOCK", "This variant can be bought now.", ErrorType.Conflict);

    public static readonly Error LimitReached = new(
        "ALERT_LIMIT", "This number waits for as many variants as the shop allows.", ErrorType.Conflict);

    /// <summary>She is not signed in and has confirmed no number today.</summary>
    public static readonly Error PhoneNotProven = new("PHONE_NOT_PROVEN", "Confirm a phone number first.", ErrorType.Forbidden);
}
