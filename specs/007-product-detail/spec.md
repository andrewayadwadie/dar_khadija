# Feature Specification: Product page

**Feature Branch**: `007-product-detail`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Product page with name, description, image gallery with thumbnails, tags/hashtags, colours, sizes, price, stock status, a low-stock warning next to the price when fewer than 5 pieces remain, availability per colour and size, star rating summary, rating + comment form, favourite, add to cart, buy now, similar products below, plus the suggested extras (compare-at price, size guide, material/care, model info, delivery estimate and return policy, share, video, recently viewed, sticky mobile bar, SEO). See docs/02-product-spec.md §2.4."

## Clarifications

### Session 2026-12-21
- Q: There is no Claude Design image for the product page; build it from design-system parts with screenshot approval, or wait for a design? → A: Build it from design-system parts (constitution V exception). New parts go into docs/03-design-system.md and the storefront gallery first; the Owner approves Arabic, light, mobile and desktop screenshots before 007 is finished.
- Q: Ratings cannot be stored before 013 (which needs 010 login); what does 007 do with the "Rate this product" block? → A: The block (stars + comment form) moves to 013. 007 shows only the rating summary under the title (average + count when count ≥ 3) and `aggregateRating` in structured data, both read from a `rating` field that stays empty until 013 fills it.
- Q: Checkout (011), login (010) and the cart page (009) do not exist yet; what does "Buy now" do in 007? → A: "Buy now" moves to 011 (added there as FR-012). In 007 "أضيفي إلى الحقيبة / Add to bag" is the only buy button.
- Q: How far may the quantity stepper go without revealing exact stock? → A: The stepper stops at the disclosed low-stock count, or at 10 for a variant with normal stock. Before every add in 007, the server checks the resulting line quantity against current stock and the applicable line limit. The browser saves the add only after approval. The validation response carries a status and, on failure, an error code. The cart (009) and checkout (011) recheck stock when they run.
- Q: Where does the short return-policy text in "Delivery & returns" come from? → A: The Owner edits `ReturnSummaryAr` and `ReturnSummaryEn` in the dashboard shipping settings. Each summary is optional plain text up to 300 characters. Saving or clearing a summary invalidates the settings cache, and reopening the tab loads the saved values in both languages. The storefront shows the summary in the page language and links to the full policy when it is published.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Shopper chooses a variant and adds it to the bag (Priority: P1)
She sees the gallery and the info column: name, rating, price, colours, sizes, quantity and "أضيفي إلى الحقيبة" (primary; "اشتري الآن / Buy now" arrives with checkout in 011). Picking a colour switches the gallery to that colour's images. Sizes not available in the chosen colour are disabled. She adds the item.

**Why this priority**: The product page converts browsing into orders.

**Independent Test**: For a dress in Black (S, M sold out) and Rose (all sizes), choosing Black disables M; adding Rose L puts the right variant in the bag.

**Acceptance Scenarios**:
1. **Given** a colour is selected, **When** the size picker renders, **Then** sizes without stock in that colour are dashed and struck through but still visible, and announced as unavailable.
2. **Given** no size chosen for a sized product, **When** she taps Add, **Then** the size picker is highlighted with "اختاري المقاس / Choose a size".
3. **Given** a low variant with 3 pieces (threshold 5), **When** she increases the quantity, **Then** the stepper stops at 3; **Given** a variant that is not low, **Then** it stops at 10 whatever the real stock.
4. **Given** a bag line contains 4 pieces and current stock is 6, **When** she tries to add 3 more, **Then** the server refuses the resulting quantity of 7, the bag stays at 4, and the page explains the refusal without displaying the exact stock.

---

### User Story 2 - Shopper sees stock status and low-stock warning (Priority: P1)
Next to the price she sees "متوفر / In stock", "نفدت الكمية / Sold out", or, when the chosen variant has fewer than the threshold (default 5), a warning badge "بقي ٣ قطع فقط / Only 3 left".

**Acceptance Scenarios**:
1. **Given** the chosen variant has 3 pieces and threshold 5, **When** the price renders, **Then** the warning badge shows "Only 3 left".
2. **Given** no variant is chosen yet, **When** the product has stock, **Then** "In stock" shows; if every variant is ≤ threshold the lowest count is not shown until a variant is chosen.
3. **Given** the whole product is sold out, **When** the page renders, **Then** the Add button is replaced by a disabled "نفدت الكمية / Sold out" button ("Notify me when available" replaces it in 016).

---

### User Story 3 - Shopper explores the gallery (Priority: P1)
Large 3:4 image with thumbnails (vertical on desktop at the inline start, horizontal under the image on mobile), swipe on mobile, click to open full-screen zoom with pinch/zoom, optional product video as the last item.

**Acceptance Scenarios**:
1. **Given** desktop, **When** she clicks a thumbnail, **Then** the main image changes with a cross-fade; **When** she hovers the main image, **Then** it zooms toward the pointer.
2. **Given** mobile, **When** she swipes, **Then** images change with dots and a counter.

---

