using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Catalog;

public class SlugRulesTests
{
    [Theory]
    [InlineData("best-sellers")]
    [InlineData("cards")]
    public void A_product_may_only_keep_a_reserved_slug_it_currently_has(string value)
    {
        var reserved = Slug.Create(value).Value;

        Assert.False(SlugRules.CanAssignToProduct(reserved));
        Assert.False(SlugRules.CanAssignToProduct(reserved, Slug.Create("evening-dress").Value));
        Assert.True(SlugRules.CanAssignToProduct(reserved, Slug.Create(value).Value));
    }

    [Theory]
    [InlineData("best-sellers-2")]
    [InlineData("cards-2")]
    [InlineData("occasion-dresses")]
    public void Other_slugs_can_be_assigned_to_products(string value) =>
        Assert.True(SlugRules.CanAssignToProduct(Slug.Create(value).Value));

    [Theory]
    [InlineData("Evening Dresses", "evening-dresses")]
    [InlineData("  Abayas & Kaftans!  ", "abayas-kaftans")]
    [InlineData("Café crème", "cafe-creme")]
    [InlineData("2026 -- New   In", "2026-new-in")]
    public void A_slug_is_made_from_the_English_name(string english, string expected) =>
        Assert.Equal(expected, SlugRules.FromName(english, "فساتين").Value.Value);

    [Theory]
    [InlineData("فساتين سهرة", "fsatyn-shra")]
    [InlineData("عبايات", "abayat")]
    [InlineData("شنط جلد", "shnt-gld")]
    public void Without_an_English_name_it_is_made_from_the_Arabic_one(string arabic, string expected) =>
        Assert.Equal(expected, SlugRules.FromName(null, arabic).Value.Value);

    [Fact]
    public void English_without_letters_falls_back_to_Arabic() =>
        Assert.Equal("fsatyn", SlugRules.FromName("!!!", "فساتين").Value.Value);

    [Fact]
    public void A_name_without_any_usable_letter_gives_no_slug() =>
        Assert.Equal("SLUG_INVALID", SlugRules.FromName("***", "؟؟").Error.Code);

    [Fact]
    public void A_long_name_is_cut_at_a_word_and_stays_valid()
    {
        var slug = SlugRules.FromName(string.Join(' ', Enumerable.Repeat("elegant", 40)), null).Value.Value;

        Assert.True(slug.Length <= Slug.MaxLength);
        Assert.DoesNotMatch("-$", slug);
        Assert.StartsWith("elegant-elegant", slug, StringComparison.Ordinal);
    }

    [Fact]
    public void A_taken_slug_gets_the_next_free_number()
    {
        var wanted = Slug.Create("dresses").Value;

        Assert.Equal(["dresses", "dresses-2", "dresses-3"], SlugRules.Candidates(wanted, 3).Select(slug => slug.Value));
    }

    [Fact]
    public void A_number_never_makes_a_slug_too_long()
    {
        var wanted = Slug.Create(new string('a', Slug.MaxLength)).Value;

        Assert.All(SlugRules.Candidates(wanted, 12), slug => Assert.True(slug.Value.Length <= Slug.MaxLength));
        Assert.EndsWith("-12", SlugRules.Candidates(wanted, 12)[^1].Value, StringComparison.Ordinal);
    }

    [Fact]
    public void A_redirect_leads_to_the_owner_not_to_a_slug_so_a_chain_always_ends_at_the_newest()
    {
        var redirect = SlugRedirect.For(SlugOwner.Category, 7, Slug.Create("old-name").Value);

        Assert.Equal(SlugOwner.Category, redirect.Owner);
        Assert.Equal(7, redirect.EntityId);
        Assert.Equal("old-name", redirect.OldSlug.Value);
    }
}
