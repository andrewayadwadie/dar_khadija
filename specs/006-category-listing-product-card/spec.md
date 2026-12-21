# Feature Specification: Category page and product card

**Feature Branch**: `006-category-listing-product-card`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Category page with breadcrumbs, title and count, sub-category chips, grid, sort, quick filters and load more. The product card lets the shopper open the product page, flip through the product's images via thumbnails/dots (hover on desktop, swipe on mobile), add to favourites, quick add to cart (variant picker sheet when the product has sizes/colours), and see its star rating, badges and colour dots. See docs/02-product-spec.md §2.2, §2.3."

## Clarifications

### Session 2026-12-21

- Q: Favourites and the cart are only built in 009. Until then, what should the heart and quick add on the card do? → A: The card calls a small favourites/cart client interface; in 006 it is backed by the browser (localStorage), and 009 swaps in the real API without changing the card.
- Q: There is no design image for the category page or the quick-add size sheet. How should 006 get its layout? → A: Build from existing design-system parts and the 001 home card; Andrew approves the category page (Arabic, light, mobile and desktop) and the size sheet from screenshots before 006 is finished.
- Q: Where should sold-out products go in a category list? → A: At the end of the list for every sort, keeping their relative order inside that group; they keep the Sold out badge.
- Q: There are no orders until 011. What should the "best selling" sort on a category page do? → A: Products marked Best seller first, in the dashboard best-seller order, then the rest in dashboard order.
- Q: When should a card show the "Only x left" badge? → A: When the product's total stock across all in-stock variants is below the low-stock threshold (default 5); the badge shows that total. Per-size warnings stay on the product page (007) and in the size sheet.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Shopper browses a category (Priority: P1)
She opens a category and sees breadcrumbs, the category title with product count, sub-category chips, a product grid (2 / 3 / 4 columns by screen size) in dashboard order, and a "عرض المزيد / Load more" button.

**Why this priority**: Core browsing path from the home "See all".

**Independent Test**: Open `/ar/c/abayas` with 50 products; first 24 show in dashboard order; Load more appends 24 more without losing scroll position.

**Acceptance Scenarios**:
1. **Given** a category with sub-categories, **When** she opens the parent, **Then** she sees products from the parent and its children and chips to narrow to a child.
2. **Given** 24 products shown of 50, **When** she taps Load more, **Then** the next 24 append and the URL keeps `?page=2` so back/forward restores the list.
3. **Given** an inactive or unknown slug, **When** she opens it, **Then** she sees a friendly 404 with links to categories; an old slug redirects to the new one.

---

### User Story 2 - Shopper flips product images on the card (Priority: P1)
On desktop, hovering the card cross-fades to the second image, and moving across the image (or hovering the thumbnail dots) shows other images. On mobile she swipes the image area to flip images, with dots showing position.

**Acceptance Scenarios**:
1. **Given** a card with 4 images on desktop, **When** she hovers, **Then** the second image fades in and dots/thumbnails let her pick any image.
2. **Given** mobile, **When** she swipes horizontally on the image, **Then** the next image shows (direction respects RTL) and the page does not scroll sideways.
3. **Given** keyboard focus on the card, **When** she uses the dot buttons, **Then** images change and screen readers announce "Image 2 of 4".

---

### User Story 3 - Shopper favourites and quick-adds from the card (Priority: P1)
She taps the heart to save the product (pop animation, filled); she taps quick add: a product without options goes straight to the bag; a product with sizes/colours opens a small sheet to pick them, with unavailable options disabled.

**Acceptance Scenarios**:
1. **Given** a product with one variant in stock, **When** she taps quick add, **Then** it is added, the thumbnail flies to the bag icon and the bag count bounces.
2. **Given** a product with sizes, **When** she taps quick add, **Then** a sheet opens; sold-out sizes are dashed and struck through; Add is enabled only after a valid choice.
3. **Given** a sold-out product, **When** she sees the card, **Then** a "نفدت الكمية / Sold out" badge shows and quick add is replaced by "Notify me", which opens the product page until back-in-stock alerts arrive in 016.

---

### User Story 4 - Shopper sees rating, price and badges at a glance (Priority: P2)
The card shows name, price (and old price with discount when on sale), star rating with count (only when at least 3 ratings), up to 4 colour dots, and up to two badges (New, Sale −x%, Best seller, Only x left, Sold out).

