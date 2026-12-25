# Implementation Plan: Ratings, reviews moderation and "آراء عملائنا"

**Branch**: `013-reviews-moderation` | **Date**: 2026-12-15, revised 2026-12-25 | **Spec**: [spec.md](./spec.md)

## Summary
A `Review` is a Domain aggregate: one shopper, one product, 1 to 5 stars, perhaps a comment. Its stars count at once; its comment waits for an admin. Each product has one `ProductRating` row with the number of 5, 4, 3, 2 and 1 star ratings, their count and average. Every change to a review first locks that row, saves the review and counts the stars again, all in one transaction. The product page gets a rating block whose form loads on demand. Approved comments fill the home section (005) and the new `/reviews` page. The dashboard gets an inbox with bulk decisions. Guests' reviews move into the account at sign-in, and a deleted account leaves only stars behind.

Revised after clarify and against the code of 004 to 012. What changed from the first version:

| Before | Now | Why |
|---|---|---|
| `RatingAverage`, `RatingCount` and `Rating1..5Count` on `Products` | a table of their own, `ProductRatings`, one row per product; the two unused columns of `Products` go | any write to a product's row changes its `RowVersion`, so a shopper's rating would make an admin's open product editor fail with `CONCURRENCY_CONFLICT`. The row is also what submissions of one product take turns on |
| `IsVerifiedPurchase` stored | worked out from the orders on every read | it follows a later delivery or return by itself (FR-010) |
| `GuestId`, `Ip`, `Locale` on the review | `GuestKey`, a SHA-256 of the guest id; no address, no language | the guest id opens her bag, so it stays out of the database. The address is only needed for the limit (Redis), and nothing uses the language |
| `DisplayNameAr` and `DisplayNameEn` | `DisplayName` (customers) or `GuestNumber` (guests); the words are made per language when read | a customer's name is the same in both languages, and a number needs no text |
| `POST /products/{id}/reviews`, `GET .../reviews/mine` | `GET`, `PUT` and `DELETE /products/{id}/my-review` | one review per shopper and product: sending again replaces it |
| `GET /reviews/featured` | `GET /home` carries the reviews | as the other home sections |
| `PATCH /admin/reviews/{id}`, `POST .../bulk`, permission `Reviews.Moderate`, filters `q` and `verified` | `POST /admin/reviews/status` for one or many, `PUT .../featured`, `PUT .../note`; `reviews.read` / `reviews.write`; the spec's filters only | one way to decide. Without a search by name, no personal data goes into an address |
| tags `reviews:featured` and `product:{id}` | a new tag `reviews`, next to `home` and `ProductTags.Of(id)` | the storefront refuses a whole webhook call for one unknown tag, and `product:{id}` alone refreshes neither cards nor the product page |
| `REVIEW_RATE_LIMITED`, `HtmlSanitizer` for comments | `RATE_LIMITED` with `Retry-After`; plain text, checked and shown as text | the first exists; the sanitiser is for rich HTML |
| Embla, relative dates, A/D/P keys | native scroll snap (005), a full date, bulk decisions | the carousel exists; relative dates go stale on a cached page; keys are not in the spec |

## Technical Context
**Language/Version**: C# 15 / .NET 11; TypeScript / Next.js 16.5
**Dependencies**: no new ones
**Storage**: SQL Server (below). Redis: only the counters of sent reviews
**Performance Goals**: sending a rating p95 < 300 ms with 500 reviews of the product; `/reviews` data < 200 ms with 10,000 reviews (SC-004); the search and filter times of 008 stay as they are
**Constraints**: the average is exact under concurrency (SC-003); the product page has 1.1 KB of its 265 KB script budget left; approve to visible < 60 s (SC-001)

