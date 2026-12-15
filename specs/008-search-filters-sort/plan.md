# Implementation Plan: Search, filters and sort

**Branch**: `008-search-filters-sort` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
`ISearchService` implemented on SQL Server: a normalised `SearchText` column with a full-text index (prefix terms), plus a fuzzy fallback using normalised trigram matching for typos. Facets are computed with grouped counts over the filtered set. The storefront gets a debounced typeahead (`useDebouncedValue` + `AbortController` via TanStack Query `signal`), a search page and a shared filter drawer.

## Technical Context
**Primary Dependencies**: SQL Server Full-Text Search (neutral word breaker on normalised text), EF Core raw `FREETEXT/CONTAINS` via `EF.Functions.Contains`, HybridCache; frontend: TanStack Query, nuqs, Radix Slider (RTL), cmdk-style combobox
**Performance Goals**: suggest p95 < 150 ms; listing with facets < 300 ms
**Constraints**: same query normaliser in C# (indexing + querying); no Arabic stemming dependency

## Constitution Check
I (normaliser is a Domain service, tested) ✓ · II (`/search/suggest`, `/products` filters in OpenAPI) ✓ · VIII (rate limits) ✓ · IX (suggest cache 2 min) ✓

## Project Structure
```text
backend/src/
├── Domain/Search/ ArabicTextNormalizer.cs, SearchQuery.cs, Trigrams.cs
├── Application/Search/ Suggest, SearchProducts (reuses ListProducts with q), GetFacets, LogSearch (fire-and-forget channel), Admin/ GetSearchInsights, Synonyms CRUD
├── Application/Abstractions/ ISearchService
├── Infrastructure/Search/ SqlSearchService.cs, SearchLogWriter (BackgroundService + Channel<T>, batch insert)
frontend/apps/storefront/
├── components/search/ SearchOverlay.client (dialog), SearchInput, SuggestionsList, useSearchSuggest.ts
├── app/[locale]/(shop)/search/page.tsx
└── components/filters/ FilterDrawer.client, PriceRange.client, FacetGroup, AppliedChips, useFilters.ts (nuqs parsers)
frontend/apps/dashboard/app/[locale]/(admin)/insights/search/page.tsx
```

## Normalisation (`ArabicTextNormalizer`)
1. Unicode NFKC, lower-case Latin.
2. Remove tashkeel (U+064B–U+065F, U+0670) and tatweel (U+0640).
3. أ إ آ ٱ → ا · ة → ه · ى → ي · ؤ → و · ئ → ي.
4. Arabic-Indic digits → Latin digits.
5. Collapse whitespace; strip punctuation except `-`.
6. Optional: remove leading "ال" for an extra token (`الفستان` also indexed as `فستان`).
`SearchText` = normalised(nameAr, nameEn, tags ar/en, keywords ar/en, category ar/en, colours ar/en, material ar/en) + trigram tokens column `SearchTrigrams` for fuzzy.

## Query algorithm (`SqlSearchService`)
1. Normalise q → tokens (max 6).
2. Full-text: `CONTAINS(SearchText, '"tok1*" AND "tok2*"')` → candidate ids with rank (`CONTAINSTABLE`).
3. If < 3 hits → fuzzy: trigram overlap ≥ 0.4 on `SearchTrigrams` (precomputed table `ProductSearchTrigram(ProductId, Trigram)` indexed) → "did you mean" + results.
4. Score = FTS rank + boosts: exact name +100, name prefix +50, tag/keyword +30, category/colour +15, best seller +5, newer than 30 days +3.
5. Apply filters and sort (sort ≠ recommended overrides relevance).
6. Apply synonyms by expanding tokens before step 2.

## Filters and facets
`GET /products` query params (extends 006): `q, category, type[], ageGroup[], size[], color[], material[], occasion[], season[], fit[], minPrice, maxPrice, inStock, onSale, minRating, isNew, isBestSeller, sort, page, pageSize`.
- Response adds `facets: { categories:[{slug,name,count}], types, ageGroups, sizes, colors:[{slug,name,hex,count}], materials, occasions, seasons, fits, price:{min,max}, onSale:count, inStock:count, rating4plus:count }` and `didYouMean?`.
- Facet counts use "all filters except own group" (standard multi-select behaviour), computed in one batch of `GROUP BY` queries over the filtered id set (temp table / CTE).
- Effective price = `COALESCE(min active variant PriceOverride, Price)`; sorted with a computed persisted column `EffectivePrice` updated on save.
- Size/colour filter uses `EXISTS` on active variants (in-stock only when `inStock=true`).

## Contracts
- `GET /search/suggest?q=` → `{ products: ProductCardMini[6], categories: [3], popular: string[5], didYouMean? }` (rate limit 30/10 s per IP)
- `GET /products?...` (above)
- Admin: `GET /admin/insights/search?from&to` → `{ top:[{query,count,avgResults}], zeroResults:[{query,count}] }` · CRUD `/admin/search-synonyms`

## Frontend design
- `useSearchSuggest(q)`: `useDebouncedValue(q, 300)`; `enabled: q.trim().length >= 2`; `queryFn({ signal })` passes AbortSignal → stale requests cancelled; `placeholderData: keepPreviousData` to avoid flicker.
- Overlay: full-screen on mobile, dropdown panel on desktop; combobox ARIA pattern; results animate in with Stagger (no animation while typing per motion rules—only on first open).
- Filter drawer: slides from inline end (250 ms), groups collapsible, counts in `ink-muted`, active chips in `selected`; "عرض {n} نتيجة" updates via a count-only request (`pageSize=0`).
- URL parsers in `useFilters` (nuqs) shared by category/search/best-sellers/new pages.

## Testing
- Unit: normaliser table tests (30+ pairs), trigram similarity, synonym expansion, ranking order.
- Integration: Testcontainers SQL Server with full-text installed image; facet counts correctness; filters combination matrix.
- E2E: typing fast triggers ≤ 2 requests; URL share restores filters; RTL slider.

## Complexity Tracking
| Violation | Why | Simpler alternative rejected |
|---|---|---|
| Extra trigram table | Typo tolerance for Arabic without an external engine | `LIKE '%x%'` has no typo tolerance and scans the table |
