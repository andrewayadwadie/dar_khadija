# Tasks: Category page and product card

**Input**: Design documents from `specs/006-category-listing-product-card/`

**Prerequisites**: plan.md, spec.md (with Clarifications 2026-12-21). This feature has no separate research.md, data-model.md or contracts/; "plan.md, Contracts" and so on mean the sections of plan.md.

**Tests**: Included. Constitution principle X requires them. Write each story's tests first and see them fail before implementing.

**Organization**: Tasks are grouped by user story so each story can be built and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story the task belongs to
- Paths are relative to the repository root. `STORE` means `frontend/apps/storefront`. `UI` means `frontend/packages/ui/src/components`. `APP` means `backend/src/DarKhadija.Application/Storefront`. `API_TESTS` means `backend/tests/DarKhadija.Api.IntegrationTests/Storefront`.
- **Reuse what 005 built; do not create new versions of these**: `ProductCardView` and `ProductCard.ReadInOrderAsync` in `APP/Products/ProductCard.cs`, `ProductBadges` in `backend/src/DarKhadija.Domain/Catalog/ProductBadges.cs`, `GET /categories` in `backend/src/DarKhadija.Api/Endpoints/Storefront/CatalogEndpoints.cs`, `PagedList<T>` and the paging helpers in `backend/src/DarKhadija.Application/Abstractions/`, `CacheTags` in `backend/src/DarKhadija.Application/Abstractions/IPublicChange.cs`, and `StoreProductCard`, `PageLinks`, `StoredImage` in `STORE/components/`.
- Every product or category read uses `VisibleToShoppers` in `backend/src/DarKhadija.Application/Catalog/ShopperVisibility.cs`. No cost price in any public answer. A stock number appears only as the low-stock count, and only when it is below the threshold (spec Clarifications, Q5).
- Integration tests follow the 005 pattern: `sealed class XTests(Backing backing) : IAsyncLifetime` with `AdminApi`, `CatalogSetup` and `StorefrontSpy` from `backend/tests/DarKhadija.Api.IntegrationTests/Fixtures/`.
- Every screen task: Arabic and English messages in `frontend/packages/i18n/src/messages/ar.json` and `en.json` (under `storefront`), semantic tokens, logical CSS, motion through `@dar-khadija/motion`, Arabic light checked first. There is no design image for 006 (spec FR-009): build from design-system components and the card in `docs/design/001/storefront-home-desktop.png` / `storefront-home-mobile.png`; open only the one being built.
- No new cache tag is needed: the storefront already accepts `catalog`, `best-sellers`, `settings` and `category:{id}` in `STORE/lib/tags.ts`. If a task adds one, add it there too.
- Every task that adds or changes a route ends with `pnpm -C frontend gen:api` and no type errors. A new e2e spec that needs the API is added to the `withApi` list in `frontend/playwright.config.ts`.

---

## Phase 1: Setup

**Purpose**: libraries, providers and the design record the stories build on.

- [X] T001 [P] Write `docs/design/006/README.md`: no design image exists for the category page or the quick-add sheet, which constitution principle V allows when the screens use design-system parts and Andrew approves them from screenshots; list which 001 parts each piece follows (card from the home designs, page frame from `/best-sellers`), the screenshot approval in T052, and the decisions in spec.md Clarifications
- [X] T002 Add `nuqs` and `embla-carousel-react` to the catalog in `frontend/pnpm-workspace.yaml` (latest versions that support Next.js 16.5 and React 19.3; check their release notes), then add `nuqs`, `@tanstack/react-query` and `embla-carousel-react` to `STORE/package.json` and `embla-carousel-react` to `frontend/packages/ui/package.json`; `pnpm -C frontend install` and `typecheck` pass
- [X] T003 Add `STORE/components/Providers.tsx` (client): one `QueryClient` per browser session and the nuqs Next.js App Router adapter, mounted in `STORE/app/[locale]/(shop)/layout.tsx` without changing the server-rendered HTML of existing pages; check that the home page tests and `frontend/e2e/storefront-shell.spec.ts` still pass (depends on T002)
- [X] T004 [P] Forward `/api/v1/:path*` to `API_PROXY_TARGET` in `STORE/next.config.ts` the way `frontend/apps/dashboard/next.config.ts` does (empty in production, where both apps share one site); add the variable for the storefront in `frontend/turbo.json` and in the `storefront` entry of `.claude/launch.json`; check that `STORE/proxy.ts` still skips `/api` and that a browser request to `/api/v1/categories` from the storefront reaches the API in development

