# Feature Specification: Catalogue management (dashboard)

**Feature Branch**: `004-catalog-management`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Dashboard catalogue: categories (two levels, drag-and-drop order), lookups (product types, age groups, colours, sizes, tags, materials, occasions, seasons, size guides), products with bilingual fields, images per colour, colour × size variant stock matrix with SKU, best-seller checkbox with its own drag-and-drop order (products from different categories can be best sellers), product order inside each category, stock adjustments with history, and the extra product fields suggested in the spec. See docs/02-product-spec.md §3.3, §3.4 and docs/05-data-model.md."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Manager creates categories and orders them (Priority: P1)
She creates categories (name ar/en, slug, image, description, parent optional, active, show on home, number of products on the home row) and drags them into the order they should appear on the site.

**Why this priority**: Products need categories, and category order drives the home page.

**Independent Test**: Create "فساتين" and its child "فساتين سهرة", drag "عبايات" above "فساتين", see the new order via the public categories endpoint.

**Acceptance Scenarios**:
1. **Given** a new category with a name in both languages, **When** she saves, **Then** a unique slug is generated (editable) and it appears in the list.
2. **Given** the category tree, **When** she drags a category to a new position or under another parent (max two levels), **Then** the order is saved and the storefront follows it.
3. **Given** a category has products, **When** she tries to delete it, **Then** she must move the products first or the category is only deactivated.

---

### User Story 2 - Manager adds a product with variants and images (Priority: P1)
She fills the product form: names, descriptions, category, type, age group, price, optional old price, tags/keywords, colours and sizes, then a stock matrix (colour × size → quantity, SKU auto-generated), uploads images (drag to order, link images to a colour), ticks "Best seller" if needed, and publishes or saves as draft.

**Why this priority**: The catalogue is the store.

**Independent Test**: Create a dress in 2 colours × 3 sizes with 6 images, publish, and see it through the public product endpoint with correct availability.

**Acceptance Scenarios**:
1. **Given** a complete form, **When** she publishes, **Then** the product is visible on the storefront at its slug.
2. **Given** she selects colours Black, Rose and sizes S, M, L, **When** the matrix appears, **Then** it shows 6 rows with quantity and SKU inputs; a zero quantity means "out of stock" for that combination.
3. **Given** a product with no colours or sizes (e.g. a bag in one colour), **When** she saves, **Then** one default variant holds the stock.
4. **Given** an old price lower than or equal to the price, **When** she saves, **Then** she gets an error.
5. **Given** a missing English name, **When** she publishes, **Then** publishing is blocked with a clear message; saving a draft is allowed.

---

### User Story 3 - Manager orders products in a category and the best sellers (Priority: P1)
She opens a category's "Arrange products" view and drags products into order. She opens "Best sellers" and drags the flagged products (from any category) into their own order. Ticking or unticking "Best seller" on a product adds or removes it from that list.

**Acceptance Scenarios**:
1. **Given** 20 products in "عبايات", **When** she moves the 15th to the top and saves, **Then** the category page and home row show it first.
2. **Given** a dress and a bag both flagged best seller, **When** she opens the best-sellers list, **Then** both appear and can be ordered together.
3. **Given** a newly flagged product, **When** it joins the list, **Then** it is placed last.

---

### User Story 4 - Manager manages lookups (Priority: P2)
She manages product types, age groups, colours (name ar/en + swatch colour), sizes (code, group: clothing / shoes / bags / one size, order), tags (ar/en), materials, occasions, seasons, fits and size guides (table per category or type).

**Acceptance Scenarios**:
1. **Given** a colour used by products, **When** she tries to delete it, **Then** she is told how many products use it and can only deactivate it.
2. **Given** a size guide attached to "Dresses", **When** a dress page loads, **Then** its size guide link shows that table.

---

### User Story 5 - Manager adjusts stock and sees history (Priority: P2)
From a product or the low-stock list she adds or removes stock with a reason (restock, damage, correction, return) and sees the history of all stock changes including those caused by orders.

**Acceptance Scenarios**:
1. **Given** a variant with 3 pieces, **When** she adds 10 for "restock", **Then** it shows 13 and a history line with her name.
2. **Given** an adjustment would make stock negative, **When** she saves, **Then** it is refused.

---

### User Story 6 - Manager works faster on the product list (Priority: P3)
Search, filter (category, status, best seller, low stock, out of stock), duplicate a product, bulk activate/deactivate, bulk move to category, bulk set best seller.

### Edge Cases
- Two admins edit the same product → the second save warns "This product was changed by someone else" and shows a reload option.
- Changing a product's slug → the old slug redirects permanently to the new one.
- Deleting a product that appears in orders → soft delete only; order history keeps the snapshot.
- Image upload of a huge or non-image file → refused with the allowed formats and max size (10 MB).
- A variant removed from the matrix while it is in carts → cart shows "no longer available" (feature 009).

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: Admins MUST create, edit, deactivate and delete (soft) categories with bilingual fields, slug, image, optional parent (max two levels), show-on-home flag and home-row product count (default 8).
- **FR-002**: Admins MUST reorder categories (including moving between parents) by drag and drop.
- **FR-003**: Admins MUST manage lookups: product types, age groups (with optional min/max age), colours (with swatch), sizes (with group and order), tags, materials, occasions, seasons, fits, size guides.
- **FR-004**: Admins MUST create and edit products with: names, slug, short and full descriptions, category, type, age group, price, compare-at price, cost price (private), visible tags, hidden search keywords, material, care instructions, fit, occasions, season, model info, video URL, "new until" date, weight (grams), SEO title/description per language, status (draft / active / archived), publish date.
- **FR-005**: Admins MUST define the variant matrix (colour × size) with quantity, unique SKU and optional price override per variant; products without options have one default variant.
- **FR-006**: Admins MUST upload multiple images per product (JPEG/PNG/WebP/AVIF, ≤ 10 MB), reorder them, set alt text ar/en, and link images to a colour; the first image is the cover and the second is the hover image on cards.
- **FR-007**: Admins MUST mark a product as best seller with a checkbox; best sellers MUST have their own order independent of category.
- **FR-008**: Admins MUST order products inside each category by drag and drop.
- **FR-009**: Admins MUST adjust stock with a reason and note; every stock change (manual or by orders) MUST be recorded.
- **FR-010**: The system MUST prevent publishing a product without required bilingual fields, at least one image, a price > 0 and at least one active variant.
- **FR-011**: The system MUST keep slugs unique and redirect old slugs.
- **FR-012**: The system MUST detect concurrent edits and refuse silent overwrites.
- **FR-013**: All catalogue changes MUST refresh the storefront caches for affected pages and be audit-logged.
- **FR-014**: The product list MUST support search, filters, sorting, pagination, duplicate and bulk actions.

### Key Entities
- **Category**, **Product**, **ProductVariant**, **ProductImage**, **ProductType**, **AgeGroup**, **Color**, **Size**, **Tag**, **Material**, **Occasion**, **Season**, **Fit**, **SizeGuide**, **StockMovement**, **SlugRedirect**.

## Success Criteria *(mandatory)*
- **SC-001**: A manager creates a full product (2 colours × 4 sizes, 6 images) in under 5 minutes.
- **SC-002**: Reordering 100 products saves in under 1 second.
- **SC-003**: Storefront reflects a catalogue change within 10 seconds.
- **SC-004**: Stock totals always equal the sum of recorded movements (reconciliation test).

## Assumptions
- Prices include VAT; no tax handling.
- One category per product (plus tags for cross-listing); best sellers are the cross-category list.
- Product images are already photographed on a consistent background; no background removal.
