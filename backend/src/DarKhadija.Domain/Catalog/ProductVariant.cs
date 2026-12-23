using DarKhadija.Domain.Auditing;
using DarKhadija.Domain.Common;

namespace DarKhadija.Domain.Catalog;

/// <param name="LowCount">The only stock number shoppers are told, and only below the threshold.</param>
public readonly record struct ShownStock(bool IsInStock, int? LowCount);

/// <summary>
/// One colour and size of a product with its own stock and SKU (FR-005). It has no price: the product's
/// price applies. A product without options has one variant with neither.
/// </summary>
public sealed class ProductVariant : Entity<int>, IAuditedForAdmins
{
    public const int MaxSkuLength = 64;

    private readonly List<StockMovement> _movements = [];

    private ProductVariant()
    {
    }

    internal ProductVariant(int? colorId, int? sizeId, string? sku)
    {
        ColorId = colorId;
        SizeId = sizeId;
        Sku = sku;
        IsActive = true;
    }

    public int ProductId { get; private set; }

    public int? ColorId { get; private set; }

    public int? SizeId { get; private set; }

    /// <summary>Null only between the first save of a new product and the SKUs made from its id.</summary>
    public string? Sku { get; private set; }

    public int StockQuantity { get; private set; }

    public bool IsActive { get; private set; }

    /// <summary>Whether any stock was ever recorded, so the variant must stay for its movements to point to.</summary>
    public bool HasStockHistory { get; private set; }

    /// <summary>Taken out of the matrix but kept for its stock history: off, and not shown in the editor.</summary>
    public bool IsRetired { get; private set; }

    public byte[] RowVersion { get; private set; } = [];

    /// <summary>Only the movements added since it was loaded; the history is read on its own.</summary>
    public IReadOnlyList<StockMovement> Movements => _movements;

    public bool IsDefault => ColorId is null && SizeId is null;

    public int? LowStockCount(int threshold) =>
        IsActive && !IsRetired && StockQuantity > 0 && StockQuantity < threshold ? StockQuantity : null;

    /// <summary>
    /// What the shop shows of its stock. When it is the same before and after a change, shoppers see no difference
    /// and no cached page has to go (011).
    /// </summary>
    public ShownStock ShownStock(int threshold) => new(BagLineQuantity.IsSellable(this), LowStockCount(threshold));

    /// <summary>The reasons an admin can give. Orders and their cancellations (011) move stock on their own.</summary>
    public static bool IsAdminReason(StockReason reason) =>
        reason is StockReason.Restock or StockReason.Damage or StockReason.Correction or StockReason.Return;

    /// <summary>
    /// An admin's adjustment (FR-009): a change other than 0, one of the admin reasons and an optional note.
    /// </summary>
    public Result AdjustByAdmin(int change, StockReason reason, int adminUserId, string? note)
    {
        if (change == 0)
        {
            return CatalogErrors.Invalid("change", "Enter a change other than 0.");
        }

        if (!IsAdminReason(reason))
        {
            return CatalogErrors.Invalid("reason", "Pick restock, damage, correction or return.");
        }

        var trimmed = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
        if (trimmed is { Length: > StockMovement.MaxNoteLength })
        {
            return CatalogErrors.Invalid("note", $"Keep the note under {StockMovement.MaxNoteLength} characters.");
        }

        return AdjustStock(change, reason, adminUserId, trimmed);
    }

    /// <summary>Records the change and the stock after it. Stock never goes below 0.</summary>
    public Result AdjustStock(int change, StockReason reason, int? adminUserId, string? note = null, int? orderId = null)
    {
        if (change == 0)
        {
            return Result.Success();
        }

        var after = (long)StockQuantity + change;
        if (after < 0)
        {
            return CatalogErrors.StockNegative;
        }

        if (after > int.MaxValue)
        {
            return CatalogErrors.Invalid("stockQuantity", "The stock is too large.");
        }

        StockQuantity = (int)after;
        HasStockHistory = true;
        _movements.Add(new StockMovement(change, StockQuantity, reason, adminUserId, note, orderId));
        return Result.Success();
    }

    internal void Rename(string sku) => Sku = sku;

    /// <summary>Back in the matrix, on or off as she chose.</summary>
    internal void SetActive(bool isActive)
    {
        IsActive = isActive;
        IsRetired = false;
    }

    internal void Retire()
    {
        IsActive = false;
        IsRetired = true;
    }
}
