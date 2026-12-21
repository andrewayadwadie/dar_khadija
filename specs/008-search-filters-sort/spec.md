# Feature Specification: Search, filters and sort

**Feature Branch**: `008-search-filters-sort`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Advanced live search with debounce ('bounce algorithm'): results update while typing after a short pause, Arabic normalisation and typo tolerance, suggestions dropdown and full results page. Sort by price high→low and low→high plus newest, best selling, top rated. Filters for everything about the product: price, category, type, age, newly added, plus size, colour, availability, on sale, rating, material, occasion, season, fit, best sellers. Tags/keywords feed search. Search logs for the dashboard. See docs/02-product-spec.md §2.5."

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
5. **Given** no results, **When** the dropdown shows, **Then** she sees a friendly empty state with popular categories.

---

### User Story 2 - Shopper filters and sorts any listing (Priority: P1)
On category, search, best-sellers and new pages she opens the filter drawer: price range slider, category, type, age group, size, colour, availability (in stock only), on sale, rating 4★+, material, occasion, season, fit, new arrivals (last 30 days), best sellers. Each option shows its count. Applied filters show as removable chips; "مسح الكل / Clear all" resets. Sort: recommended, newest, price low→high, price high→low, best selling, top rated.

**Acceptance Scenarios**:
1. **Given** she selects colour Black and size M, **When** results update, **Then** only products with an in-stock or existing Black/M variant show and counts in other facets update.
2. **Given** filters applied, **When** she copies the URL and opens it elsewhere, **Then** the same results and chips show.
3. **Given** sort "price high→low", **When** results render, **Then** they are ordered by effective price descending.
4. **Given** mobile, **When** she changes filters in the drawer, **Then** the "Show N results" button updates the count before she closes it.

---

### User Story 3 - Shopper searches by tag/hashtag (Priority: P2)
Tags on product pages link to `/{locale}/search?tag={slug}` and filter results by exact tag slug. Free-text search for a tag word and hidden keywords set by admins also match.

**Browser acceptance.** Given an Arabic product tagged `evening-dresses`, when the shopper follows its tag chip, the browser opens `/ar/search?tag=evening-dresses`. Results include visible products with that exact tag and exclude a product that only mentions the tag name in its title or has a different tag with a similar name.

---

### User Story 4 - Admin learns what people search for (Priority: P3)
The dashboard shows top searches and searches with zero results for a date range, so the admin can add keywords or products.

### Edge Cases
- Query with only spaces or symbols → treated as empty.
- Very long query (> 100 chars) → trimmed.
- Mixed Arabic/English query → both parts searched.
- Price slider bounds come from the current result set; if a filter empties the result, chips still show so she can undo.
- Bots hammering search → rate limit, no logging of bot traffic.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: Search MUST run as the shopper types, after a 300 ms pause, from 2 characters, cancelling stale requests.
- **FR-002**: Search MUST match product name, tags, hidden keywords, category, colour, material and description in both languages, with Arabic normalisation and typo tolerance.
- **FR-003**: Results MUST be ranked: exact name > name prefix > tag/keyword > category/colour > description, then best seller and newest.
- **FR-004**: The suggestions dropdown MUST show up to 6 products, 3 categories and popular searches, keyboard navigable.
- **FR-005**: A full results page MUST support all filters and sorts.
- **FR-006**: Filters MUST include price range, category, type, age group, size, colour, availability, on sale, minimum rating, material, occasion, season, fit, new arrivals and best sellers, with live counts (facets).
- **FR-007**: Sorts MUST include recommended, newest, price ascending, price descending, best selling and top rated.
- **FR-008**: Filter and sort state MUST live in the URL.
- **FR-009**: Searches MUST be logged (normalised query, result count, locale) and summarised in the dashboard (top, zero-result).
- **FR-010**: Search endpoints MUST be rate-limited.
- **FR-011**: Product tag chips MUST link to `/{locale}/search?tag={slug}`. The results page and API MUST apply the tag filter by exact slug.

### Key Entities
- **SearchLog** (query, normalised query, result count, locale, time), **SearchSynonym** (optional admin-managed synonyms, e.g. "عباية ↔ عبايه ↔ abaya").

## Success Criteria *(mandatory)*
- **SC-001**: Suggestions return in < 150 ms p95 at the API.
- **SC-002**: ≥ 90% of searches for existing product names (with common Arabic spelling variants) return the product in the top 3.
- **SC-003**: Filtered listing with 3 facets returns in < 300 ms p95.

## Assumptions
- Catalogue size stays under ~20k products; SQL Server full-text + trigram-style fallback is enough. The search service sits behind an interface so Meilisearch can replace it later without changing the API.
