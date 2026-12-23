using DarKhadija.Domain.Common;
using DarKhadija.Domain.Customers;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Customers.Profile;

/// <summary>What a customer sees and changes about herself. Never for a deleted account.</summary>
public sealed record CustomerProfile(
    string FullName, string Phone, DateOnly DateOfBirth, Gender Gender, string? Email, Language PreferredLocale)
{
    internal static CustomerProfile Of(Customer customer) => new(
        customer.FullName!,
        customer.Phone!.Value,
        customer.DateOfBirth!.Value,
        customer.Gender!.Value,
        customer.Email?.Value,
        customer.PreferredLocale);
}
