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
        return new ShippingEstimate(
            from, Governorate.ReachesFreeShipping(cart.Subtotal, threshold), FreeShippingProgress.For(cart.Subtotal, threshold));
    }
}

/// <param name="Remaining">What is missing until delivery is free, 0 when it is.</param>
public sealed record FreeShippingProgress(decimal Threshold, decimal Remaining)
{
    internal static FreeShippingProgress? For(decimal subtotal, Money? threshold) => threshold is null
        ? null
        : new FreeShippingProgress(
            threshold.Amount, Governorate.ReachesFreeShipping(subtotal, threshold) ? 0 : threshold.Amount - subtotal);
}