---

## Phase 2: Foundational (blocks all user stories)

**Purpose**: the public listing and category endpoints, and the shared listing page.

### Backend

- [X] T005 [P] Write failing integration tests in `API_TESTS/ProductListTests.cs` for `GET /products?category={slug}&page&pageSize` with the default sort: the category's own products first in their `DisplayOrder`, then each active sub-category's products in sub-category order (spec FR-001); a child category lists only its own; products of an inactive child, drafts, archived and deleted products never appear; sold-out products (no sellable variant in stock) come after all in-stock products and keep their order (Clarifications Q3); tiebreaker `Id`; `page`, `pageSize` and `total`, and a page past the last gives empty `items` with the right `total`; `pageSize` above 48 and `page` below 1 give 400; an unknown or hidden category gives 404 with code `CATEGORY_NOT_FOUND`; `collection=new` lists every visible published product by `PublishedAt` desc (same order as the home new-arrivals row in `APP/Home/GetHome.cs`); `collection=best-sellers` lists best sellers in `BestSellerOrder`; no cost price in the answer; the number of SQL queries does not grow with `pageSize`; a category reorder, a price change and a stock change show in the next answer (StorefrontSpy tags)
- [X] T006 Implement `ListProducts` in `APP/Products/ListProducts.cs` (query record, FluentValidation validator, handler): `Language`, `CategorySlug?`, `Collection?` (`new`, `best-sellers`), `Sort` (enum with all six values from plan.md, Contracts; only `recommended` is ordered in this task, the rest in T044), `Page`, `PageSize`, and the chips `InStock?`, `OnSale?`, `IsNew?` (filtered in T044). Put the scope rule (category id + active child ids, max depth 2, with child order) in `APP/Products/ProductListScope.cs` and reuse `BestSellerQueries.BestSellerIds` from `APP/Products/ListBestSellers.cs`. Page the ids with `ToPageAsync`, then `ProductCard.ReadInOrderAsync`. Cache with `ICacheService` under `products:list:{hash(query)}:{lang}` for 5 minutes with tags `catalog`, `settings`, `category:{id}` for each id in scope, and `best-sellers` for that collection (depends on T005)
- [X] T007 Map `GET /products` in `backend/src/DarKhadija.Api/Endpoints/Storefront/CatalogEndpoints.cs` (name `listProducts`, `PagedList<ProductCardView>`, 400, 404) and run `gen:api` (depends on T006)
- [X] T008 [P] Write failing integration tests in `API_TESTS/CategoryPageTests.cs` for `GET /categories/{slug}`: name, description and SEO fields in each language; breadcrumbs from the main category down; active children in `DisplayOrder` with product counts that match `GET /categories`; an inactive category, a child of an inactive parent or an unknown slug gives 404 `CATEGORY_NOT_FOUND`; an old slug from `SlugRedirect` (Owner Category) answers `{ redirectTo: "<current slug>" }`; an old slug of a category that is now hidden gives 404; `?lang=` wins over the header; the answer follows a category save at once
- [X] T009 Implement `GetCategoryPage` in `APP/Categories/GetCategoryPage.cs` (answer `{ category: CategoryPageView | null, redirectTo: string | null }` as in plan.md, Contracts, using `db.SlugRedirects`), with a validator (slug format and length), cached under `category-page:{slug}:{lang}` with tags `catalog` and `category:{id}`; map `GET /categories/{slug}` in `CatalogEndpoints.cs` (name `getPublicCategory`) and run `gen:api` (depends on T008; after T007 because both change the generated client)

### Frontend

- [X] T010 Add `getCategoryPage(locale, slug)` and `getProducts(locale, query)` to `STORE/lib/api.ts` with the tags `catalog`, `settings` and `category:{id}`, the same refresh and last-good-copy rules as `getBestSellers`, and a shared `LISTING_PAGE_SIZE = 24` (replacing `BEST_SELLERS_PAGE_SIZE`); write failing tests first in `STORE/lib/api.test.ts`: per-language copies, query parameters in a stable order, an API failure keeps the last answer, 404 becomes `null` (depends on T007, T009)
- [X] T011 Build the shared listing layout in `STORE/components/listing/`: `ListingPage.tsx` (Breadcrumbs, h1, product count with the right plural in both languages, optional description, a toolbar slot for chips and sort, a slot for the 008 filter drawer, the grid, a footer slot for Load more, an empty state with a link to `/new`), `ProductGrid.tsx` (2 / 3 / 4 columns, `StoreProductCard`, Stagger) and `ListingSkeleton.tsx` whose cards have the final card size (CLS 0); add the `storefront.listing` messages; write failing tests first in `STORE/components/listing/ListingPage.test.tsx`: one h1, count plural forms in Arabic and English with Arabic-Indic digits in Arabic, breadcrumbs order, empty state (depends on T010)