## Constitution Check
| Gate | Status |
|---|---|
| I Rules in Domain (`Review`, `ReviewComment`, `ReviewName`, `ProductRating`); use cases only lock, load and save | Pass |
| II Contracts in OpenAPI, stable error codes, generated client | Pass |
| IV Generated names per language with Arabic-Indic digits; comments shown as written with `dir="auto"`; feminine Arabic, no exclamation marks | Pass |
| V No design image: exception named in the spec; `StarInput` and `RatingBars` go into docs/03 and the gallery first; approval from screenshots | Pass |
| VI The rating block, `/reviews`, My reviews and the rating card animate in like every section (`Reveal`, `SectionTransition`, `Stagger` for cards); Arabic by words; fades only with reduced motion; the form opens into reserved space, so CLS stays 0 | Pass |
| VII Average counted on the server, in the transaction of the review, under a row lock | Pass |
| VIII Sending limited per shopper and address; `reviews.write`; comments and names never in logs, keys, addresses or audit values | Pass |
| IX `reviews`, `home` and the product's tags are cleared after the commit | Pass |
| X Unit tests for every rule, integration tests, a race test, Playwright from the form to `/reviews` | Pass |

## Project Structure
```text
backend/src/
├── DarKhadija.Domain/Common/     PlainText (taken out of OrderNote, which then uses it)
├── DarKhadija.Domain/Reviews/    Review, ReviewStatus, ReviewComment, ReviewName, GuestKey, ProductRating, StarCounts, ReviewErrors
├── DarKhadija.Domain/Catalog/    Product (- RatingAverage, - RatingCount, + Rating)
├── DarKhadija.Application/Abstractions/ IRatingLocks, IReviewLimits, IGuestNumbers; IPublicChange.cs (+ CacheTags.Reviews)
├── DarKhadija.Application/Reviews/ ReviewDesk (lock, change, count again, tags), ReviewSelection (public and verified queries), ReviewMerge
│   ├── Storefront/ GetMyReview, SendReview, DeleteMyReview, ListReviews, ListMyReviews
│   └── Admin/      ListReviewsForAdmins, CountReviews, SetReviewStatus, FeatureReview, SaveReviewNote
├── DarKhadija.Application/Storefront/Home/ GetHome, HomeViews (+ Reviews)
├── DarKhadija.Application/{Customers/Auth, Customers/Profile, Orders/Customer}/ VerifyCode, Register, DeleteAccount, GetMyOrder
├── DarKhadija.Infrastructure/Reviews/ RatingLocks, ReviewLimits, ReviewSettings, GuestNumbers; Persistence/Configurations/ReviewConfigurations
└── DarKhadija.Api/Endpoints/ Storefront/ReviewsEndpoints, Admin/ReviewsEndpoints
frontend/packages/ui/src/components/ StarInput, RatingBars (new, both in the gallery and docs/03)
frontend/apps/storefront/
├── app/[locale]/(shop)/p/[slug]/_components/ RateProduct (server), RateLauncher (client, small), RatingForm (loaded on demand)
├── app/[locale]/(shop)/reviews/page.tsx; account/reviews/page.tsx
├── components/reviews/ ReviewCard, ReviewList, StarFilter, MyReviewList, useReviewErrorText
├── components/home/ ReviewsCarousel (uses ReviewCard), HomeSections (+ CustomerReviews)
├── components/account/ AccountFrame (+ My reviews), OrderDetail (+ RateOrderCard)
├── components/listing/ use-load-more.ts (taken out of LoadMore, used by both lists)
└── lib/ api.ts (getReviews, reviews of the home page), tags.ts (+ reviews), shop/ (one queue for calls that may create a guest)
frontend/apps/dashboard/
├── app/[locale]/(admin)/reviews/ page, ReviewList, filters.ts, columns, BulkBar, ReviewDrawer, reviews.ts
├── components/ Sidebar, SidebarLink (+ count)
└── settings/store/home-sections, settings/audit-log: texts
```

## Data

| Table | Columns |
|---|---|
| Reviews | Id, ProductId, CustomerId?, GuestKey binary(32)?, GuestNumber int?, DisplayName nvarchar(60)?, Rating tinyint, Comment nvarchar(1000)?, Status (Pending, Approved, Declined), SentAt, FeaturedAt?, InternalNote nvarchar(500)?, ModeratedByAdminId?, ModeratedAt?, CreatedAt, UpdatedAt, RowVersion |
| ProductRatings | ProductId (key), Star1, Star2, Star3, Star4, Star5, Count, Average decimal(3,2) |
| Products − | RatingAverage, RatingCount and the index on RatingAverage |
| Sequence | `ReviewGuestNumbers`, int, from 1, the first sequence of the database |

