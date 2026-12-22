namespace DarKhadija.Domain.Search;

/// <summary>Where a product's word was found, strongest first (008 FR-003).</summary>
public enum SearchTermSource
{
    Name = 1,

    /// <summary>A tag or a hidden keyword.</summary>
    Keyword = 2,

    /// <summary>The category, a colour or the material.</summary>
    Attribute = 3,

    Description = 4,
}
