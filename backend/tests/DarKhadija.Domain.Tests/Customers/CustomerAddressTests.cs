using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;

namespace DarKhadija.Domain.Tests.Customers;

/// <summary>T041 (US3, FR-007): what an address needs, at most ten, and which one is the default.</summary>
public class CustomerAddressTests
{
    private const int CustomerId = 7;

    [Fact]
    public void An_address_keeps_what_she_typed_trimmed()
    {
        var address = CustomerAddress.Add([], CustomerId, Typed(
            label: " المنزل ", governorateId: 3, city: " مدينة نصر ", area: " الحي السابع ", street: " شارع الطيران ",
            building: " ١٢ أ ", floor: " 4 ", apartment: " 9 ", landmark: " بجوار المسجد ", extraPhone: "٠١١٩٨٧٦٥٤٣٢").Value).Value;

        Assert.Equal((CustomerId, 3, "المنزل"), (address.CustomerId, address.GovernorateId, address.Label));
        Assert.Equal(("مدينة نصر", "الحي السابع", "شارع الطيران"), (address.City, address.Area, address.Street));
        Assert.Equal(("١٢ أ", "4", "9"), (address.Building, address.Floor, address.Apartment));
        Assert.Equal(("بجوار المسجد", "+201198765432"), (address.Landmark, address.ExtraPhone?.Value));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("   ")]
    public void What_is_optional_may_be_empty(string? nothing)
    {
        var typed = Typed(
            label: nothing, area: nothing, floor: nothing, apartment: nothing, landmark: nothing, extraPhone: nothing).Value;

        Assert.Equal((null, null, null), (typed.Label, typed.Area, typed.Floor));
        Assert.Equal((null, null, null), (typed.Apartment, typed.Landmark, typed.ExtraPhone));
    }

    [Fact]
    public void Every_wrong_field_is_named_at_once()
    {
        var error = AddressDetails.Create(null, 0, " ", null, null, "", null, null, "a\nb", "0223456789").Error;

        Assert.Equal(("VALIDATION_FAILED", ErrorType.Validation), (error.Code, error.Type));
        Assert.Equal(
            ["building", "city", "extraPhone", "governorateId", "landmark", "street"],
            error.Fields!.Keys.Order(StringComparer.Ordinal));
    }

    [Theory]
    [InlineData("label", 30)]
    [InlineData("city", 100)]
    [InlineData("area", 100)]
    [InlineData("street", 100)]
    [InlineData("building", 20)]
    [InlineData("floor", 20)]
    [InlineData("apartment", 20)]
    [InlineData("landmark", 200)]
    public void Each_text_has_its_length_and_no_control_characters(string field, int length)
    {
        Assert.True(With(field, new string('a', length)).IsSuccess);
        AssertField(field, With(field, new string('a', length + 1)));
        AssertField(field, With(field, "a\u0000b"));
    }

    [Theory]
    [InlineData("01012345678", true)]
    [InlineData("1012345678", true)]
    [InlineData("0201012345678", false)]
    [InlineData("+966501234567", false)]
    [InlineData("call me", false)]
    public void The_extra_phone_is_an_Egyptian_mobile(string phone, bool accepted)
    {
        var result = Typed(extraPhone: phone);

        if (accepted)
        {
            Assert.Equal("+201012345678", result.Value.ExtraPhone!.Value);
        }
        else
        {
            AssertField("extraPhone", result);
        }
    }

    [Fact]
    public void The_first_address_is_the_default_and_later_ones_are_not()
    {
        List<CustomerAddress> all = [];

        all.Add(Add(all));
        all.Add(Add(all));

        Assert.Equal([true, false], all.Select(address => address.IsDefault));
    }

    [Fact]
    public void She_has_at_most_ten()
    {
        List<CustomerAddress> all = [];
        for (var count = 0; count < CustomerAddress.MaxCount; count++)
        {
            all.Add(Add(all));
        }

        var refused = CustomerAddress.Add(all, CustomerId, Typed().Value);

        Assert.Equal(10, all.Count);
        Assert.Equal(("ADDRESS_LIMIT", ErrorType.Conflict), (refused.Error.Code, refused.Error.Type));
    }

    [Fact]
    public void Another_default_takes_the_place_of_the_first()
    {
        var all = Three();

        all[1].MakeDefault(all);

        Assert.Equal([false, true, false], all.Select(address => address.IsDefault));
    }

    [Fact]
    public void A_change_replaces_every_field_but_not_whose_it_is_or_the_default()
    {
        var address = Add([]);

        address.Change(Typed(governorateId: 5, city: "الدقي", street: "شارع التحرير", building: "7").Value);

        Assert.Equal((CustomerId, 5, "الدقي"), (address.CustomerId, address.GovernorateId, address.City));
        Assert.Equal(("شارع التحرير", "7", null), (address.Street, address.Building, address.Label));
        Assert.True(address.IsDefault);
    }

    [Fact]
    public void The_newest_other_address_follows_a_default_that_goes()
    {
        var all = Three();

        Assert.Same(all[2], all[0].DefaultWithout(all));
        Assert.Null(all[1].DefaultWithout(all)); // It was not the default, so nothing changes.
        Assert.Null(all[0].DefaultWithout([all[0]]));
    }

    private static List<CustomerAddress> Three()
    {
        List<CustomerAddress> all = [];
        for (var id = 1; id <= 3; id++)
        {
            var address = Add(all);
            typeof(Entity<int>).GetProperty("Id")!.SetValue(address, id); // As the database would.
            all.Add(address);
        }

        return all;
    }

    private static CustomerAddress Add(IReadOnlyCollection<CustomerAddress> all) =>
        CustomerAddress.Add(all, CustomerId, Typed(label: "Home").Value).Value;

    private static Result<AddressDetails> With(string field, string value) => field switch
    {
        "label" => Typed(label: value),
        "city" => Typed(city: value),
        "area" => Typed(area: value),
        "street" => Typed(street: value),
        "building" => Typed(building: value),
        "floor" => Typed(floor: value),
        "apartment" => Typed(apartment: value),
        "landmark" => Typed(landmark: value),
        _ => throw new ArgumentOutOfRangeException(nameof(field)),
    };

    private static Result<AddressDetails> Typed(
        string? label = null, int governorateId = 1, string? city = "Nasr City", string? area = null, string? street = "Tayaran",
        string? building = "12", string? floor = null, string? apartment = null, string? landmark = null, string? extraPhone = null) =>
        AddressDetails.Create(label, governorateId, city, area, street, building, floor, apartment, landmark, extraPhone);

    private static void AssertField(string field, Result<AddressDetails> result)
    {
        Assert.Equal("VALIDATION_FAILED", result.Error.Code);
        Assert.Equal([field], result.Error.Fields!.Keys);
    }
}