**Checkpoint**: the API lists a category's products in dashboard order and the storefront has a listing layout to draw them.

---

## Phase 3: User Story 1 - Shopper browses a category (Priority: P1) 🎯 MVP

**Goal**: `/c/{slug}` with breadcrumbs, title, count, sub-category chips, grid and Load more, with the list kept in the URL.

**Independent Test**: open `/ar/c/abayas` with 50 products; the first 24 show in dashboard order; Load more appends 24 more without moving the page; the URL is `?page=2`; reload and back/forward restore 48 cards at the same place.

### Tests

- [X] T012 [P] [US1] Write the failing browser test `frontend/e2e/storefront-category.spec.ts` (add it to `withApi` in `frontend/playwright.config.ts`), in Arabic on mobile and desktop: 50 products in a parent and a child category, the first 24 in order, Load more appends 24 and sets `?page=2`, reload and back/forward restore 48 cards and the scroll position, the child chip leads to the child's page, the old slug redirects to the new address with its query kept, an unknown slug shows the not-found page with category links, no sideways scroll, no layout shift when Load more appends, and with JavaScript off Load more still leads to the next page with all earlier cards
- [X] T013 [P] [US1] Write failing tests in `STORE/components/listing/LoadMore.test.tsx`: appends the next page, updates `page` in the URL by replace, shows a busy state and blocks a second request, disappears on the last page, moves focus to the first new card, and shows a retry message when the request fails

### Implementation

- [X] T014 [US1] Build `STORE/components/listing/LoadMore.tsx` (client): TanStack Query fetch of the next page through `/api/v1/products` with the same query, nuqs `page` with history replace, and the pages above 5 that an address like `?page=7` asks for loaded in the browser after the first 5 come from the server (plan.md, Frontend design: URL state). Load more is a real link to `?page={n+1}` that the server can render, so it works without JavaScript; JavaScript turns it into an in-place append (depends on T003, T004, T013)
- [X] T015 [P] [US1] Build `STORE/components/listing/SubcategoryChips.tsx`: an "All" chip for the current category and one Chip link per active child in order, the current one marked with `aria-current`; scrolls sideways on mobile without moving the page (depends on T011)
- [X] T016 [US1] Build `STORE/app/[locale]/(shop)/c/[slug]/page.tsx`: read and check `page` (a bad value gives not found, like `/best-sellers`), call `getCategoryPage` (`redirectTo` becomes `permanentRedirect` to `/{locale}/c/{redirectTo}` with the query kept; `null` becomes `notFound()`), render pages 1 to min(page, 5) on the server in `ListingPage` with `SubcategoryChips` and `LoadMore`; `generateMetadata` through `STORE/lib/metadata.ts` with the SEO title and description (falling back to name and description), canonical address and alternate languages (depends on T011, T014, T015)
- [X] T017 [P] [US1] Add `STORE/app/[locale]/(shop)/c/[slug]/not-found.tsx` (friendly message with links to the main categories from `getCategories`, through `NotFoundContent`) and `loading.tsx` (`ListingSkeleton`); check that a direct visit still gets the products in the first HTML, as @@005T013@@ found for the home page (depends on T011)
- [X] T018 [US1] Move `STORE/app/[locale]/(shop)/best-sellers/page.tsx` onto `ListingPage` with `LoadMore` and `collection=best-sellers`, replacing `PageLinks` there, and add `STORE/app/[locale]/(shop)/new/page.tsx` with `collection=new` (spec FR-008); update their tests and `frontend/e2e/storefront-home.spec.ts` where they expect page links; remove `PageLinks` if nothing else uses it (depends on T016)

