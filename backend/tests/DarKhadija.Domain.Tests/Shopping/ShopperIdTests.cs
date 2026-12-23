using DarKhadija.Domain.Shopping;

namespace DarKhadija.Domain.Tests.Shopping;

public sealed class ShopperIdTests
{
    [Fact]
    public void A_new_guest_is_found_again_by_her_cookie()
    {
        var guest = ShopperId.NewGuest();

        Assert.Equal(guest, ShopperId.ParseGuest(guest.Value));
        Assert.NotEqual(guest, ShopperId.NewGuest());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("guest")]
    [InlineData("1234")]
    [InlineData("00000000000000000000000000000000")]
    [InlineData("0f8fad5bd9cb469fa16570867728950e:cart")]
    public void Anything_else_is_nobody(string? value) => Assert.Null(ShopperId.ParseGuest(value));

    /// <summary>The id is all that protects her bag, so it must not reach a log by accident.</summary>
    [Fact]
    public void Its_text_does_not_reveal_it()
    {
        var guest = ShopperId.NewGuest();

        Assert.DoesNotContain(guest.Value, $"{guest}", StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void A_customer_is_the_same_on_every_device_and_never_a_guest()
    {
        var customer = ShopperId.Customer(7);

        Assert.Equal(customer, ShopperId.Customer(7));
        Assert.NotEqual(customer, ShopperId.Customer(8));
        Assert.Equal(7, customer.CustomerId);
        Assert.Null(ShopperId.NewGuest().CustomerId);
        Assert.Equal("customer", $"{customer}");
        Assert.Throws<InvalidOperationException>(() => customer.Value); // Nothing of hers goes into the guests' keys.
        Assert.Throws<ArgumentOutOfRangeException>(() => ShopperId.Customer(0));
    }
}
