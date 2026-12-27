using DarKhadija.Application.Storefront.Products;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Catalog.Lookups;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Storefront.Shopping;

/// <summary>What a variant is called and looks like now, in both languages: a bag shows one of them, an order (011) keeps both.</summary>
internal sealed record CartLineText(
    int ProductId, string Slug, string? NameAr, string? NameEn, Color? Color, string? Size, string Sku, Money? CompareAtPrice,
    CartLineImage? Image)
{
    /// <summary>The other name for a product that lost this one after it was hidden.</summary>
    public string NameIn(Language language) => (language == Language.En ? NameEn ?? NameAr : NameAr ?? NameEn) ?? "";

    /// <summary>Only for a line that can be bought: its product is published, and so has both names.</summary>
    /// <param name="costPrice">Only an order learns it: nothing that a bag shows is made with it (015).</param>
    public OrderedProduct ToOrdered(decimal? costPrice) => new(
        ProductId, Sku, LocalizedText.Create(NameAr, NameEn, Product.MaxNameLength).Value, Color?.Name, Size, Image?.Url,
        CompareAtPrice?.Amount, costPrice);
}

internal sealed record CartLineImage(string Url, int Width, int Height, string Lqip, string? AltAr, string? AltEn)
{
    public CardImage In(Language language) => new(Url, Width, Height, Lqip, language == Language.En ? AltEn : AltAr);
}
