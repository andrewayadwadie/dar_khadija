# Tasks: Search, filters and sort

**Input**: Design documents from `specs/008-search-filters-sort/`

**Prerequisites**: plan.md (revised 2026-12-22), spec.md (with Clarifications 2026-12-22). There is no separate research.md, data-model.md or contracts/; "plan.md, Data", "plan.md, Contracts" and so on mean the sections of plan.md.

**Tests**: Included. Constitution principle X requires them. Write each story's tests first and see them fail before implementing.

**Organization**: Tasks are grouped by user story so each story can be built and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story the task belongs to
- Paths are relative to the repository root. `STORE` means `frontend/apps/storefront`. `DASH` means `frontend/apps/dashboard`. `UI` means `frontend/packages/ui/src/components`. `D` means `backend/src/DarKhadija.Domain`. `APP` means `backend/src/DarKhadija.Application`. `INFRA` means `backend/src/DarKhadija.Infrastructure`. `API` means `backend/src/DarKhadija.Api`. `D_TESTS` means `backend/tests/DarKhadija.Domain.Tests`. `API_TESTS` means `backend/tests/DarKhadija.Api.IntegrationTests`.
- **Reuse the 004–007 building blocks**:
  - Words: `ArabicTextNormalizer` in `D/Search/`, `SearchTextBuilder` in `D/Catalog/Services/`, and `ProductSearch.RebuildAsync` / `RefreshAsync` in `APP/Catalog/Products/ProductSearch.cs`. Every product save and every rename already goes through those two methods, so new search words are built there and nowhere else.
  - Listing: `ListProducts` (filters, sold-out last, sorts, cache key) and `ProductListScope` in `APP/Storefront/Products/`; `VisibleToShoppers` in `APP/Catalog/ShopperVisibility.cs`; `ProductCard.ReadInOrderAsync`.
  - Storefront listing: `ListingPage` (has a `filters` slot and the `NuqsAdapter`), `CollectionPage`, `QuickChips`, `SortSelect`, `LoadMore`, `ResultsPending` in `STORE/components/listing/`; `STORE/lib/listing.ts` and `STORE/lib/listing-params.ts`.
  - UI parts: `Drawer`, `Accordion`, `Checkbox`, `Chip`, `ColorSwatches`, `SizePicker`, `Price`, `Popover`, `Skeleton`, `DataTable`, `Header`. Missing: price range, suggestions list.
  - Dashboard: the drag-to-order and drawer-form patterns of `DASH/app/[locale]/(admin)/catalog/lookups/`; navigation in `DASH/lib/navigation.ts`.
- Every public product read uses `VisibleToShoppers`. No cost price and no stock number other than the low-stock count in any public answer, facets included.
- Integration tests follow the existing pattern: `sealed class XTests(Backing backing) : IAsyncLifetime` with `AdminApi`, `CatalogSetup` and `StorefrontSpy` from `API_TESTS/Fixtures/`.
- Every screen task: Arabic and English messages in `frontend/packages/i18n/src/messages/ar.json` and `en.json`, plurals with `count` + formatted `shown`, semantic tokens, logical CSS, motion through `@dar-khadija/motion`, Arabic light checked first. Client message groups are passed in deliberately (see `ProductMessages.tsx` from 007); `ShopFrame` sends only the ones it lists.
- There is no design image (spec FR-014): build from design-system parts; open no design image. A new part goes into `UI/`, `frontend/packages/ui/gallery/` and `docs/03-design-system.md` before a page uses it.
- Every task that adds or changes a route ends with `pnpm -C frontend gen:api` and no type errors. A new e2e spec that needs the API is added to `withApi` in `frontend/playwright.config.ts`.

---

## Phase 1: Setup

- [X] T001 Align the canonical docs with spec.md and plan.md before code (constitution XII): `docs/02-product-spec.md` §2.5 (New means "new until", admin-chosen popular searches, synonyms, in-stock colour and size, what is logged), `docs/04-architecture.md` (Search: the word table replaces the full-text index and the `LIKE` fallback; the suggestion cache), `docs/05-data-model.md` (plan.md, Data; remove `ProductSearchTrigram` and the full-text index, add the new tables and indexes), `docs/06-api-contract.md` (plan.md, Contracts, public and admin)

