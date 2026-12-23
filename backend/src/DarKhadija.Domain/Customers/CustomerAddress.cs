using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Customers;

/// <summary>
/// One of a customer's saved addresses. She has at most ten, and as soon as she has one, exactly one is the default,
/// so adding, choosing and deleting need all of them.
/// </summary>
public sealed class CustomerAddress : AuditableEntity<int>
{
    public const int MaxCount = 10;

    private CustomerAddress()
    {
    }

    public int CustomerId { get; private set; }

    public string? Label { get; private set; }

    /// <summary>The shop delivered there when she saved it, and may have stopped since.</summary>
    public int GovernorateId { get; private set; }

    public string City { get; private set; } = null!;

    public string? Area { get; private set; }

    public string Street { get; private set; } = null!;

    public string Building { get; private set; } = null!;

    public string? Floor { get; private set; }

    public string? Apartment { get; private set; }

    public string? Landmark { get; private set; }

    public PhoneNumber? ExtraPhone { get; private set; }

    /// <summary>Checkout (011) starts with this one.</summary>
    public bool IsDefault { get; private set; }

    /// <summary>A new address, the default when it is her first. The caller saves it.</summary>
    /// <param name="all">Every address she has now.</param>
    public static Result<CustomerAddress> Add(
        IReadOnlyCollection<CustomerAddress> all, int customerId, AddressDetails details)
    {
        ArgumentNullException.ThrowIfNull(all);
        if (all.Count >= MaxCount)
        {
            return CustomerErrors.AddressLimit;
        }

        var address = new CustomerAddress { CustomerId = customerId, IsDefault = all.Count == 0 };
        address.Change(details);
        return address;
    }

    public void Change(AddressDetails details)
    {
        ArgumentNullException.ThrowIfNull(details);
        Label = details.Label;
        GovernorateId = details.GovernorateId;
        City = details.City;
        Area = details.Area;
        Street = details.Street;
        Building = details.Building;
        Floor = details.Floor;
        Apartment = details.Apartment;
        Landmark = details.Landmark;
        ExtraPhone = details.ExtraPhone;
    }

    /// <summary>For an order (011), which keeps its own copy. It was checked when she saved it.</summary>
    public AddressDetails ToDetails() => AddressDetails.Create(
        Label, GovernorateId, City, Area, Street, Building, Floor, Apartment, Landmark, ExtraPhone?.Value).Value;

    /// <param name="all">Every address she has now; the mark is taken from the one that has it.</param>
    public void MakeDefault(IEnumerable<CustomerAddress> all)
    {
        ArgumentNullException.ThrowIfNull(all);
        foreach (var other in all.Where(address => address != this))
        {
            other.GiveUpDefault();
        }

        IsDefault = true;
    }

    /// <summary>
    /// The first half of moving the mark. Saving it on its own first keeps the database, which never allows two marks,
    /// from refusing the second half.
    /// </summary>
    public void GiveUpDefault() => IsDefault = false;

    /// <summary>Which address becomes the default when this one is deleted: the newest other one. Null when none has to.</summary>
    /// <param name="all">Every address she has now.</param>
    public CustomerAddress? DefaultWithout(IEnumerable<CustomerAddress> all) =>
        IsDefault ? all.Where(address => address != this).MaxBy(address => address.Id) : null;
}
