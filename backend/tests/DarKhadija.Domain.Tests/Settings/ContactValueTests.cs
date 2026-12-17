using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Settings;

public class ContactValueTests
{
    [Theory]
    [InlineData("https://www.instagram.com/darkhadija", "https://www.instagram.com/darkhadija")]
    [InlineData("  HTTPS://Example.com/Page?x=1#top ", "https://example.com/Page?x=1#top")]
    [InlineData("https://example.com", "https://example.com/")]
    [InlineData("https://example.com/@darkhadija", "https://example.com/@darkhadija")]
    [InlineData("https://localhost:7001/uploads/a.webp", "https://localhost:7001/uploads/a.webp")]
    public void WebAddress_accepts_https_and_writes_it_one_way(string input, string expected) =>
        Assert.Equal(expected, WebAddress.Create(input).Value.Value);

    [Theory]
    [InlineData(null)]
    [InlineData(" ")]
    [InlineData("http://example.com")]
    [InlineData("javascript:alert(1)")]
    [InlineData("JavaScript:alert(1)")]
    [InlineData("data:text/html,<script>alert(1)</script>")]
    [InlineData("//example.com")]
    [InlineData("/about")]
    [InlineData("example.com")]
    [InlineData("https://")]
    [InlineData("https://instagram.com@example.com/")]
    [InlineData("https://user:password@example.com/")]
    [InlineData("https://@example.com/")]
    [InlineData("https://example.com\\@evil.com/")]
    [InlineData("https://example.com/a b")]
    [InlineData("https://example.com/\nb")]
    public void WebAddress_refuses_everything_else(string? input) =>
        AssertInvalid(WebAddress.Create(input), "WEB_ADDRESS_INVALID");

    [Fact]
    public void WebAddress_has_a_maximum_length_after_encoding()
    {
        const string start = "https://example.com/";

        Assert.True(WebAddress.Create(start + new string('a', WebAddress.MaxLength - start.Length)).IsSuccess);
        AssertInvalid(WebAddress.Create(start + new string('a', WebAddress.MaxLength - start.Length + 1)), "WEB_ADDRESS_INVALID");
        // Each Arabic letter becomes six characters.
        AssertInvalid(WebAddress.Create(start + new string('ب', 1000)), "WEB_ADDRESS_INVALID");
    }

    [Theory]
    [InlineData("hello@darkhadija.com", "hello@darkhadija.com")]
    [InlineData("  Info+shop@mail.example.co ", "Info+shop@mail.example.co")]
    public void EmailAddress_accepts_an_ordinary_address(string input, string expected) =>
        Assert.Equal(expected, EmailAddress.Create(input).Value.Value);

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("hello")]
    [InlineData("hello@")]
    [InlineData("@darkhadija.com")]
    [InlineData("hello@darkhadija")]
    [InlineData("hello@dark..com")]
    [InlineData("hello@-dark.com")]
    [InlineData("a b@darkhadija.com")]
    [InlineData("a@b@darkhadija.com")]
    [InlineData("Dar <hello@darkhadija.com>")]
    [InlineData("hello@darkhadija.com\nBcc: other@example.com")]
    [InlineData("hello@darkhadija.com,other@example.com")]
    public void EmailAddress_refuses_everything_else(string? input) =>
        AssertInvalid(EmailAddress.Create(input), "EMAIL_INVALID");

    [Fact]
    public void EmailAddress_has_a_maximum_length()
    {
        const string end = "@darkhadija.com";

        Assert.True(EmailAddress.Create(new string('a', EmailAddress.MaxLength - end.Length) + end).IsSuccess);
        AssertInvalid(EmailAddress.Create(new string('a', EmailAddress.MaxLength - end.Length + 1) + end), "EMAIL_INVALID");
    }

    private static void AssertInvalid<T>(Result<T> result, string code)
    {
        Assert.Equal(code, result.Error.Code);
        Assert.Equal(ErrorType.Validation, result.Error.Type);
    }
}