---

## Phase 2: Foundational (blocks all user stories)

**Goal**: every product has searchable words, and text can be matched and ranked behind `ISearchService`.

### Tests

- [X] T002 [P] Write failing unit tests in `D_TESTS/Search/SearchTermsBuilderTests.cs`: a word keeps its strongest source; tags and keywords are Keyword; category, colours and material are Attribute; description HTML is stripped (tags, entities) and is Description; "ال" words are also stored without it; terms over 50 characters are cut; both languages are included
- [X] T003 [P] Write failing unit tests in `D_TESTS/Search/SearchPhraseTests.cs` for parsing typed text: spaces or symbols only, or a single letter, give no text; over 100 characters is trimmed; at most 6 distinct words; mixed Arabic and English keep both parts; a word starting with "ال" offers both forms; at least 30 pairs of Arabic spelling variants fold to the same words
- [X] T004 [P] Write failing unit tests in `D_TESTS/Search/SearchRankTests.cs` for every tier and tie-break of plan.md, Query algorithm step 4
- [X] T005 [P] Write failing unit tests in `D_TESTS/Search/SpellingMatcherTests.cs`: "فستام" finds "فستان"; distance limits by length; swapped neighbours count as one; words under 3 letters are never corrected; the more common shop word wins a tie
- [X] T006 [P] Write failing integration tests in `API_TESTS/Search/ProductSearchTermsTests.cs`: words are written on create, edit, duplicate, move, variant save and bulk move; renaming a tag, colour, material or category updates its products; removed words disappear; `DeleteProduct`, which only marks the product, removes its words; `admin rebuild-search` fills products that have none
- [X] T007 [P] Write failing integration tests in `API_TESTS/Search/SearchServiceTests.cs`: every typed word must match; prefixes match; tiers order the hits; hidden, draft and deleted products never appear, and neither do their words in a correction; fewer than 3 hits adds corrected matches after the direct ones and returns the corrected text

### Implementation

- [X] T008 [P] Implement `D/Search/SearchTermSource.cs`, `D/Search/ProductSearchTerm.cs` and `D/Search/SearchTermsBuilder.cs`, sharing the "ال" rule with `D/Catalog/Services/SearchTextBuilder.cs` instead of copying it (T002)
- [X] T009 [P] Implement `D/Search/SearchPhrase.cs` (T003)
- [X] T010 [P] Implement `D/Search/SearchRank.cs` (T004)
- [X] T011 [P] Implement `D/Search/SpellingMatcher.cs` (T005)
- [X] T012 Add `_searchTerms`, `SearchNameAr` and `SearchNameEn` to `D/Catalog/Product.cs` with one method that replaces the terms by difference; map them in `INFRA/Persistence/Configurations/CatalogConfigurations.cs` (binary collation on Term, key and index of plan.md, Data), expose the set on `APP/Abstractions/IAppDbContext.cs`, keep them out of the audit log, and add the migration `AddProductSearchTerms` (after T008)
- [X] T013 Extend `APP/Catalog/Products/ProductSearch.cs` so `RebuildAsync` also loads the current terms of the given products and rebuilds names and terms, including the descriptions; remove the terms in `DeleteProductHandler` in `APP/Catalog/Products/ProductCommands.cs` (after T012)
- [X] T014 Add `admin rebuild-search` to `API/Commands/AdminCommands.cs` (batches of 200, prints the total, clears the `catalog` tag) and a development seeder in `INFRA/Persistence/Seeding/SearchTermsSeeder.cs` that runs the same code when products exist without terms (after T013)
- [X] T015 Define `APP/Abstractions/ISearchService.cs` (`FindAsync(SearchPhrase)` → ranked `{ productId, tier }` hits, the number of direct matches and an optional corrected text) and implement `INFRA/Search/SqlSearchService.cs` per plan.md, Query algorithm, with an empty synonym source for now; cache hits for 2 minutes and the shop's words for 5 under `catalog` (after T009 to T013)
- [X] T016 Add the `search` (120 per 10 seconds) and `search-log` (30 per 10 seconds) rate-limit policies in `API/Middleware/SearchRateLimit.cs`, configurable for browser tests like `Auth:AttemptsPerMinute`, and register them in `API/Program.cs`; they use the shopper address header only when the storefront's existing secret (`Storefront:RevalidationSecret`) matches in constant time, otherwise the connection's address. Test in `API_TESTS/Search/SearchRateLimitTests.cs`: with the secret two shoppers have separate limits, without it the header is ignored, and the 429 problem code

