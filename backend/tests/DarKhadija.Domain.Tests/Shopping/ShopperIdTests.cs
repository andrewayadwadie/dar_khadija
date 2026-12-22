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
}
