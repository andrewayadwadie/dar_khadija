using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using FluentValidation;

namespace DarKhadija.Application.Orders.Admin;

/// <summary>The body of PUT /orders/{id}/note.</summary>
/// <param name="Note">Empty takes it away.</param>
public sealed record UpdateOrderNoteBody(string Version, string? Note = null)
{
    public UpdateOrderNote ToCommand(int id) => new(id, Note, Version);
}

/// <summary>What the staff tell each other about an order, at any time (011, FR-009). The customer never sees it.</summary>
public sealed record UpdateOrderNote(int Id, string? Note, string Version) : ICommand<AdminOrderView>;

internal sealed class UpdateOrderNoteValidator : AbstractValidator<UpdateOrderNote>
{
    public UpdateOrderNoteValidator()
    {
        RuleFor(command => command.Note).MaximumLength(Order.MaxAdminNoteLength);
        RuleFor(command => command.Version).RowVersion();
    }
}

internal sealed class UpdateOrderNoteHandler(IAppDbContext db, IOrderLocks orders, IClock clock)
    : ICommandHandler<UpdateOrderNote, AdminOrderView>
{
    public async Task<Result<AdminOrderView>> HandleAsync(UpdateOrderNote command, CancellationToken cancellationToken)
    {
        var held = await orders.HoldAsync(command.Id, command.Version, cancellationToken);
        if (held.IsFailure)
        {
            return held.Error;
        }

        var kept = held.Value.KeepAdminNote(command.Note);
        if (kept.IsFailure)
        {
            return kept.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        return await AdminOrderView.ReadAsync(db, command.Id, clock.UtcNow, cancellationToken);
    }
}
