using DarKhadija.Domain.Shopping;

namespace DarKhadija.Domain.Tests.Shopping;

public sealed class ListMergeTests
{
    private const int A = 1;

    private const int B = 2;

    private static readonly DateTime Now = new(2026, 12, 23, 0, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void A_line_in_both_bags_is_summed_and_the_others_stay()
    {
        var merged = ListMerge.Cart([Line(A, 2), Line(B, 1)], [Line(A, 1)], Stock((A, 20), (B, 20)));

        Assert.Equal([Line(A, 3), Line(B, 1)], merged.Items);
        Assert.False(merged.IsFull);
    }

    [Theory]
    [InlineData(6, 8, 40, 10)] // Ten pieces a line.
    [InlineData(2, 3, 4, 4)] // No more than there are.
    [InlineData(8, 2, 3, 8)] // Stock fell under what the account had,
    [InlineData(2, 8, 3, 8)] // under what the guest had,
    [InlineData(2, 5, 0, 5)] // or to nothing: the bag explains it (009).
    public void Stock_and_ten_pieces_cap_the_sum_but_no_line_shrinks(int account, int guest, int stock, int expected) =>
        Assert.Equal(expected, Assert.Single(
            ListMerge.Cart([Line(A, account)], [Line(A, guest)], Stock((A, stock))).Items).Quantity);

    [Fact]
    public void An_existing_line_keeps_its_price_and_its_place()
    {
        var account = new CartLine(A, 1, 100m, Now.AddDays(-9));
        var guest = new CartLine(A, 1, 250m, Now);

        Assert.Equal(account with { Quantity = 2 }, Assert.Single(ListMerge.Cart([account], [guest], Stock((A, 20))).Items));
    }

    [Fact]
    public void A_guest_line_comes_as_she_left_it_even_when_it_cannot_be_bought()
    {
        var guest = new CartLine(A, 3, 250m, Now.AddDays(-2));

        Assert.Equal([guest], ListMerge.Cart([], [guest], Stock()).Items);
    }

    [Fact]
    public void The_newest_guest_lines_fill_what_is_left_of_thirty()
    {
        CartLine[] account = [.. Enumerable.Range(1, 28).Select(id => Line(id, 1))];
        CartLine[] guest = [
            Line(101, 1) with { AddedAt = Now.AddHours(-3) },
            Line(102, 1) with { AddedAt = Now.AddHours(-1) },
            Line(1, 1) with { AddedAt = Now.AddHours(-9) }, // Joins its line, so it needs no room.
            Line(103, 1) with { AddedAt = Now.AddHours(-2) },
        ];

        var merged = ListMerge.Cart(account, guest, Stock((1, 20)));

        Assert.Equal([.. Enumerable.Range(1, 28), 102, 103], merged.Items.Select(line => line.VariantId));
        Assert.Equal(2, merged.Items[0].Quantity);
        Assert.True(merged.IsFull);
    }

    [Fact]
    public void Exactly_thirty_lines_are_not_too_many()
    {
        var merged = ListMerge.Cart(
            [.. Enumerable.Range(1, 29).Select(id => Line(id, 1))], [Line(30, 1), Line(29, 1)], Stock((29, 20)));

        Assert.Equal(CartLimits.MaxLines, merged.Items.Count);
        Assert.False(merged.IsFull);
    }

    [Fact]
    public void Favourites_are_joined()
    {
        var merged = ListMerge.Favorites([25, 26], [24, 25]);

        Assert.Equal([25, 26, 24], merged.Items);
        Assert.False(merged.IsFull);
    }

    [Fact]
    public void The_newest_guest_favourites_fill_what_is_left_of_200()
    {
        int[] account = [.. Enumerable.Range(1, 199)];

        var merged = ListMerge.Favorites(account, [1, 302, 301]);

        Assert.Equal([.. account, 302], merged.Items);
        Assert.True(merged.IsFull);
        Assert.False(ListMerge.Favorites(merged.Items, [1, 302]).IsFull);
    }

    private static CartLine Line(int variant, int quantity) => new(variant, quantity, 100m, Now);

    private static Dictionary<int, int> Stock(params (int Variant, int Pieces)[] stock) =>
        stock.ToDictionary(item => item.Variant, item => item.Pieces);
}