Unique, both filtered on not null: Reviews (ProductId, CustomerId), (ProductId, GuestKey). Indexes: Reviews (Status, SentAt desc, Id desc) including ProductId, Rating, FeaturedAt · (CustomerId, SentAt desc) where not null · (GuestKey) where not null. · (ProductId) including Rating, Status: the stars of one product are counted from it alone, because without it the count would read the reviews of other products too, and wait for those that others are rating at that moment in a database without snapshot reads (EF Core turns them on in those it creates). Foreign keys are `Restrict`; products and customers are never removed from the database.

Check constraints: `CK_Reviews_Rating` (1 to 5) · `CK_Reviews_Pending` (Pending needs a comment) · `CK_Reviews_Featured` (FeaturedAt needs Approved and a comment) · `CK_Reviews_Owner` (never both CustomerId and GuestKey; with neither, also no DisplayName, GuestNumber, Comment, InternalNote: that is what a deleted account leaves) · `CK_Reviews_Name` (never both DisplayName and GuestNumber) · `CK_ProductRatings_Count` (Count is the sum of the five; Average is 0 exactly when Count is 0).

- `ProductRating` is a one-to-one part of `Product`: `Product.Create` makes it, the migration adds one row for each existing product. So `product.Rating.Count` never meets a missing row. It is not audited and has no row version.
- One migration, `Reviews`, holds all of it.
- `Review` is `IAuditedForAdmins`: what a shopper does leaves no audit entry. `Comment`, `DisplayName` and `InternalNote` carry `[AuditedWithoutValue]`; `GuestKey`, `SentAt` and the moderation columns are `[NotAudited]`.
- `GuestKey` is SHA-256 of the 128 random bits of the guest id. Nobody can find the id from it, and it needs no secret that could change.

## Rules (Domain)

**Review**
| Event | Effect |
|---|---|
| Sent the first time | `SentAt` = now. With a comment Pending, without one Approved |
| Sent again | the stars change at once, `SentAt` = now. The same comment: the status and featuring stay. Another comment: Pending, not featured, moderation cleared. The comment taken out: Approved (counted, listed nowhere), not featured. A customer's review takes her present name and loses its guest number |
| Decided (Approved, Declined, Pending) | sets who and when; leaving Approved ends featuring. Pending is refused for a review without a comment (`REVIEW_HAS_NO_COMMENT`) |
| Featured | only Approved with a comment, else `REVIEW_NOT_APPROVED` |
| Joined to an account | `CustomerId` instead of `GuestKey`; number, status and dates stay |
| Erased | customer, name, number, comment and note become empty, not featured. Pending becomes Approved, Declined stays Declined |

A review counts when it is not Declined. `Review` answers this itself (`Counts`), and `ReviewSelection` has the same rule for queries; a test compares them.

**ReviewComment**: `PlainText` as the order note (line ends, trimmed, empty is none, no control characters), at most 1,000 characters. More than two empty lines become one. Refused with `REVIEW_COMMENT_HAS_LINK`: `http://`, `https://`, `www.`, an email address, or a Latin word followed by a dot and a known ending (`com`, `net`, `org`, `info`, `shop`, `store`, `online`, `site`, `link`, `app`, `me`, `ly`, `io`, `co`, `eg` …). A missing space after a full stop ("nice.Thanks") is no link.

**ReviewName**
- Customer: the first name and the initial of the last one, "سارة م." and "Sara M.". The article "ال" is skipped for the initial (المصري → م). "عبد", "أبو", "أم" and their like keep the word that follows (عبد الرحمن م.). One word stays alone.
- Guest: "عميلة ٠٠٤٢" and "Customer 0042", at least four digits.
- Neither (a deleted account): no name. Such a review has no comment, so shoppers never see it; the dashboard says "حساب محذوف".

**ProductRating**: `Replace(StarCounts)` sets the five numbers, the count and the average, rounded to two places away from zero. The site shows it from 3 ratings on (`ProductFilter.MinRatings`, as since 006).

## Sending and counting
`ReviewDesk` is the only place that writes reviews. Each command and paged query has its FluentValidation validator (stars 1 to 5, ids, status, 1 to 100 reviews, `RowVersion()`, `ValidPage()`); the text rules stay in `ReviewComment`.

