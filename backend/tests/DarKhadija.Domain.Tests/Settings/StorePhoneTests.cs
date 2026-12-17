using DarKhadija.Domain.Common;
using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Settings;

public class StorePhoneTests
{
    private static readonly LocalizedText Label = LocalizedText.Create("المبيعات", "Sales", StorePhone.MaxLabelLength).Value;

    private readonly List<StorePhone> _phones = [];

    [Fact]
    public void Number_is_kept_in_international_form() =>
        Assert.Equal("+201012345678", Add("٠١٠ ١٢٣٤ ٥٦٧٨").Number.Value);

    [Fact]
    public void Choosing_a_new_primary_moves_the_mark()
    {
        var first = Add(isWhatsApp: true, isPrimary: true);
        var second = Add(isWhatsApp: true);

        Assert.True(Change(second, isWhatsApp: true, isPrimary: true).IsSuccess);

        Assert.False(first.IsPrimaryWhatsApp);
        Assert.True(first.IsWhatsApp);
        Assert.True(second.IsPrimaryWhatsApp);
    }

    [Fact]
    public void New_number_can_take_the_mark()
    {
        var first = Add(isWhatsApp: true, isPrimary: true);

        var second = Add(isWhatsApp: true, isPrimary: true);

        Assert.False(first.IsPrimaryWhatsApp);
        Assert.True(second.IsPrimaryWhatsApp);
    }

    [Fact]
    public void Only_a_whatsapp_number_can_be_primary()
    {
        var first = Add(isWhatsApp: true, isPrimary: true);
        var second = Add();

        var changed = Change(second, isWhatsApp: false, isPrimary: true);
        var added = StorePhone.Add(_phones, Label, Number(), isWhatsApp: false, isPrimary: true);

        Assert.Equal("PRIMARY_PHONE_NOT_WHATSAPP", changed.Error.Code);
        Assert.Equal("PRIMARY_PHONE_NOT_WHATSAPP", added.Error.Code);
        Assert.Contains("isPrimaryWhatsApp", added.Error.Fields!);
        Assert.True(first.IsPrimaryWhatsApp);
    }

    [Fact]
    public void Unmarking_whatsapp_on_the_primary_leaves_none()
    {
        var first = Add(isWhatsApp: true, isPrimary: true);
        Add(isWhatsApp: true);

        Assert.True(Change(first, isWhatsApp: false, isPrimary: false).IsSuccess);

        Assert.DoesNotContain(_phones, phone => phone.IsPrimaryWhatsApp);
    }

    [Fact]
    public void New_numbers_go_last_and_an_eleventh_is_refused()
    {
        for (var count = 1; count <= StorePhone.MaxCount; count++)
        {
            Assert.Equal(count, Add().DisplayOrder);
        }

        var refused = StorePhone.Add(_phones, Label, Number(), isWhatsApp: false, isPrimary: false);

        Assert.Equal("PHONE_LIMIT_REACHED", refused.Error.Code);
        Assert.Equal(ErrorType.Conflict, refused.Error.Type);
    }

    private static PhoneNumber Number(string number = "01012345678") => PhoneNumber.Create(number).Value;

    private StorePhone Add(string number = "01012345678", bool isWhatsApp = false, bool isPrimary = false)
    {
        var phone = StorePhone.Add(_phones, Label, Number(number), isWhatsApp, isPrimary).Value;
        _phones.Add(phone);
        return phone;
    }

    private Result Change(StorePhone phone, bool isWhatsApp, bool isPrimary) =>
        phone.Change(_phones, Label, Number(), isWhatsApp, isPrimary);
}