**Checkpoint**: words are stored and ranked matches come back from `ISearchService`. Nothing is visible to shoppers yet.

---

## Phase 3: User Story 1 - Shopper finds products while typing (Priority: P1) 🎯 MVP

**Goal**: the overlay suggests products and categories as she types, and Enter opens a results page.

**Independent Test**: type "فستان سهره" and see "فستان سهرة" products; type "abaya" and see abayas; type fast and see at most one request per pause; press Enter and see the full results.

### Tests

- [X] T017 [P] [US1] Write failing integration tests in `API_TESTS/Search/SuggestTests.cs`: up to 6 products and 3 categories in the asked language; categories match by either name with the same word rules, main ones first in dashboard order; no result gives the first 3 main categories; Arabic variants match each other; a typo returns `didYouMean`; one character or symbols only behave as no text; no cost or stock number; hidden products never appear; the rate limit answers 429
- [X] T018 [P] [US1] Write failing integration tests in `API_TESTS/Storefront/ProductTextListTests.cs`: `GET /products?q=` lists by relevance with sold-out last; another sort replaces relevance; paging is stable; no scope lists the whole visible catalogue; category with collection is still 400; update the 006 cases in `API_TESTS/Storefront/ProductListTests.cs` that expect 400 without a scope
- [X] T019 [P] [US1] Write the SC-002 table test in `API_TESTS/Search/SearchRelevanceTests.cs`: at least 40 product names, each searched with common spelling variants; at least 90% must have the product in the top 3
- [X] T020 [P] [US1] Write failing tests in `STORE/components/search/useSearchSuggest.test.tsx` (300 ms pause, from 2 characters, the stale request is aborted, the previous answer stays while loading) and `STORE/components/search/SearchOverlay.test.tsx` (combobox roles, arrows, Enter on a row and on the field, Escape returns focus, empty state with categories, "Did you mean")
- [X] T062 [P] [US1] Write failing tests in `STORE/components/search/SearchLauncher.test.tsx`: the icon, the field and `/` open the overlay; `/` typed inside a field does not; the plain link and the form are there before the overlay's code loads
- [X] T021 [P] [US1] Write failing e2e tests in `frontend/e2e/storefront-search.spec.ts` (add it to `withApi`): icon and `/` open the overlay, fast typing sends at most 2 requests, Enter opens `/ar/search?q=`, a typo shows "هل تقصدين", the header form works without JavaScript

### Implementation

