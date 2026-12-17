using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Settings;

/// <summary>
/// A phone number shoppers can use. At most one is the primary WhatsApp number, which the floating button
/// opens, so adding and changing need all the numbers.
/// </summary>
public sealed class StorePhone : AuditableEntity<int>, IAudited, IOrdered
{
    public const int MaxCount = 10;

    public const int MaxLabelLength = 50;

    private StorePhone()
    {
    }

    /// <summary>What the number is for, such as "Sales".</summary>
    public LocalizedText Label { get; private set; } = null!;

    public PhoneNumber Number { get; private set; } = null!;

    public bool IsWhatsApp { get; private set; }

    public bool IsPrimaryWhatsApp { get; private set; }

    public int DisplayOrder { get; private set; }

    /// <summary>A new number, placed last. The caller saves it.</summary>
    /// <param name="all">Every number there is now.</param>
    public static Result<StorePhone> Add(
        IReadOnlyCollection<StorePhone> all, LocalizedText label, PhoneNumber number, bool isWhatsApp, bool isPrimary)
    {
        ArgumentNullException.ThrowIfNull(all);
        if (all.Count >= MaxCount)
        {
            return SettingsErrors.PhoneLimitReached;
        }

        var phone = new StorePhone { DisplayOrder = Common.DisplayOrder.Next(all) };
        var changed = phone.Change(all, label, number, isWhatsApp, isPrimary);
        return changed.IsSuccess ? phone : changed.Error;
    }

    /// <param name="all">Every number there is now; the mark is taken from the one that has it.</param>
    public Result Change(
        IReadOnlyCollection<StorePhone> all, LocalizedText label, PhoneNumber number, bool isWhatsApp, bool isPrimary)
    {
        ArgumentNullException.ThrowIfNull(all);
        if (isPrimary && !isWhatsApp)
        {
            return SettingsErrors.PrimaryNotWhatsApp;
        }

        if (isPrimary)
        {
            foreach (var other in all.Where(phone => phone != this))
            {
                other.GiveUpMark();
            }
        }

        Label = label;
        Number = number;
        IsWhatsApp = isWhatsApp;
        IsPrimaryWhatsApp = isPrimary;
        return Result.Success();
    }

    /// <summary>
    /// The first half of moving the mark. Saving it on its own first keeps the database, which never allows
    /// two marks, from refusing the second half.
    /// </summary>
    public void GiveUpMark() => IsPrimaryWhatsApp = false;

    public void MoveTo(int position) => DisplayOrder = position;
}
