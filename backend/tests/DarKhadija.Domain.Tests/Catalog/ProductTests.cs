using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Catalog;

/// <summary>T022: prices, publishing, the variant matrix with stock movements, and pictures (FR-004 to FR-010).</summary>
public class ProductTests
{
    private static readonly DateTime Now = new(2026, 12, 19, 10, 0, 0, DateTimeKind.Utc);

    private static readonly Dictionary<int, string> NoColors = [];
    private static readonly Dictionary<int, string> NoSizes = [];

    internal static Money Egp(decimal amount) => Money.Create(amount).Value;

    internal static ProductPrices Prices(decimal price, decimal? compareAt = null) =>
        new(Egp(price), compareAt is { } was ? Egp(was) : null, null);

    internal static ProductContent Content(
        string? nameAr = "فستان سهرة", string? nameEn = "Evening dress",
        string? descriptionAr = "<p>قماش ناعم</p>", string? descriptionEn = "<p>Soft fabric</p>", int categoryId = 1) =>
        new(nameAr, nameEn, null, null, descriptionAr, descriptionEn, categoryId, 1, 1, null, null, null,
            null, null, null, null, null, null, null, null, null, null, null, null, null, [], []);

    internal static Product Draft(ProductContent? content = null, decimal price = 1200) =>
        Product.Create(content ?? Content(), Slug.Create("evening-dress").Value, Prices(price), 1).Value;

    /// <summary>Ids come from the database, so tests give them by hand.</summary>
    internal static T WithId<T>(T entity, int id)
    {
        var type = typeof(T);
        while (type.GetProperty("Id", System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.DeclaredOnly) is null)
        {
            type = type.BaseType!;
        }

        type.GetProperty("Id")!.SetValue(entity, id);
        return entity;
    }

    private static ProductImage Picture(int id) =>
        WithId(new ProductImage($"products/1/{id}", $"https://cdn.test/{id}-1600.webp", 1600, 2000, [480, 960, 1200, 1600], "data:image/webp;base64,AA"), id);

    private static Product Publishable()
    {
        var product = Draft();
        product.AddImage(Picture(1));
        return product;
    }

    [Fact]
    public void A_new_product_is_a_draft_with_one_variant_without_options()
    {
        var product = Draft();

        Assert.Equal(ProductStatus.Draft, product.Status);
        var variant = Assert.Single(product.Variants);
        Assert.True(variant.IsDefault);
        Assert.True(variant.IsActive);
        Assert.Equal(0, variant.StockQuantity);
        Assert.Null(product.PublishedAt);
    }

    [Fact]
    public void The_price_before_the_discount_must_be_above_the_price()
    {
        var refused = Product.Create(Content(), Slug.Create("a").Value, Prices(1000, 1000), 1);
        Assert.Equal("COMPARE_PRICE_INVALID", refused.Error.Code);

        var product = Draft();
        Assert.Equal("COMPARE_PRICE_INVALID", product.SetPrices(Prices(1000, 900)).Error.Code);
        Assert.Equal(1200, product.Price.Amount);

        Assert.True(product.SetPrices(Prices(1000, 1500)).IsSuccess);
        Assert.Equal(1500, product.CompareAtPrice!.Amount);
    }

    [Fact]
    public void An_incomplete_draft_can_be_saved_but_not_published()
    {
        var product = Draft(Content(nameEn: null, descriptionAr: "<p> </p>", descriptionEn: null), price: 0);

        var published = product.Publish(Now);

        Assert.True(published.IsFailure);
        Assert.Equal("PRODUCT_NOT_PUBLISHABLE", published.Error.Code);
        Assert.Equal(["nameEn", "descriptionAr", "descriptionEn", "price", "image"], published.Error.Missing);
        Assert.Equal(ProductStatus.Draft, product.Status);
    }

    [Fact]
    public void Publishing_needs_an_active_variant()
    {
        var product = Publishable();
        product.SetVariants(NoColors, NoSizes, [new VariantRow(null, null, null, 0, IsActive: false)], 7);

        Assert.Equal(["variant"], product.Publish(Now).Error.Missing);
    }

    [Fact]
    public void The_first_publish_sets_the_date_and_later_ones_keep_it()
    {
        var product = Publishable();

        Assert.True(product.Publish(Now).IsSuccess);
        product.Archive();
        Assert.Equal(ProductStatus.Archived, product.Status);
        Assert.True(product.Publish(Now.AddDays(3)).IsSuccess);

        Assert.Equal(ProductStatus.Active, product.Status);
        Assert.Equal(Now, product.PublishedAt);
    }

