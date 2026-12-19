using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Catalog.Lookups;

/// <summary>
/// A named value that products are tagged with and shoppers filter by. Each kind has its own table; slugs are
/// unique within a kind. An inactive one stays on its products but is no longer offered.
/// </summary>
public abstract class CatalogLookup : AuditableEntity<int>, IAudited, IOrdered
{
    public const int MaxNameLength = 80;

    protected CatalogLookup()
    {
    }

    protected CatalogLookup(LocalizedText name, Slug slug, int displayOrder)
    {
        ArgumentNullException.ThrowIfNull(name);
        ArgumentNullException.ThrowIfNull(slug);
        Name = name;
        Slug = slug;
        DisplayOrder = displayOrder;
        IsActive = true;
    }

    public LocalizedText Name { get; private set; } = null!;

    public Slug Slug { get; private set; } = null!;

    public int DisplayOrder { get; private set; }

    public bool IsActive { get; private set; }

    public void Change(LocalizedText name, Slug slug, bool isActive)
    {
        ArgumentNullException.ThrowIfNull(name);
        ArgumentNullException.ThrowIfNull(slug);
        Name = name;
        Slug = slug;
        IsActive = isActive;
    }

    public void MoveTo(int position) => DisplayOrder = position;
}

/// <summary>النوع: dress, abaya, bag, shoes, accessory (ROADMAP decision 4).</summary>
public sealed class ProductType : CatalogLookup
{
    private ProductType()
    {
    }

    public ProductType(LocalizedText name, Slug slug, int displayOrder) : base(name, slug, displayOrder)
    {
    }
}

/// <summary>A visible label such as "Ramadan collection"; products can have many.</summary>
public sealed class Tag : CatalogLookup
{
    private Tag()
    {
    }

    public Tag(LocalizedText name, Slug slug, int displayOrder) : base(name, slug, displayOrder)
    {
    }
}

/// <summary>The fabric, such as cotton or chiffon.</summary>
public sealed class Material : CatalogLookup
{
    private Material()
    {
    }

    public Material(LocalizedText name, Slug slug, int displayOrder) : base(name, slug, displayOrder)
    {
    }
}

/// <summary>When it is worn, such as evening or work; products can have many.</summary>
public sealed class Occasion : CatalogLookup
{
    private Occasion()
    {
    }

    public Occasion(LocalizedText name, Slug slug, int displayOrder) : base(name, slug, displayOrder)
    {
    }
}

public sealed class Season : CatalogLookup
{
    private Season()
    {
    }

    public Season(LocalizedText name, Slug slug, int displayOrder) : base(name, slug, displayOrder)
    {
    }
}

/// <summary>How it sits: regular, loose, slim.</summary>
public sealed class Fit : CatalogLookup
{
    private Fit()
    {
    }

    public Fit(LocalizedText name, Slug slug, int displayOrder) : base(name, slug, displayOrder)
    {
    }
}
