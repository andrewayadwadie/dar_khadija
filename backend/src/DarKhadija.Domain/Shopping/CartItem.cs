using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Shopping;

/// <summary>A <see cref="CartLine"/> of a customer's bag.</summary>
public sealed class CartItem : Entity<int>
{
    private CartItem()
    {
    }

    public CartItem(Cart cart, CartLine line)
    {
        Cart = cart;
        VariantId = line.VariantId;
        Quantity = line.Quantity;
        PriceSeen = line.PriceSeen;
        AddedAt = line.AddedAt;
    }

    public Cart Cart { get; private set; } = null!;

    public int CartId { get; private set; }

    public int VariantId { get; private set; }

    public int Quantity { get; private set; }

    public decimal PriceSeen { get; private set; }

    public DateTime AddedAt { get; private set; }

    public CartLine ToLine() => new(VariantId, Quantity, PriceSeen, AddedAt);

    public void Update(int quantity, decimal priceSeen)
    {
        Quantity = quantity;
        PriceSeen = priceSeen;
    }
}
