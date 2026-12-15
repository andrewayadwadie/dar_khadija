# Feature Specification: Category page and product card

**Feature Branch**: `006-category-listing-product-card`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Category page with breadcrumbs, title and count, sub-category chips, grid, sort, quick filters and load more. The product card lets the shopper open the product page, flip through the product's images via thumbnails/dots (hover on desktop, swipe on mobile), add to favourites, quick add to cart (variant picker sheet when the product has sizes/colours), and see its star rating, badges and colour dots. See docs/02-product-spec.md §2.2, §2.3."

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
3. **Given** a sold-out product, **When** she sees the card, **Then** a "نفدت الكمية / Sold out" badge shows and quick add is replaced by "Notify me" (016).

---

### User Story 4 - Shopper sees rating, price and badges at a glance (Priority: P2)
The card shows name, price (and old price with discount when on sale), star rating with count (only when at least 3 ratings), up to 4 colour dots, and up to two badges (New, Sale −x%, Best seller, Only x left, Sold out).

**Acceptance Scenarios**:
1. **Given** a product with 2 ratings, **When** the card renders, **Then** no stars are shown.
2. **Given** compare-at 1,500 and price 1,200, **When** the card renders, **Then** it shows "−٢٠٪" and the old price struck through.

---

### User Story 5 - Shopper sorts and quick-filters (Priority: P2)
She sorts (recommended, newest, price low→high, price high→low, best selling, top rated) and uses quick chips (in stock, on sale, new). The full filter drawer arrives in 008 and appears on this page.

### Edge Cases
- Card image missing → branded placeholder on `surface-brand` with pattern.
- Adding to bag fails (stock changed) → toast explains and the sheet shows updated availability.
- Very fast repeated heart taps → final state wins; one request in flight.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: The category page MUST list active products of the category (and its children) in dashboard order by default, paged by 24, with load more and URL-persisted state.
- **FR-002**: The page MUST show breadcrumbs, title, product count, description (optional), sub-category chips and sort control.
- **FR-003**: The product card MUST link to the product page, flip images via hover/thumbnails/dots (desktop) and swipe (mobile), support favourites and quick add with variant picker.
- **FR-004**: The card MUST show price, old price and discount, rating (≥ 3 ratings), up to 4 colour dots and at most two badges by priority: Sold out > Sale > Low stock > New > Best seller.
- **FR-005**: Quick add MUST only allow in-stock variants and MUST confirm with an animation and updated bag count.
- **FR-006**: Cards MUST be accessible (keyboard, labels, image position announcements) and mirror in RTL.
- **FR-007**: Category pages MUST be server-rendered with SEO metadata and refreshed when the catalogue changes.
- **FR-008**: The `/best-sellers` and `/new` listing pages MUST reuse the same page layout.

### Key Entities
Reads Category, Product, ProductVariant, ProductImage (004). No new entities.

## Success Criteria *(mandatory)*
- **SC-001**: Category page LCP < 2.0 s on mobile 4G; CLS 0 including load more.
- **SC-002**: Quick add completes (visual confirmation) in under 400 ms p95.
- **SC-003**: Image flip responds within one frame on hover (images preloaded on first hover).

## Assumptions
- Favourites and cart storage are delivered in 009; this feature calls their endpoints (stubbed until then).
