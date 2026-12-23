using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests;

public class ValueObjectTests
{
    [Theory]
    [InlineData("0")]
    [InlineData("1295")]
    [InlineData("0.01")]
    [InlineData("10.500")]
    [InlineData("9999999999999999.99")]
    public void Money_accepts_zero_or_more_with_two_decimals(string amount) =>
        Assert.Equal(Parse(amount), Money.Create(Parse(amount)).Value.Amount);

    [Theory]
    [InlineData("-0.01")]
    [InlineData("1.005")]
    [InlineData("10000000000000000")]
    public void Money_rejects_what_cannot_be_stored_exactly(string amount) =>
        AssertInvalid(Money.Create(Parse(amount)), "MONEY_INVALID");

    [Fact]
    public void Money_is_equal_by_amount() =>
        Assert.Equal(Money.Create(10.5m).Value, Money.Create(10.50m).Value);

    [Fact]
    public void Money_compares_by_amount_and_no_amount_is_lowest()
    {
        var less = Money.Create(99.99m).Value;
        var more = Money.Create(100m).Value;
        Assert.True(more > less);
        Assert.True(less < more);
        Assert.True(more >= Money.Create(100.00m).Value);
        Assert.True(less <= more);
        Assert.False(less > more);
        Assert.True(less > null);
        Assert.False(null > less);
        Assert.True(more.CompareTo(less) > 0);
    }

    [Fact]
    public void LocalizedText_trims_both_languages()
    {
        var text = LocalizedText.Create("  فستان سهرة ", " Evening dress ", 50).Value;

        Assert.Equal("فستان سهرة", text.Ar);
        Assert.Equal("Evening dress", text.En);
    }

    [Theory]
    [InlineData(null, "Dress")]
    [InlineData("فستان", " ")]
    public void LocalizedText_requires_both_languages(string? ar, string? en) =>
        AssertInvalid(LocalizedText.Create(ar, en, 50), "LOCALIZED_TEXT_REQUIRED");

    [Fact]
    public void LocalizedText_enforces_the_maximum_length_given_by_the_caller()
    {
        Assert.True(LocalizedText.Create("فستان", "Dress", 5).IsSuccess);
        AssertInvalid(LocalizedText.Create("فستان", "Dresses", 5), "LOCALIZED_TEXT_TOO_LONG");
    }

    [Theory]
    [InlineData("01012345678", "+201012345678")]
    [InlineData("010 1234-5678", "+201012345678")]
    [InlineData("٠١٠١٢٣٤٥٦٧٨", "+201012345678")]
    [InlineData("+20 101 234 5678", "+201012345678")]
    [InlineData("00201012345678", "+201012345678")]
    [InlineData("+966501234567", "+966501234567")]
    public void PhoneNumber_is_normalised_to_e164(string input, string expected) =>
        Assert.Equal(expected, PhoneNumber.Create(input).Value.Value);

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("0101234567")]
    [InlineData("01312345678")]
    [InlineData("+0101234567")]
    [InlineData("+1234567890123456")]
    [InlineData("010abc45678")]
    public void PhoneNumber_rejects_invalid_numbers(string? input) =>
        AssertInvalid(PhoneNumber.Create(input), "PHONE_INVALID");

    [Theory]
    [InlineData("01012345678")]
    [InlineData("+201012345678")]
    [InlineData("00201012345678")]
    [InlineData("201012345678")]
    [InlineData("1012345678")] // Typed after the fixed +20.
    [InlineData("٠١٠١٢٣٤٥٦٧٨")]
    [InlineData("۰۱۰۱۲۳۴۵۶۷۸")]
    [InlineData("١٠١٢٣٤٥٦٧٨")]
    [InlineData(" 010 1234-5678 ")]
    [InlineData("+20 (10) 1234-5678")]
    public void An_egyptian_mobile_may_be_typed_in_many_ways(string input) =>
        Assert.Equal("+201012345678", PhoneNumber.CreateEgyptianMobile(input).Value.Value);

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("0101234567")]
    [InlineData("101234567")]
    [InlineData("01312345678")]
    [InlineData("1312345678")]
    [InlineData("0223456789")] // A landline in Cairo.
    [InlineData("+20223456789")]
    [InlineData("+966501234567")]
    [InlineData("966501234567")]
    [InlineData("010abc45678")]
    public void Any_other_number_is_not_an_egyptian_mobile(string? input) =>
        AssertInvalid(PhoneNumber.CreateEgyptianMobile(input), "PHONE_NOT_EGYPTIAN");

    [Theory]
    [InlineData("evening-dresses")]
    [InlineData("abaya2026")]
    public void Slug_accepts_lower_case_words(string value) =>
        Assert.Equal(value, Slug.Create(value).Value.Value);

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("Evening")]
    [InlineData("a--b")]
    [InlineData("-a")]
    [InlineData("a-")]
    [InlineData("a b")]
    [InlineData("فستان")]
    [InlineData("abc\n")]
    public void Slug_rejects_everything_else(string? value) =>
        AssertInvalid(Slug.Create(value), "SLUG_INVALID");

    [Fact]
    public void Slug_has_a_maximum_length() =>
        AssertInvalid(Slug.Create(new string('a', Slug.MaxLength + 1)), "SLUG_INVALID");

    private static decimal Parse(string value) =>
        decimal.Parse(value, System.Globalization.CultureInfo.InvariantCulture);

    private static void AssertInvalid<T>(Result<T> result, string code)
    {
        Assert.True(result.IsFailure);
        Assert.Equal(code, result.Error.Code);
        Assert.Equal(ErrorType.Validation, result.Error.Type);
    }
}
