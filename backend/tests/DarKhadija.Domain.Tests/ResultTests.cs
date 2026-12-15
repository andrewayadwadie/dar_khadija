using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Tests;

public class ResultTests
{
    private static readonly Error OutOfStock = new("OUT_OF_STOCK", "Not enough stock.", ErrorType.Conflict);

    [Fact]
    public void Success_holds_the_value()
    {
        Result<int> result = 5;

        Assert.True(result.IsSuccess);
        Assert.Equal(5, result.Value);
    }

    [Fact]
    public void Failure_holds_the_error()
    {
        Result<int> result = OutOfStock;

        Assert.True(result.IsFailure);
        Assert.Equal(OutOfStock, result.Error);
    }

    [Fact]
    public void Reading_the_wrong_side_is_a_programming_error()
    {
        Assert.Throws<InvalidOperationException>(() => Result.Success(1).Error);
        Assert.Throws<InvalidOperationException>(() => Result.Failure<int>(OutOfStock).Value);
    }

    [Theory]
    [InlineData("out_of_stock")]
    [InlineData("OutOfStock")]
    [InlineData("OUT OF STOCK")]
    [InlineData("_OUT")]
    [InlineData("")]
    public void Error_code_must_be_upper_snake_case(string code) =>
        Assert.Throws<ArgumentException>(() => new Error(code, "message", ErrorType.Conflict));
}
