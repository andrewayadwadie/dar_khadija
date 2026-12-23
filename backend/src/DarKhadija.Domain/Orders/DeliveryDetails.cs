using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Orders;

/// <summary>Who gets the parcel and where, checked (011, FR-002a, FR-009a). An order keeps its own copy.</summary>
public sealed record DeliveryDetails
{
    private DeliveryDetails()
    {
    }

    public string RecipientName { get; private init; } = null!;

    /// <summary>An Egyptian mobile number. Nobody proved that it is right, and it never signs anyone in.</summary>
    public PhoneNumber RecipientPhone { get; private init; } = null!;

    /// <summary>The parcel goes to another name or phone than the customer's own.</summary>
    public bool HasOtherRecipient { get; private init; }

    public AddressDetails Address { get; private init; } = null!;

    public LocalizedText GovernorateName { get; private init; } = null!;

    /// <param name="recipientName">Her own name when the parcel is for herself.</param>
    /// <param name="recipientPhone">Her own phone when the parcel is for herself.</param>
    public static Result<DeliveryDetails> Create(
        string? recipientName, string? recipientPhone, Customer customer, AddressDetails address, LocalizedText governorateName)
    {
        ArgumentNullException.ThrowIfNull(customer);
        var wrong = new Dictionary<string, string[]>();
        var name = recipientName?.Trim() ?? "";
        if (name.Length is < CustomerDetails.MinNameLength or > CustomerDetails.MaxNameLength || name.Any(char.IsControl))
        {
            wrong["recipientName"] = [$"{CustomerDetails.MinNameLength} to {CustomerDetails.MaxNameLength} characters on one line."];
        }

        var phone = PhoneNumber.CreateEgyptianMobile(recipientPhone);
        if (phone.IsFailure)
        {
            wrong["recipientPhone"] = [phone.Error.Message];
        }

        return wrong.Count > 0
            ? OrderErrors.Invalid(wrong)
            : new DeliveryDetails
            {
                RecipientName = name,
                RecipientPhone = phone.Value,
                HasOtherRecipient = name != customer.FullName || phone.Value != customer.Phone,
                Address = address,
                GovernorateName = governorateName,
            };
    }
}
