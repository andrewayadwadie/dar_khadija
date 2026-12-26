using DarKhadija.Domain.Contact;

namespace DarKhadija.Domain.Tests.Contact;

/// <summary>T004: what a shopper may type in the contact form (014, FR-002).</summary>
public sealed class ContactTextTests
{
    private const string Question = "هل يتوفر المقاس الكبير؟";

    private static ContactText Kept(string? name = "منى", string? message = Question, string? orderNumber = null) =>
        ContactText.Create(name, message, orderNumber).Value;

    private static void AssertRefused(string[] fields, string? name = "منى", string? message = Question, string? orderNumber = null)
    {
        var refused = ContactText.Create(name, message, orderNumber);

        Assert.True(refused.IsFailure);
        Assert.Equal("VALIDATION_FAILED", refused.Error.Code);
        Assert.Equal(fields.Order(), refused.Error.Fields!.Keys.Order());
    }

    [Theory]
    [InlineData(1)]
    [InlineData(100)]
    public void A_name_has_1_to_100_characters(int length) =>
        Assert.Equal(new string('م', length), Kept(name: $"  {new string('م', length)} ").Name);

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" \r\n ")]
    [InlineData("منى\nمحمد")]
    [InlineData("Mona\r\nBcc: everyone@example.com")]
    [InlineData("Mona\0")]
    public void A_name_is_one_line_of_text(string? name) => AssertRefused(["name"], name: name);

    [Fact]
    public void A_name_of_101_characters_is_refused() => AssertRefused(["name"], name: new string('م', 101));

    [Theory]
    [InlineData(10)]
    [InlineData(2000)]
    public void A_message_has_10_to_2000_characters_without_the_spaces_around_it(int length) =>
        Assert.Equal(new string('ر', length), Kept(message: $" \n{new string('ر', length)}  ").Message);

    [Theory]
    [InlineData(9)]
    [InlineData(2001)]
    public void A_shorter_or_longer_message_is_refused(int length) =>
        AssertRefused(["message"], message: $"  {new string('ر', length)}  ");

    [Theory]
    [InlineData(null)]
    [InlineData("               ")]
    [InlineData("\n\n\n\n\n\n\n\n\n\n\n\n")]
    [InlineData("0123456789\u0007")]
    public void A_message_of_spaces_or_control_characters_is_refused(string? message) => AssertRefused(["message"], message: message);

    [Fact]
    public void Lines_stay_lines() => Assert.Equal("First line\nsecond line", Kept(message: "First line\r\nsecond line").Message);

    [Theory]
    [InlineData("<b>Hello</b> <script>alert(1)</script>")]
    [InlineData("This one: https://example.com/p/evening-dress?color=black")]
    public void Html_and_web_addresses_are_kept_as_the_text_they_are(string message) => Assert.Equal(message, Kept(message: message).Message);

    [Theory]
    [InlineData(null)]
    [InlineData("   ")]
    public void An_order_number_is_optional(string? orderNumber) => Assert.Null(Kept(orderNumber: orderNumber).OrderNumber);

    [Theory]
    [InlineData(" dk 261223 4821 ", "DK-261223-4821")]
    [InlineData("٢٦١٢٢٣٤٨٢١", "DK-261223-4821")]
    [InlineData("DK-2612", "DK-2612")]
    [InlineData(" لا أتذكره ", "لا أتذكره")]
    public void An_order_number_is_written_as_the_shop_does_or_stays_as_typed(string typed, string kept) =>
        Assert.Equal(kept, Kept(orderNumber: typed).OrderNumber);

    [Fact]
    public void An_order_number_has_at_most_30_characters()
    {
        Assert.Equal(new string('x', 30), Kept(orderNumber: $" {new string('x', 30)} ").OrderNumber);
        AssertRefused(["orderNumber"], orderNumber: new string('x', 31));
        AssertRefused(["orderNumber"], orderNumber: "first\nsecond");
    }

    [Fact]
    public void Everything_that_is_wrong_is_said_at_once() =>
        AssertRefused(["name", "message", "orderNumber"], name: " ", message: "short", orderNumber: new string('x', 31));

    [Fact]
    public void Its_text_does_not_show_what_she_typed() =>
        Assert.DoesNotContain("منى", Kept().ToString(), StringComparison.Ordinal);
}
