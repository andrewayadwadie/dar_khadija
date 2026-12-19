using DarKhadija.Domain.Catalog.Lookups;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Catalog;

public class LookupTests
{
    private static readonly Slug Black = Slug.Create("black").Value;

    private static LocalizedText Name(string ar, string en) => LocalizedText.Create(ar, en, CatalogLookup.MaxNameLength).Value;

    [Fact]
    public void A_new_lookup_is_active_in_the_place_it_was_given()
    {
        var fit = new Fit(Name("واسع", "Loose"), Slug.Create("loose").Value, 3);

        Assert.True(fit.IsActive);
        Assert.Equal(3, fit.DisplayOrder);
        Assert.Equal("Loose", fit.Name.En);
    }

    [Fact]
    public void A_lookup_can_be_renamed_and_turned_off_and_on()
    {
        var season = new Season(Name("صيف", "Summer"), Slug.Create("summer").Value, 1);

        season.Change(Name("الصيف", "Summer"), Slug.Create("summer-time").Value, isActive: false);
        Assert.False(season.IsActive);
        Assert.Equal("الصيف", season.Name.Ar);
        Assert.Equal("summer-time", season.Slug.Value);

        season.Change(season.Name, season.Slug, isActive: true);
        Assert.True(season.IsActive);
    }

    [Theory]
    [InlineData("#1a2b3c", "#1A2B3C")]
    [InlineData(" #FFFFFF ", "#FFFFFF")]
    public void A_colour_keeps_its_swatch_in_capitals(string hex, string expected) =>
        Assert.Equal(expected, Color.Create(Name("أسود", "Black"), Black, hex, 1).Value.Hex);

    [Theory]
    [InlineData("")]
    [InlineData("000000")]
    [InlineData("#FFF")]
    [InlineData("#GGGGGG")]
    [InlineData("#12345678")]
    [InlineData("red")]
    public void A_colour_needs_a_six_digit_swatch(string hex)
    {
        var error = Color.Create(Name("أسود", "Black"), Black, hex, 1).Error;

        Assert.Equal("VALIDATION_FAILED", error.Code);
        Assert.Equal(["hex"], error.Fields!.Keys);
    }

    [Fact]
    public void Changing_a_colour_checks_the_swatch_too()
    {
        var color = Color.Create(Name("أسود", "Black"), Black, "#000000", 1).Value;

        Assert.True(color.Change(color.Name, color.Slug, "#ZZZZZZ", isActive: true).IsFailure);
        Assert.Equal("#000000", color.Hex);
    }

    [Theory]
    [InlineData(null, null)]
    [InlineData(18, null)]
    [InlineData(null, 5)]
    [InlineData(6, 12)]
    [InlineData(10, 10)]
    public void An_age_group_may_have_an_age_range(int? min, int? max)
    {
        var group = AgeGroup.Create(Name("بنات", "Girls"), Slug.Create("girls").Value, min, max, 1).Value;

        Assert.Equal((min, max), (group.MinAge, group.MaxAge));
    }

    [Theory]
    [InlineData(12, 6, "maxAge")]
    [InlineData(-1, null, "minAge")]
    [InlineData(null, 100, "maxAge")]
    public void An_age_range_runs_from_0_to_99_youngest_first(int? min, int? max, string field)
    {
        var error = AgeGroup.Create(Name("بنات", "Girls"), Slug.Create("girls").Value, min, max, 1).Error;

        Assert.Equal([field], error.Fields!.Keys);
    }

    [Theory]
    [InlineData("xl", "XL")]
    [InlineData(" 3xl ", "3XL")]
    [InlineData("38/40", "38/40")]
    [InlineData("36.5", "36.5")]
    public void A_size_code_is_kept_in_capitals(string code, string expected) =>
        Assert.Equal(expected, Size.Create(code, SizeGroup.Clothing, 1).Value.Code);

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("EXTRA-LARGE1")]
    [InlineData("<b>")]
    [InlineData("-S")]
    public void A_size_code_is_short_and_plain(string code) =>
        Assert.Equal(["code"], Size.Create(code, SizeGroup.Shoes, 1).Error.Fields!.Keys);

    [Fact]
    public void A_size_can_move_to_another_group_and_be_turned_off()
    {
        var size = Size.Create("M", SizeGroup.Clothing, 2).Value;

        Assert.True(size.Change("L", SizeGroup.Bags, isActive: false).IsSuccess);

        Assert.Equal(("L", SizeGroup.Bags, false), (size.Code, size.Group, size.IsActive));
    }
}
