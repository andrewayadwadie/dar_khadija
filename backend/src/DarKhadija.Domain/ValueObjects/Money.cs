using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.ValueObjects;

/// <summary>An amount in Egyptian pounds, stored as decimal(18,2).</summary>
/// <remarks>The comparison operators also work in database queries, which compare the stored amounts.</remarks>
public sealed record Money : IComparable<Money>
{
    private const decimal MaxAmount = 9_999_999_999_999_999.99m;

    private Money(decimal amount) => Amount = amount;

    public decimal Amount { get; }

    public static Result<Money> Create(decimal amount) =>
        amount is < 0 or > MaxAmount || decimal.Round(amount, 2) != amount
            ? new Error("MONEY_INVALID", "Amount must be zero or more with at most 2 decimals.", ErrorType.Validation)
            : new Money(amount);

    public static bool operator <(Money? left, Money? right) => Compare(left, right) < 0;

    public static bool operator >(Money? left, Money? right) => Compare(left, right) > 0;

    public static bool operator <=(Money? left, Money? right) => Compare(left, right) <= 0;

    public static bool operator >=(Money? left, Money? right) => Compare(left, right) >= 0;

    /// <summary>No amount sorts before every amount.</summary>
    public int CompareTo(Money? other) => other is null ? 1 : Amount.CompareTo(other.Amount);

    private static int Compare(Money? left, Money? right) => left is null ? (right is null ? 0 : -1) : left.CompareTo(right);
}