1. `ReviewComment.Create`; a refused text costs no try.
2. `IReviewLimits.CountAsync(shopper, address)` in Redis, one script over two counters: guest 5 an hour, customer 20 a day, address 30 an hour (`Reviews:SendsPerGuestPerHour`, `SendsPerCustomerPerDay`, `SendsPerAddressPerHour`). Over it: 429 `RATE_LIMITED` with `Retry-After`. It stands before the transaction, or a retried one would count twice; so the command is `IWithoutTransaction`.
3. In one transaction: lock the customer if there is one (`ICustomerLocks`; without `MaySignIn` the answer is `SESSION_ENDED`), lock the product's rating row, check that shoppers see the product, read her review, change or add it, save, count the stars of the product again, save.
4. After the commit the tags; a new guest gets her cookie (`IShopper.Keep`), as with a first favourite.

- **Lock order**: customer, order, variants, coupon, **product rating**, several of them by product id. No other lock is taken after it. Every write to a review takes it, also a note or featuring, so a review never changes between reading and saving, and two sends of one shopper become one review. The unique indexes are the safety net.
- **Guest number**: the number of any other review with her `GuestKey`, else the next of the sequence. A rolled-back transaction leaves a gap, which is fine.
- **Deleting her own review** needs no visible product and no limit; without a review it is fine too (204).

**Tags after a commit**
| What changed | Tags |
|---|---|
| any number of the stars of a product that has, or had, 3 ratings (its bars can change while the rounded average stays) | `ProductTags.Of(id)`: catalog, product, best-sellers |
| any number of a product's stars | `reviews` (the overall average) |
| an approved comment appeared, changed or left, or featuring changed | `reviews`, `home` |

Below 3 ratings nobody sees a difference, so the catalogue's cache stays.

**Verified** (`ReviewSelection.WithVerified`): an order of the same customer with status Delivered and a line of this product with no `ReturnedAt`. `DeliveredAt` is not used: a fully returned order keeps it.

**Sign-in and registration** (010): inside their transaction `GuestMerge.ApplyAsync` calls `ReviewMerge` as its last step, after the bag and the favourites, because the rating rows are locked last; also when both lists are empty. Its answer carries the tags next to `isFull`, and the handlers pass them on. It locks the rating rows of the guest's products by id, then reads her reviews. Where the account has rated the product too, the one with the later `SentAt` stays and the other row is removed before the kept one moves; stars are counted again. `VerifyCode` and `Register` become `IPublicChange` with the tags the handler sets.

**DeleteAccount** (010): after the orders, lock the rating rows of her products, `Erase` each review, set the tags. The numbers of the products do not change. `DeleteAccount` becomes `IPublicChange`.

## Contracts
Paths are under `/api/v1`. "Shopper" routes serve guests and customers like `/cart`, are `no-store`, and take `lang`.

| Method | Path | Body → answer |
|---|---|---|
| GET | /products/{id}/my-review | shopper → `{ review?, name? }`. `name` is how a customer's comment would be signed; null for a guest without a number |
| PUT | /products/{id}/my-review | shopper, starts guests. `{ rating, comment? }` → `{ review, rating: { average, count } }`. 404 `PRODUCT_NOT_FOUND` when shoppers do not see the product |
| DELETE | /products/{id}/my-review | shopper → 204 |
| GET | /me/reviews?page | customer → a page of 10 `{ product: { id, name, imageUrl?, slug? }, review }`, newest first. `slug` only while shoppers see the product |
| GET | /me/orders/{number} | + `toRate: [{ productId, slug, name, imageUrl?, rating? }]`: empty unless Delivered; each product with a line she kept that shoppers see, once |
| GET | /reviews?stars&page&lang | public, cached → `{ items, page, pageSize: 12, total, rating: { average, count } }` |
| GET | /products/by-slug/{slug} | `rating` + `stars: [n1, n2, n3, n4, n5]` |
| GET | /home | the section `CustomerReviews` + `reviews` |

`review` of her own = `{ rating, comment?, status: "PENDING" | "PUBLISHED" | "NOT_PUBLISHED" | "COUNTED", name, sentAt, isVerified }`; COUNTED is one without a comment that counts. A public review = `{ id, rating, comment, name, isVerified, sentAt, product: { slug, name } }`.

