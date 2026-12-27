namespace DarKhadija.Domain.Notifications;

/// <summary>The five steps of an order that she is told about on WhatsApp (016, FR-001).</summary>
public enum OrderNotificationType : byte
{
    Placed = 1,
    Confirmed = 2,
    Shipped = 3,
    Delivered = 4,
    Cancelled = 5,
}
