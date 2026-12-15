using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.ValueObjects;

/// <summary>An amount in Egyptian pounds, stored as decimal(18,2).</summary>
public sealed record Money
{
    private const decimal MaxAmount = 9_999_999_999_999_999.99m;

    private Money(decimal amount) => Amount = amount;

    public decimal Amount { get; }

    public static Result<Money> Create(decimal amount) =>
        amount is < 0 or > MaxAmount || decimal.Round(amount, 2) != amount
            ? new Error("MONEY_INVALID", "Amount must be zero or more with at most 2 decimals.", ErrorType.Validation)
            : new Money(amount);
}