Admin, reads need `reviews.read` and writes `reviews.write` (Owner and Manager).

| Method | Path | Body → answer |
|---|---|---|
| GET | /admin/reviews?status&stars&productId&withComment&page&pageSize | a page of `{ id, version, product: { id, nameAr?, nameEn?, cover?, isVisible, isDeleted }, rating, comment?, nameAr?, nameEn?, isGuest, isVerified, status, isFeatured, internalNote?, sentAt, moderatedBy?, moderatedAt? }`. `withComment` is true unless told otherwise; newest first. Names come in both languages and the product with its `cover`, like every other answer of the dashboard |
| GET | /admin/reviews/{id} | the same for one review: the drawer reads it again after a decision, when it has left the filtered list, and for "Reload review" |
| GET | /admin/reviews/counts?withComment | `{ pending, approved, declined }`, with the same `withComment` as the list, so the chips fit what it shows. Pending is the same either way |
| POST | /admin/reviews/status | `{ reviews: [{ id, version }], status }`, 1 to 100 → `{ updated, skipped: [{ id, code }] }` with `REVIEW_CHANGED`, `REVIEW_NOT_FOUND` or `REVIEW_HAS_NO_COMMENT` |
| PUT | /admin/reviews/{id}/featured | `{ isFeatured, version }` → the review |
| PUT | /admin/reviews/{id}/note | `{ note?, version }` → the review |

- Deciding is one route for one and for many. A version that no longer fits is skipped, never applied (FR-005), and the others go on. The two `PUT` routes answer 409 `CONCURRENCY_CONFLICT` as everywhere.
- The list reads products without their soft-delete filter, so reviews of a deleted product stay.
- Error codes: `REVIEW_COMMENT_HAS_LINK` (400), `REVIEW_NOT_APPROVED` (409), `REVIEW_HAS_NO_COMMENT`, `REVIEW_CHANGED`, `REVIEW_NOT_FOUND` (404), and the existing `PRODUCT_NOT_FOUND`, `RATE_LIMITED`, `SESSION_ENDED`, `VALIDATION_FAILED`.

## Reading in public
- `/reviews`: Approved with a comment, product visible (`VisibleToShoppers`), newest `SentAt` first. Cached 10 minutes under `reviews`, `catalog`; the key has language, stars and page. The overall figure is summed from `ProductRatings` of the visible products, so it does not depend on the filter.
- Home: Approved with a comment, product visible, featured or 4 and 5 stars; the featured first by `FeaturedAt`, then by `SentAt`, up to the item count. One query, inside the cached `home:{lang}`. Empty means the section is left out.
- The card, listing, facet and product queries read `product.Rating` instead of the old columns. The meaning of `minRating`, `top_rated` and `rating4plus` does not change.

## Frontend design
**Motion**: the cards of `/reviews` and My reviews appear with `SectionTransition` and `Stagger`, titles with `RevealWords`, as on the pages of 005 and 006. The rating block appears with `Reveal` and `RevealWords` like the other parts of the product page, which does not load `SectionTransition` and has no room in its script budget for it. Cards that Load more adds and the thank-you message fade in. Stars and figures never animate, except the fill of `StarInput` under the pointer.

**Product page**: `RateProduct` is drawn on the server between the two columns and `SimilarProducts`, with `id="rate"` and a scroll margin for the sticky header: title, from 3 ratings on the average and `RatingBars`, and the secondary button "قيّمي المنتج". `RateLauncher` holds only the button: on a press, or when the address ends in `#rate`, it reserves the form's height with a skeleton, imports `RatingForm` and reads `my-review` at the same time, so nothing about her is asked on a normal visit and she waits once. For `#rate` the height is kept from the first paint (`:target`), before the script runs. A failed import or read shows a retry. If the page passes 265 KB with the launcher, shared script is cut first, as in 007; only Andrew can raise the limit.
- The form: `StarInput`, `TextArea` with the counter (announced from 900 on), "سيظهر تعليقكِ باسم سارة م. بعد مراجعته", and "إرسال التقييم" (secondary, because Add to bag is the primary button). Errors stand under their field, and what she typed stays.
- After sending: "شكراً لتقييمكِ" takes the focus, with her stars, the state of her comment, "تعديل" and "حذف" (a `Modal` asks first). The figures above are the page's own and follow within a minute.
- Calls go through the same queue as the bag (`inTurn`), so a new visitor's first two writes cannot make two guests.

