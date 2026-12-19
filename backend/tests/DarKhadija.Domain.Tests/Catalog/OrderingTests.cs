using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Catalog;

/// <summary>T038: the order of products in a category and of the best sellers (FR-014, FR-015).</summary>
public class OrderingTests
{
    private static Product Make(int id, int categoryId = 1, int place = 1) =>
        ProductTests.WithId(
            Product.Create(
                ProductTests.Content(categoryId: categoryId), Slug.Create($"p-{id}").Value, ProductTests.Prices(500), place).Value,
            id);

    private static Product BestSeller(int id, int place)
    {
        var product = Make(id);
        product.MarkBestSeller(true, place);
        return product;
    }

    [Fact]
    public void Flagging_puts_it_last_among_the_best_sellers_and_unflagging_takes_it_out()
    {
        var product = Make(1);
        Assert.False(product.IsBestSeller);
        Assert.Null(product.BestSellerOrder);

        product.MarkBestSeller(true, ProductOrdering.NextBestSellerPlace(4));
        Assert.True(product.IsBestSeller);
        Assert.Equal(5, product.BestSellerOrder);

        product.MarkBestSeller(false, 99);
        Assert.False(product.IsBestSeller);
        Assert.Null(product.BestSellerOrder);
    }

    [Fact]
    public void Flagging_again_keeps_its_place()
    {
        var product = BestSeller(1, 2);

        product.MarkBestSeller(true, 9);

        Assert.Equal(2, product.BestSellerOrder);
    }

    [Fact]
    public void The_first_best_seller_takes_the_first_place() =>
        Assert.Equal(1, ProductOrdering.NextBestSellerPlace(null));

    [Fact]
    public void A_product_moved_to_another_category_goes_last_there()
    {
        var product = Make(1, categoryId: 1, place: 3);

        Assert.True(product.Change(ProductTests.Content(categoryId: 2), product.Slug, ProductTests.Prices(500), 8).IsSuccess);

        Assert.Equal(2, product.CategoryId);
        Assert.Equal(8, product.DisplayOrder);
    }

    [Fact]
    public void A_product_kept_in_its_category_keeps_its_place()
    {
        var product = Make(1, categoryId: 1, place: 3);

        Assert.True(product.Change(ProductTests.Content(categoryId: 1), product.Slug, ProductTests.Prices(500), 8).IsSuccess);

        Assert.Equal(3, product.DisplayOrder);
    }

    [Fact]
    public void A_category_order_numbers_its_products_from_one()
    {
        Product[] products = [Make(10, place: 1), Make(11, place: 2), Make(12, place: 3)];

        Assert.True(ProductOrdering.InCategory(products, [12, 10, 11]).IsSuccess);

        Assert.Equal([2, 3, 1], products.Select(product => product.DisplayOrder));
    }

    [Fact]
    public void The_best_sellers_order_numbers_them_from_one()
    {
        Product[] products = [BestSeller(10, 1), BestSeller(11, 4), BestSeller(12, 7)];

        Assert.True(ProductOrdering.BestSellers(products, [11, 12, 10]).IsSuccess);

        Assert.Equal([3, 1, 2], products.Select(product => product.BestSellerOrder!.Value));
    }

    public static TheoryData<int[]> NotTheSameList => new()
    {
        { [10, 11] },          // one missing
        { [10, 11, 12, 13] },  // one extra
        { [10, 11, 11] },      // one twice
        { [] },
    };

    [Theory]
    [MemberData(nameof(NotTheSameList))]
    public void A_category_order_must_name_each_product_once(int[] ids)
    {
        Product[] products = [Make(10, place: 1), Make(11, place: 2), Make(12, place: 3)];

        Assert.Equal("ORDER_OUT_OF_DATE", ProductOrdering.InCategory(products, ids).Error.Code);
        Assert.Equal([1, 2, 3], products.Select(product => product.DisplayOrder));
    }

    [Theory]
    [MemberData(nameof(NotTheSameList))]
    public void A_best_sellers_order_must_name_each_best_seller_once(int[] ids)
    {
        Product[] products = [BestSeller(10, 1), BestSeller(11, 2), BestSeller(12, 3)];

        Assert.Equal("ORDER_OUT_OF_DATE", ProductOrdering.BestSellers(products, ids).Error.Code);
        Assert.Equal([1, 2, 3], products.Select(product => product.BestSellerOrder!.Value));
    }

    [Fact]
    public void A_product_that_is_not_a_best_seller_cannot_be_ordered_among_them()
    {
        Product[] products = [BestSeller(10, 1), Make(11)];

        Assert.Equal("ORDER_OUT_OF_DATE", ProductOrdering.BestSellers(products, [11, 10]).Error.Code);
    }
}
