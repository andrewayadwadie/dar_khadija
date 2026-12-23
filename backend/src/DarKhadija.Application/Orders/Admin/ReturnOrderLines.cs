using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Orders;
using FluentValidation;

namespace DarKhadija.Application.Orders.Admin;

/// <summary>The body of POST /orders/{id}/returns.</summary>
/// <param name="Lines">Whole lines, each of them once. All of them come back or none.</param>
/// <param name="Note">For the staff. The customer never sees it.</param>
public sealed record ReturnOrderLinesBody(IReadOnlyList<ReturnedLine> Lines, string Version, string? Note = null)
{
    public ReturnOrderLines ToCommand(int id) => new(id, Lines, Note, Version);
}

/// <summary>Takes lines back from an order that was sent, and puts the pieces that can be sold again into stock (011, FR-007a).</summary>
public sealed record ReturnOrderLines(int Id, IReadOnlyList<ReturnedLine> Lines, string? Note, string Version)
    : ICommand<AdminOrderView>, IPublicChange
{
    /// <summary>Set by the handler: only the stock tells whether shoppers see a difference.</summary>
    internal IReadOnlyCollection<string> ChangedTags { get; set; } = [];

    IReadOnlyCollection<string> IPublicChange.ChangedTags => ChangedTags;
}

internal sealed class ReturnOrderLinesValidator : AbstractValidator<ReturnOrderLines>
{
    public ReturnOrderLinesValidator()
    {
        RuleFor(command => command.Lines).NotEmpty();
        RuleForEach(command => command.Lines).NotNull();
        RuleFor(command => command.Note).MaximumLength(OrderHistoryEntry.MaxNoteLength);
        RuleFor(command => command.Version).RowVersion();
    }
}

internal sealed class ReturnOrderLinesHandler(
    IAppDbContext db, ICurrentAdmin admin, IOrderLocks orders, IVariantLock variants, IClock clock)
    : ICommandHandler<ReturnOrderLines, AdminOrderView>
{
    public async Task<Result<AdminOrderView>> HandleAsync(ReturnOrderLines command, CancellationToken cancellationToken)
    {
        var held = await orders.HoldAsync(command.Id, command.Version, cancellationToken);
        if (held.IsFailure)
        {
            return held.Error;
        }

        var (order, now) = (held.Value, clock.UtcNow);
        var returned = order.ReturnLines(command.Lines, admin.AsActor(), now, command.Note);
        if (returned.IsFailure)
        {
            return returned.Error;
        }

        var sellable = command.Lines.Where(line => line.Restock).Select(line => line.ItemId).ToHashSet();
        if (sellable.Count > 0)
        {
            command.ChangedTags = await StockChanges.PutBackAsync(
                db, variants, order, [.. order.Items.Where(item => sellable.Contains(item.Id))], StockReason.Return, admin.Id, cancellationToken);
        }

        await db.SaveChangesAsync(cancellationToken);
        return await AdminOrderView.ReadAsync(db, order.Id, now, cancellationToken);
    }
}
