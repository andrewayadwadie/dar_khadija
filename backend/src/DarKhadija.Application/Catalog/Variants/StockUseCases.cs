using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Abstractions.Auth;
using DarKhadija.Application.Catalog.Products;
using DarKhadija.Domain.Catalog;
using DarKhadija.Domain.Common;
using FluentValidation;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Catalog.Variants;

/// <summary>One line of a variant's stock history: the change, the stock after it, why and who.</summary>
public sealed record StockMovementView(
    long Id, int Change, int QuantityAfter, StockReason Reason, string? Note, int? OrderId, int? AdminUserId,
    string? AdminName, DateTime CreatedAt);

/// <summary>The variant after an adjustment, with the line it added.</summary>
public sealed record StockAdjusted(int VariantId, int ProductId, int StockQuantity, StockMovementView Movement);

/// <summary>A variant with less stock than the threshold in the shop settings (FR-010).</summary>
public sealed record LowStockItem(
    int VariantId, int ProductId, string? ProductNameAr, string? ProductNameEn, ProductStatus ProductStatus, string? Sku,
    int? ColorId, string? ColorNameAr, string? ColorNameEn, int? SizeId, string? SizeCode, int StockQuantity);

/// <summary>The body of POST /variants/{id}/stock-adjust.</summary>
public sealed record StockAdjustBody(int Change, StockReason Reason, string? Note)
{
    public AdjustStock ToCommand(int variantId) => new(variantId, Change, Reason, Note);
}

/// <summary>
/// Adds to or takes from one variant's stock with a reason (FR-009). The row is locked until the transaction
/// ends, so adjustments made at the same time are all counted.
/// </summary>
public sealed record AdjustStock(int VariantId, int Change, StockReason Reason, string? Note)
    : ICommand<StockAdjusted>, IPublicChange
{
    /// <summary>Set by the handler: the product is known only once the variant is read.</summary>
    internal int? ProductId { get; set; }

    IReadOnlyCollection<string> IPublicChange.ChangedTags => ProductId is { } id ? ProductTags.Of(id) : [];
}

/// <summary>Every movement of one variant, newest first (FR-009).</summary>
public sealed record GetStockHistory(int VariantId, int Page, int PageSize) : IQuery<PagedList<StockMovementView>>;

/// <summary>
/// The variants still offered (on, not retired, product not archived) with less stock than the threshold,
/// out of stock first (FR-010).
/// </summary>
public sealed record ListLowStock(int Page, int PageSize) : IQuery<PagedList<LowStockItem>>;

internal sealed class AdjustStockValidator : AbstractValidator<AdjustStock>
{
    public AdjustStockValidator()
    {
        RuleFor(command => command.Change).NotEqual(0).WithMessage("Enter a change other than 0.");
        RuleFor(command => command.Reason).Must(ProductVariant.IsAdminReason)
            .WithMessage("Pick restock, damage, correction or return.");
        RuleFor(command => command.Note).MaximumLength(StockMovement.MaxNoteLength);
    }
}

internal sealed class GetStockHistoryValidator : AbstractValidator<GetStockHistory>
{
    public GetStockHistoryValidator()
    {
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).ValidPageSize();
    }
}

internal sealed class ListLowStockValidator : AbstractValidator<ListLowStock>
{
    public ListLowStockValidator()
    {
        RuleFor(query => query.Page).ValidPage();
        RuleFor(query => query.PageSize).ValidPageSize();
    }
}

internal sealed class AdjustStockHandler(IAppDbContext db, IVariantLock locks, ICurrentAdmin current)
    : ICommandHandler<AdjustStock, StockAdjusted>
{
    public async Task<Result<StockAdjusted>> HandleAsync(AdjustStock command, CancellationToken cancellationToken)
    {
        var variant = await locks.LockAsync(command.VariantId, cancellationToken);
        // A deleted product's variants are gone for her too.
        if (variant is null || !await db.Products.AnyAsync(product => product.Id == variant.ProductId, cancellationToken))
        {
            return CatalogErrors.VariantNotFound;
        }

        var adminId = current.Id ?? throw new InvalidOperationException("Stock is adjusted by a signed-in admin.");
        var adjusted = variant.AdjustByAdmin(command.Change, command.Reason, adminId, command.Note);
        if (adjusted.IsFailure)
        {
            return adjusted.Error;
        }

        await db.SaveChangesAsync(cancellationToken);
        command.ProductId = variant.ProductId;

        var movement = variant.Movements[^1];
        var name = await db.AdminUsers.Where(admin => admin.Id == adminId).Select(admin => admin.FullName)
            .SingleOrDefaultAsync(cancellationToken);
        return new StockAdjusted(
            variant.Id, variant.ProductId, variant.StockQuantity,
            new StockMovementView(
                movement.Id, movement.Change, movement.QuantityAfter, movement.Reason, movement.Note, movement.OrderId,
                movement.AdminUserId, name, movement.CreatedAt));
    }
}

internal sealed class GetStockHistoryHandler(IAppDbContext db) : IQueryHandler<GetStockHistory, PagedList<StockMovementView>>
{
    public async Task<Result<PagedList<StockMovementView>>> HandleAsync(GetStockHistory query, CancellationToken cancellationToken)
    {
        var found = await db.ProductVariants.AnyAsync(
            variant => variant.Id == query.VariantId && db.Products.Any(product => product.Id == variant.ProductId),
            cancellationToken);
        if (!found)
        {
            return CatalogErrors.VariantNotFound;
        }

        return await db.StockMovements.AsNoTracking()
            .Where(movement => movement.VariantId == query.VariantId)
            .OrderByDescending(movement => movement.Id)
            .Select(movement => new StockMovementView(
                movement.Id, movement.Change, movement.QuantityAfter, movement.Reason, movement.Note, movement.OrderId,
                movement.AdminUserId,
                db.AdminUsers.Where(admin => admin.Id == movement.AdminUserId).Select(admin => admin.FullName).FirstOrDefault(),
                movement.CreatedAt))
            .ToPageAsync(query.Page, query.PageSize, cancellationToken);
    }
}

internal sealed class ListLowStockHandler(IAppDbContext db) : IQueryHandler<ListLowStock, PagedList<LowStockItem>>
{
    public async Task<Result<PagedList<LowStockItem>>> HandleAsync(ListLowStock query, CancellationToken cancellationToken)
    {
        var threshold = await db.SiteSettings.AsNoTracking().Select(settings => settings.LowStockThreshold).SingleAsync(cancellationToken);

        return await (
                from variant in db.ProductVariants.AsNoTracking()
                join product in db.Products on variant.ProductId equals product.Id
                where variant.IsActive && !variant.IsRetired && product.Status != ProductStatus.Archived
                    && variant.StockQuantity < threshold
                orderby variant.StockQuantity, product.NameAr, product.Id, variant.Id
                select new LowStockItem(
                    variant.Id, product.Id, product.NameAr, product.NameEn, product.Status, variant.Sku,
                    variant.ColorId,
                    db.Colors.Where(color => color.Id == variant.ColorId).Select(color => color.Name.Ar).FirstOrDefault(),
                    db.Colors.Where(color => color.Id == variant.ColorId).Select(color => color.Name.En).FirstOrDefault(),
                    variant.SizeId,
                    db.Sizes.Where(size => size.Id == variant.SizeId).Select(size => size.Code).FirstOrDefault(),
                    variant.StockQuantity))
            .ToPageAsync(query.Page, query.PageSize, cancellationToken);
    }
}
