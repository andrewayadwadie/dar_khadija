using System.Text.Json.Serialization;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.ValueObjects;

namespace DarKhadija.Domain.Settings;

/// <summary>
/// The settings of one home section, kept as JSON. Each type has one kind: <see cref="HomeSection"/> refuses
/// the others. Values are plain strings so the JSON can be read back; the factories check them.
/// </summary>
[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(BannerConfig), "banner")]
[JsonDerivedType(typeof(ListConfig), "list")]
[JsonDerivedType(typeof(NoConfig), "none")]
public abstract record HomeSectionConfig
{
    /// <summary>What the migration inserts.</summary>
    public static HomeSectionConfig DefaultFor(HomeSectionType type) => type switch
    {
        HomeSectionType.Hero or HomeSectionType.PromoBand => BannerConfig.Empty,
        HomeSectionType.CustomerReviews => new ListConfig(6),
        HomeSectionType.BestSellers or HomeSectionType.CategoryRows or HomeSectionType.NewIn => new ListConfig(8),
        HomeSectionType.CategoryTiles or HomeSectionType.Newsletter => NoConfig.Instance,
        _ => throw new ArgumentOutOfRangeException(nameof(type)),
    };
}

/// <summary>The hero and the promo band: a picture and a button, both optional.</summary>
public sealed record BannerConfig : HomeSectionConfig
{
    public static readonly BannerConfig Empty = new(null, null);

    [JsonConstructor]
    private BannerConfig(string? imageUrl, HomeButton? button)
    {
        ImageUrl = imageUrl;
        Button = button;
    }

    public string? ImageUrl { get; }

    public HomeButton? Button { get; }

    /// <param name="imageUrl">A full https address. That it was uploaded here is checked by the caller.</param>
    public static Result<BannerConfig> Create(string? imageUrl, HomeButton? button)
    {
        if (string.IsNullOrWhiteSpace(imageUrl))
        {
            return new BannerConfig(null, button);
        }

        return WebAddress.Create(imageUrl) is { IsSuccess: true } address
            ? new BannerConfig(address.Value.Value, button)
            : SettingsErrors.Invalid("imageUrl", "The picture must be a full https address.");
    }
}

/// <summary>A button with a text in each language and a link: all three or none.</summary>
public sealed record HomeButton
{
    public const int MaxTextLength = 40;

    [JsonConstructor]
    private HomeButton(string textAr, string textEn, string link)
    {
        TextAr = textAr;
        TextEn = textEn;
        Link = link;
    }

    public string TextAr { get; }

    public string TextEn { get; }

    /// <summary>A <see cref="SiteLink"/>.</summary>
    public string Link { get; }

    /// <summary>Null when all three are empty. Fields are named as the dashboard names them.</summary>
    public static Result<HomeButton?> Create(string? textAr, string? textEn, string? link)
    {
        (textAr, textEn, link) = (textAr?.Trim(), textEn?.Trim(), link?.Trim());
        (string Field, string? Value)[] parts = [("buttonTextAr", textAr), ("buttonTextEn", textEn), ("buttonLink", link)];
        var missing = parts.Where(part => string.IsNullOrEmpty(part.Value)).Select(part => part.Field).ToList();
        if (missing.Count == parts.Length)
        {
            return Result.Success<HomeButton?>(null);
        }

        if (missing.Count > 0)
        {
            return SettingsErrors.Invalid(missing, "A button needs a text in both languages and a link.");
        }

        if (textAr!.Length > MaxTextLength || textEn!.Length > MaxTextLength)
        {
            return SettingsErrors.Invalid(
                textAr.Length > MaxTextLength ? "buttonTextAr" : "buttonTextEn", $"At most {MaxTextLength} characters.");
        }

        return SiteLink.Create(link) is { IsSuccess: true } address
            ? new HomeButton(textAr, textEn, address.Value.Value)
            : SettingsErrors.Invalid("buttonLink", "A path on this site, such as /new, or a full https address.");
    }
}

/// <summary>How many products, or reviews, the section shows. <see cref="HomeSection"/> checks the range.</summary>
public sealed record ListConfig(int ItemCount) : HomeSectionConfig;

/// <summary>Category tiles and newsletter have no extra settings.</summary>
public sealed record NoConfig : HomeSectionConfig
{
    public static readonly NoConfig Instance = new();
}
