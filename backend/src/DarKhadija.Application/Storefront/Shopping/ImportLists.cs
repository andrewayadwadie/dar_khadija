using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Shopping;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Storefront.Shopping;

/// <summary>
/// Copies the lists that 006 kept in the browser (009, FR-011). The larger of two quantities wins and nothing is
/// ever lowered, so sending it twice, or from two tabs, changes nothing. What cannot be saved is left out.
/// </summary>
/// <param name="Favorites">Product ids, oldest first, as the browser kept them.</param>
public sealed record ImportLists(IReadOnlyList<int> Favorites, IReadOnlyList<ShopperLine> Cart)
    : ICommand<ShopperState>, IWithoutTransaction;

internal sealed class ImportListsValidator : AbstractValidator<ImportLists>
{
    public ImportListsValidator()
    {
        RuleForEach(command => command.Favorites).GreaterThan(0);
        RuleForEach(command => command.Cart).ChildRules(line =>
        {
            line.RuleFor(item => item.VariantId).GreaterThan(0);
            line.RuleFor(item => item.Quantity).GreaterThan(0);
        });
    }
}

internal sealed class ImportListsHandler(
    IAppDbContext db, ICartStore carts, IFavoritesStore favorites, IShopper shopper, IClock clock)
    : ICommandHandler<ImportLists, ShopperState>
{
    private const int Attempts = 3;

    public async Task<Result<ShopperState>> HandleAsync(ImportLists command, CancellationToken cancellationToken)
    {
        var guest = shopper.Current ?? ShopperId.NewGuest();
        var savedFavorites = await SaveFavoritesAsync(guest, command.Favorites, cancellationToken);
        var savedLines = await SaveLinesAsync(guest, command.Cart, cancellationToken);
        if (savedLines.IsFailure)
        {
            return savedLines.Error;
        }

        if (shopper.Current is null && !savedFavorites && !savedLines.Value)
        {
            return ShopperState.Empty;
        }

        shopper.Keep(guest);
        return await ShopperState.ReadAsync(db, carts, favorites, guest, cancellationToken);
    }

    private async Task<bool> SaveFavoritesAsync(ShopperId guest, IReadOnlyList<int> sent, CancellationToken cancellationToken)
    {
        if (sent.Count == 0)
        {
            return false;
        }

        var visible = await db.Products.VisibleToShoppers(db.Categories)
            .Where(product => sent.Contains(product.Id))
            .Select(product => product.Id)
            .ToHashSetAsync(cancellationToken);
        if (visible.Count == 0)
        {
            return false;
        }

        await favorites.SaveAsync(guest, [.. sent.Reverse().Distinct().Where(visible.Contains)], clock.UtcNow, cancellationToken);
        return true;
    }

    private async Task<Result<bool>> SaveLinesAsync(ShopperId guest, IReadOnlyList<ShopperLine> sent, CancellationToken cancellationToken)
    {
        if (sent.Count == 0)
        {
            return false;
        }

        var wanted = sent.GroupBy(line => line.VariantId).ToDictionary(lines => lines.Key, lines => lines.Max(line => line.Quantity));
        var ids = wanted.Keys.ToList();
        var found = await db.VariantsShoppersSee().Where(item => ids.Contains(item.Variant.Id)).ToListAsync(cancellationToken);
        var held = (await carts.ReadAsync(guest, cancellationToken)).Lines.ToDictionary(line => line.VariantId);
        var saved = false;
        foreach (var item in found.OrderBy(item => item.Variant.Id))
        {
            var quantity = Math.Min(wanted[item.Variant.Id], CartLimits.MostPieces(item.Variant));
            var raised = await RaiseAsync(guest, item, held.GetValueOrDefault(item.Variant.Id), quantity, cancellationToken);
            if (raised.IsFailure)
            {
                return raised.Error; // The browser keeps its copy and sends it again.
            }

            saved |= raised.Value;
        }

        return saved;
    }

    /// <summary>
    /// Brings a line up to <paramref name="quantity"/>. False when it has as much already or the bag is full.
    /// </summary>
    private async Task<Result<bool>> RaiseAsync(
        ShopperId guest, PricedVariant item, CartLine? held, int quantity, CancellationToken cancellationToken)
    {
        for (var attempt = 0; attempt < Attempts; attempt++)
        {
            if (quantity <= (held?.Quantity ?? 0))
            {
                return false;
            }

            var line = held is null
                ? new CartLine(item.Variant.Id, quantity, item.Price.Amount, clock.UtcNow)
                : held with { Quantity = quantity };
            var save = await carts.SaveAsync(guest, line, held?.Quantity ?? 0, cancellationToken);
            if (save.Outcome != CartSaveOutcome.Changed)
            {
                return save.Outcome == CartSaveOutcome.Saved;
            }

            held = await carts.FindAsync(guest, item.Variant.Id, cancellationToken);
        }

        return ShoppingErrors.LineBusy;
    }
}