**StarInput**: a radio group of five, each named "٣ نجوم من ٥". Arrow keys follow the eye, as `SegmentedControl`. The first star stands at the reading start, as in `Rating`. Hover fills up to the pointer. 44 px targets. **RatingBars**: five rows, stars, bar, number; the bar grows from the start edge and the row's name says it in words.

**ReviewCard**: stars, comment (`dir="auto"`, line breaks kept), name in `<bdi>`, "شراء موثّق" as a success badge with its icon, the full date, and the product's name as a link. The carousel shows a long comment up to 6 lines; `/reviews` shows it whole. The title of the home section links to `/reviews`.

**/reviews**: h1, overall average and count, the star filter as links (`?stars=5`; a filtered page is `noindex`), 12 cards; for `?page=n` the server draws pages 1 to n, at most 5 (`SERVER_PAGES`, as the product lists), and beyond that only page n, Load more that works without JavaScript, an empty state that leads to the shop. `createListingMetadata` gives the metadata. The footer gets a link.

**Account**: a tab "تقييماتي" (`/account/reviews`) after the pattern of the orders list. Changing goes to the product page's form; deleting is here, with the focus moving to the neighbour. A delivered order gets a card "قيّمي مشترياتكِ" under its lines, one row per product: the link, or her stars with "تعديل". The warning before deleting an account also names reviews.

**Dashboard**: `/reviews` after the pattern of coupons and products. 50 reviews a page, so a full page is one selection (SC-002). Chips Pending (default) / Approved / Declined / All with counts, stars, product (`SearchPicker`), "with comment"; state in the address. A row: picture and product, stars, comment (3 lines), name, badge, date, status. Selection with a bulk bar (Approve, Decline, Pending) and the result: how many changed, and which did not and why. A row opens `ReviewDrawer` with the whole comment, the three decisions, featuring and the note. After a decision the row leaves the filtered list, the focus goes to the next one. The menu entry shows the number of Pending reviews, asked every 60 seconds and after each decision, only with `reviews.read`.

## Testing
- **Unit**: `ReviewTests` (every event of the table), `ReviewCommentTests` (links and what is no link, Arabic, line breaks, length), `ReviewNameTests` (compound names, article, one word, both languages, 5 digits), `ProductRatingTests` (average, rounding, none), `GuestKeyTests`, `PlainTextTests`.
- **Integration**: sending as guest and customer; again; limits; hidden product; blocked customer; merge with and without a double; deleted account (the search over every text column in `DeleteAccountTests`); verified before, after delivery and after a return; decisions with old versions; tags (`StorefrontSpy`); audit entries; policies of every admin route; reconciliation of every product after a random run of all events (SC-003); a race of 20 shoppers on one product and of one shopper with herself.
- **Regression**: a rating does not change a product's `RowVersion` or `UpdatedAt`; the filter, sort and facet tests of 006 and 008 with the new table; `SearchSpeedTests` alone with `SEARCH_SPEED=1`.
- **Speed**: `ReviewSpeedTests`, alone with `REVIEW_SPEED=1` (SC-004).
- **Playwright** (`storefront-reviews`, `dashboard-reviews`, both in `withApi` and a CI part): guest sends → admin approves → `/ar/reviews` and home; a customer from her delivered order; change, delete, guest then sign-in; bulk; axe and keyboard. CI raises the three limits.

## Release notes
- The API goes out first, then the storefront: the new storefront reads `stars`, `/reviews` and the reviews of the home page, which an old API does not have. The old storefront refuses a webhook call with the new tag `reviews`, but nobody can send a review before the new one is out, so no such call is made; and every copy is read again after 25 seconds anyway.
- Do not release before the account phase of tasks.md: until then a deleted account would leave its comments.

## Handed to later features
- **015**: the figure "pending reviews" (`GET /admin/reviews/counts` has it), a customer's reviews on her page.
- **016**: a WhatsApp invitation to rate, `/reviews` in the sitemap.

## Complexity Tracking
None.
