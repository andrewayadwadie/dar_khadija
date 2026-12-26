using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Customers;

/// <summary>T004. "Today" is the date in Cairo, which the use case works out with CairoTime.</summary>
public class CustomerTests
{
    private static readonly DateTime Now = new(2026, 12, 23, 9, 0, 0, DateTimeKind.Utc);
    private static readonly DateOnly Today = new(2026, 12, 23);
    private static readonly DateOnly Born = new(1998, 4, 2);
    private static readonly PhoneNumber Phone = PhoneNumber.CreateEgyptianMobile("01012345678").Value;

    [Theory]
    [InlineData("2013-12-23", true)] // Her 13th birthday.
    [InlineData("2013-12-24", false)]
    [InlineData("2026-12-23", false)]
    public void She_must_be_13(string born, bool accepted)
    {
        var result = Details(born: DateOnly.Parse(born, System.Globalization.CultureInfo.InvariantCulture));

        Assert.Equal(accepted, result.IsSuccess);
        if (!accepted)
        {
            Assert.Equal(("AGE_TOO_YOUNG", ErrorType.Validation), (result.Error.Code, result.Error.Type));
        }
    }

    [Fact]
    public void A_leap_day_birthday_counts_from_28_february() =>
        Assert.True(CustomerDetails.Create("Mona", new DateOnly(2012, 2, 29), Gender.Female, null, new DateOnly(2025, 2, 28)).IsSuccess);

    [Theory]
    [InlineData("2026-12-24")]
    [InlineData("9999-12-31")]
    [InlineData("1905-12-23")] // 121 today.
    [InlineData("0001-01-01")]
    public void A_date_of_birth_in_the_future_or_over_120_years_ago_is_refused(string born) => AssertField(
        "dateOfBirth", Details(born: DateOnly.Parse(born, System.Globalization.CultureInfo.InvariantCulture)));

    [Fact]
    public void A_woman_of_120_is_welcome() => Assert.True(Details(born: new DateOnly(1905, 12, 24)).IsSuccess);

    [Theory]
    [InlineData("  منى علي ", "منى علي")]
    [InlineData("Jo", "Jo")]
    public void The_name_is_trimmed(string typed, string kept) => Assert.Equal(kept, Details(name: typed).Value.FullName);

    [Theory]
    [InlineData(null)]
    [InlineData("  ")]
    [InlineData(" م ")]
    [InlineData("Mona\nAli")]
    [InlineData("Mona\u0000")]
    public void A_bad_name_is_refused(string? name) => AssertField("fullName", Details(name: name));

    [Fact]
    public void The_name_has_at_most_100_characters()
    {
        Assert.True(Details(name: new string('a', 100)).IsSuccess);
        AssertField("fullName", Details(name: new string('a', 101)));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("   ")]
    public void The_email_is_optional(string? email) => Assert.Null(Details(email: email).Value.Email);

    [Fact]
    public void A_given_email_must_be_valid()
    {
        Assert.Equal("mona@example.com", Details(email: " mona@example.com ").Value.Email!.Value);
        AssertField("email", Details(email: "mona@"));
    }

    [Fact]
    public void An_unknown_gender_is_refused() =>
        AssertField("gender", CustomerDetails.Create("Mona", Born, (Gender)9, null, Today));

    [Fact]
    public void Every_wrong_field_is_named_at_once()
    {
        var error = CustomerDetails.Create("", new DateOnly(2030, 1, 1), 0, "x", Today).Error;

        Assert.Equal(["dateOfBirth", "email", "fullName", "gender"], error.Fields!.Keys.Order(StringComparer.Ordinal));
    }

    [Fact]
    public void Registering_keeps_her_details_and_when_she_agreed()
    {
        var customer = Register(agreed: true).Value;

        Assert.Equal(("Mona Ali", Phone, Born, Gender.Female), (customer.FullName, customer.Phone, customer.DateOfBirth, customer.Gender));
        Assert.Equal("mona@example.com", customer.Email!.Value);
        Assert.Equal(Language.En, customer.PreferredLocale);
        Assert.Equal((Now, Now, Now), (customer.PhoneVerifiedAt, customer.TermsAgreedAt, customer.LastLoginAt));
        Assert.False(customer.IsBlocked);
        Assert.True(customer.MaySignIn);
    }

