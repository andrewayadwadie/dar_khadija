using DarKhadija.Domain.Catalog.Lookups;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Catalog;

/// <summary>T045: what a size guide is for, and the shape of its table (FR-003).</summary>
public class SizeGuideTests
{
    private static readonly SizeGuideColumn[] TwoColumns = [new("المقاس", "Size"), new("الصدر", "Bust")];

    private static string?[][] Rows(params string?[][] rows) => rows;

    [Fact]
    public void A_guide_is_for_a_category_or_a_product_type()
    {
        Assert.Equal(4, SizeGuideTarget.Create(4, null).Value.CategoryId);
        Assert.Equal(2, SizeGuideTarget.Create(null, 2).Value.ProductTypeId);
    }

    [Theory]
    [InlineData(4, 2)]
    [InlineData(null, null)]
    public void A_guide_is_not_for_both_or_neither(int? categoryId, int? productTypeId)
    {
        var refused = SizeGuideTarget.Create(categoryId, productTypeId);

        Assert.Equal("VALIDATION_FAILED", refused.Error.Code);
        Assert.Contains("categoryId", refused.Error.Fields!.Keys);
    }

    [Fact]
    public void A_table_keeps_its_headers_and_cells_trimmed()
    {
        var table = SizeGuideTable.Create(
            [new(" المقاس ", " Size "), new("الصدر", "Bust")], Rows(["S", " 86 "], ["M", null])).Value;

        Assert.Equal(new SizeGuideColumn("المقاس", "Size"), table.Columns[0]);
        Assert.Equal(["S", "86"], table.Rows[0]);
        Assert.Equal(["M", ""], table.Rows[1]);
    }

    public static TheoryData<string, SizeGuideColumn[], string?[][]> Broken => new()
    {
        { "columns", [], [[]] },
        { "columns", [new("المقاس", "")], [["S"]] },
        { "columns", [new(" ", "Size")], [["S"]] },
        { "columns", [new(new string('م', 41), "Size")], [["S"]] },
        { "columns", [.. Enumerable.Repeat(new SizeGuideColumn("ع", "C"), 13)], [[.. Enumerable.Repeat("1", 13)]] },
        { "rows", TwoColumns, [] },
        { "rows", TwoColumns, [["S", "86"], ["M"]] },
        { "rows", TwoColumns, [["S", "86", "70"]] },
        { "rows", TwoColumns, [["S", new string('1', 41)]] },
        { "rows", TwoColumns, [.. Enumerable.Repeat<string?[]>(["S", "86"], 41)] },
    };

    [Theory]
    [MemberData(nameof(Broken))]
    public void A_table_needs_headers_in_both_languages_and_a_cell_per_column(string field, SizeGuideColumn[] columns, string?[][] rows)
    {
        var refused = SizeGuideTable.Create(columns, rows);

        Assert.Equal("VALIDATION_FAILED", refused.Error.Code);
        Assert.Equal([field], refused.Error.Fields!.Keys);
    }

    [Fact]
    public void Changing_a_guide_can_move_it_and_drops_empty_notes()
    {
        var title = LocalizedText.Create("مقاسات الفساتين", "Dress sizes", SizeGuide.MaxTitleLength).Value;
        var table = SizeGuideTable.Create(TwoColumns, Rows(["S", "86"])).Value;
        var guide = SizeGuide.Create(SizeGuideTarget.Create(4, null).Value, title, table, " قيسي تحت الذراع ", "  ");

        Assert.Equal("قيسي تحت الذراع", guide.NotesAr);
        Assert.Null(guide.NotesEn);

        guide.Change(SizeGuideTarget.Create(null, 2).Value, title, table, null, "Measure under the arms");

        Assert.Null(guide.CategoryId);
        Assert.Equal(2, guide.ProductTypeId);
        Assert.Null(guide.NotesAr);
    }
}
