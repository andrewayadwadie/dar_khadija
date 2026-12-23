using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Customers.Addresses;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using DarKhadija.Domain.Settings;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Orders.Admin;

/// <summary>The body of PUT /orders/{id}/delivery. It replaces the whole delivery.</summary>
/// <param name="Address">Its label is ignored.</param>
/// <param name="SeenTotal">The total of the delivery quote. It is only compared.</param>
public sealed record CorrectDeliveryBody(
    string RecipientName, string RecipientPhone, AddressInput Address, decimal SeenTotal, string Version)
{
    public CorrectDelivery ToCommand(int id) => new(id, RecipientName, RecipientPhone, Address, SeenTotal, Version);
}

/// <summary>Corrects who gets the parcel and where, until it leaves (011, FR-009a).</summary>
public sealed record CorrectDelivery(
    int Id, string RecipientName, string RecipientPhone, AddressInput Address, decimal SeenTotal, string Version)
    : ICommand<AdminOrderView>;

internal sealed class CorrectDeliveryValidator : AbstractValidator<CorrectDelivery>
{
    public CorrectDeliveryValidator()
    {
        RuleFor(command => command.Address).NotNull();
        RuleFor(command => command.Version).RowVersion();
    }
}

internal sealed class CorrectDeliveryHandler(IAppDbContext db, ICurrentAdmin admin, IOrderLocks orders, IClock clock)
    : ICommandHandler<CorrectDelivery, AdminOrderView>
{
    public async Task<Result<AdminOrderView>> HandleAsync(CorrectDelivery command, CancellationToken cancellationToken)
    {
        var address = command.Address.Check();
        if (address.IsFailure)
        {
            return address.Error;
        }

        var held = await orders.HoldAsync(command.Id, command.Version, cancellationToken);
        if (held.IsFailure)
        {
            return held.Error;
        }

        var (order, now) = (held.Value, clock.UtcNow);
        var governorate = await db.Governorates.AsNoTracking()
            .SingleOrDefaultAsync(found => found.Id == address.Value.GovernorateId, cancellationToken);
        if (governorate is null)
        {
            return SettingsErrors.GovernorateNotServed;
        }

        var customer = await db.Customers.AsNoTracking().SingleAsync(found => found.Id == order.CustomerId, cancellationToken);
        var delivery = DeliveryDetails.Create(
            command.RecipientName, command.RecipientPhone, customer, address.Value, governorate.Name);
        if (delivery.IsFailure)
        {
            return delivery.Error;
        }

        var threshold = await db.SiteSettings.Select(settings => settings.FreeShippingThreshold).SingleAsync(cancellationToken);
        var corrected = order.CorrectDelivery(
            delivery.Value, customer, governorate, threshold, command.SeenTotal, admin.AsActor(), now);
        if (corrected.IsFailure)
        {
            return corrected.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return await AdminOrderView.ReadAsync(db, order.Id, now, cancellationToken);
    }
}
