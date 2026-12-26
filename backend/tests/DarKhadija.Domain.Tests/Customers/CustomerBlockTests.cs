using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.Tests.Orders;

namespace DarKhadija.Domain.Tests.Customers;

/// <summary>T004 (015): blocking and unblocking (FR-003).</summary>
public class CustomerBlockTests
{
    private const int Admin = 7;

    private static readonly DateTime Now = new(2026, 12, 26, 9, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void A_block_keeps_its_reason_who_set_it_and_when()
    {
        var customer = OrderSamples.Mona();
        Assert.Equal((false, null, null, null), Block(customer));

        Assert.True(customer.Block("  رفضت ثلاثة طلبات\r\nعند الباب ", Admin, Now).IsSuccess);

        Assert.Equal((true, "رفضت ثلاثة طلبات\nعند الباب", Now, Admin), Block(customer));
        Assert.False(customer.MaySignIn);
        Assert.Equal("منى أحمد", customer.FullName);
    }

    [Theory]
    [InlineData(2, false)]
    [InlineData(3, true)]
    [InlineData(300, true)]
    [InlineData(301, false)]
    public void A_reason_has_3_to_300_characters(int length, bool accepted) => AssertReason(new string('س', length), accepted);

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("     ")]
    [InlineData(" لا ")]
    [InlineData("fake\u0000order")]
    [InlineData("fake\torder")]
    public void Nothing_or_no_plain_text_is_no_reason(string? reason) => AssertReason(reason, accepted: false);

    [Fact]
    public void Blocking_and_unblocking_twice_is_refused_and_changes_nothing()
    {
        var customer = OrderSamples.Mona();
        Assert.Equal(("CUSTOMER_BLOCK_CHANGED", ErrorType.Conflict), Refusal(customer.Unblock()));

        Assert.True(customer.Block("Fake orders", Admin, Now).IsSuccess);
        Assert.Equal(("CUSTOMER_BLOCK_CHANGED", ErrorType.Conflict), Refusal(customer.Block("Another reason", 8, Now.AddDays(1))));
        Assert.Equal((true, "Fake orders", Now, Admin), Block(customer));

        Assert.True(customer.Unblock().IsSuccess);
        Assert.Equal((false, null, null, null), Block(customer));
        Assert.True(customer.MaySignIn);
        Assert.Equal("CUSTOMER_BLOCK_CHANGED", customer.Unblock().Error.Code);
    }

    [Fact]
    public void Nothing_of_a_block_is_left_after_the_account_is_deleted()
    {
        var customer = OrderSamples.Mona();
        Assert.True(customer.Block("Fake orders", Admin, Now).IsSuccess);

        customer.Delete(Now.AddDays(1));

        Assert.Equal((false, null, null, null), Block(customer));
        Assert.False(customer.MaySignIn);
    }

    private static void AssertReason(string? reason, bool accepted)
    {
        var customer = OrderSamples.Mona();

        var result = customer.Block(reason, Admin, Now);

        Assert.Equal((accepted, accepted), (result.IsSuccess, customer.IsBlocked));
        if (!accepted)
        {
            Assert.Equal("VALIDATION_FAILED", result.Error.Code);
            Assert.Equal(["reason"], result.Error.Fields!.Keys);
        }
    }

    private static (bool, string?, DateTime?, int?) Block(Customer customer) =>
        (customer.IsBlocked, customer.BlockReason, customer.BlockedAt, customer.BlockedByAdminId);

    private static (string, ErrorType) Refusal(Result result) => (result.Error.Code, result.Error.Type);
}
