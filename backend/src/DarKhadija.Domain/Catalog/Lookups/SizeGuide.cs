using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Catalog.Lookups;

/// <summary>What a size guide is for: one category or one product type, never both (FR-003).</summary>
public sealed record SizeGuideTarget
{
    private SizeGuideTarget(int? categoryId, int? productTypeId)
    {
        CategoryId = categoryId;
        ProductTypeId = productTypeId;
    }

    public int? CategoryId { get; }

    public int? ProductTypeId { get; }

    public static Result<SizeGuideTarget> Create(int? categoryId, int? productTypeId) =>
        (categoryId is null) == (productTypeId is null)
            ? CatalogErrors.Invalid("categoryId", "Choose a category or a product type, not both.")
            : new SizeGuideTarget(categoryId, productTypeId);
}

/// <summary>One column of the table, with its header in both languages.</summary>
public sealed record SizeGuideColumn(string HeaderAr, string HeaderEn);

/// <summary>The measurements: columns with bilingual headers, and rows with one cell per column.</summary>
public sealed record SizeGuideTable
{
    public const int MaxColumns = 12;
    public const int MaxRows = 40;
    public const int MaxTextLength = 40;

    private SizeGuideTable(IReadOnlyList<SizeGuideColumn> columns, IReadOnlyList<IReadOnlyList<string>> rows)
    {
        Columns = columns;
        Rows = rows;
    }

    public IReadOnlyList<SizeGuideColumn> Columns { get; }

    public IReadOnlyList<IReadOnlyList<string>> Rows { get; }

    /// <summary>A table read back from storage, checked when it was saved.</summary>
    public static SizeGuideTable Restore(IReadOnlyList<SizeGuideColumn> columns, IReadOnlyList<IReadOnlyList<string>> rows) =>
        new(columns, rows);

    /// <summary>Cells may be empty (a size without that measurement); headers may not.</summary>
    public static Result<SizeGuideTable> Create(IReadOnlyList<SizeGuideColumn>? columns, IReadOnlyList<IReadOnlyList<string?>>? rows)
    {
        if (columns is not { Count: > 0 and <= MaxColumns })
        {
            return CatalogErrors.Invalid("columns", $"The table needs 1 to {MaxColumns} columns.");
        }

        var headers = columns.Select(column => new SizeGuideColumn(column.HeaderAr?.Trim() ?? "", column.HeaderEn?.Trim() ?? "")).ToList();
        if (headers.Any(column => column.HeaderAr.Length == 0 || column.HeaderEn.Length == 0))
        {
            return CatalogErrors.Invalid("columns", "Every column needs a header in Arabic and in English.");
        }

        if (headers.Any(column => column.HeaderAr.Length > MaxTextLength || column.HeaderEn.Length > MaxTextLength))
        {
            return CatalogErrors.Invalid("columns", $"A header has at most {MaxTextLength} characters.");
        }

        if (rows is not { Count: > 0 and <= MaxRows })
        {
            return CatalogErrors.Invalid("rows", $"The table needs 1 to {MaxRows} rows.");
        }

        if (rows.Any(row => row is null || row.Count != headers.Count))
        {
            return CatalogErrors.Invalid("rows", "Every row needs one cell per column.");
        }

        var cells = rows.Select(row => (IReadOnlyList<string>)[.. row.Select(cell => cell?.Trim() ?? "")]).ToList();
        if (cells.Any(row => row.Any(cell => cell.Length > MaxTextLength)))
        {
            return CatalogErrors.Invalid("rows", $"A cell has at most {MaxTextLength} characters.");
        }

        return new SizeGuideTable(headers, cells);
    }
}

/// <summary>
/// A table of measurements for a category or a product type (FR-003). Each has at most one guide; the product
/// page (007) uses its category's guide, else its parent category's, else its type's.
/// </summary>
public sealed class SizeGuide : AuditableEntity<int>, IAggregateRoot, IAudited
{
    public const int MaxTitleLength = 120;
    public const int MaxNotesLength = 2_000;

    private SizeGuide()
    {
    }

    public int? CategoryId { get; private set; }

    public int? ProductTypeId { get; private set; }

    public LocalizedText Title { get; private set; } = null!;

    public SizeGuideTable Table { get; private set; } = null!;

    public string? NotesAr { get; private set; }

    public string? NotesEn { get; private set; }

    public static SizeGuide Create(SizeGuideTarget target, LocalizedText title, SizeGuideTable table, string? notesAr, string? notesEn)
    {
        var guide = new SizeGuide();
        guide.Change(target, title, table, notesAr, notesEn);
        return guide;
    }

    public void Change(SizeGuideTarget target, LocalizedText title, SizeGuideTable table, string? notesAr, string? notesEn)
    {
        ArgumentNullException.ThrowIfNull(target);
        ArgumentNullException.ThrowIfNull(title);
        ArgumentNullException.ThrowIfNull(table);
        CategoryId = target.CategoryId;
        ProductTypeId = target.ProductTypeId;
        Title = title;
        Table = table;
        NotesAr = string.IsNullOrWhiteSpace(notesAr) ? null : notesAr.Trim();
        NotesEn = string.IsNullOrWhiteSpace(notesEn) ? null : notesEn.Trim();
    }
}