    [Fact]
    public void An_active_product_cannot_lose_what_publishing_needs()
    {
        var product = Publishable();
        product.Publish(Now);

        var changed = product.Change(Content(descriptionEn: ""), product.Slug, Prices(1200), 1);

        Assert.Equal("PRODUCT_NOT_PUBLISHABLE", changed.Error.Code);
        Assert.Equal(["descriptionEn"], changed.Error.Missing);
    }

    [Fact]
    public void Moving_to_another_category_puts_it_last_there()
    {
        var product = Draft();

        product.Change(Content(categoryId: 1), product.Slug, Prices(1200), 9);
        Assert.Equal(1, product.DisplayOrder);

        product.Change(Content(categoryId: 2), product.Slug, Prices(1200), 9);
        Assert.Equal(2, product.CategoryId);
        Assert.Equal(9, product.DisplayOrder);
    }

    [Fact]
    public void A_stale_row_version_is_refused()
    {
        var product = Draft();

        Assert.True(product.CheckVersion([]).IsSuccess);
        Assert.Equal("CONCURRENCY_CONFLICT", product.CheckVersion([1, 2]).Error.Code);
    }

    [Fact]
    public void Two_colours_and_three_sizes_make_six_variants_with_skus()
    {
        var product = WithId(Draft(), 42);
        var colors = new Dictionary<int, string> { [1] = "rose-pink", [2] = "black" };
        var sizes = new Dictionary<int, string> { [10] = "S", [11] = "M", [12] = "L" };
        var rows = colors.Keys.SelectMany(color => sizes.Keys.Select(size => new VariantRow(color, size, null, 2, true))).ToList();

        var saved = product.SetVariants(colors, sizes, rows, 7);

        Assert.True(saved.IsSuccess);
        Assert.Equal(6, product.Variants.Count);
        Assert.DoesNotContain(product.Variants, variant => variant.IsDefault);
        Assert.Contains(product.Variants, variant => variant.Sku == "DK-42-ROS-S");
        Assert.Contains(product.Variants, variant => variant.Sku == "DK-42-BLA-L");
        Assert.All(product.Variants, variant => Assert.Equal(2, variant.StockQuantity));
    }

    [Fact]
    public void Skus_wait_for_the_product_id()
    {
        var product = Draft();
        var colors = new Dictionary<int, string> { [1] = "black" };

        product.SetVariants(colors, NoSizes, [new VariantRow(1, null, null, 0, true)], 7);
        Assert.Null(Assert.Single(product.Variants).Sku);

        WithId(product, 5).AssignMissingSkus(colors, NoSizes);
        Assert.Equal("DK-5-BLA", Assert.Single(product.Variants).Sku);
    }

    [Fact]
    public void A_typed_sku_is_kept_in_capitals_and_may_not_repeat()
    {
        var product = WithId(Draft(), 3);
        var sizes = new Dictionary<int, string> { [10] = "S", [11] = "M" };

        var repeated = product.SetVariants(NoColors, sizes, [new VariantRow(null, 10, "ab-1", 0, true), new VariantRow(null, 11, "AB-1 ", 0, true)], 7);
        Assert.Equal("SKU_TAKEN", repeated.Error.Code);

        product.SetVariants(NoColors, sizes, [new VariantRow(null, 10, " ab-1", 0, true), new VariantRow(null, 11, null, 0, true)], 7);
        Assert.Contains(product.Variants, variant => variant.Sku == "AB-1");
        Assert.Contains(product.Variants, variant => variant.Sku == "DK-3-M");
    }

    [Fact]
    public void The_rows_must_be_exactly_the_chosen_pairs()
    {
        var product = Draft();
        var sizes = new Dictionary<int, string> { [10] = "S", [11] = "M" };

        var missing = product.SetVariants(NoColors, sizes, [new VariantRow(null, 10, null, 0, true)], 7);
        var repeated = product.SetVariants(NoColors, sizes, [new VariantRow(null, 10, null, 0, true), new VariantRow(null, 10, null, 0, true)], 7);

        Assert.Equal("VALIDATION_FAILED", missing.Error.Code);
        Assert.True(missing.Error.Fields!.ContainsKey("rows"));
        Assert.Equal("VALIDATION_FAILED", repeated.Error.Code);
        Assert.True(Assert.Single(product.Variants).IsDefault);
    }

