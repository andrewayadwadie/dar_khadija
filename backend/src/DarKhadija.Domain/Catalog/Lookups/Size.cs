using System.Text.RegularExpressions;
using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Catalog.Lookups;

/// <summary>Which size chart a size belongs to; the product form offers one group at a time.</summary>
public enum SizeGroup
{
    Clothing = 1,
    Shoes = 2,
    Bags = 3,
    OneSize = 4,
}

/// <summary>
/// A size such as M, 38 or 38/40. The code is the same in both languages and shown left to right; it is
/// unique within its group, which the use cases check.
/// </summary>
public sealed partial class Size : AuditableEntity<int>, IAudited, IOrdered
{
    public const int MaxCodeLength = 10;

    private Size()
    {
    }

    private Size(string code, SizeGroup group, int displayOrder)
    {
        Code = code;
        Group = group;
        DisplayOrder = displayOrder;
        IsActive = true;
    }

    public string Code { get; private set; } = null!;

    public SizeGroup Group { get; private set; }

    public int DisplayOrder { get; private set; }

    public bool IsActive { get; private set; }

    public static Result<Size> Create(string? code, SizeGroup group, int displayOrder)
    {
        var checkedCode = CheckCode(code);
        return checkedCode.IsFailure ? checkedCode.Error : new Size(checkedCode.Value, group, displayOrder);
    }

    public Result Change(string? code, SizeGroup group, bool isActive)
    {
        var checkedCode = CheckCode(code);
        if (checkedCode.IsFailure)
        {
            return checkedCode;
        }

        (Code, Group, IsActive) = (checkedCode.Value, group, isActive);
        return Result.Success();
    }

    public void MoveTo(int position) => DisplayOrder = position;

    /// <summary>The form a code is stored and compared in.</summary>
    public static string Normalize(string? code) => code?.Trim().ToUpperInvariant() ?? "";

    /// <summary>Whether this could be the code of a size, once normalised.</summary>
    public static bool IsCode(string? code) => CodePattern().IsMatch(Normalize(code));

    private static Result<string> CheckCode(string? code)
    {
        var value = Normalize(code);
        return CodePattern().IsMatch(value)
            ? value
            : CatalogErrors.Invalid("code", $"Up to {MaxCodeLength} letters, digits, dots, slashes or hyphens, starting with a letter or digit.");
    }

    [GeneratedRegex(@"\A[A-Z0-9][A-Z0-9./ -]{0,9}\z")]
    private static partial Regex CodePattern();
}
