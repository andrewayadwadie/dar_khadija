using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Catalog;

/// <summary>T014: the category tree has two levels at most (FR-001, FR-002).</summary>
public class CategoryTests
{
    private static LocalizedText Name(string ar, string en) => LocalizedText.Create(ar, en, Category.MaxNameLength).Value;

    private static Slug SlugOf(string value) => Slug.Create(value).Value;

    private static CategoryDetails Details(int homeCount = Category.DefaultHomeProductsCount) =>
        new(null, null, null, ShowOnHome: false, homeCount, null, null);

    /// <summary>A saved category: ids come from the database, so tests give them by hand.</summary>
    private static Category Saved(int id, string slug, Category? parent = null)
    {
        var category = Category.Create(Name("قسم", "Section"), SlugOf(slug), parent, 1, Details()).Value;
        typeof(Category).BaseType!.BaseType!.GetProperty("Id")!.SetValue(category, id);
        return category;
    }

    [Fact]
    public void A_new_category_is_active_last_and_shows_eight_products_on_home()
    {
        var category = Category.Create(Name("فساتين", "Dresses"), SlugOf("dresses"), null, 3, Details()).Value;

        Assert.True(category.IsActive);
        Assert.Null(category.ParentId);
        Assert.Equal(3, category.DisplayOrder);
        Assert.Equal(8, category.HomeProductsCount);
    }

    [Fact]
    public void A_child_goes_under_a_top_category()
    {
        var dresses = Saved(1, "dresses");

        var evening = Category.Create(Name("سهرة", "Evening"), SlugOf("evening"), dresses, 1, Details());

        Assert.Equal(1, evening.Value.ParentId);
    }

    [Fact]
    public void A_child_of_a_child_is_refused()
    {
        var dresses = Saved(1, "dresses");
        var evening = Saved(2, "evening", dresses);

        var third = Category.Create(Name("طويل", "Long"), SlugOf("long"), evening, 1, Details());

        Assert.Equal("CATEGORY_DEPTH_EXCEEDED", third.Error.Code);
    }

    [Fact]
    public void A_category_with_children_cannot_move_under_another()
    {
        var dresses = Saved(1, "dresses");
        var abayas = Saved(3, "abayas");

        var moved = dresses.Reparent(abayas, hasChildren: true);

        Assert.Equal("CATEGORY_DEPTH_EXCEEDED", moved.Error.Code);
        Assert.Null(dresses.ParentId);
    }

    [Fact]
    public void Moving_under_a_child_is_refused()
    {
        var dresses = Saved(1, "dresses");
        var evening = Saved(2, "evening", dresses);
        var bags = Saved(4, "bags");

        Assert.Equal("CATEGORY_DEPTH_EXCEEDED", bags.Reparent(evening, hasChildren: false).Error.Code);
    }

    [Fact]
    public void A_category_cannot_be_its_own_parent()
    {
        var dresses = Saved(1, "dresses");

        var moved = dresses.Reparent(dresses, hasChildren: false);

        Assert.Equal("VALIDATION_FAILED", moved.Error.Code);
        Assert.Contains("parentId", moved.Error.Fields!.Keys);
    }

    [Fact]
    public void A_child_can_move_to_the_top_and_a_leaf_under_another_parent()
    {
        var dresses = Saved(1, "dresses");
        var abayas = Saved(3, "abayas");
        var evening = Saved(2, "evening", dresses);

        Assert.True(evening.Reparent(abayas, hasChildren: false).IsSuccess);
        Assert.Equal(3, evening.ParentId);
        Assert.True(evening.Reparent(null, hasChildren: false).IsSuccess);
        Assert.Null(evening.ParentId);
    }

    [Theory]
    [InlineData(3)]
    [InlineData(25)]
    public void The_home_product_count_is_four_to_twenty_four(int count)
    {
        var created = Category.Create(Name("فساتين", "Dresses"), SlugOf("dresses"), null, 1, Details(count));

        Assert.Equal("VALIDATION_FAILED", created.Error.Code);
        Assert.Contains("homeProductsCount", created.Error.Fields!.Keys);
    }

    [Fact]
    public void A_change_replaces_the_fields_and_can_turn_it_off()
    {
        var dresses = Saved(1, "dresses");

        var changed = dresses.Change(Name("الفساتين", "All dresses"), SlugOf("all-dresses"), Details(24) with { ShowOnHome = true });
        dresses.SetActive(false);

        Assert.True(changed.IsSuccess);
        Assert.Equal(("الفساتين", "all-dresses", 24, true, false),
            (dresses.Name.Ar, dresses.Slug.Value, dresses.HomeProductsCount, dresses.ShowOnHome, dresses.IsActive));
    }

    [Fact]
    public void The_tree_is_arranged_whole_with_places_rewritten_under_each_parent()
    {
        var dresses = Saved(1, "dresses");
        var evening = Saved(2, "evening", dresses);
        var abayas = Saved(3, "abayas");

        var arranged = CategoryTree.Arrange(
            [dresses, evening, abayas],
            [new CategoryPosition(3, null, 10), new CategoryPosition(1, null, 20), new CategoryPosition(2, 3, 5)]);

        Assert.True(arranged.IsSuccess);
        Assert.Equal((1, 2), (abayas.DisplayOrder, dresses.DisplayOrder));
        Assert.Equal((3, 1), (evening.ParentId!.Value, evening.DisplayOrder));
    }

    public static TheoryData<CategoryPosition[], string> WrongTrees() => new()
    {
        { [new(1, null, 1), new(2, 1, 1)], "ORDER_OUT_OF_DATE" }, // One missing.
        { [new(1, null, 1), new(2, 1, 1), new(3, null, 2), new(4, null, 3)], "ORDER_OUT_OF_DATE" }, // One unknown.
        { [new(1, null, 1), new(2, 1, 1), new(3, null, 1)], "ORDER_OUT_OF_DATE" }, // Same place twice.
        { [new(1, null, 1), new(2, 1, 1), new(3, 9, 1)], "ORDER_OUT_OF_DATE" }, // Under one not in the tree.
        { [new(1, null, 1), new(2, 1, 1), new(3, 2, 1)], "CATEGORY_DEPTH_EXCEEDED" }, // Under a child.
        { [new(1, 3, 1), new(2, 1, 1), new(3, null, 1)], "CATEGORY_DEPTH_EXCEEDED" }, // A parent under another.
        { [new(1, null, 1), new(2, 1, 1), new(3, 3, 1)], "VALIDATION_FAILED" }, // Inside itself.
    };

    [Theory]
    [MemberData(nameof(WrongTrees))]
    public void A_wrong_tree_moves_nothing(CategoryPosition[] positions, string code)
    {
        var dresses = Saved(1, "dresses");
        var evening = Saved(2, "evening", dresses);
        var abayas = Saved(3, "abayas");

        var arranged = CategoryTree.Arrange([dresses, evening, abayas], positions);

        Assert.Equal(code, arranged.Error.Code);
        Assert.Equal((1, 1, (int?)null), (evening.ParentId!.Value, dresses.DisplayOrder, abayas.ParentId));
    }
}
