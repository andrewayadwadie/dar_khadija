# Implementation Plan: Ratings, reviews moderation and "آراء عملائنا"

**Branch**: `013-reviews-moderation` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
`Review` aggregate with status transitions; rating aggregates (`RatingAverage`, `RatingCount`, distribution) recomputed on the product with a single SQL aggregate inside the same transaction. Guest display names from a SQL sequence. Dashboard moderation inbox with bulk actions; storefront rating form (007), `/reviews` page and home carousel (005).

## Technical Context
**Primary Dependencies**: EF Core 11 (sequence `ReviewGuestSeq`), HtmlSanitizer (strip all tags), rate limiter; frontend TanStack Table, Embla
**Storage**: SQL Review; Product rating columns; Redis cache tags `reviews:featured`, `product:{id}`

## Constitution Check
I (moderation rules in Domain) ✓ · IV (generated names localised; Arabic-Indic digits) ✓ · VIII (rate limits, sanitise, block check) ✓ · IX (invalidate `reviews:featured`, `product:{id}`) ✓

## Project Structure
```text
backend/src/
├── Domain/Reviews/ Review.cs (Submit, Update, Approve, Decline, SetPending, Feature), ReviewStatus.cs, DisplayNamePolicy.cs, ReviewErrors.cs
├── Application/Reviews/
│   ├── Storefront/ SubmitReview, ListApprovedReviews, ListFeaturedReviews, GetMyReviews, GetMyReviewForProduct
│   ├── Admin/ ListReviews, ModerateReview, BulkModerate, FeatureReview, UpdateInternalNote
│   └── ProductRatingUpdater.cs
└── Api/Endpoints/ Storefront/ReviewsEndpoints, Admin/ReviewsEndpoints
frontend/apps/storefront/ app/[locale]/(shop)/reviews/page.tsx · components/reviews/ ReviewCard, ReviewsCarousel (home), RatingSummary, RateProduct.client (007)
frontend/apps/dashboard/app/[locale]/(admin)/reviews/page.tsx (inbox + bulk bar + detail drawer)
```

## Data model
| Table | Columns |
|---|---|
| Review | Id, ProductId, CustomerId?, GuestId? (Guid), DisplayNameAr, DisplayNameEn, GuestSequence?, Rating tinyint (CHECK 1–5), Comment nvarchar(1000)?, Status (Pending/Approved/Declined), IsVerifiedPurchase, IsFeatured, InternalNote?, ModeratedByAdminId?, ModeratedAt?, Locale, Ip, CreatedAt, UpdatedAt · unique filtered (ProductId, CustomerId) where CustomerId not null; unique filtered (ProductId, GuestId) where GuestId not null · index (Status, CreatedAt desc), (IsFeatured, Status) |
| Product + | Rating1..Rating5Count int (distribution) alongside RatingAverage, RatingCount |
| Sequence | `ReviewGuestSeq` start 1 |

## Contracts
Storefront:
- `POST /products/{id}/reviews` `{ rating, comment? }` → `{ status, displayName, rating: { average, count } }` (guest or customer; rate-limited `review-submit`)
- `GET /products/{id}/reviews/mine` → own review or 404
- `GET /reviews?stars&page` → approved, paged, with `{ product: { slug, name, imageUrl } }` + `summary { average, count }`
- `GET /reviews/featured?take=12` (used by `/home`)
- `GET /me/reviews`

Admin (`Reviews.Moderate`: Owner, Manager):
- `GET /admin/reviews?status&stars&productId&hasComment&verified&q&page`
- `PATCH /admin/reviews/{id}` `{ status?, isFeatured?, internalNote? }`
- `POST /admin/reviews/bulk` `{ ids[], status }`
- counts by status in list response (for the sidebar badge)

Errors: `REVIEW_RATE_LIMITED`, `REVIEW_COMMENT_INVALID` (links/length), `CUSTOMER_BLOCKED`, `PRODUCT_NOT_FOUND`, `REVIEW_FEATURE_REQUIRES_APPROVED`.

## Design details
- **DisplayNamePolicy**: customer → "{FirstName} {LastInitial}." (Arabic: "سارة م."); guest → ar `عميلة {seq:Arabic-Indic, 4 digits}`, en `Customer {seq:0000}`; both stored so the site shows the right one per locale.
- **ProductRatingUpdater** (same transaction): `UPDATE Product SET RatingCount = x.c, RatingAverage = x.a, Rating1Count = ... FROM (SELECT COUNT(*), AVG(CAST(Rating AS decimal(3,2))), SUM(CASE...) FROM Review WHERE ProductId=@id AND Status <> Declined) x`.
- Status changes affecting averages (→ Declined or from Declined) trigger recalculation.
- Comment-less ratings auto-Approved for counting purposes but never shown (no comment) — status `Approved`, excluded from `/reviews` via `Comment IS NOT NULL`.
- Verified purchase: `EXISTS` OrderItem in Delivered order for (CustomerId, ProductId).
- After moderation: invalidate `reviews:featured`, `product:{id}`, revalidate storefront tags `reviews`, `home`.

## Frontend design
- RateProduct: interactive Rating (star fill start never mirrors, per design system §7; keyboard arrows change value), textarea with counter, submit secondary button; success state animates check.
- ReviewCard: quote mark in `accent-text`, stars `warning`, comment `body`, name + verified badge (`success` with check icon), date relative ("منذ ٣ أيام").
- Dashboard inbox: tabs Pending (badge count) / Approved / Declined / All; row checkbox, bulk bar (Approve, Decline, Pending); keyboard shortcuts A/D/P on focused row; drawer with full comment, customer link, order link if verified.

## Testing
- Unit: DisplayNamePolicy; status transitions; comment validation (links regex, length).
- Integration: average recalculation correctness with declines; uniqueness per customer/guest; rate limit; bulk moderation audit entries.
- E2E: guest submits → admin approves → appears on `/ar/reviews`.

## Complexity Tracking
None.
