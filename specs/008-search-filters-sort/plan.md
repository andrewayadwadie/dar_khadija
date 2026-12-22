# Implementation Plan: Search, filters and sort

**Branch**: `008-search-filters-sort` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
Products are found through our own word table: every product's normalised words are stored with the place they came from (name, tag or keyword, category/colour/material, description), so ranking knows what matched. A spelling fallback compares the typed word with the shop's own words. `ISearchService` hides both. The 006 listing query gains text, tag and the full filter set; facet counts come from one endpoint used by the drawer. The storefront gets a debounced search overlay, a results page and one shared filter drawer; the dashboard gets a search page with the report, popular searches and synonyms.

Revised 2026-12-22 during tasks: full-text search was dropped (the standard SQL Server image lacks it, it cannot tell a name match from a description match, and it lags after a save). The trigram table went with it.

## Technical Context
**Primary Dependencies**: EF Core 11, HybridCache, the built-in rate limiter; frontend: TanStack Query, nuqs. No new package: the price range is two native range inputs and the suggestions list is a hand-built ARIA combobox.
**Performance Goals**: suggest p95 < 150 ms; listing with 3 facet groups < 300 ms, at 20,000 products
**Constraints**: one normaliser for indexing and querying (`ArabicTextNormalizer`, built in 004); no Arabic stemming; page scripts stay under 265 KB gz (007 left about 4 KB), so the overlay and the drawer load on first use

## Constitution Check
I (normaliser, terms, ranking and spelling are Domain code, tested) ✓ · II (OpenAPI, generated client; listing answers keep `{ items, page, pageSize, total }`) ✓ · V (exception, FR-014) ✓ · VIII (rate limits, permissions, audit) ✓ · IX (cached reads under `catalog`; dashboard changes clear it) ✓ · X (tests in every phase) ✓

## Project Structure
```text
backend/src/
├── Domain/Search/ ArabicTextNormalizer (004), SearchPhrase, ProductSearchTerm, SearchTermsBuilder, SearchRank, SpellingMatcher, SynonymGroup, PopularSearch, SearchLog
├── Application/Abstractions/ ISearchService
├── Application/Storefront/Products/ ListProducts (extended), ProductFilter, GetProductFacets
├── Application/Storefront/Search/ SuggestSearch, LogSearch
├── Application/Search/ GetSearchInsights, PopularSearches, Synonyms (admin)
├── Infrastructure/Search/ SqlSearchService
├── Api/Endpoints/Storefront/SearchEndpoints, Api/Endpoints/Admin/SearchEndpoints
frontend/apps/storefront/
├── components/search/ SearchOverlay, SearchLauncher, useSearchSuggest
├── components/filters/ FilterDrawer, FilterButton, AppliedChips, useFacets
├── lib/listing-params.ts, lib/listing.ts (extended)
└── app/[locale]/(shop)/search/page.tsx
frontend/apps/dashboard/app/[locale]/(admin)/insights/search/page.tsx
```

## Data
- **ProductSearchTerm** (ProductId, Term nvarchar(50) binary collation, Source): one row per product and word, keeping the strongest source. Source: Name 1, Keyword 2 (tags and hidden keywords), Attribute 3 (category, colours, material), Description 4. PK (ProductId, Term); index (Term) including ProductId, Source. Products are only marked as deleted, so `DeleteProduct` removes the words itself.
- **Product** gains SearchNameAr/En: the whole normalised names, for exact and prefix name matches. `SearchText` stays for the dashboard's product list.
- **SynonymGroup** (Id) with **SearchSynonym** (GroupId, Word, NormalizedWord unique): 2 to 10 single words per group. **PopularSearch** (TextAr, TextEn, DisplayOrder): at most 5, up to 60 characters each. Both audited.
- **SearchLog** (Query, NormalizedQuery up to 100, ResultCount, Locale, CreatedAt); index (CreatedAt, NormalizedQuery). ResultCount is the number of direct matches. No visitor id, customer or IP. Rows older than 12 months are deleted by the daily cleanup.

## Normalisation
`ArabicTextNormalizer` (004) folds alef, taa marbuta, alef maqsura, hamza seats, tashkeel, tatweel, digits, case and punctuation. A word that starts with "ال" is also indexed without it, and a typed word is also tried without it, so الفستان and فستان find each other either way. Descriptions are stripped of HTML first.

## Query algorithm
1. Trim to 100 characters, normalise, keep the first 6 distinct words. No words left, or fewer than 2 characters in all, = no text.
2. Each word becomes a set of alternatives: itself, itself without "ال", and its synonyms.
3. A product matches when every typed word has an alternative that is a prefix of one of its terms.
4. Tier (FR-003): whole name equals the text, name starts with it, every word matched in the name, then the weakest source among the matched words (keyword, attribute, description). Inside a tier: best sellers, then newest, then Id. Sold-out products stay last under every sort (006).
5. Fewer than 3 direct matches: replace each word that starts no shop word with the closest shop word (edit distance 1 for 3 to 5 letters, 2 from 6; swapped neighbours count as one; words under 3 letters are never corrected). Direct matches come first, then the corrected ones, and `didYouMean` names the corrected text. Shop words come from visible products and exclude descriptions.
6. The matches of one text are cached for 2 minutes under `catalog`. Any sort other than recommended replaces the relevance order.

