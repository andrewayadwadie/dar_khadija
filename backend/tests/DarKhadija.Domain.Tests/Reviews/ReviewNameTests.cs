using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Tests.Reviews;

/// <summary>T004: how a review is signed (013, FR-007).</summary>
public sealed class ReviewNameTests
{
    [Theory]
    [InlineData("سارة محمد", "سارة م.")]
    [InlineData("سارة محمد أحمد علي", "سارة ع.")]
    [InlineData("  سارة   محمد ", "سارة م.")]
    [InlineData("سارة", "سارة")]
    [InlineData("Sara Mohamed", "Sara M.")]
    [InlineData("Sara Ahmed Ali Hassan", "Sara H.")]
    [InlineData("sara mohamed", "sara M.")]
    [InlineData("Sara", "Sara")]
    public void A_customer_is_her_first_name_and_the_initial_of_the_last(string fullName, string signature) =>
        Assert.Equal(signature, ReviewName.Of(fullName));

    [Theory]
    [InlineData("سارة المصري", "سارة م.")]
    [InlineData("سارة ال", "سارة ا.")]
    [InlineData("سارة آل سعود", "سارة س.")]
    [InlineData("Sara El-Masry", "Sara M.")]
    [InlineData("Sara El Masry", "Sara M.")]
    [InlineData("Sara Al Masry", "Sara M.")]
    [InlineData("Sara Elsayed", "Sara E.")]
    public void The_article_is_no_initial(string fullName, string signature) => Assert.Equal(signature, ReviewName.Of(fullName));

    [Theory]
    [InlineData("عبد الرحمن محمد", "عبد الرحمن م.")]
    [InlineData("أم كلثوم", "أم كلثوم")]
    [InlineData("ام كلثوم محمد", "ام كلثوم م.")]
    [InlineData("أبو بكر المصري", "أبو بكر م.")]
    [InlineData("سارة عبد الرحمن", "سارة ع.")]
    [InlineData("سارة أبو العز", "سارة أ.")]
    [InlineData("هبة الله محمد", "هبة الله م.")]
    [InlineData("سارة نور الدين", "سارة ن.")]
    [InlineData("محمد عبد", "محمد ع.")]
    [InlineData("Abdel Rahman Mohamed", "Abdel Rahman M.")]
    [InlineData("Om Kalthoum", "Om Kalthoum")]
    [InlineData("Sara Abu Bakr", "Sara A.")]
    public void A_compound_name_stays_together(string fullName, string signature) => Assert.Equal(signature, ReviewName.Of(fullName));

    [Theory]
    [InlineData("سارة 123", "سارة")]
    [InlineData("سارة .", "سارة")]
    [InlineData("سارة (منى)", "سارة م.")]
    public void An_initial_is_a_letter(string fullName, string signature) => Assert.Equal(signature, ReviewName.Of(fullName));

    [Fact]
    public void A_very_long_name_fits_its_column()
    {
        var signed = ReviewName.Of($"{new string('س', 96)} مم");

        Assert.True(signed.Length <= ReviewName.MaxLength);
        Assert.EndsWith(" م.", signed, StringComparison.Ordinal);
        Assert.True(ReviewName.Of(new string('س', 100)).Length <= ReviewName.MaxLength);
    }

    [Theory]
    [InlineData(1, "عميلة ٠٠٠١", "Customer 0001")]
    [InlineData(42, "عميلة ٠٠٤٢", "Customer 0042")]
    [InlineData(12345, "عميلة ١٢٣٤٥", "Customer 12345")]
    [InlineData(67890, "عميلة ٦٧٨٩٠", "Customer 67890")]
    public void A_guest_is_a_number_in_the_language_of_the_page(int number, string arabic, string english)
    {
        Assert.Equal(arabic, ReviewName.In(Language.Ar, displayName: null, number));
        Assert.Equal(english, ReviewName.In(Language.En, displayName: null, number));
    }

    [Fact]
    public void A_customer_is_signed_the_same_in_both_languages()
    {
        Assert.Equal("سارة م.", ReviewName.In(Language.Ar, "سارة م.", guestNumber: null));
        Assert.Equal("سارة م.", ReviewName.In(Language.En, "سارة م.", guestNumber: null));
    }

    [Fact]
    public void After_a_deleted_account_there_is_no_name() =>
        Assert.Null(ReviewName.In(Language.Ar, displayName: null, guestNumber: null));
}
