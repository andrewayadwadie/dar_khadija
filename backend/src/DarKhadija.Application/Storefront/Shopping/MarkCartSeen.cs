using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Shopping;
using FluentValidation;

namespace DarKhadija.Application.Storefront.Shopping;

/// <summary>
/// She has closed the bag, so its price and quantity notices end (009, FR-004). A line that changed again after it
/// was shown keeps its notice, and one that can only be removed says so until she does.
/// </summary>
public sealed record MarkCartSeen(IReadOnlyList<SeenLine> Lines) : ICommand<Unit>, IWithoutTransaction;

/// <summary>What the bag showed on a line. The price is only compared with the current one, never saved or charged.</summary>
public sealed record SeenLine(int VariantId, decimal UnitPrice, int Quantity);

internal sealed class MarkCartSeenValidator : AbstractValidator<MarkCartSeen>
{
    public MarkCartSeenValidator()
    {
        RuleFor(command => command.Lines).NotNull().Must(lines => lines is null || lines.Count <= CartLimits.MaxLines);
        RuleForEach(command => command.Lines).ChildRules(line =>
        {
            line.RuleFor(item => item.VariantId).GreaterThan(0);
            line.RuleFor(item => item.UnitPrice).GreaterThanOrEqualTo(0);
            line.RuleFor(item => item.Quantity).GreaterThan(0);
        });
    }
}

internal sealed class MarkCartSeenHandler(IAppDbContext db, ICartStore carts, IShopper shopper) : ICommandHandler<MarkCartSeen, Unit>
{
    public async Task<Result<Unit>> HandleAsync(MarkCartSeen command, CancellationToken cancellationToken)
    {
        if (shopper.Current is not { } guest || command.Lines.Count == 0)
        {
            return new Unit();
        }

        var seen = command.Lines.Select(line => (line.VariantId, line.UnitPrice, line.Quantity)).ToHashSet();
        var ids = seen.Select(line => line.VariantId).ToHashSet();
        List<CartLine> held = [.. (await carts.ReadAsync(guest, cancellationToken)).Where(line => ids.Contains(line.VariantId))];
        if (held.Count == 0)
        {
            return new Unit();
        }

        var now = (await CartView.PriceAsync(db, held, cancellationToken)).Lines.ToDictionary(line => line.VariantId);
        foreach (var line in held)
        {
            var current = now[line.VariantId];
            if (current is { IsAvailable: true, Warnings.Count: > 0 }
                && seen.Contains((line.VariantId, current.UnitPrice, current.Quantity)))
            {
                // Another tab may have changed the line meanwhile. It is then not what she was shown, and stays.
                var save = await carts.SaveAsync(
                    guest, line with { Quantity = current.Quantity, PriceSeen = current.UnitPrice }, line.Quantity, cancellationToken);
                if (save.Outcome == CartSaveOutcome.Saved)
                {
                    shopper.Keep(guest);
                }
            }
        }

        return new Unit();
    }
}
