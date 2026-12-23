using DarKhadija.Domain.Orders;
using static DarKhadija.Domain.Tests.Orders.OrderSamples;

namespace DarKhadija.Domain.Tests.Orders;

/// <summary>T004: who gets the parcel (011, FR-002a). The rules of the address itself are AddressDetails (010).</summary>
public sealed class DeliveryDetailsTests
{
    [Theory]
    [InlineData("منى أحمد", "01012345678", false)]
    [InlineData(" منى أحمد ", "+20 101 234 5678", false)]
    [InlineData("سارة إبراهيم", "01012345678", true)]
    [InlineData("منى أحمد", "01234567890", true)]
    public void Another_name_or_phone_is_another_recipient(string name, string phone, bool another)
    {
        var details = DeliveryDetails.Create(name, phone, Mona(), Address(), Giza).Value;

        Assert.Equal((name.Trim(), another), (details.RecipientName, details.HasOtherRecipient));
        Assert.Equal(("شارع التحرير", "Giza"), (details.Address.Street, details.GovernorateName.En));
    }

    [Theory]
    [InlineData("م", "01012345678", "recipientName")]
    [InlineData(null, "01012345678", "recipientName")]
    [InlineData("منى\nأحمد", "01012345678", "recipientName")]
    [InlineData("منى أحمد", "0225551234", "recipientPhone")]
    [InlineData("منى أحمد", "+447700900123", "recipientPhone")]
    [InlineData("منى أحمد", null, "recipientPhone")]
    [InlineData("", "", "recipientName,recipientPhone")]
    public void A_wrong_name_or_phone_is_refused_and_named(string? name, string? phone, string fields)
    {
        var refused = DeliveryDetails.Create(name, phone, Mona(), Address(), Giza);

        Assert.Equal("VALIDATION_FAILED", refused.Error.Code);
        Assert.Equal(fields.Split(','), refused.Error.Fields!.Keys);
    }

    [Fact]
    public void A_name_has_at_most_100_characters()
    {
        Assert.True(DeliveryDetails.Create(new string('س', 100), "01012345678", Mona(), Address(), Giza).IsSuccess);
        Assert.True(DeliveryDetails.Create(new string('س', 101), "01012345678", Mona(), Address(), Giza).IsFailure);
    }
}
