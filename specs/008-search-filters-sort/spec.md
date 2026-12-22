# Feature Specification: Search, filters and sort

**Feature Branch**: `008-search-filters-sort`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Advanced live search with debounce ('bounce algorithm'): results update while typing after a short pause, Arabic normalisation and typo tolerance, suggestions dropdown and full results page. Sort by price high→low and low→high plus newest, best selling, top rated. Filters for everything about the product: price, category, type, age, newly added, plus size, colour, availability, on sale, rating, material, occasion, season, fit, best sellers. Tags/keywords feed search. Search logs for the dashboard. See docs/02-product-spec.md §2.5."

## Clarifications

### Session 2026-12-22

- Q: What should the "New" filter mean in the drawer, 30 days since publishing or the product's "new until" date used by the 006 chip and badge? → A: The "new until" date. The drawer option and the 006 chip are one filter.
- Q: Where do the popular searches in the dropdown come from? → A: A short bilingual list the admin edits in the dashboard, beside the top-searches report. Logged shopper text is never shown to shoppers. An empty list hides the section.
- Q: Does a colour or size filter include products where that variant is sold out? → A: No. One active variant must match both the chosen colour and size and be in stock. Counts follow the same rule.
- Q: Are admin-managed synonyms part of 008? → A: Yes, as a simple list of word groups on the dashboard search page.
- Q: There is no design image for the 008 screens. How do they get their look? → A: Built from the design system under the constitution V exception: missing parts go into the design system and gallery first, and Andrew approves the screens from screenshots.
- Q: How are products found by word, with full-text search or our own word table? (asked during tasks) → A: Our own word table, which records where each word came from. No full-text search.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Shopper finds products while typing (Priority: P1)
She opens search (header icon or `/` key), types "فستان سهره". After a short pause the dropdown shows up to 6 products (image, name, price), up to 3 matching categories and popular searches. Enter opens the full results page.

**Why this priority**: Search is the fastest path to purchase.

**Independent Test**: Type "فستان سهره" (with ه instead of ة) and see "فستان سهرة" products; type "abaya" in English and see abayas; fast typing sends at most one request per pause.

**Acceptance Scenarios**:
1. **Given** she types 1 character, **When** she pauses, **Then** no search runs; at 2+ characters it runs after ~300 ms of no typing.
2. **Given** she keeps typing, **When** a previous request is still in flight, **Then** it is cancelled and only the latest result shows.
3. **Given** Arabic variants (أ/إ/آ/ا, ة/ه, ى/ي, tashkeel, tatweel), **When** she searches, **Then** they match each other.
4. **Given** a small typo ("فستام"), **When** she searches, **Then** close matches appear under "هل تقصدين / Did you mean".
5. **Given** no results, **When** the dropdown shows, **Then** she sees a friendly empty state with the first 3 main categories in dashboard order.

---

