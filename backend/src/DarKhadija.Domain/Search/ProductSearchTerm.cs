namespace DarKhadija.Domain.Search;

/// <summary>One word a product is found by, once per product, with the strongest place it was found in.</summary>
public sealed class ProductSearchTerm
{
    public const int MaxLength = 50;

    private ProductSearchTerm()
    {
    }

    internal ProductSearchTerm(string term, SearchTermSource source)
    {
        Term = term;
        Source = source;
    }

    public int ProductId { get; private set; }

    public string Term { get; private set; } = "";

    public SearchTermSource Source { get; private set; }

    internal void FoundIn(SearchTermSource source) => Source = source;
}
