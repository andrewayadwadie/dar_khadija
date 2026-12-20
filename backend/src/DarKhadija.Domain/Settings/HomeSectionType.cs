namespace DarKhadija.Domain.Settings;

/// <summary>The parts of the home page, in docs/03-design-system.md (Home). Stored as a number: never renumber.</summary>
public enum HomeSectionType : byte
{
    Hero = 1,
    BestSellers = 2,
    CategoryRows = 3,
    NewIn = 4,
    CustomerReviews = 5,
    PromoBand = 6,
    Newsletter = 7,
    CategoryTiles = 8,
}