### User Story 2 - Shopper filters and sorts any listing (Priority: P1)
On category, search, best-sellers and new pages she opens the filter drawer: price range slider, category, type, age group, size, colour, availability (in stock only), on sale, rating 4★+, material, occasion, season, fit, new (the product's "new until" date is today or later in Cairo, the same filter as the 006 chip), best sellers. Each option shows its count. Applied filters show as removable chips; "مسح الكل / Clear all" resets. Sort: recommended, newest, price low→high, price high→low, best selling, top rated.

**Acceptance Scenarios**:
1. **Given** she selects colour Black and size M, **When** results update, **Then** only products with an active, in-stock variant that is both Black and M show, and counts in other facets update. A product with Black/M sold out, or with only Black/S and Red/M in stock, does not show.
2. **Given** filters applied, **When** she copies the URL and opens it elsewhere, **Then** the same results and chips show.
3. **Given** sort "price high→low", **When** results render, **Then** they are ordered by effective price descending.
4. **Given** mobile, **When** she changes filters in the drawer, **Then** the "Show N results" button updates the count before she closes it.

---

### User Story 3 - Shopper searches by tag/hashtag (Priority: P2)
Tags on product pages link to `/{locale}/search?tag={slug}` and filter results by exact tag slug. Free-text search for a tag word and hidden keywords set by admins also match.

**Browser acceptance.** Given an Arabic product tagged `evening-dresses`, when the shopper follows its tag chip, the browser opens `/ar/search?tag=evening-dresses`. Results include visible products with that exact tag and exclude a product that only mentions the tag name in its title or has a different tag with a similar name.

---

### User Story 4 - Admin learns what people search for (Priority: P3)
The dashboard shows top searches and searches with zero results for a date range, so the admin can add keywords or products. On the same page she edits the popular searches shown in the shop's dropdown.

**Acceptance Scenarios**:
1. **Given** the top-searches report, **When** the admin adds a phrase from it to popular searches and saves, **Then** the shop's dropdown shows that phrase in the admin's order.
2. **Given** the popular list is empty, **When** a shopper opens search, **Then** the popular section is hidden.
3. **Given** a phrase is searched many times, **When** the admin has not added it, **Then** no shopper ever sees it as a suggestion.
4. **Given** "abaya" and "عباية" are in one synonym group, **When** a shopper searches either word, **Then** products matching the other are found too, without editing any product.

### Edge Cases
- Query with only spaces or symbols, or with a single letter → treated as empty, in the dropdown and on the results page.
- Very long query (> 100 chars) → trimmed.
- Mixed Arabic/English query → both parts searched.
- Price slider bounds come from the current result set; if a filter empties the result, chips still show so she can undo.
- Bots hammering search → rate limit, no logging of bot traffic.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: Search MUST run as the shopper types, after a 300 ms pause, from 2 characters, cancelling stale requests.
- **FR-002**: Search MUST match product name, tags, hidden keywords, category, colour, material and description in both languages, with Arabic normalisation and typo tolerance.
- **FR-003**: Results MUST be ranked: exact name > name prefix > every word found in the name > tag/keyword > category/colour > description, then best seller and newest.
- **FR-004**: The suggestions dropdown MUST show up to 6 products, 3 categories and the admin's popular searches, keyboard navigable. Categories are matched on their names in both languages with the same word rules as products, main categories first, then dashboard order.
- **FR-005**: A full results page MUST support all filters and sorts.
- **FR-006**: Filters MUST include price range, category, type, age group, size, colour, availability, on sale, minimum rating, material, occasion, season, fit, new (`NewUntil` is today or later, Cairo) and best sellers, with live counts (facets). The In stock, On sale and New quick chips from 006 and the same options in the drawer MUST be one filter each, sharing one URL parameter.
- **FR-006a**: A colour or size filter MUST match on a single active, in-stock variant: with both chosen, the same variant has one of the chosen colours and one of the chosen sizes. Without a colour or size filter, sold-out products still show last under every sort (006).
- **FR-007**: Sorts MUST include recommended, newest, price ascending, price descending, best selling and top rated.
- **FR-008**: Filter and sort state MUST live in the URL.
- **FR-009**: Searches MUST be logged (normalised query, result count, locale) and summarised in the dashboard (top, zero-result). A text is logged when the results page opens with it, when she opens a suggestion, or when she stops for 2 seconds on an empty dropdown, and at most once per visit. The result count is the number of direct matches, so a text that only matched after a spelling correction counts as zero-result. Logs MUST be deleted after 12 months.
- **FR-010**: Search endpoints MUST be rate-limited per shopper: 120 reads and 30 log calls per 10 seconds. Pages drawn on the server MUST count against the shopper who asked, not against the storefront.
- **FR-011**: Product tag chips MUST link to `/{locale}/search?tag={slug}`. The results page and API MUST apply the tag filter by exact slug.
- **FR-012**: Admins MUST manage popular searches as an ordered bilingual list (Arabic and English text). Shoppers MUST NOT be shown text taken from the search log. Changing the list MUST refresh the shop.
- **FR-013**: Admins MUST manage synonym groups (two or more words that mean the same, in either language). Words are normalised like searches, and one word belongs to at most one group. A saved change MUST apply to new searches without re-saving products.
- **FR-014**: The search overlay (dropdown on desktop, full screen on mobile), the results page, the filter drawer and the dashboard search page use the constitution V exception. Parts the system lacks (such as the price range slider and the suggestions list) MUST first be added to `docs/03-design-system.md` and the gallery. The Owner MUST approve Arabic, light, mobile and desktop screenshots before the feature is finished.

### Key Entities
- **PopularSearch** (text ar/en, display order), managed by admins. **SearchLog** (query, normalised query, result count, locale, time), **SearchSynonym** (admin-managed groups of equal words, e.g. "عباية ↔ abaya"; spelling variants such as عبايه are already handled by normalisation).

## Success Criteria *(mandatory)*
- **SC-001**: Suggestions return in < 150 ms p95 at the API.
- **SC-002**: ≥ 90% of searches for existing product names (with common Arabic spelling variants) return the product in the top 3.
- **SC-003**: Filtered listing with 3 facets returns in < 300 ms p95.

## Assumptions
- Catalogue size stays under ~20k products; a word table in SQL Server plus a spelling fallback is enough (decided 2026-12-22; no full-text search, so the standard SQL Server image and any SQL Server hosting work). The search service sits behind an interface so Meilisearch can replace it later without changing the API.
- `/search` with no text is a listing of every visible product, so links such as `/search?onSale=true` and `/search?tag={slug}` work without a query.
- Letters typed on the way to a word, filter changes, sorting and further pages are not logged. The log holds no visitor id, customer or IP address, and text that looks like a phone number or email address is not logged.
