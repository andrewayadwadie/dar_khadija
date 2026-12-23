namespace DarKhadija.Domain.Shopping;

/// <summary>A product a customer saved.</summary>
public sealed class Favorite(int customerId, int productId, DateTime createdAt)
{
    public int CustomerId { get; private set; } = customerId;

    public int ProductId { get; private set; } = productId;

    public DateTime CreatedAt { get; private set; } = createdAt;
}
