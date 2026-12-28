using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Application.Abstractions;

/// <summary>Where shoppers find the shop, for links in messages. Not the inner address its cache is cleared at (016).</summary>
/// <param name="Value">Without a slash at the end, such as "https://example.com".</param>
public sealed record StorefrontAddress(string Value)
{
    /// <param name="path">Starts with a slash.</param>
    public string To(Language language, string path) => $"{Value}/{(language == Language.En ? "en" : "ar")}{path}";
}
