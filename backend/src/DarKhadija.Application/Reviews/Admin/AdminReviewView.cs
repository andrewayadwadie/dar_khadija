using DarKhadija.Application.Abstractions;
using DarKhadija.Application.Catalog;
using DarKhadija.Application.Catalog.Products;
using DarKhadija.Application.Settings;
using DarKhadija.Domain.Reviews;
using DarKhadija.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;

namespace DarKhadija.Application.Reviews.Admin;

/// <summary>A review as the staff see it (013, US2).</summary>
/// <param name="Version">Goes back with every change, so that nobody decides about a text they have not read.</param>
/// <param name="NameAr">How it is signed, as shoppers read it. Null for what a deleted account left behind.</param>
/// <param name="NameEn">The same as in Arabic, unless it is a guest's number.</param>
/// <param name="IsGuest">She has no account.</param>
/// <param name="IsVerified">She has a delivered order with this product and kept it.</param>
/// <param name="InternalNote">Between the staff. She never sees it.</param>
/// <param name="ModeratedBy">Who gave it the status it has. Null while that came from the rules.</param>
public sealed record AdminReviewView(
    int Id, string Version, ReviewedProduct Product, int Rating, string? Comment, string? NameAr, string? NameEn, bool IsGuest,
    bool IsVerified, ReviewStatus Status, bool IsFeatured, string? InternalNote, DateTime SentAt, string? ModeratedBy,
    DateTime? ModeratedAt)
{
    /// <summary>In the same order.</summary>
    internal static async Task<IReadOnlyList<AdminReviewView>> ShowAsync(
        IAppDbContext db, IReadOnlyList<CheckedReview> found, CancellationToken cancellationToken)
    {
        int[] ids = [.. found.Select(row => row.Review.ProductId).Distinct()];

        // Two queries, because the first one reads deleted products too, and that holds for everything in it.
        var products = await db.Products.IgnoreQueryFilters().AsNoTracking().Where(product => ids.Contains(product.Id))
            .Select(product => new
            {
                product.Id,
                product.NameAr,
                product.NameEn,
                product.IsDeleted,
                Cover = db.ProductImages.Where(image => image.ProductId == product.Id)
                    .OrderBy(image => image.DisplayOrder).ThenBy(image => image.Id).FirstOrDefault(),
            })
            .ToDictionaryAsync(product => product.Id, cancellationToken);
        var visible = await db.Products.VisibleToShoppers(db.Categories).Where(product => ids.Contains(product.Id))
            .Select(product => product.Id).ToListAsync(cancellationToken);
        var names = await db.ListNamesAsync([.. found.Select(row => row.Review.ModeratedByAdminId).Distinct()], cancellationToken);
        return
        [
            .. found.Select(row =>
            {
                var product = products[row.Review.ProductId];
                return Of(
                    row,
                    new ReviewedProduct(
                        product.Id, product.NameAr, product.NameEn, product.Cover is null ? null : ProductImageView.Of(product.Cover),
                        visible.Contains(product.Id), product.IsDeleted),
                    names.NameOf(row.Review.ModeratedByAdminId));
            }),
        ];
    }

    private static AdminReviewView Of(CheckedReview found, ReviewedProduct product, string? moderatedBy)
    {
        var review = found.Review;
        return new AdminReviewView(
            review.Id, Convert.ToHexString(review.RowVersion), product, review.Rating, review.Comment,
            ReviewName.In(Language.Ar, review.DisplayName, review.GuestNumber),
            ReviewName.In(Language.En, review.DisplayName, review.GuestNumber),
            review.GuestKey is not null, found.IsVerified, review.Status, review.FeaturedAt is not null, review.InternalNote,
            review.SentAt, moderatedBy, review.ModeratedAt);
    }
}

/// <param name="Cover">Its first picture, as in the list of products.</param>
/// <param name="IsVisible">Shoppers see it, so they can read its approved reviews.</param>
public sealed record ReviewedProduct(int Id, string? NameAr, string? NameEn, ProductImageView? Cover, bool IsVisible, bool IsDeleted);
