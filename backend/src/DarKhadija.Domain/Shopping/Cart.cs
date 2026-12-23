using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Shopping;

/// <summary>A customer's bag, the same on all her devices. She gets one with her first line.</summary>
public sealed class Cart(int customerId, DateTime updatedAt) : Entity<int>
{
    public int CustomerId { get; private set; } = customerId;

    /// <summary>When a line last changed.</summary>
    public DateTime UpdatedAt { get; private set; } = updatedAt;

    public void Changed(DateTime now) => UpdatedAt = now;
}
