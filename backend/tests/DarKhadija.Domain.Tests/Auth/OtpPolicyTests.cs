using DarKhadija.Domain.Auth;

namespace DarKhadija.Domain.Tests.Auth;

/// <summary>T003: the numbers of 010, FR-002 and FR-002a.</summary>
public class OtpPolicyTests
{
    [Fact]
    public void A_code_has_six_digits_and_lives_five_minutes()
    {
        Assert.Equal(6, OtpPolicy.CodeLength);
        Assert.Equal(TimeSpan.FromMinutes(5), OtpPolicy.CodeLifetime);
    }

    [Theory]
    [InlineData(1, 4)]
    [InlineData(4, 1)]
    [InlineData(5, 0)]
    [InlineData(6, 0)]
    public void Five_wrong_tries_use_a_code_up(int wrongTries, int left) =>
        Assert.Equal(left, OtpPolicy.TriesLeft(wrongTries));

    [Fact]
    public void Sends_are_limited_per_phone_and_per_address()
    {
        Assert.Equal(TimeSpan.FromSeconds(60), OtpPolicy.ResendAfter);
        Assert.Equal(TimeSpan.FromHours(1), OtpPolicy.SendWindow);
        Assert.Equal(5, OtpPolicy.SendsPerPhone);
        Assert.Equal(30, OtpPolicy.SendsPerAddress);
        Assert.Equal(300, OtpPolicy.SendsPerShop);
    }

    [Theory]
    [InlineData(300, 200)]
    [InlineData(100, 67)]
    [InlineData(3, 2)]
    [InlineData(1, 1)]
    public void The_last_third_of_the_shops_sends_is_kept_for_customers(int sendsPerShop, int openToEverybody)
    {
        Assert.Equal(openToEverybody, OtpPolicy.ShopLimit(sendsPerShop, forCustomer: false));
        Assert.Equal(sendsPerShop, OtpPolicy.ShopLimit(sendsPerShop, forCustomer: true));
    }

    [Theory]
    [InlineData("000000", true)]
    [InlineData("482913", true)]
    [InlineData("48291", false)]
    [InlineData("4829130", false)]
    [InlineData("48291a", false)]
    [InlineData("٤٨٢٩١٣", false)]
    [InlineData("", false)]
    public void A_code_is_exactly_six_latin_digits(string code, bool valid) =>
        Assert.Equal(valid, OtpPolicy.IsCode(code));
}