    [Fact]
    public void Registering_needs_her_agreement()
    {
        var refused = Register(agreed: false);

        Assert.Equal(("TERMS_REQUIRED", ErrorType.Validation), (refused.Error.Code, refused.Error.Type));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void Without_a_published_page_there_is_nothing_to_agree_to(bool agreed) =>
        Assert.Null(Register(agreed, termsPublished: false).Value.TermsAgreedAt);

    [Fact]
    public void Signing_in_is_remembered()
    {
        var customer = Register(agreed: true).Value;

        customer.SignedIn(Now.AddDays(3));

        Assert.Equal(Now.AddDays(3), customer.LastLoginAt);
    }

    [Fact]
    public void Her_details_change_together_and_her_phone_stays()
    {
        var customer = Register(agreed: true).Value;
        var details = CustomerDetails.Create("منى علي", Born.AddDays(1), Gender.Male, null, Today).Value;

        customer.Change(details, Language.Ar);

        Assert.Equal(("منى علي", Born.AddDays(1), Gender.Male), (customer.FullName, customer.DateOfBirth, customer.Gender));
        Assert.Null(customer.Email);
        Assert.Equal((Phone, Language.Ar), (customer.Phone, customer.PreferredLocale));
    }

    [Fact]
    public void Her_name_is_found_however_it_is_written()
    {
        var customer = Register(agreed: true).Value;
        Assert.Equal("mona ali", customer.SearchName);

        customer.Change(CustomerDetails.Create("مُنى  عليّ", Born, Gender.Female, null, Today).Value, Language.Ar);
        Assert.Equal("مني علي", customer.SearchName);

        customer.Change(CustomerDetails.Create(new string('ﷺ', 100), Born, Gender.Female, null, Today).Value, Language.Ar);
        Assert.Equal(Customer.MaxSearchNameLength, customer.SearchName!.Length);
    }

    [Fact]
    public void A_new_phone_is_proven_now()
    {
        var customer = Register(agreed: true).Value;
        var phone = PhoneNumber.CreateEgyptianMobile("01198765432").Value;

        customer.ChangePhone(phone, Now.AddDays(2));

        Assert.Equal((phone, Now.AddDays(2)), (customer.Phone, customer.PhoneVerifiedAt));
    }

    [Fact]
    public void Deleting_clears_every_personal_column()
    {
        var customer = Register(agreed: true).Value;

        customer.Delete(Now.AddDays(1));

        Assert.Null(customer.FullName);
        Assert.Null(customer.SearchName);
        Assert.Null(customer.Phone);
        Assert.Null(customer.DateOfBirth);
        Assert.Null(customer.Gender);
        Assert.Null(customer.Email);
        Assert.Equal(Now.AddDays(1), customer.DeletedAt);
        Assert.False(customer.MaySignIn);
    }

    /// <summary>Queries by age (015) must agree with "is at least this old" of the rule above, on every day around a birthday.</summary>
    [Theory]
    [InlineData("2026-12-15")]
    [InlineData("2026-02-27")]
    [InlineData("2026-02-28")]
    [InlineData("2026-03-01")]
    [InlineData("2028-02-28")]
    [InlineData("2028-02-29")]
    [InlineData("2028-03-01")]
    [InlineData("2027-01-01")]
    public void Who_is_born_until_the_latest_birthday_is_at_least_so_old(string day)
    {
        var today = DateOnly.Parse(day, null);

        foreach (var age in new[] { 0, 1, 2, 4, 13, 25, 26, 30, 100 })
        {
            var latest = CustomerDetails.LatestBirthday(age, today);
            for (var born = latest.AddDays(-400); born <= today && born <= latest.AddDays(400); born = born.AddDays(1))
            {
                Assert.True(born.AddYears(age) <= today == born <= latest, $"Born {born:O}, {age} years old on {today:O}?");
            }
        }
    }

    [Fact]
    public void Somebody_born_on_29_February_has_her_birthday_on_the_28th()
    {
        Assert.Equal(new DateOnly(2004, 2, 29), CustomerDetails.LatestBirthday(22, new DateOnly(2026, 2, 28)));
        Assert.Equal(new DateOnly(2004, 2, 27), CustomerDetails.LatestBirthday(22, new DateOnly(2026, 2, 27)));
    }

    private static Result<CustomerDetails> Details(string? name = "Mona Ali", DateOnly? born = null, string? email = null) =>
        CustomerDetails.Create(name, born ?? Born, Gender.Female, email, Today);

    private static Result<Customer> Register(bool agreed, bool termsPublished = true) => Customer.Register(
        Phone, Details(email: "mona@example.com").Value, Language.En, new Agreement(termsPublished, agreed), Now);

    private static void AssertField(string field, Result<CustomerDetails> result)
    {
        Assert.Equal("VALIDATION_FAILED", result.Error.Code);
        Assert.Equal([field], result.Error.Fields!.Keys);
    }
}
