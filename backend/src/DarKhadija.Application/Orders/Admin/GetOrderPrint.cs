using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Orders.Admin;

public sealed record GetOrderPrint(int Id) : IQuery<OrderPrintView>;

public sealed record OrderPrintView(PrintableOrder Order, string QrCode);

public sealed record PrintableOrder(
    string Number, OrderStatus Status, DateTime PlacedAt, PrintCustomer? Customer, PrintDelivery Delivery, IReadOnlyList<PrintItem> Items,
    decimal Subtotal, decimal ShippingFee, decimal Total, decimal AmountToCollect, decimal Discount, decimal ShippingDiscount,
    AdminOrderCoupon? Coupon);

public sealed record PrintCustomer(string? Name, string? Phone);

public sealed record PrintDelivery(
    string? RecipientName, string? RecipientPhone, string GovernorateNameAr, string? City, string? Area,
    string? Street, string? Building, string? Floor, string? Apartment, string? Landmark, string? ExtraPhone);

public sealed record PrintItem(
    int Id, string ProductNameAr, string Sku, string? ColorNameAr, string? SizeCode, int Quantity,
    decimal UnitPrice, decimal LineTotal, DateTime? ReturnedAt, decimal Discount);

internal sealed class GetOrderPrintValidator : AbstractValidator<GetOrderPrint>
{
    public GetOrderPrintValidator() => RuleFor(query => query.Id).GreaterThan(0);
}

internal sealed class GetOrderPrintHandler(IAppDbContext db, IQrCodes qrCodes)
    : IQueryHandler<GetOrderPrint, OrderPrintView>
{
    public async Task<Result<OrderPrintView>> HandleAsync(GetOrderPrint query, CancellationToken cancellationToken)
    {
        var order = await db.Orders.AsNoTracking().Include(found => found.Items)
            .SingleOrDefaultAsync(found => found.Id == query.Id, cancellationToken);
        if (order is null)
        {
            return OrderErrors.NotFound;
        }

        PrintCustomer? customer = null;
        if (order.ErasedAt is null)
        {
            var found = await db.Customers.AsNoTracking()
                .Where(person => person.Id == order.CustomerId && person.DeletedAt == null)
                .Select(person => new { person.FullName, person.Phone })
                .SingleOrDefaultAsync(cancellationToken);
            if (found is not null)
            {
                customer = new PrintCustomer(found.FullName, found.Phone?.Value);
            }
        }

        var delivery = new PrintDelivery(
            order.RecipientName, order.RecipientPhone?.Value, order.GovernorateName.Ar,
            order.City, order.Area, order.Street, order.Building, order.Floor, order.Apartment,
            order.Landmark, order.ExtraPhone?.Value);

        var sheet = new PrintableOrder(
            order.Number, order.Status, order.PlacedAt, customer, delivery,
            [.. order.Items.OrderBy(item => item.Id).Select(item => new PrintItem(
                item.Id, item.ProductName.Ar, item.Sku, item.ColorNameAr, item.SizeCode, item.Quantity,
                item.UnitPrice, item.LineTotal, item.ReturnedAt, item.Discount))],
            order.Subtotal, order.ShippingFee, order.Total, order.AmountToCollect, order.Discount, order.ShippingDiscount,
            AdminOrderCoupon.Of(order));
        return new OrderPrintView(sheet, qrCodes.PngDataUrl(order.Number));
    }
}