- [X] T022 [US1] Extend `ListProducts` in `APP/Storefront/Products/ListProducts.cs` with `q` and an optional scope, returning `ProductListing` (plan.md, Contracts); with text and the recommended sort, order by sold-out, then the service's rank; add the new fields to the cache key; map `q` in `API/Endpoints/Storefront/CatalogEndpoints.cs` with the `search` limit applied only when `q` is present
- [X] T023 [US1] Implement `APP/Storefront/Search/SuggestSearch.cs` (no validator: no text is refused, a long one is cut) and `API/Endpoints/Storefront/SearchEndpoints.cs` (`GET /search/suggest`), cached 2 minutes under `catalog`; popular is an empty list until US4; run `gen:api` (after T022)
- [X] T024 [P] [US1] Add the `SuggestionsList` part in `UI/SuggestionsList.tsx` (groups, product rows, active row, loading and empty states) with a test, a gallery sample in `frontend/packages/ui/gallery/Shop.tsx` and an entry in `docs/03-design-system.md`
- [X] T025 [US1] In `STORE/lib/api.ts`, add one way to make limited reads from the server (`/products` with `q`, and later facets): it sends the shopper's address, taken only from the header named in `SHOPPER_ADDRESS_HEADER`, with the shared secret, and never stores the answer in the Next.js cache; document the setting beside the storefront's other settings; test in `STORE/lib/api.test.ts` that another forwarded header is ignored and that browser calls never carry the secret (after T016)
- [X] T026 [US1] Build `STORE/components/search/useSearchSuggest.ts` and `STORE/components/search/SearchOverlay.tsx`: full screen on phones, a panel under the header on desktop (after T023, T024)
- [X] T027 [US1] Add `STORE/components/search/SearchLauncher.tsx` and wire it into `STORE/components/ShopHeader.tsx` and `UI/Header.tsx` (icon, field, `/` key ignored inside fields, phone menu link); the overlay's code loads on first use, and the plain links and the form keep working without JavaScript (after T026)
- [X] T028 [US1] Build `STORE/app/[locale]/(shop)/search/page.tsx` on `ListingPage` with the existing chips, sort and Load more: title with her text, count, "Did you mean" link, friendly empty state with categories, a calm message on 429, `noindex`; extend `STORE/lib/listing.ts` and `STORE/components/listing/LoadMore.tsx` with `q`. Check that the header's Sale link `/search?onSale=true` works (after T022, T025)
- [X] T065 [US1] Weigh the first-load scripts of the home, category, product and search pages against the 265 KB budget (007 left about 4 KB) and start `specs/008-search-filters-sort/quickstart.md` with the numbers; if a page is over, load more of the overlay later before going on (after T027, T028)

**Checkpoint**: MVP. A shopper can find any product by typing.

---

## Phase 4: User Story 2 - Shopper filters and sorts any listing (Priority: P1)

**Goal**: one filter drawer with live counts on category, search, best-sellers and new pages, with everything in the address.

**Independent Test**: on a category page choose Black and M; only products with an in-stock Black/M variant remain and other counts change; open the copied address elsewhere and see the same chips and results.

### Tests

- [X] T029 [P] [US2] Write failing integration tests in `API_TESTS/Storefront/ProductFiltersTests.cs`: each filter alone; OR inside a group and AND between groups; Black and M need one in-stock variant (Black/S with Red/M does not match, sold-out Black/M does not match); price limits include their ends; `isNew` follows "new until" in Cairo; `minRating` needs 3 ratings; `bestSeller`; filters combine with category, collection and `q`; both price sorts; over 20 values, a bad slug or min above max give 400
- [X] T030 [P] [US2] Write failing integration tests in `API_TESTS/Search/FacetsTests.cs`: a group's counts ignore its own choices and respect all others; colour counts respect the chosen size on the same variant; zero options are left out unless chosen; price bounds ignore the price filter; `total` equals the list's total for the same query; inactive lookups are left out; clearing after a product change
- [X] T031 [P] [US2] Write failing tests in `STORE/lib/listing-params.test.ts` (every parameter is parsed and written back in one fixed order, unknown values ignored, defaults left out, min above max ignored), `STORE/components/filters/FilterDrawer.test.tsx` (draft until applied, the count follows the draft, clear all, focus returns) and `STORE/components/filters/AppliedChips.test.tsx` (labels, removing one, clear all)
- [X] T032 [P] [US2] Write failing e2e tests in `frontend/e2e/storefront-filters.spec.ts` (add it to `withApi`): the drawer on phone and desktop, "عرض {n} نتيجة" changes before closing, a shared address restores chips and results, Back undoes a filter, the price range works from right to left by keyboard and pointer, an empty result keeps its chips

### Implementation

