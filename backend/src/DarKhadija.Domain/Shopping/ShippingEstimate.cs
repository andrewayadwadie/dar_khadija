using DarKhadija.Domain.Settings;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Shopping;

/// <summary>A preview using the current cart subtotal. The address determines the exact fee at checkout.</summary>
public sealed record ShippingEstimate(decimal? From, bool IsFree, FreeShippingProgress? Progress)
{
    public static ShippingEstimate? For(PricedCart cart, IEnumerable<Governorate> governorates, Money? threshold)
    {
        ArgumentNullException.ThrowIfNull(cart);
        ArgumentNullException.ThrowIfNull(governorates);

        if (cart.Lines.Count == 0)
        {
            return null;
        }

        var from = governorates.Where(governorate => governorate.IsActive).Min(governorate => governorate.ShippingFee?.Amount);
        var isFree = Governorate.ReachesFreeShipping(cart.Subtotal, threshold);
        var progress = threshold is null
            ? null
            : new FreeShippingProgress(threshold.Amount, isFree ? 0 : threshold.Amount - cart.Subtotal);
        return new ShippingEstimate(from, isFree, progress);
    }
}

public sealed record FreeShippingProgress(decimal Threshold, decimal Remaining);
