namespace DarKhadija.Domain.Orders;

/// <summary>Where an order is on its way to her (011, FR-006). What may follow what is in <see cref="OrderTransitions"/>.</summary>
public enum OrderStatus : byte
{
    /// <summary>Placed, and nobody at the shop has confirmed it yet.</summary>
    Pending = 1,
    Confirmed = 2,
    Preparing = 3,

    /// <summary>Out for delivery.</summary>
    Shipped = 4,
    Delivered = 5,
    Cancelled = 6,

    /// <summary>Every line came back.</summary>
    Returned = 7,
}

public enum PaymentMethod : byte
{
    CashOnDelivery = 1,
}

/// <summary>What an entry of the history is about.</summary>
public enum OrderEventKind : byte
{
    Placed = 1,
    StatusChanged = 2,
    LinesReturned = 3,
    DeliveryCorrected = 4,
}

public enum OrderActorType : byte
{
    Customer = 1,
    Admin = 2,
}

/// <summary>Who changes an order.</summary>
public sealed record OrderActor
{
    private OrderActor(OrderActorType type, int? adminUserId) => (Type, AdminUserId) = (type, adminUserId);

    /// <summary>The customer the order belongs to.</summary>
    public static OrderActor Customer { get; } = new(OrderActorType.Customer, null);

    public OrderActorType Type { get; }

    public int? AdminUserId { get; }

    public static OrderActor Admin(int adminUserId) => new(OrderActorType.Admin, adminUserId);
}
