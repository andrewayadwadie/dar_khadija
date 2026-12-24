using DarKhadija.Application.Abstractions;
using DarKhadija.Domain.Common;
using DarKhadija.Domain.Promotions;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Promotions.Admin;

/// <param name="ParentNameAr">Of a category inside another one.</param>
/// <param name="IsDeleted">It was deleted after it was chosen, and counts for nothing.</param>
public sealed record ChosenCategory(int Id, string NameAr, string NameEn, string? ParentNameAr, string? ParentNameEn, bool IsDeleted);

/// <inheritdoc cref="ChosenCategory"/>
public sealed record ChosenProduct(int Id, string? NameAr, string? NameEn, bool IsDeleted);

/// <summary>One who deleted her account is no longer chosen.</summary>
public sealed record ChosenCustomer(int Id, string Name);

/// <summary>Everything about one coupon, for the form.</summary>
/// <param name="Code">Null for a batch, which has a prefix instead.</param>
/// <param name="Status">Worked out now, never stored.</param>
/// <param name="Uses">Orders that were not cancelled.</param>
/// <param name="IsUsed">Orders have it, also cancelled ones, so its code and type stay and deleting archives it.</param>
/// <param name="Version">Sent back with every change.</param>
public sealed record CouponView(
    int Id, string Name, string? Code, string? CodePrefix, int CodesCount,
    string? TitleAr, string? TitleEn, string? DescriptionAr, string? DescriptionEn,
    CouponType Type, decimal? Value, decimal? MaxDiscount, decimal? MinSubtotal, int? MinItems,
    DateTime StartsAt, DateTime? EndsAt, int? UsageLimit, int? PerCustomerLimit, bool FirstOrderOnly, bool ExcludeSaleItems,
    CouponScope Scope, IReadOnlyList<ChosenCategory> Categories, IReadOnlyList<ChosenProduct> Products,
    IReadOnlyList<ChosenProduct> ExcludedProducts, bool OnlyChosenCustomers, IReadOnlyList<ChosenCustomer> Customers,
    bool IsActive, CouponStatus Status, int Uses, bool IsUsed, string Version);

internal static class CouponViews
{
    public static async Task<Result<CouponView>> ReadAsync(
        IAppDbContext db, int id, DateTime now, CancellationToken cancellationToken)
    {
        var row = await db.Coupons.AsNoTracking().Where(coupon => coupon.Id == id).WithUses(db).SingleOrDefaultAsync(cancellationToken);
        if (row is null)
        {
            return CouponErrors.NotFound;
        }

        var coupon = row.Coupon;
        return new CouponView(
            coupon.Id, coupon.Name, coupon.Code, coupon.CodePrefix, coupon.CodesCount,
            coupon.Title?.Ar, coupon.Title?.En, coupon.Description?.Ar, coupon.Description?.En,
            coupon.Type, coupon.Value, coupon.MaxDiscount, coupon.MinSubtotal, coupon.MinItems,
            coupon.StartsAt, coupon.EndsAt, coupon.UsageLimit, coupon.PerCustomerLimit, coupon.FirstOrderOnly, coupon.ExcludeSaleItems,
            coupon.Scope, await CategoriesAsync(db, coupon.CategoryIds, cancellationToken),
            await ProductsAsync(db, coupon.ProductIds, cancellationToken),
            await ProductsAsync(db, coupon.ExcludedProductIds, cancellationToken),
            coupon.OnlyChosenCustomers, coupon.OnlyChosenCustomers ? await CustomersAsync(db, id, cancellationToken) : [],
            coupon.IsActive, coupon.StatusAt(now, row.Uses), row.Uses,
            row.Uses > 0 || await db.Orders.AnyAsync(order => order.CouponId == id, cancellationToken),
            Convert.ToHexString(coupon.RowVersion));
    }

    private static async Task<IReadOnlyList<ChosenCategory>> CategoriesAsync(
        IAppDbContext db, IReadOnlyList<int> ids, CancellationToken cancellationToken) => ids.Count == 0
        ? []
        : await (
            from category in db.Categories.IgnoreQueryFilters().AsNoTracking()
            where ids.Contains(category.Id)
            join parent in db.Categories.IgnoreQueryFilters() on category.ParentId equals parent.Id into parents
            from parent in parents.DefaultIfEmpty()
            orderby category.Id
            select new ChosenCategory(
                category.Id, category.Name.Ar, category.Name.En, parent == null ? null : parent.Name.Ar,
                parent == null ? null : parent.Name.En, category.IsDeleted)).ToListAsync(cancellationToken);

    private static async Task<IReadOnlyList<ChosenProduct>> ProductsAsync(
        IAppDbContext db, IReadOnlyList<int> ids, CancellationToken cancellationToken) => ids.Count == 0
        ? []
        : await db.Products.IgnoreQueryFilters().AsNoTracking()
            .Where(product => ids.Contains(product.Id)).OrderBy(product => product.Id)
            .Select(product => new ChosenProduct(product.Id, product.NameAr, product.NameEn, product.IsDeleted))
            .ToListAsync(cancellationToken);

    private static async Task<IReadOnlyList<ChosenCustomer>> CustomersAsync(
        IAppDbContext db, int couponId, CancellationToken cancellationToken) => await (
            from chosen in db.CouponCustomers.AsNoTracking()
            join customer in db.Customers on chosen.CustomerId equals customer.Id
            where chosen.CouponId == couponId && customer.DeletedAt == null
            orderby customer.FullName, customer.Id
            select new ChosenCustomer(customer.Id, customer.FullName!)).ToListAsync(cancellationToken);
}
