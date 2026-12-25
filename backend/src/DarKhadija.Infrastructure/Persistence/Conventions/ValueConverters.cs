using System.Text.Json;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.Settings;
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

/// <summary>"ar" or "en". The column needs a length of 2.</summary>
internal sealed class LanguageConverter() : ValueConverter<Language, string>(
    language => language == Language.En ? "en" : "ar", code => code == "en" ? Language.En : Language.Ar);

internal sealed class SlugConverter() : ValueConverter<Slug, string>(
    slug => slug.Value, value => Slug.Create(value).Value);

internal sealed class EmailAddressConverter() : ValueConverter<EmailAddress, string>(
    email => email.Value, value => EmailAddress.Create(value).Value);

internal sealed class WebAddressConverter() : ValueConverter<WebAddress, string>(
    address => address.Value, value => WebAddress.Create(value).Value);

internal sealed class SiteLinkConverter() : ValueConverter<SiteLink, string>(
    link => link.Value, value => SiteLink.Create(value).Value);

internal sealed class GuestKeyConverter() : ValueConverter<GuestKey, byte[]>(
    key => key.ToBytes(), hash => GuestKey.FromBytes(hash));

/// <summary>A home section's settings as JSON, with their kind first.</summary>
internal sealed class HomeSectionConfigConverter() : ValueConverter<HomeSectionConfig, string>(
    config => Write(config), json => Read(json))
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private static string Write(HomeSectionConfig config) => JsonSerializer.Serialize(config, Json);

    private static HomeSectionConfig Read(string json) =>
        JsonSerializer.Deserialize<HomeSectionConfig>(json, Json)
        ?? throw new JsonException("A home section has no settings.");
}
