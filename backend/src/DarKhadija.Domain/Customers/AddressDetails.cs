using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Customers;

/// <summary>Where an order can be delivered, as she typed it, checked (010, FR-007). That the shop delivers there is checked by the caller.</summary>
public sealed record AddressDetails
{
    public const int MaxLabelLength = 30;

    /// <summary>Of a city, an area and a street.</summary>
    public const int MaxPlaceLength = 100;

    /// <summary>Of a building, a floor and an apartment.</summary>
    public const int MaxNumberLength = 20;

    public const int MaxLandmarkLength = 200;

    private AddressDetails()
    {
    }

    /// <summary>What she calls it, such as "Home".</summary>
    public string? Label { get; private init; }

    public int GovernorateId { get; private init; }

    public string City { get; private init; } = null!;

    public string? Area { get; private init; }

    public string Street { get; private init; } = null!;

    public string Building { get; private init; } = null!;

    public string? Floor { get; private init; }

    public string? Apartment { get; private init; }

    public string? Landmark { get; private init; }

    /// <summary>Whom to call when she does not answer.</summary>
    public PhoneNumber? ExtraPhone { get; private init; }

    public static Result<AddressDetails> Create(
        string? label, int governorateId, string? city, string? area, string? street, string? building, string? floor,
        string? apartment, string? landmark, string? extraPhone)
    {
        var wrong = new Dictionary<string, string[]>();
        if (governorateId <= 0)
        {
            wrong["governorateId"] = ["Required."];
        }

        PhoneNumber? phone = null;
        if (!string.IsNullOrWhiteSpace(extraPhone))
        {
            var parsed = PhoneNumber.CreateEgyptianMobile(extraPhone);
            if (parsed.IsSuccess)
            {
                phone = parsed.Value;
            }
            else
            {
                wrong["extraPhone"] = [parsed.Error.Message];
            }
        }

        var details = new AddressDetails
        {
            Label = Optional("label", label, MaxLabelLength),
            GovernorateId = governorateId,
            City = Required("city", city, MaxPlaceLength),
            Area = Optional("area", area, MaxPlaceLength),
            Street = Required("street", street, MaxPlaceLength),
            Building = Required("building", building, MaxNumberLength),
            Floor = Optional("floor", floor, MaxNumberLength),
            Apartment = Optional("apartment", apartment, MaxNumberLength),
            Landmark = Optional("landmark", landmark, MaxLandmarkLength),
            ExtraPhone = phone,
        };
        return wrong.Count == 0 ? details : CustomerErrors.Invalid(wrong);

        string? Optional(string field, string? typed, int maxLength)
        {
            var text = typed?.Trim();
            if (string.IsNullOrEmpty(text))
            {
                return null;
            }

            if (text.Length > maxLength || text.Any(char.IsControl))
            {
                wrong[field] = [$"At most {maxLength} characters on one line."];
            }

            return text;
        }

        string Required(string field, string? typed, int maxLength)
        {
            var text = Optional(field, typed, maxLength);
            if (text is null)
            {
                wrong[field] = ["Required."];
            }

            return text ?? "";
        }
    }
}