**Acceptance Scenarios**:
1. **Given** a product with 2 ratings, **When** the card renders, **Then** no stars are shown.
2. **Given** compare-at 1,500 and price 1,200, **When** the card renders, **Then** it shows "−٢٠٪" and the old price struck through.

---

### User Story 5 - Shopper sorts and quick-filters (Priority: P2)
She sorts (recommended, newest, price low→high, price high→low, best selling, top rated) and uses quick chips (in stock, on sale, new). The full filter drawer arrives in 008 and appears on this page.

**Acceptance Scenarios**:
1. **Given** a category with in-stock and sold-out products, **When** she sorts by price low→high, **Then** in-stock products come first by price and sold-out products follow, also by price.
2. **Given** sort "top rated", **When** the list renders, **Then** products with at least 3 ratings come first by average rating, then the rest in recommended order.
3. **Given** the chip "On sale" is on, **When** she taps Load more, **Then** the next page keeps the sort and the chip, and back restores the list from before the chip.

### Edge Cases
- A product sells out → on the next cache refresh it moves to the end of the list (after all in-stock products) with the Sold out badge; paging totals do not change.
- Card image missing → branded placeholder on `surface-brand` with pattern.
- Adding to bag fails (stock changed) → toast explains and the sheet shows updated availability.
- Very fast repeated heart taps → final state wins; one request in flight.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: The category page MUST list active products of the category (and its children) by default in dashboard order: the category's own products first, then each active sub-category's products in sub-category order (the same set as the 005 home row); sold-out products (no variant in stock) come after all in-stock products for every sort, keeping their relative order, paged by 24, with load more and URL-persisted state.
- **FR-002**: The page MUST show breadcrumbs, title, product count, description (optional), sub-category chips and sort control.
- **FR-003**: The product card MUST link to the product page, flip images via hover/thumbnails/dots (desktop) and swipe (mobile), support favourites and quick add with variant picker. Favourites and quick add MUST go through a favourites/cart client interface, so the card does not know where they are stored.
- **FR-004**: The card MUST show price, old price and discount, rating (≥ 3 ratings), up to 4 colour dots and at most two badges by priority: Sold out > Sale > Low stock > New > Best seller. Low stock ("Only x left") applies when the product's total stock across in-stock variants is above 0 and below the low-stock threshold setting (default 5), and shows that total. This count is the only stock number in a public answer, and only below the threshold.
- **FR-005**: Quick add MUST only allow in-stock variants and MUST confirm with an animation and updated bag count.
- **FR-006**: Cards MUST be accessible (keyboard, labels, image position announcements) and mirror in RTL.
- **FR-007**: Category pages MUST be server-rendered with SEO metadata and refreshed when the catalogue changes.
- **FR-008**: The `/best-sellers` and `/new` listing pages MUST reuse the same page layout. `/new` lists every visible published product, newest first (`PublishedAt` desc), like the home new-arrivals row. The "New" badge and the "new" chip mean something else: `NewUntil` is today or later (Cairo).
- **FR-009**: The category page and the quick-add size sheet MUST be built from existing design-system components and the 001 home card style (no dedicated design image exists; allowed by constitution principle V). Parts the design system lacks (the bottom sheet, the popover, the multi-image card media) MUST be added to `docs/03-design-system.md` and the storefront gallery before the screens use them. Both screens MUST be approved by Andrew from screenshots (Arabic, light; mobile and desktop) before the feature is finished.
- **FR-010**: Sort `best_selling` MUST put products marked Best seller first, in the dashboard best-seller order (004), then the remaining products in dashboard order; it does not use sales data.

### Key Entities
Reads Category, Product, ProductVariant, ProductImage (004). No new entities.

## Success Criteria *(mandatory)*
- **SC-001**: Category page LCP < 2.0 s on mobile 4G; CLS 0 including load more.
- **SC-002**: Quick add completes (visual confirmation) in under 400 ms p95.
- **SC-003**: Image flip responds within one frame on hover (images preloaded on first hover).

## Assumptions
- Favourites and cart storage are delivered in 009. In 006 the favourites/cart client interface is backed by the browser (localStorage): the heart state, the bag count and fly-to-bag work and are tested end to end, and 009 replaces only that adapter with the real API. Quick-add availability still comes from the server (`GET /products/{id}/variants/availability`).