### User Story 4 - Shopper reads details and decides (Priority: P2)
Tabs (or accordions on mobile): Details (description, material, care, model info), Size & fit (size guide table), and Delivery & returns (delivery estimate, the Owner's return summary and a link to the published returns policy). Tags appear as read-only chips (#فساتين_سهرة) in 007. Feature 008 turns each chip into a link to `/{locale}/search?tag={slug}` and applies an exact tag filter. Share via WhatsApp or copy link.

**Acceptance Scenarios**:
1. **Given** a size guide exists for the category, **When** she taps "دليل المقاسات / Size guide", **Then** a drawer shows the table.
2. **Given** the product has tags in 007, **When** the page renders, **Then** the tag chips show the localized names as text. Opening a chip and seeing products with that tag is a feature 008 acceptance scenario.
3. **Given** the Owner saves both return summaries and later clears one language, **When** she reopens Shipping, **Then** it shows the saved summary and an empty field for the cleared language. The next storefront read reflects both values. The link to the published policy remains available in either language.

---

### User Story 5 - Shopper sees the rating (Priority: P2)
Under the title she sees average stars and count (when ≥ 3). The "قيّمي المنتج / Rate this product" block (stars + optional comment, comment moderated) is built in feature 013 together with rating storage; 007 only reads the summary.

**Acceptance Scenarios**:
1. **Given** a product with fewer than 3 ratings (every product until 013), **When** the page renders, **Then** no stars, count or `aggregateRating` appear and no space is reserved for them.

---

### User Story 6 - Shopper continues shopping (Priority: P2)
Below: "منتجات مشابهة / You may also like" (products in the same category or with a shared tag) and "شاهدتِ مؤخراً / Recently viewed" (from this device).

**Acceptance Scenarios**:
1. **Given** a dress with tags evening and satin, **When** similar products render, **Then** the current product is excluded and in-stock products come first. Within each stock group, rank by shared tag count, same-category membership, best-seller status, newest publication date, and finally ascending product ID.

---

### User Story 7 - Mobile shopper always has the add button (Priority: P2)
On mobile, once the main Add button scrolls out of view, a sticky bar shows price and "أضيفي إلى الحقيبة".

### Edge Cases
- Price changes while the page is open → server price wins in cart; cart shows the change (009).
- Product archived while viewing → Add returns "no longer available".
- An existing product slug or redirect uses `best-sellers` or `cards` → the storefront address still opens the same visible product or permanently redirects to its current slug. The literal collection API routes retain their own responses.
- Product with only one colour and "one size" → pickers hidden.
- Colour with no linked images → shows all images.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: The page MUST show name, rating summary, price (with compare-at price and discount), stock status, colours, sizes, quantity, Add to bag and favourite. (Buy now is delivered by 011.)
- **FR-002**: The page MUST compute availability per colour × size and disable unavailable combinations without hiding them.
- **FR-002a**: A public stock response may disclose a quantity only for a low variant below the threshold. The stepper MUST stop at that count for a low variant and at 10 otherwise. Before every add, the server MUST check that the variant is sellable and that the resulting line total fits current stock and the applicable line limit. A refusal MUST leave the bag unchanged and return an error code without a stock count. The cart and checkout recheck stock in 009 and 011.
- **FR-003**: The page MUST show a low-stock warning next to the price when the chosen variant's stock is between 1 and threshold − 1.
- **FR-004**: The gallery MUST support thumbnails, swipe, zoom, full-screen view, colour-linked images and optional video.
- **FR-005**: The page MUST show description, material, care, model info, size guide, delivery estimate, return summary and localized read-only tag chips. Search links and filtering by tag are delivered by 008.
- **FR-005a**: Site settings MUST gain optional return summaries in Arabic and English (`ReturnSummaryAr`/`ReturnSummaryEn`, plain text, at most 300 characters each). The Owner MUST be able to save, reopen and clear either language independently in Shipping. Saves use the shipping version, are audited and publish through `IPublicSettingsChange` to invalidate settings and revalidate the storefront.
- **FR-006**: The page MUST show the rating summary (average + count) only when the count is ≥ 3. The rating input (stars + optional comment) is out of scope for 007 and is delivered by 013.
- **FR-007**: The page MUST show up to 12 similar products and a recently viewed row.
- **FR-008**: The page MUST be server-rendered with per-language SEO metadata, canonical/hreflang, Open Graph image and Product + BreadcrumbList structured data. Reserve `best-sellers` and `cards` for future product slug assignments and preserve existing storefront URLs and redirects for those words.
- **FR-009**: A sticky add-to-bag bar MUST appear on mobile when the main button is out of view.
- **FR-010**: Share MUST offer WhatsApp and copy link (native share sheet when available).
- **FR-011**: The product page (mobile and desktop) has no Claude Design image and uses the constitution V exception. It MUST be built only from design-system components, tokens and existing screen patterns. The parts it needs that the system lacks (product gallery with thumbnails and lightbox, details tabs / mobile accordion, size guide drawer, sticky add bar) MUST first be added to `docs/03-design-system.md` and the storefront gallery. The Owner MUST approve screenshots (Arabic, light, mobile and desktop) before the feature is finished.

### Key Entities
Reads Product, Variant, Image, Tag, SizeGuide, Governorate (delivery range), Settings (low-stock threshold, return summary). Adds `ReturnSummaryAr`/`ReturnSummaryEn` to SiteSettings.

## Success Criteria *(mandatory)*
- **SC-001**: Product page LCP < 2.0 s on mobile 4G; CLS 0.
- **SC-002**: Variant selection updates price/stock instantly (< 50 ms, no network).
- **SC-003**: Structured data passes Google Rich Results test.

## Assumptions
- Stock levels shown are refreshed at most every 60 s on the page. Each add has a separate server check against current stock.
- Feature 007 continues the browser-backed guest bag and favourites decision from [006](../006-category-listing-product-card/plan.md#complexity-tracking). Feature 009 replaces that adapter with the cart and favourites API.