7. Suggested categories: visible categories whose Arabic or English name matches every typed word by the same alternatives and prefixes (step 5's corrected text when nothing matches), main categories first, then dashboard order. With no text or no result: the first 3 main categories.

## Filters and facets
- Scope: `category`, `collection`, `tag`, `q`, or none (the whole visible catalogue). `category` with `collection` stays a 400. `q` and `tag` may be combined.
- Filters, all repeatable except the last seven: `categories` (slug, with its children), `types`, `ages`, `colors`, `sizes` (size code), `materials`, `occasions`, `seasons`, `fits`; `minPrice`, `maxPrice`, `minRating`, `inStock`, `onSale`, `isNew`, `bestSeller`. Values inside a group are OR, groups are AND. At most 20 values a group.
- Size and colour use one `EXISTS` on an active, not retired, in-stock variant (FR-006a).
- `minRating` counts only products with 3 or more ratings, like the card and the top-rated sort.
- A facet's counts use every filter except its own group. Options with a count of 0 are left out unless chosen. Price bounds ignore the price filter and are whole pounds (floor and ceiling).
- Address names equal the API names, comma-separated (`?colors=black,navy&minPrice=500`); the 006 chips keep `inStock`, `onSale`, `new`. Unknown values are ignored by the storefront.

## Contracts
- `GET /products` → adds the scope and filters above; the answer is `ProductListing { items, page, pageSize, total, didYouMean?, tagName? }`. An unknown or inactive tag gives an empty list.
- `GET /search/facets` (same parameters without sort and page) → `{ total, categories[{slug,name,count}], types, ages, materials, occasions, seasons, fits, colors[{slug,name,hex,count}], sizes[{code,count}], price{min,max}?, inStock, onSale, isNew, bestSeller, rating4plus }`. Not under `/products/`, so no product slug is reserved.
- `GET /search/suggest?q=` → `{ products[6]{ id, slug, name, image, price, compareAtPrice }, categories[3]{ slug, name }, popular: string[], didYouMean? }`. Without text: popular and the first 3 main categories, no products.
- `POST /search/log { q }` → 204. The server counts the direct matches itself. The browser sends it when the results page opens with text, when she opens a suggestion, or after 2 seconds on an empty dropdown; a text is sent at most once per visit. Bots that run no JavaScript never reach it.
- Rate limits per shopper: `search` (120 calls per 10 seconds) on suggest, facets and on `/products` when it has `q`; `search-log` (30 per 10 seconds) on log. Mobile networks put many shoppers behind one address and one results page can use 6 calls, so the read limit is generous.
- Every limited read drawn on the server (`/products` with `q`, facets) carries the shopper's address in a header with the shared secret; the API believes that header only with the secret. The storefront takes the address from the one header that the host sets, named in `SHOPPER_ADDRESS_HEADER`, and never from another; when it is not set it sends no address and says so once in its log.
- Admin (`catalog.read` to see, `catalog.write` to change): `GET /admin/insights/search?from&to` → `{ total, top[{query,count,averageResults}], zeroResults[{query,count}] }` (20 rows each, Cairo days) · `GET`/`PUT /admin/popular-searches` (whole list) · `GET`/`POST /admin/search-synonyms`, `PUT`/`DELETE /admin/search-synonyms/{id}`. Errors: `SYNONYM_WORD_TAKEN`.
- Changing popular searches or synonyms is an `IPublicCatalogChange`; no new cache tag.

## Existing products
`admin rebuild-search` (server command) rebuilds every product's words in batches. Run it once after the migration. In development a seeder does it when products exist without words.

## Frontend design
- `useSearchSuggest(q)`: 300 ms pause, from 2 characters, `AbortSignal` passed to the call, `keepPreviousData`.
- Overlay: full screen on phones, a panel under the header on desktop; opens from the header icon, the header field and `/`. ARIA combobox with arrow keys, Enter and Escape. Rows animate in on first open only. Without JavaScript the header form still opens `/search?q=`.
- Drawer: from the inline end, collapsible groups, counts in `ink-muted`, applied chips in `selected`. Choices are a draft inside the drawer; "عرض {n} نتيجة" reads the draft's total and applies it to the address. Quick chips and removing an applied chip act at once.
- Results page: not indexed by search engines; always drawn fresh by the server, with the API's cache behind it.

## Design source
No Claude Design image: constitution V exception (FR-014). Missing parts go into `docs/03-design-system.md` and the storefront gallery before the screens; the Owner approves Arabic, light, mobile and desktop screenshots.

## Testing
- Unit: normaliser and terms, tiers, spelling, synonyms; hooks, address parsing and the components of both apps.
- Integration (Testcontainers): text, tag, filter combinations, facet counts, rate limits, admin lists, log privacy. SC-002 runs a table of real-looking names and spelling variants.
- E2E: at most 2 requests while typing fast, the tag chip journey, a shared address restores filters, the right-to-left price range.
- Speed: SC-001 and SC-003 measured on 20,000 generated products.

## Complexity Tracking
| Violation | Why | Simpler alternative rejected |
|---|---|---|
| Word table beside `SearchText` | Ranking needs to know where a word matched, and prefixes need an index | `SearchText LIKE '%x%'` scans the table and cannot rank |
