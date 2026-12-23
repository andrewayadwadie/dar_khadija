using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;

namespace DarKhadija.Application.Orders.Admin;

/// <summary>How every change by the staff begins (011).</summary>
internal static class OrderDesk
{
    /// <summary>
    /// The order, held until the transaction ends. Refused when a colleague or the customer changed it after this
    /// admin read it.
    /// </summary>
    /// <param name="version">As <see cref="AdminOrderView.Version"/> gave it.</param>
    public static async Task<Result<Order>> HoldAsync(
        this IOrderLocks orders, int id, string version, CancellationToken cancellationToken)
    {
        if (await orders.LockAsync(id, cancellationToken) is not { } order)
        {
            return OrderErrors.NotFound;
        }

        var current = order.CheckVersion(Convert.FromHexString(version));
        return current.IsFailure ? current.Error : order;
    }

    public static OrderActor AsActor(this ICurrentAdmin admin) =>
        OrderActor.Admin(admin.Id ?? throw new InvalidOperationException("Only a signed-in admin changes an order here."));
}
