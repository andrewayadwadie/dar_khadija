using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace DarKhadija.Infrastructure.Persistence.Conventions;

/// <summary>SQL Server forgets that a time is UTC; this restores it when reading.</summary>
internal sealed class UtcDateTimeConverter() : ValueConverter<DateTime, DateTime>(
    value => value, value => DateTime.SpecifyKind(value, DateTimeKind.Utc));

internal sealed class MoneyConverter() : ValueConverter<Money, decimal>(
    money => money.Amount, amount => Money.Create(amount).Value);

internal sealed class PhoneNumberConverter() : ValueConverter<PhoneNumber, string>(
    phone => phone.Value, value => PhoneNumber.Create(value).Value);

internal sealed class SlugConverter() : ValueConverter<Slug, string>(
    slug => slug.Value, value => Slug.Create(value).Value);

internal sealed class EmailAddressConverter() : ValueConverter<EmailAddress, string>(
    email => email.Value, value => EmailAddress.Create(value).Value);

internal sealed class WebAddressConverter() : ValueConverter<WebAddress, string>(
    address => address.Value, value => WebAddress.Create(value).Value);