    [Fact]
    public void Stock_never_goes_below_zero()
    {
        var product = Draft();

        var refused = product.SetVariants(NoColors, NoSizes, [new VariantRow(null, null, null, -1, true)], 7);
        Assert.Equal("STOCK_NEGATIVE", refused.Error.Code);

        var variant = product.Variants[0];
        variant.AdjustStock(3, StockReason.Restock, 7);
        Assert.Equal("STOCK_NEGATIVE", variant.AdjustStock(-4, StockReason.Damage, 7).Error.Code);
        Assert.Equal(3, variant.StockQuantity);
    }

    [Fact]
    public void Every_stock_change_is_recorded_with_the_stock_after_it()
    {
        var product = Draft();
        var variant = product.Variants[0];

        product.SetVariants(NoColors, NoSizes, [new VariantRow(null, null, null, 5, true)], 7);
        variant.AdjustStock(-2, StockReason.Damage, 7, "Torn seam");
        product.SetVariants(NoColors, NoSizes, [new VariantRow(null, null, null, 3, true)], 7);

        Assert.Collection(
            variant.Movements,
            first => { Assert.Equal(5, first.Change); Assert.Equal(5, first.QuantityAfter); Assert.Equal(StockReason.Correction, first.Reason); },
            second => { Assert.Equal(-2, second.Change); Assert.Equal(3, second.QuantityAfter); Assert.Equal("Torn seam", second.Note); });
        Assert.True(variant.HasStockHistory);
    }

    [Fact]
    public void A_removed_variant_without_stock_history_goes()
    {
        var product = Draft();
        var sizes = new Dictionary<int, string> { [10] = "S" };

        product.SetVariants(NoColors, sizes, [new VariantRow(null, 10, null, 0, true)], 7);

        var only = Assert.Single(product.Variants);
        Assert.Equal(10, only.SizeId);
    }

    [Fact]
    public void A_removed_variant_with_stock_history_stays_off_with_no_stock()
    {
        var product = Draft();
        product.SetVariants(NoColors, NoSizes, [new VariantRow(null, null, null, 4, true)], 7);
        var sizes = new Dictionary<int, string> { [10] = "S" };

        product.SetVariants(NoColors, sizes, [new VariantRow(null, 10, null, 1, true)], 7);

        Assert.Equal(2, product.Variants.Count);
        var old = Assert.Single(product.Variants, variant => variant.IsDefault);
        Assert.False(old.IsActive);
        Assert.True(old.IsRetired);
        Assert.Equal(0, old.StockQuantity);
        Assert.Equal(-4, old.Movements[^1].Change);
    }

    [Fact]
    public void Pictures_follow_the_order_she_gives_the_first_is_the_cover()
    {
        var product = Draft();
        product.AddImage(Picture(1));
        product.AddImage(Picture(2));
        product.AddImage(Picture(3));

        Assert.True(product.ReorderImages([3, 1, 2]).IsSuccess);

        Assert.Equal([3, 1, 2], product.Images.Select(image => image.Id));
        Assert.Equal("ORDER_OUT_OF_DATE", product.ReorderImages([3, 1]).Error.Code);
    }

    [Fact]
    public void A_picture_may_show_only_one_of_the_product_colours()
    {
        var product = Draft();
        product.AddImage(Picture(1));
        var colors = new Dictionary<int, string> { [1] = "black", [2] = "rose" };
        product.SetVariants(colors, NoSizes, [new VariantRow(1, null, null, 0, true), new VariantRow(2, null, null, 0, true)], 7);

        Assert.Equal("VALIDATION_FAILED", product.DescribeImage(1, null, null, 9).Error.Code);
        Assert.Equal("IMAGE_NOT_FOUND", product.DescribeImage(5, null, null, null).Error.Code);
        Assert.True(product.DescribeImage(1, " فستان أسود ", "Black dress", 2).IsSuccess);
        Assert.Equal("فستان أسود", product.Images[0].AltAr);
        Assert.Equal(2, product.Images[0].ColorId);

        // Rose is no longer offered: the picture keeps its text and loses the colour.
        product.SetVariants(new Dictionary<int, string> { [1] = "black" }, NoSizes, [new VariantRow(1, null, null, 0, true)], 7);
        Assert.Null(product.Images[0].ColorId);
        Assert.Equal("Black dress", product.Images[0].AltEn);
    }

