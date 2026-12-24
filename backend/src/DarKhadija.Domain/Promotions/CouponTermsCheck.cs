using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Promotions;

/// <summary>Everything that is wrong with the terms and the code of a coupon, by field, so that she is told all of it at once.</summary>
internal sealed class CouponTermsCheck
{
    private readonly Dictionary<string, string[]> _problems = [];

    public CouponTermsCheck(CouponTerms terms, bool isBatch)
    {
        ArgumentNullException.ThrowIfNull(terms);
        Require(terms.Name?.Trim() is { Length: > 0 and <= Coupon.MaxNameLength }, "name", $"1 to {Coupon.MaxNameLength} characters.");
        CheckText("title", terms.TitleAr, terms.TitleEn, Coupon.MaxTitleLength);
        CheckText("description", terms.DescriptionAr, terms.DescriptionEn, Coupon.MaxDescriptionLength);

        Require(Enum.IsDefined(terms.Type), "type", "Pick one of the types.");
        CheckValue(terms.Type, terms.Value);
        Require(
            terms.MaxDiscount is null || (terms.Type is CouponType.Percentage && IsWhole(terms.MaxDiscount, Coupon.MaxNumber)),
            "maxDiscount", "Whole pounds over 0, and only for a percentage.");
        Require(terms.MinSubtotal is null || IsWhole(terms.MinSubtotal, Coupon.MaxNumber), "minSubtotal", "Whole pounds over 0.");
        Require(terms.MinItems is null || IsWhole(terms.MinItems, Coupon.MaxNumber), "minItems", "At least 1.");
        Require(terms.EndsAt is null || terms.EndsAt > terms.StartsAt, "endsAt", "The end must be after the start.");
        Require(
            terms.UsageLimit is null || (!isBatch && IsWhole(terms.UsageLimit, Coupon.MaxNumber)),
            "usageLimit", isBatch ? "Each code of a batch works once, so it has no limit of its own." : "At least 1.");
        Require(terms.PerCustomerLimit is null || IsWhole(terms.PerCustomerLimit, Coupon.MaxNumber), "perCustomerLimit", "At least 1.");

        Require(Enum.IsDefined(terms.Scope), "scope", "Pick one of the scopes.");
        CheckChosen("categoryIds", terms.CategoryIds, Coupon.MaxCategories, isNeeded: terms.Scope is CouponScope.Categories);
        CheckChosen("productIds", terms.ProductIds, Coupon.MaxProducts, isNeeded: terms.Scope is CouponScope.Products);
        CheckChosen("excludedProductIds", terms.ExcludedProductIds, Coupon.MaxProducts, isNeeded: false);
        CheckChosen("customerIds", terms.CustomerIds, Coupon.MaxCustomers, isNeeded: terms.OnlyChosenCustomers);
    }

    /// <summary>Null when everything is fine.</summary>
    public Error? Error => _problems.Count == 0 ? null : CouponErrors.Invalid(_problems);

    /// <summary>The code as it is stored.</summary>
    public string Code(string? typed)
    {
        var code = CouponCode.Clean(typed);
        Require(CouponCode.IsValid(code), "code", $"{CouponCode.MinLength} to {CouponCode.MaxLength} of A-Z, 0-9 and hyphens.");
        return code;
    }

    /// <summary>A batch cannot be given a code.</summary>
    public string? NoCode(string? typed)
    {
        Require(string.IsNullOrWhiteSpace(typed), "code", "The codes of a batch stay as they are.");
        return null;
    }

    /// <summary>The prefix as it is stored.</summary>
    public string Batch(string? typedPrefix, int codesCount)
    {
        var prefix = CouponCode.Clean(typedPrefix);
        Require(
            CouponCode.IsValidPrefix(prefix), "codePrefix",
            $"{CouponCode.MinPrefixLength} to {CouponCode.MaxPrefixLength} of A-Z, 0-9 and hyphens.");
        Require(codesCount is >= 1 and <= CouponCode.MaxPerBatch, "codesCount", $"1 to {CouponCode.MaxPerBatch}.");
        return prefix;
    }

    private static bool IsWhole(decimal? number, int most) =>
        number is { } value && value >= 1 && value <= most && decimal.IsInteger(value);

    private void CheckValue(CouponType type, decimal? value)
    {
        var (isValid, message) = type switch
        {
            CouponType.Percentage => (IsWhole(value, 100), "Percentage must be between 1 and 100."),
            CouponType.FixedAmount => (IsWhole(value, Coupon.MaxNumber), "Whole pounds over 0."),
            CouponType.FreeShipping => (value is null, "Free shipping has no value."),
            _ => (true, ""), // The type itself is refused.
        };
        Require(isValid, "value", message);
    }

    private void CheckText(string field, string? ar, string? en, int maxLength)
    {
        var isUsed = !string.IsNullOrWhiteSpace(ar) || !string.IsNullOrWhiteSpace(en);
        foreach (var (language, text) in new[] { ("Ar", ar), ("En", en) })
        {
            var length = text?.Trim().Length ?? 0;
            Require(!isUsed || length > 0, field + language, "Needed in both languages or in neither.");
            Require(length <= maxLength, field + language, $"At most {maxLength} characters.");
        }
    }

    private void CheckChosen(string field, IReadOnlyCollection<int> ids, int most, bool isNeeded)
    {
        Require(!isNeeded || ids.Count > 0, field, "Choose at least one.");
        Require(ids.Count <= most, field, $"At most {most}.");
    }

    private void Require(bool isRight, string field, string message)
    {
        if (!isRight)
        {
            _problems.TryAdd(field, [message]);
        }
    }
}
