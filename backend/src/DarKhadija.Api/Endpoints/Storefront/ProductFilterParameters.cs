using System.ComponentModel;
using DarKhadija.Application.Storefront.Products;
using Microsoft.AspNetCore.Mvc;

namespace DarKhadija.Api.Endpoints.Storefront;

/// <summary>The scope and filters of a listing in the address, the same for the list and its counts.</summary>
public sealed record ProductFilterParameters(
    [FromQuery(Name = "category"), Description("A category slug. Lists it and its children. Not together with collection.")] string? Category,
    [FromQuery(Name = "collection"), Description("new or best-sellers. Not together with category.")] string? Collection,
    [FromQuery(Name = "tag"), Description("The exact slug of a tag. An unknown or inactive one lists nothing.")] string? Tag,
    [FromQuery(Name = "q"), Description("What she typed. Fewer than 2 letters or digits counts as no text.")] string? Q,
    [FromQuery(Name = "categories"), Description("Category slugs, each with its children. Like every list here: at most 20, any of them may match.")] string[]? Categories,
    [FromQuery(Name = "types"), Description("Product type slugs.")] string[]? Types,
    [FromQuery(Name = "ages"), Description("Age group slugs.")] string[]? Ages,
    [FromQuery(Name = "colors"), Description("Colour slugs. With sizes, one choice in stock must have both.")] string[]? Colors,
    [FromQuery(Name = "sizes"), Description("Size codes.")] string[]? Sizes,
    [FromQuery(Name = "materials"), Description("Material slugs.")] string[]? Materials,
    [FromQuery(Name = "occasions"), Description("Occasion slugs.")] string[]? Occasions,
    [FromQuery(Name = "seasons"), Description("Season slugs.")] string[]? Seasons,
    [FromQuery(Name = "fits"), Description("Fit slugs.")] string[]? Fits,
    [FromQuery(Name = "minPrice"), Description("In pounds, this price included.")] decimal? MinPrice,
    [FromQuery(Name = "maxPrice"), Description("In pounds, this price included.")] decimal? MaxPrice,
    [FromQuery(Name = "minRating"), Description("From 1 to 5. Only products with 3 or more ratings count.")] decimal? MinRating,
    [FromQuery(Name = "inStock"), Description("Only products with a choice in stock.")] bool? InStock,
    [FromQuery(Name = "onSale"), Description("Only products with an old price.")] bool? OnSale,
    [FromQuery(Name = "isNew"), Description("Only products still marked New.")] bool? IsNew,
    [FromQuery(Name = "bestSeller"), Description("Only best sellers.")] bool? BestSeller)
{
    internal ProductFilter ToFilter() => new()
    {
        Category = Category,
        Collection = Collection,
        Tag = Tag,
        Text = Q,
        Categories = Categories ?? [],
        Types = Types ?? [],
        Ages = Ages ?? [],
        Colors = Colors ?? [],
        Sizes = Sizes ?? [],
        Materials = Materials ?? [],
        Occasions = Occasions ?? [],
        Seasons = Seasons ?? [],
        Fits = Fits ?? [],
        MinPrice = MinPrice,
        MaxPrice = MaxPrice,
        MinRating = MinRating,
        InStock = InStock,
        OnSale = OnSale,
        IsNew = IsNew,
        BestSeller = BestSeller,
    };
}