- [X] T033 [US2] Move the filter and scope rules out of `ListProducts` into `APP/Storefront/Products/ProductFilter.cs` (criteria record, validation, one method that applies every group or every group but one, and a stable cache key), then add the new filters to `ListProducts` and `API/Endpoints/Storefront/CatalogEndpoints.cs`; the 006 sort and chip tests must still pass
- [X] T034 [US2] Implement `APP/Storefront/Products/GetProductFacets.cs` and `GET /search/facets` in `API/Endpoints/Storefront/SearchEndpoints.cs`, cached 5 minutes under the same tags as the list; run `gen:api` (after T033)
- [X] T035 [P] [US2] Add the `PriceRange` part in `UI/PriceRange.tsx` (two native range inputs, labelled values in EGP with the page's digits, mirrored in Arabic, thumbs cannot cross) with a test, a gallery sample and an entry in `docs/03-design-system.md`; add the filter drawer layout and applied chips to the same document
- [X] T036 [US2] Extend `STORE/lib/listing-params.ts` and `STORE/lib/listing.ts` with every filter; the 006 chips and the drawer read and write the same `inStock`, `onSale` and `new` (after T034)
- [X] T037 [US2] Build `STORE/components/filters/useFacets.ts`, `FilterButton.tsx` (with the number of active filters) and `FilterDrawer.tsx`, loaded on first open: groups in the order of FR-006, empty groups hidden, draft choices, the apply button with the live total (after T035, T036)
- [X] T038 [US2] Build `STORE/components/filters/AppliedChips.tsx`; the server reads facets only when the address has a drawer filter, to name the chips without a jump, through the limited read of T025 (after T025, T036)
- [X] T039 [US2] Put the button, drawer and chips on `STORE/app/[locale]/(shop)/c/[slug]/page.tsx`, `STORE/components/listing/CollectionPage.tsx` (new and best-sellers) and the search page; hide a filter that the page already fixes; a filtered address is `noindex` with the canonical of the plain page; Load more and the empty state keep the filters (after T037, T038)

**Checkpoint**: both P1 stories work on every listing.

---

## Phase 5: User Story 3 - Shopper searches by tag (Priority: P2)

**Goal**: a tag chip on a product opens the products with exactly that tag.

**Independent Test**: follow a tag chip from an Arabic product to `/ar/search?tag=evening-dresses`; only products with that tag show.

- [X] T040 [P] [US3] Write failing integration tests in `API_TESTS/Storefront/ProductTagListTests.cs`: exact slug only; a product that mentions the tag's name or has a similar tag is excluded; `tagName` comes in the asked language; an unknown or inactive tag gives an empty list; tag combines with filters, facets and `q`; free text also finds tag words and hidden keywords
- [X] T041 [P] [US3] Write the failing browser acceptance case of spec.md, User Story 3 in `frontend/e2e/storefront-search.spec.ts`: open an Arabic product, follow its chip, check the address and the results
- [X] T042 [US3] Add `tag` to `APP/Storefront/Products/ProductFilter.cs`, the list and facets endpoints and `tagName` in the answer; run `gen:api`
- [X] T043 [US3] Turn the chips in `STORE/app/[locale]/(shop)/p/[slug]/_components/ProductTags.tsx` into links to `/{locale}/search?tag={slug}` and update its test; show the tag's name as the title of the search page and carry `tag` through `STORE/lib/listing-params.ts`, Load more and the drawer (after T042)

**Checkpoint**: tags lead somewhere.

---

## Phase 6: User Story 4 - Admin learns what people search for (Priority: P3)

**Goal**: the dashboard shows top and zero-result searches, and the admin edits popular searches and synonyms.

**Independent Test**: search the shop for a word with no products, see it under zero results, join it to a known word as a synonym, search again and see products; add a popular search and see it in the overlay.

### Tests

- [X] T044 [P] [US4] Write failing unit tests in `D_TESTS/Search/SynonymGroupTests.cs` and `D_TESTS/Search/PopularSearchTests.cs` for the limits in plan.md, Data, and in `D_TESTS/Search/SearchLogTests.cs` for text that must not be logged (phone numbers in Latin or Arabic digits, with spaces or dashes; email addresses)
- [X] T045 [P] [US4] Write failing integration tests in `API_TESTS/Search/SearchLogTests.cs`: one row with the server's own count of direct matches, so a corrected typo is stored as 0; rows older than 12 months are deleted by the daily cleanup and newer ones stay; nothing for empty, phone-like or email-like text; no address or id in the row or in the application logs; the rate limit applies
- [X] T046 [P] [US4] Write failing integration tests in `API_TESTS/Search/SearchAdminTests.cs`: report ranges are Cairo days, variants of one text count together, zero results are listed apart; synonyms work in both directions without saving products and a taken word gives `SYNONYM_WORD_TAKEN`; popular searches keep their order and reach suggest at once; logged text never appears in suggest; OrdersStaff can read and not write; changes are in the audit log
- [X] T063 [P] [US4] Write failing tests in `STORE/components/search/useLogSearch.test.tsx`: sent when the results page opens with text, when a suggestion is opened and after 2 seconds on an empty dropdown; typing on cancels the wait; the same text is sent once per visit; filters, sorting and Load more send nothing; a failed call is silent
- [X] T064 [P] [US4] Write failing component tests beside the page in `DASH/app/[locale]/(admin)/insights/search/`: `SearchReport.test.tsx` (date range, empty report, both quick actions), `PopularSearches.test.tsx` (both languages required, at most 5, order, saving) and `Synonyms.test.tsx` (2 to 10 words, a taken word shows its message, view only without `catalog.write`)
- [X] T047 [P] [US4] Write a failing e2e test in `frontend/e2e/dashboard-search.spec.ts` (add it to `withApi`) for the independent test above

### Implementation

- [X] T048 [US4] Add `D/Search/SearchLog.cs`, `D/Search/SynonymGroup.cs`, `D/Search/PopularSearch.cs`, their mapping in `INFRA/Persistence/Configurations/SearchConfigurations.cs`, the sets on `IAppDbContext` and the migration `AddSearchInsights` (after T044)
- [X] T049 [US4] Implement `APP/Storefront/Search/LogSearch.cs` and `POST /search/log` in `API/Endpoints/Storefront/SearchEndpoints.cs` with a small body limit and the `search-log` limit; send it from `STORE/components/search/useLogSearch.ts`, used by the results page and `SearchOverlay.tsx`, in the three cases of FR-009 (after T048, T063)
- [X] T066 [US4] Delete search logs older than 12 months in batches: a command in `APP/Search/DeleteOldSearchLogs.cs`, run by the daily `INFRA/Auth/AuditCleanupService.cs` like the sign-in entries (after T048)
- [X] T050 [US4] Implement `APP/Search/PopularSearches.cs` and `APP/Search/Synonyms.cs` as `IPublicCatalogChange` commands, read synonyms in `SqlSearchService` and popular searches in `SuggestSearch` (after T048)
- [X] T051 [US4] Implement `APP/Search/GetSearchInsights.cs` and `API/Endpoints/Admin/SearchEndpoints.cs` for the report, popular searches and synonyms with the permissions of plan.md, Contracts; run `gen:api` (after T050)
- [X] T052 [US4] Show popular searches in `STORE/components/search/SearchOverlay.tsx` before typing and in the empty state; hide the section when the list is empty (after T050)
- [X] T053 [US4] Build `DASH/app/[locale]/(admin)/insights/search/page.tsx` with tabs for the report (date range, top, zero results, "add to popular", "add synonym"), popular searches (ordered bilingual list) and synonyms (word groups in a drawer form), one component each: `SearchReport.tsx`, `PopularSearches.tsx`, `Synonyms.tsx`; add the section to `DASH/lib/navigation.ts` (after T051, T064)

**Checkpoint**: all stories work.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T054 [P] Measure SC-001 and SC-003 on 20,000 generated products with an opt-in test in `API_TESTS/Search/SearchSpeedTests.cs` (skipped unless `SEARCH_SPEED=1`), uncached p95 for suggest and for a list with 3 facet groups; add missing indexes in a migration only if the numbers ask for it
- [X] T055 [P] Add the overlay, results page and drawer to `frontend/e2e/storefront-a11y.spec.ts` and the dashboard search page to `frontend/e2e/catalog-a11y.spec.ts`: Arabic and English, light and dark, keyboard only
- [X] T056 [P] Check motion in `frontend/e2e/storefront-motion.spec.ts`: rows animate on first open only, reduced motion fades only, no layout shift when chips or results change
- [X] T057 Finish `specs/008-search-filters-sort/quickstart.md` (started in T065): run `admin rebuild-search` after the migration, the storefront's `SHOPPER_ADDRESS_HEADER` setting, how to try each story, and the results of T054
- [X] T058 Weigh the pages of T065 again and run Lighthouse mobile on the category and search pages (90 or more); add the numbers to `specs/008-search-filters-sort/quickstart.md` (after T057). **Result**: all pages are inside the script budget; in the default simulated mode three of the four pages score 84–86, under the 90 asked for, while 89–94 with the slow network really applied. `main` before 007 and 008 scored the same, see quickstart.md
- [X] T059 [P] Update `CLAUDE.md` (search rules: words are built only in `ProductSearch`, logged text is never shown, one filter definition in `ProductFilter`, the `admin rebuild-search` command) and re-check that `docs/02`, `docs/05` and `docs/06` match what was built
- [X] T060 Run every check once: `dotnet build backend`, `dotnet test backend`, `pnpm -C frontend lint`, `typecheck`, `test`, `build`, `e2e`; fix what fails
- [X] T061 Show Andrew screenshots of the overlay, results page, filter drawer and dashboard search page (Arabic, light, mobile and desktop, scale 0.5) and apply the changes Andrew asks for (spec FR-014). 008 is not finished without this approval

---

## Dependencies & Execution Order

```text
Setup → Foundational → US1 (P1, MVP) ─┬─ US2 (P1) ─┬─ US3 (P2) ─┐
                                      │            │            ├─ Polish → T061 (Andrew)
                                      └─ US4 (P3) ─┴────────────┘
```

- **US1** needs all of Foundational. **US2** needs T022 (optional scope, `ProductListing`) and T028 (the search page). **US3** needs `ProductFilter` from T033. **US4** needs US1 only, so it can run beside US2.
- New task IDs (T062 to T066, added by the analysis) sit in the phase where they run; the order on the page and the "after" notes decide, not the number.
- Serialize `gen:api` in T022, T023, T034, T042, T049 and T051, and the migrations in T012 and T048.
- Shared files: `ListProducts.cs` (T022, T033), `SearchEndpoints.cs` in Storefront (T023, T034, T042, T049), `listing-params.ts` (T036, T043), `search/page.tsx` (T028, T039, T043), `SearchOverlay.tsx` (T026, T049, T052), `SqlSearchService.cs` (T015, T050), `storefront-search.spec.ts` (T021, T041), `ar.json` and `en.json` (every screen task).
- Within a story: failing tests first, then implementation in ID order, except tasks marked [P].

## Parallel Examples

```text
Foundational: T002 to T007, then T008 to T011
US1:          T017 to T021 and T062, then T024 beside T022
US2:          T029 to T032, then T035 beside T033
US3:          T040, T041
US4:          T044 to T047, T063 and T064, then T066 beside T049
Polish:       T054, T055, T056
```

## Implementation Strategy

1. **MVP**: Phases 1 to 3. Shoppers can search and open results; stop and check it on its own.
2. **Next**: US2, which completes the P1 scope and the 006 pages.
3. **Then**: US3 (small) and US4 (dashboard).
4. **Finish**: Polish, then Andrew's screenshot review (T061) and the pull request.

Commit after each task or small group, using Conventional Commits. Stop after each phase so the context can be cleared.