    [Fact]
    public void Removing_a_picture_returns_it_for_its_files_to_be_deleted()
    {
        var product = Draft();
        product.AddImage(Picture(1));

        var removed = product.RemoveImage(1);

        Assert.Equal("products/1/1", removed.Value.StorageKey);
        Assert.Empty(product.Images);
        Assert.Equal("IMAGE_NOT_FOUND", product.RemoveImage(1).Error.Code);
    }

    [Theory]
    [InlineData(7, "rose-pink", "XL", "DK-7-ROS-XL")]
    [InlineData(7, null, "M", "DK-7-M")]
    [InlineData(7, "a-b", null, "DK-7-AB")]
    [InlineData(7, null, null, "DK-7")]
    public void Skus_are_made_from_the_id_colour_and_size(int id, string? color, string? size, string expected) =>
        Assert.Equal(expected, SkuGenerator.For(id, color, size));

    [Fact]
    public void A_made_sku_already_used_gets_a_number()
    {
        var taken = new HashSet<string> { "DK-7-M", "DK-7-M-2" };

        Assert.Equal("DK-7-M-3", SkuGenerator.Free("DK-7-M", taken));
        Assert.Equal("DK-7-L", SkuGenerator.Free("DK-7-L", taken));
    }

    [Fact]
    public void A_product_shoppers_see_keeps_a_picture_and_an_active_variant()
    {
        var product = Publishable();
        product.Publish(Now);

        Assert.Equal(["image"], product.RemoveImage(1).Error.Missing);
        Assert.Equal(
            ["variant"],
            product.SetVariants(NoColors, NoSizes, [new VariantRow(null, null, null, 0, IsActive: false)], 7).Error.Missing);
    }

    [Fact]
    public void A_duplicate_is_a_draft_with_the_same_fields_and_matrix_but_no_stock_skus_pictures_or_date()
    {
        var product = WithId(Publishable(), 4);
        product.SetVariants(
            new Dictionary<int, string> { [1] = "black", [2] = "rose" }, NoSizes,
            [new VariantRow(1, null, null, 5, true), new VariantRow(2, null, null, 0, false)], 7);
        product.Publish(Now);
        product.MarkBestSeller(true, 3);

        var copy = product.Duplicate(Slug.Create("evening-dress-2").Value, 9);

        Assert.Equal((ProductStatus.Draft, "evening-dress-2", 9), (copy.Status, copy.Slug.Value, copy.DisplayOrder));
        Assert.Equal((product.NameAr, product.NameEn, product.Price, product.CategoryId), (copy.NameAr, copy.NameEn, copy.Price, copy.CategoryId));
        Assert.Null(copy.PublishedAt);
        Assert.False(copy.IsBestSeller);
        Assert.Null(copy.BestSellerOrder);
        Assert.Empty(copy.Images);
        Assert.Equal([(1, true), (2, false)], copy.Variants.Select(variant => (variant.ColorId!.Value, variant.IsActive)));
        Assert.All(copy.Variants, variant => Assert.Equal((0, null), (variant.StockQuantity, variant.Sku)));
    }

    [Fact]
    public void Moving_to_another_category_takes_the_place_given_and_to_the_same_one_changes_nothing()
    {
        var product = Draft();

        Assert.False(product.MoveToCategory(1, 8));
        Assert.Equal(1, product.DisplayOrder);

        Assert.True(product.MoveToCategory(2, 8));
        Assert.Equal((2, 8), (product.CategoryId, product.DisplayOrder));
    }

    [Fact]
    public void A_copied_picture_keeps_its_sizes_alt_text_and_colour()
    {
        var product = Publishable();
        var image = product.Images[0];
        product.SetVariants(new Dictionary<int, string> { [1] = "black" }, NoSizes, [new VariantRow(1, null, null, 1, true)], 7);
        product.DescribeImage(image.Id, "صورة", "Picture", 1);

        var copy = image.CopyAs("products/9/new", "https://cdn.test/new-1600.webp");

        Assert.Equal(("products/9/new", "https://cdn.test/new-1600.webp"), (copy.StorageKey, copy.Url));
        Assert.Equal((image.Width, image.Height, image.Widths, image.Lqip), (copy.Width, copy.Height, copy.Widths, copy.Lqip));
        Assert.Equal(("صورة", "Picture", (int?)1), (copy.AltAr, copy.AltEn, copy.ColorId));
    }
}
