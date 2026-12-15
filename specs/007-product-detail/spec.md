# Feature Specification: Product page

**Feature Branch**: `007-product-detail`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Product page with name, description, image gallery with thumbnails, tags/hashtags, colours, sizes, price, stock status, a low-stock warning next to the price when fewer than 5 pieces remain, availability per colour and size, star rating summary, rating + comment form, favourite, add to cart, buy now, similar products below, plus the suggested extras (compare-at price, size guide, material/care, model info, delivery estimate and return policy, share, video, recently viewed, sticky mobile bar, SEO). See docs/02-product-spec.md §2.4."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Shopper chooses a variant and adds it to the bag (Priority: P1)
She sees the gallery and the info column: name, rating, price, colours, sizes, quantity, "أضيفي إلى الحقيبة" (primary) and "اشتري الآن" (secondary). Picking a colour switches the gallery to that colour's images. Sizes not available in the chosen colour are disabled. She adds the item.

**Why this priority**: The product page converts browsing into orders.

**Independent Test**: For a dress in Black (S, M sold out) and Rose (all sizes), choosing Black disables M; adding Rose L puts the right variant in the bag.

**Acceptance Scenarios**:
1. **Given** a colour is selected, **When** the size picker renders, **Then** sizes without stock in that colour are dashed and struck through but still visible, and announced as unavailable.
2. **Given** no size chosen for a sized product, **When** she taps Add, **Then** the size picker is highlighted with "اختاري المقاس / Choose a size".
3. **Given** a valid variant, **When** she taps Buy now, **Then** it is added and she goes straight to checkout (login first if needed).
4. **Given** the quantity exceeds stock, **When** she increases it, **Then** the stepper stops at the available quantity.

---

### User Story 2 - Shopper sees stock status and low-stock warning (Priority: P1)
Next to the price she sees "متوفر / In stock", "نفدت الكمية / Sold out", or, when the chosen variant has fewer than the threshold (default 5), a warning badge "بقي ٣ قطع فقط / Only 3 left".

**Acceptance Scenarios**:
1. **Given** the chosen variant has 3 pieces and threshold 5, **When** the price renders, **Then** the warning badge shows "Only 3 left".
2. **Given** no variant is chosen yet, **When** the product has stock, **Then** "In stock" shows; if every variant is ≤ threshold the lowest count is not shown until a variant is chosen.
3. **Given** the whole product is sold out, **When** the page renders, **Then** Add/Buy are replaced by "Notify me when available" (016).

---

### User Story 3 - Shopper explores the gallery (Priority: P1)
Large 3:4 image with thumbnails (vertical on desktop at the inline start, horizontal under the image on mobile), swipe on mobile, click to open full-screen zoom with pinch/zoom, optional product video as the last item.

**Acceptance Scenarios**:
1. **Given** desktop, **When** she clicks a thumbnail, **Then** the main image changes with a cross-fade; **When** she hovers the main image, **Then** it zooms toward the pointer.
2. **Given** mobile, **When** she swipes, **Then** images change with dots and a counter.

---

### User Story 4 - Shopper reads details and decides (Priority: P2)
Tabs (or accordions on mobile): Details (description, material, care, model info), Size & fit (size guide table), Delivery & returns (delivery estimate by governorate range and policy summary). Tags appear as chips (#فساتين_سهرة) linking to search results. Share via WhatsApp or copy link.

**Acceptance Scenarios**:
1. **Given** a size guide exists for the category, **When** she taps "دليل المقاسات / Size guide", **Then** a drawer shows the table.
2. **Given** she taps a tag, **When** the search page opens, **Then** it shows products with that tag.

---

### User Story 5 - Shopper rates the product and sees the rating (Priority: P2)
Under the title she sees average stars and count (when ≥ 3). In a "قيّمي المنتج / Rate this product" block she picks stars and may write a comment. The stars count immediately; the comment goes to moderation and is not shown on this page (feature 013 implements storage and moderation).

---

### User Story 6 - Shopper continues shopping (Priority: P2)
Below: "منتجات مشابهة / You may also like" (same category and shared tags) and "شاهدتِ مؤخراً / Recently viewed" (from this device).

**Acceptance Scenarios**:
1. **Given** a dress with tags evening and satin, **When** similar products render, **Then** they are ranked by shared tags, then best seller, then newest, excluding the current product and sold-out items last.

---

### User Story 7 - Mobile shopper always has the add button (Priority: P2)
On mobile, once the main Add button scrolls out of view, a sticky bar shows price and "أضيفي إلى الحقيبة".

### Edge Cases
- Price changes while the page is open → server price wins in cart; cart shows the change (009).
- Product archived while viewing → Add returns "no longer available".
- Product with only one colour and "one size" → pickers hidden.
- Colour with no linked images → shows all images.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: The page MUST show name, rating summary, price (with compare-at price and discount), stock status, colours, sizes, quantity, Add to bag, Buy now and favourite.
- **FR-002**: The page MUST compute availability per colour × size and disable unavailable combinations without hiding them.
- **FR-003**: The page MUST show a low-stock warning next to the price when the chosen variant's stock is between 1 and threshold − 1.
- **FR-004**: The gallery MUST support thumbnails, swipe, zoom, full-screen view, colour-linked images and optional video.
- **FR-005**: The page MUST show description, material, care, model info, size guide, delivery estimate and return summary, and tags linking to search.
- **FR-006**: The page MUST include a rating input (stars + optional comment) that submits to the reviews feature.
- **FR-007**: The page MUST show up to 12 similar products and a recently viewed row.
- **FR-008**: The page MUST be server-rendered with per-language SEO metadata, canonical/hreflang, Open Graph image and Product + BreadcrumbList structured data.
- **FR-009**: A sticky add-to-bag bar MUST appear on mobile when the main button is out of view.
- **FR-010**: Share MUST offer WhatsApp and copy link (native share sheet when available).

### Key Entities
Reads Product, Variant, Image, Tag, SizeGuide, Governorate (delivery range), Settings (threshold, return policy).

## Success Criteria *(mandatory)*
- **SC-001**: Product page LCP < 2.0 s on mobile 4G; CLS 0.
- **SC-002**: Variant selection updates price/stock instantly (< 50 ms, no network).
- **SC-003**: Structured data passes Google Rich Results test.

## Assumptions
- Stock levels shown are refreshed at most every 60 s on the page; the cart and checkout always re-check.