**Phase 3 implementation notes (2026-12-21)**: T017 has no `loading.tsx`: as 005's T012 found, a route-level `loading.tsx` streams the page into hidden HTML that needs JavaScript, which broke the no-JavaScript check. `Shell.tsx` shows `ListingSkeleton` instead while a header link marked `listing` (categories, /new) is pending, like `HomeSkeleton`. The address's `page` decides how many pages show; cards for pages Load more adds are drawn in the browser, so `StoreProductCard` uses `useTranslations` (not async) and the shop layout passes only `storefront.badges` and `storefront.listing` to the browser. Sub-category chips use the new `ChipLink` (docs/03 and the gallery). Canonical and language links need `SITE_URL` (the storefront's public address) wherever the site is served; `getBestSellers` and `PageLinks` were removed. Without JavaScript only the first five pages can be reached through Load more.

**Checkpoint**: MVP. A shopper can browse any category, best sellers and new arrivals, and keep her place.

---

## Phase 4: User Story 2 - Shopper flips product images on the card (Priority: P1)

**Goal**: hover, pointer zones and dots on desktop; swipe with dots on mobile; keyboard and screen-reader support.

**Independent Test**: a card with 4 pictures: on desktop, hovering shows the second and moving across the picture shows each one; on a phone, a swipe shows the next in the reading direction and the page does not scroll sideways; the dot buttons work from the keyboard and are announced as "صورة ٢ من ٤".

### Tests

- [X] T019 [P] [US2] Write failing tests in `UI/ProductCardMedia.test.tsx`: one dot button per picture with `aria-label` "صورة ٢ من ٤" / "Image 2 of 4" (Arabic-Indic digits in Arabic), the current dot `aria-current`, a polite live region announces the change, arrow keys move between dots in the reading direction, the pointer position splits the picture into N zones, the other pictures load on the first `pointerenter` only, a card with one picture has no dots, reduced motion swaps without a cross-fade
- [X] T020 [P] [US2] Add to `frontend/e2e/storefront-category.spec.ts`: on desktop, hover shows the second picture; on mobile (Arabic and English), a swipe shows the next picture in the reading direction, the dots follow, and `window.scrollX` stays 0

### Implementation

- [X] T021 [US2] Build `UI/ProductCardMedia.tsx` (client) and use it in `UI/ProductCard.tsx`, which takes `images[]` (url, width, height, blur preview, alt) instead of one `image`: 3:4 on `surface-brand`, cross-fade to picture 2 on hover, pointer zones, dot buttons; on touch devices an Embla carousel with `direction` from the locale, `dragFree: false` and `touch-action: pan-y`; a missing picture shows the branded placeholder with the pattern (spec Edge Cases); animate only opacity and transform; describe the multi-picture card in `docs/03-design-system.md` and show it in the gallery; update callers and `UI/commerce.test.tsx` (depends on T002, T019)
- [X] T022 [US2] Pass all card pictures (up to 5, already in `ProductCardView.Images`) from `STORE/components/StoreProductCard.tsx` through `StoredImage` sizes, with the first picture eager only when the card is in the first row; update `STORE/components/StoreProductCard.test.tsx` and the card in `STORE/app/[locale]/gallery/page.tsx` (depends on T021)

**Checkpoint**: every card in every list flips through its pictures on desktop and phone.

---

## Phase 5: User Story 3 - Shopper favourites and quick-adds from the card (Priority: P1)

**Goal**: heart and quick add with the variant sheet and fly-to-bag, stored in the browser until 009 (spec Clarifications Q1).

**Independent Test**: tap the heart and reload: still filled. Quick add on a one-variant product: the picture flies to the bag and the count shows 1. Quick add on a product with sizes: the sheet opens, sold-out sizes are dashed and struck through, Add works only after a valid choice, and the count goes up.

### Tests

- [X] T023 [P] [US3] Write failing integration tests in `API_TESTS/VariantAvailabilityTests.cs` for `GET /products/{id}/variants/availability`: colours and sizes in their dashboard order with `available` true when any active, unretired variant of them is in stock; `variants[]` with `inStock`; `lowStockCount` only when 0 < quantity < the low-stock threshold, otherwise absent; retired and inactive variants left out; a hidden or unknown product gives 404 `PRODUCT_NOT_FOUND`; no cost price and no other quantity in the answer; a stock change and a threshold change show at once
- [X] T024 [P] [US3] Write failing tests in `STORE/lib/shop/localShopStore.test.ts`: favourites toggle and cart add survive a reload, quantities of the same variant add up, damaged or old-version data is reset without an error, a change in another tab updates the counts (`storage` event), rapid heart toggles end in the last state with one write per settle, nothing runs on the server
- [X] T025 [P] [US3] Write failing tests in `STORE/components/card/QuickAdd.test.tsx`, `VariantPickerSheet.test.tsx` and `FavoriteButton.test.tsx`: a product without options adds its `defaultVariantId` at once; a product with options opens the sheet; choosing a colour updates which sizes are available; sold-out choices are disabled and announced; Add is disabled until a valid choice; when the variant sold out meanwhile, a toast explains and the sheet shows the new availability (spec Edge Cases); a sold-out product shows "Notify me" instead of quick add; the heart has `aria-pressed` and a label with the product name; on touch devices quick add is an always-visible IconButton
- [X] T026 [P] [US3] Add to `frontend/e2e/storefront-category.spec.ts` (Arabic, mobile and desktop): heart, reload, still saved; quick add without options, bag count 1; quick add with sizes through the sheet, bag count 2; sold-out size cannot be chosen; reduced motion shows the count change without the flight

### Implementation

- [X] T027 [US3] Implement `GetVariantAvailability` in `APP/Products/GetVariantAvailability.cs` (plan.md, Contracts) with a validator (positive id), cached with tags `product:{id}`, `catalog` and `settings`; map `GET /products/{id}/variants/availability` in `CatalogEndpoints.cs` (name `getVariantAvailability`) and run `gen:api` (depends on T023; after T009 for the generated client)
- [X] T028 [US3] Implement the favourites/cart client interface in `STORE/lib/shop/shopStore.ts` (`favourites`: ids, `has`, `toggle`; `cart`: `add(variantId, quantity)`, `count`; `subscribe`) and its browser adapter in `STORE/lib/shop/localShopStore.ts` (versioned localStorage key, cross-tab sync, safe without `window`); 009 replaces only the adapter (depends on T024)
- [X] T029 [US3] Add `STORE/lib/shop/ShopProvider.tsx` (client) with `useFavourite(productId)`, `useCartCount()`, `useFavouriteCount()` and `useAddToCart()`, mount it in `Providers.tsx`, and show the counts on the header bag and heart: pass them to `Header` from `STORE/components/Shell.tsx` through a small client part, with the count space reserved so nothing moves when it appears after hydration; give the bag button a stable target (e.g. `data-cart-target`) in `UI/Header.tsx` for the flight (depends on T003, T028)
- [X] T030 [P] [US3] Add a bottom side to `UI/Drawer.tsx` (`side: "bottom"`, sheet with a handle, safe-area padding) and a new `UI/Popover.tsx` anchored to its trigger (flips by reading direction, closes on Escape and outside click, returns focus); write failing tests first in `UI/Drawer.test.tsx` and `UI/Popover.test.tsx`; add both to the gallery page and describe them in `docs/03-design-system.md` before any screen uses them (spec FR-009)
- [X] T031 [US3] Build `STORE/components/card/FavoriteButton.tsx` (client) on the card's heart: optimistic toggle through `useFavourite`, Motion spring 1 → 1.25 → 1 and fill `accent-soft`, fade only with reduced motion (depends on T025, T029)
- [X] T032 [US3] Build `STORE/components/variant-picker/VariantPickerSheet.tsx` (client): bottom `Drawer` on touch devices and `Popover` on desktop, availability through TanStack Query from `GET /products/{id}/variants/availability` (through the T004 forwarding), `ColorSwatches` and `SizePicker` from UI (sold-out sizes dashed and struck through; extend `SizePicker` if it cannot), price and the per-size "Only x left" warning, the page's only primary button is Add; add the `storefront.quickAdd` messages (depends on T004, T025, T027, T030)
- [X] T033 [US3] Build `STORE/components/card/QuickAdd.tsx` (client): no options → `useAddToCart` with `defaultVariantId`; options → `VariantPickerSheet`; before adding, refetch availability and stop with a toast when the choice sold out; the fly-to-bag clone of the cover picture in a portal moving to the bag target in 500 ms and the bag count `scale [1, 1.3, 1]`; reduced motion → count fade; a sold-out product shows "Notify me", which links to the product page until 016 (depends on T029, T032)
- [X] T034 [US3] Wire `FavoriteButton` and `QuickAdd` into `STORE/components/StoreProductCard.tsx` through the existing `onWish` / `onAdd` slots of `UI/ProductCard.tsx`, so home rows, category pages, best sellers and new arrivals all get them; update `STORE/components/StoreProductCard.test.tsx` (depends on T031, T033)

**Checkpoint**: favourites and quick add work everywhere a card appears, and the header counts follow them.

---

## Phase 6: User Story 4 - Shopper sees rating, price and badges at a glance (Priority: P2)

**Goal**: price with old price and discount, rating from 3 ratings, colour dots and up to two badges, with the low-stock count.

**Independent Test**: price 1,200 with compare-at 1,500 shows "−٢٠٪" and the old price struck through; 2 ratings show no stars; a product with 3 pieces left in total shows "بقي ٣ قطع فقط" and a product with 40 pieces, one size nearly gone, does not.

### Tests

- [X] T035 [P] [US4] Update the failing unit tests in `backend/tests/DarKhadija.Domain.Tests/Catalog/ProductBadgesTests.cs` for the low-stock rule from spec Clarifications Q5: LowStock when 0 < total stock of sellable variants < threshold, with that total as its count; no LowStock with 40 pieces when one size has 1; none when sold out; at most two badges, by priority Sold out > Sale > Low stock > New > Best seller
- [X] T036 [P] [US4] Update `API_TESTS/ProductCardTests.cs`: `lowStockLeft` is the total when LowStock applies and absent otherwise; there is still no cost price or other stock number in the view; at most two badges in order
- [X] T037 [P] [US4] Write failing tests in `STORE/components/StoreProductCard.test.tsx` and `UI/commerce.test.tsx`: two badges in priority order with their tones; the Sale badge "−٢٠٪" / "−20%"; "بقي ٣ قطع فقط" / "Only 3 left" with Arabic-Indic digits in Arabic; the old price struck through with an accessible "was" text; no stars below 3 ratings; four colour dots then "+N"

### Implementation

- [X] T038 [US4] Change the LowStock rule and the max-two rule in `backend/src/DarKhadija.Domain/Catalog/ProductBadges.cs` and return the count (e.g. `LowStockLeft`) (depends on T035)
- [X] T039 [US4] Add `LowStockLeft` to `ProductCardView` in `APP/Products/ProductCard.cs`, run `gen:api` and fix type errors (depends on T036, T038; after T027 for the generated client)
- [X] T040 [US4] Let `UI/ProductCard.tsx` take up to two badges (`badges[]`) instead of one, and map both in `STORE/components/StoreProductCard.tsx` with the low-stock and discount texts in the `storefront.badges` messages (depends on T037, T039)

**Checkpoint**: every card shows the right price, rating and badges.

---

## Phase 7: User Story 5 - Shopper sorts and quick-filters (Priority: P2)

**Goal**: six sorts and three quick chips, kept in the URL, on the category, best sellers and new pages.

**Independent Test**: sort by price low to high, then tap "On sale": the list changes, the URL holds both, the page goes back to 1, sold-out products stay at the end, and back restores the previous list.

### Tests

- [X] T041 [P] [US5] Write failing integration tests in `API_TESTS/ProductListSortTests.cs`: `newest` (`PublishedAt` desc), `price_asc`, `price_desc`, `best_selling` (spec FR-010: best sellers first in `BestSellerOrder`, then the rest in dashboard order), `top_rated` (products with at least 3 ratings by `RatingAverage` desc then `RatingCount` desc, then the rest in `recommended` order), each with tiebreaker `Id` and sold-out products last; chips `inStock` (leaves sold-out out), `onSale` (compare-at above price), `isNew` (`NewUntil` on or after today in Cairo) combine with AND and change `total`; an unknown sort gives 400; cache keys differ per sort and chip
- [X] T042 [P] [US5] Write failing tests in `STORE/components/listing/SortSelect.test.tsx` and `QuickChips.test.tsx`: the six sort labels in both languages, the chips as toggle buttons with `aria-pressed`, a change writes `sort` / `inStock` / `onSale` / `new` to the URL by push and resets `page`; the default sort leaves no parameter
- [X] T043 [P] [US5] Add to `frontend/e2e/storefront-category.spec.ts`: sort price low to high, chip "On sale", URL and list follow, back restores, Load more keeps the sort and chips

### Implementation

- [X] T044 [US5] Order and filter by every sort and chip in `APP/Products/ListProducts.cs` and `ProductListScope.cs` (depends on T041)
- [X] T045 [P] [US5] Build `STORE/components/listing/SortSelect.tsx` (client, UI `Select`) and `QuickChips.tsx` (client, UI `Chip`) with nuqs, and the `storefront.listing` sort and chip messages (depends on T042)
- [X] T046 [US5] Read `sort` and the chips in the category, `/best-sellers` and `/new` pages and pass them to `getProducts` and `LoadMore`; show `SortSelect` and `QuickChips` in the `ListingPage` toolbar (depends on T018, T044, T045)

**Checkpoint**: every listing page sorts and quick-filters, and the URL keeps it all.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T047 [P] Check the category page, `/best-sellers`, `/new` and the quick-add sheet in Arabic light, then English and dark, from 320 to 1440 px in `frontend/e2e/storefront-a11y.spec.ts`: axe, keyboard through each card (link, dots, heart, quick add) and the sheet (focus trapped, Escape, focus back), focus visible and hidden by nothing, no sideways scroll; fix in `frontend/`
- [X] T048 [P] Measure on production builds with 10 categories and 200 products: Lighthouse mobile ≥ 90 and LCP < 2.0 s on `/ar/c/{slug}` (SC-001), CLS 0 including Load more, quick add to visual confirmation under 400 ms p95 (SC-002), hover flip within one frame after the first hover (SC-003), p95 of `GET /products` against 120 ms cached and 250 ms uncached and of `GET /categories/{slug}` and the availability endpoint against 300 ms; record the results in `specs/006-category-listing-product-card/quickstart.md`
- [X] T049 [P] Run `/security-review` on the branch: query parameters (page size cap, sort and collection values, slug), nothing admin-only in public answers (cost price, stock numbers above the threshold, drafts, hidden categories), the redirect only to a current slug of the same kind, the localStorage data treated as untrusted when read; fix findings in `backend/src/` and `frontend/apps/storefront/`
- [X] T050 [P] Align `docs/02-product-spec.md` (§2.2, §2.3), `docs/03-design-system.md` (card, sheet, popover), `docs/04-architecture.md` (shop store adapter), `docs/06-api-contract.md` (`GET /categories/{slug}` with `redirectTo`; `GET /products` with `collection`, sorts and chips; the availability endpoint; facets still to come in 008) and `CLAUDE.md` (006 rules: the low-stock count is the only stock number in public answers; favourites and cart go through the shop store interface) with what was built
- [X] T051 Write `specs/006-category-listing-product-card/quickstart.md` with a manual check per story, then follow it from a clean database (after T047 to T050)
- [X] T052 Show Andrew screenshots of the category page and the quick-add sheet (Arabic, light, mobile and desktop; scale 0.5) and apply his changes (spec FR-009). 006 is not finished without his approval

---

## Dependencies & Execution Order

```text
Setup → Foundational → US1 (P1, MVP) ─┬─ US5 (P2) ──────────┐
                     ├─ US2 (P1) ─────┼─ US3 (P1) ── US4 ───┼─ Polish → T052 (Andrew)
                     └────────────────┘                     ┘
```

- **US1** needs Foundational. **US2** needs only T002 and the card, so it can run beside US1. **US3** needs T003 and is easier after US2 (same card file). **US4** changes the card DTO and the UI card, so run it after US2 and US3. **US5** extends US1's listing query and pages.
- **T052** waits for Andrew. Nothing depends on it, but 006 is not finished without it.
- `gen:api` (T007, T009, T027, T039) changes the same generated files, so never run two at once. T006, T044 share `ListProducts.cs`; T021, T034, T040 share `UI/ProductCard.tsx` or `StoreProductCard.tsx`; T012, T020, T026, T043 share one e2e file.
- Within a story: failing tests first, then implementation in ID order, except tasks marked [P].

## Parallel Examples

```text
Setup:        T001, T002, T004
Foundational: T005, T008        then  T010 after T007 and T009
US1:          T012, T013        then  T015, T017 beside T014
US2:          T019, T020
US3:          T023, T024, T025, T026, T030
US4:          T035, T036, T037
US5:          T041, T042, T043  then  T045 beside T044
Polish:       T047 to T050
```

## Implementation Strategy

1. **MVP**: Phases 1 to 3. Shoppers can browse every category, best sellers and new arrivals; stop and check it on its own.
2. **Next**: US2 and US3, the card's full behaviour, then US4 for the badges.
3. **Finish**: US5 and Polish, then Andrew's screenshot review (T052) and the pull request.

Commit after each task or small group, using Conventional Commits. Stop after each phase so the context can be cleared.
