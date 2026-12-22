using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Settings;

/// <summary>
/// One of Egypt's 27 governorates, inserted by its migration, inactive and without a fee. Shoppers can choose
/// only active ones, and an active one always has a fee and delivery days.
/// </summary>
public sealed class Governorate : AuditableEntity<int>, IAudited, IOrdered
{
    public const int Count = 27;

    public const int MaxNameLength = 50;

    public const int MinDeliveryDays = 1;

    public const int MaxDeliveryDays = 30;

    private Governorate()
    {
    }

    /// <summary>Only the migration adds governorates; tests use this.</summary>
    public Governorate(LocalizedText name, int displayOrder)
    {
        Name = name;
        DisplayOrder = displayOrder;
    }

    public LocalizedText Name { get; private set; } = null!;

    /// <summary>Zero means free delivery. Null until she sets it.</summary>
    public Money? ShippingFee { get; private set; }

    public byte? DeliveryDaysMin { get; private set; }

    public byte? DeliveryDaysMax { get; private set; }

    public bool IsActive { get; private set; }

    public int DisplayOrder { get; private set; }

    /// <summary>
    /// Replaces the delivery details. An inactive governorate may be half filled in; an active one needs a fee
    /// and delivery days, so clearing either while it stays active is refused.
    /// </summary>
    public Result Change(Money? shippingFee, byte? deliveryDaysMin, byte? deliveryDaysMax, bool isActive)
    {
        var days = CheckDays(deliveryDaysMin, deliveryDaysMax);
        if (days.IsFailure)
        {
            return days;
        }

        if (isActive)
        {
            List<string> missing = [];
            if (shippingFee is null)
            {
                missing.Add("shippingFee");
            }

            if (deliveryDaysMin is null)
            {
                missing.AddRange(["deliveryDaysMin", "deliveryDaysMax"]);
            }

            if (missing.Count > 0)
            {
                return SettingsErrors.GovernorateIncomplete(missing);
            }
        }

        ShippingFee = shippingFee;
        DeliveryDaysMin = deliveryDaysMin;
        DeliveryDaysMax = deliveryDaysMax;
        IsActive = isActive;
        return Result.Success();
    }

    /// <summary>
    /// What delivery here costs. Free from exactly the threshold, compared with the subtotal after discounts;
    /// never free when there is no threshold. Checkout (011) recomputes this on the server for every order.
    /// </summary>
    public Result<Money> ShippingFor(Money subtotalAfterDiscounts, Money? freeShippingThreshold)
    {
        ArgumentNullException.ThrowIfNull(subtotalAfterDiscounts);
        if (!IsActive || ShippingFee is null)
        {
            return SettingsErrors.GovernorateNotServed;
        }

        return ReachesFreeShipping(subtotalAfterDiscounts.Amount, freeShippingThreshold)
            ? Money.Create(0).Value
            : ShippingFee;
    }

    internal static bool ReachesFreeShipping(decimal subtotalAfterDiscounts, Money? threshold) =>
        threshold is not null && subtotalAfterDiscounts >= threshold.Amount;

    public void MoveTo(int position) => DisplayOrder = position;

    private static Result CheckDays(byte? min, byte? max)
    {
        var field = (min, max) switch
        {
            (null, null) => null,
            (null, _) => "deliveryDaysMin",
            (_, null) => "deliveryDaysMax",
            ( < MinDeliveryDays or > MaxDeliveryDays, _) => "deliveryDaysMin",
            (_, < MinDeliveryDays or > MaxDeliveryDays) => "deliveryDaysMax",
            _ when min > max => "deliveryDaysMax",
            _ => null,
        };

        return field is null
            ? Result.Success()
            : SettingsErrors.Invalid(field, $"Delivery days are {MinDeliveryDays} to {MaxDeliveryDays}, the shortest first.");
    }
}
