# Tasks: Product page

**Input**: Design documents from `specs/007-product-detail/`

**Prerequisites**: plan.md, spec.md (with Clarifications 2026-12-21). This feature has no separate research.md, data-model.md or contracts/; "plan.md, Contracts" and so on mean the sections of plan.md.

**Tests**: Included. Constitution principle X requires them. Write each story's tests first and see them fail before implementing.

**Organization**: Tasks are grouped by user story so each story can be built and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story the task belongs to
- Paths are relative to the repository root. `STORE` means `frontend/apps/storefront`. `PDP` means `STORE/app/[locale]/(shop)/p/[slug]`. `UI` means `frontend/packages/ui/src/components`. `D` means `backend/src/DarKhadija.Domain`. `APP` means `backend/src/DarKhadija.Application`. `API` means `backend/src/DarKhadija.Api`. `API_TESTS` means `backend/tests/DarKhadija.Api.IntegrationTests/Storefront`.
- **Reuse the 004–006 building blocks**:
  - Stock: `ProductVariant.LowStockCount(threshold)` in `D/Catalog/ProductVariant.cs` and `ProductBadges.For(...)` in `D/Catalog/ProductBadges.cs`. The threshold is `SiteSettings.LowStockThreshold`.
  - Availability: `GetVariantAvailability` in `APP/Storefront/Products/GetVariantAvailability.cs` (`GET /products/{id:int}/variants/availability`, cached with `product:{id}`, `catalog`, `settings`) refreshes the display. The MVP uses the uncached `validate-add` endpoint for server approval before each bag write.
  - Cards: `ProductCardView` and `ProductCard.ReadInOrderAsync` in `APP/Storefront/Products/ProductCard.cs`; `StoreProductCard` (already links to `/{locale}/p/{slug}`), `StoredImage`, `FavoriteButton`, `QuickAdd` (with `FlyToBag`) and `VariantPickerSheet` (with `variantAvailability`) in `STORE/components/`.
  - Old slugs: `SlugRedirect` (`SlugOwner.Product`) in `D/Catalog/SlugRedirect.cs`; follow `GetCategoryPage` in `APP/Storefront/Categories/GetCategoryPage.cs` for the `{ redirectTo }` answer.
  - UI parts: `Drawer`, `Tabs`, `Popover`, `Price`, `Badge`, `Rating`, `QuantityStepper`, `ColorSwatches`, `SizePicker`, `Chip`, `Breadcrumbs`, `Toast`, `Skeleton` in `UI/`. Missing: product gallery, accordion, size guide table, sticky bar.
  - Shop: use the `ShopProvider` hooks (`useAddToCart`, `useFavourite`, `useCartCount`) in `STORE/lib/shop/ShopProvider.tsx`. The temporary 006 browser adapter continues until 009 (plan.md, Complexity Tracking). Main Add, sticky Add and card quick add share its validated write operation.
  - Rating: `Product.RatingAverage` and `RatingCount` already exist (0 until 013).
- Every product read uses `VisibleToShoppers` in `APP/Catalog/ShopperVisibility.cs`. No cost price, no `maxQty` and no stock number other than the low-stock count (below the threshold) in any public answer (spec FR-002a).
- Integration tests follow the 005/006 pattern: `sealed class XTests(Backing backing) : IAsyncLifetime` with `AdminApi`, `CatalogSetup` and `StorefrontSpy` from `backend/tests/DarKhadija.Api.IntegrationTests/Fixtures/`.
- Every screen task: Arabic and English messages in `frontend/packages/i18n/src/messages/ar.json` and `en.json` (under `storefront.product`), plurals with `count` + formatted `shown` as the existing messages do, semantic tokens, logical CSS, motion through `@dar-khadija/motion`, Arabic light checked first. There is no design image (spec FR-011): build from design-system parts; open no design image.
- Every new design-system part goes into `UI/`, `frontend/packages/ui/gallery/Shop.tsx` (sample data in `gallery/sample-data.ts`) and `docs/03-design-system.md` before a page uses it (constitution V).
- Cache tags: no new tag is needed (`catalog`, `settings`, `product:{id}` exist in `APP/Abstractions/IPublicChange.cs` and `STORE/lib/tags.ts`). If a task adds one, add it to both.
- Every task that adds or changes a route ends with `pnpm -C frontend gen:api` and no type errors. A new e2e spec that needs the API is added to the `withApi` list in `frontend/playwright.config.ts`.
- T061 updates the canonical product spec, data model and API contract before code for those changes in the same pull request. Task IDs remain stable and phase order and explicit dependencies determine execution.

---

## Phase 1: Setup

**Purpose**: canonical product, data and API decisions, libraries and the design record.

- [X] T061 Update `docs/02-product-spec.md` §2.4 (007 behaviour including read-only tag chips, the handoff to 008, stock display and server-validated line totals, recommendation order), `docs/05-data-model.md` (optional plain-text `SiteSettings.ReturnSummaryAr` and `SiteSettings.ReturnSummaryEn`, 300 characters each), and `docs/06-api-contract.md` (qualified product detail route, legacy slug handling, existing availability, temporary `validate-add`, recommendations, batch cards, and the admin GET and shipping PUT return summary fields). Finish this task before changing the affected code or generated API client (constitution XII).
- [X] T001 [P] Write `docs/design/007/README.md`: no design image exists for the product page (spec FR-011, constitution V exception); list the existing parts each area reuses (price, badges, swatches, size picker, drawer, card row from 005/006), the new parts (product gallery + lightbox, accordion, size guide table, sticky add bar), the screenshot approval in T060 and the decisions in spec.md Clarifications
- [X] T002 Add `yet-another-react-lightbox` and `schema-dts` to the catalog in `frontend/pnpm-workspace.yaml` (latest versions that support React 19.3 and Next.js 16.5; check their release notes and RTL support), then add `yet-another-react-lightbox` to `frontend/packages/ui/package.json` and `schema-dts` (dev) to `STORE/package.json`; `pnpm -C frontend install` and `typecheck` pass
- [X] T003 [P] Write Domain tests in `backend/tests/DarKhadija.Domain.Tests/Catalog/SlugRulesTests.cs` and admin integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Catalog/ProductsTests.cs` for reserved product slugs. Reject a new typed `best-sellers` or `cards`, skip reserved words in auto-generation, and allow an existing product to retain its own reserved slug. Add the rule to `D/Catalog/SlugRules.cs` and wire product saves through it. Preserve existing product redirects when a slug changes. Document a read-only preflight for current product slugs and product-owned `SlugRedirect.OldSlug` matching either word. The qualified detail route in T006 preserves those storefront addresses (depends on T061).

---

## Phase 2: Foundational (blocks all user stories)

**Purpose**: the product detail read and a server-rendered page that every story adds to.

### Backend

- [X] T004 [P] Write failing integration tests in `API_TESTS/ProductDetailTests.cs` for `GET /products/by-slug/{slug}`: 200 with name, short description, sanitised description HTML, category + breadcrumbs, price, compare-at price, discount percent, images (url, lqip, alt, width, height, colorId, ordered), video URL, colours, sizes, variants (`id`, `colorId`, `sizeId`, `stock: inStock|low|out`, `lowStockCount` only when low), tags, rating (average, count), isBestSeller, isNew, seo (title, description, ogImage, alternates); Arabic and English by `?lang`; no `costPrice`, no `maxQty`, no stock number above the threshold anywhere in the JSON; draft, archived, hidden-category and retired-only products give 404 `PRODUCT_NOT_FOUND`; an old slug gives `{ redirectTo }` with the current slug; malformed slug gives 400; a product save through `AdminApi` clears the cached answer. Seed grandfathered `best-sellers` and `cards` slugs and aliases using legacy fixtures. Verify detail or redirect through the qualified route and verify `GET /products/best-sellers` retains its collection response.
- [X] T062 [P] Add xUnit tests in `backend/tests/DarKhadija.Domain.Tests/Catalog/StockTests.cs` for the reused variant low-stock rule: zero, 1, 4 and 5 at threshold 5, and inactive or retired variants. Confirm a count is returned only for sellable low stock.
- [X] T005 Add `GetProductDetail(Language, Slug)` and `ProductDetailView` (records for images, colours, sizes, variants, tags, rating, seo) in `APP/Storefront/Products/GetProductDetail.cs`: one read through `VisibleToShoppers`; variant stock from `ProductVariant.LowStockCount` and `LowStockThreshold`; discount and new/best-seller flags from `ProductBadges.For`; old slug through `SlugRedirect` like `GetCategoryPage` (`ProductDetailAnswer(Product?, RedirectTo?)`); `PRODUCT_NOT_FOUND` error code; cached with `ICacheService` under tags `product:{id}`, `catalog`, `settings` (the redirect answer under `catalog`) (depends on T003, T004, T061, T062)
- [X] T006 Map `GET /products/by-slug/{slug}` named `getPublicProduct` in `API/Endpoints/Storefront/CatalogEndpoints.cs` (tag "Storefront", `context.Language()`, 404 ProblemDetails with the code, 400 for a malformed slug). Use the same shopper visibility and redirect lookup for reserved and ordinary words. T004 passes, then run `pnpm -C frontend gen:api` (depends on T005).

### Frontend

- [X] T007 Add `getProduct(locale, slug)` and its types to `STORE/lib/api.ts`. Use `getPublicProduct` on the qualified route for every storefront slug, including older reserved words. Follow the other readers for React `cache`, Next tags `catalog` and `settings`, 404 → `null`, `redirectTo` and last-good-answer handling (depends on T006).
- [X] T008 Create the page frame `PDP/page.tsx` (server component: `getProduct`, `notFound()`, `permanentRedirect` on `redirectTo`, breadcrumbs, two-column layout on desktop with gallery at inline-start and info column at inline-end, one column on mobile, placeholders for the sections the stories fill), `PDP/not-found.tsx` (reuse the shop providers as `c/[slug]/not-found.tsx` does) and the `storefront.product` message group with the page's fixed words in both languages; no `loading.tsx` (same reason as 006) (depends on T007)
- [X] T009 [P] Add `PDP/_components/` with `ProductInfo.tsx` (name, short description, `Price` with compare-at and discount, `FavoriteButton`) and use it in `PDP/page.tsx` (depends on T008)

**Checkpoint**: `/ar/p/{slug}` renders name, price, breadcrumbs and favourite from the API; old slugs redirect; missing products show the not-found page.

---

## Phase 3: User Story 1 - Shopper chooses a variant and adds it to the bag (Priority: P1) 🎯 MVP

**Goal**: colour and size pickers driven by the availability map, a capped quantity stepper and the primary "أضيفي إلى الحقيبة" action with server approval before every bag update.

**Independent Test**: a dress in Black (S, M sold out) and Rose (all sizes): choosing Black shows M dashed, struck through and announced as unavailable; choosing Rose L and adding puts that variant in the bag and the header count goes up.

### Tests

- [X] T010 [P] [US1] Component tests in `PDP/_components/VariantSelector.test.tsx`: sizes without stock in the chosen colour are disabled (dashed, struck through, still visible, `aria-disabled` + "unavailable" label); a fully sold-out colour shows its slash; Add without a size highlights the size picker with "اختاري المقاس / Choose a size" and moves focus there; stepper stops at 3 for a low variant with 3 (threshold 5) and at 10 for a variant that is not low (spec FR-002a); one colour + one size hides both pickers; selection round-trips through `?color=&size=`
- [X] T011 [P] [US1] Unit tests in `STORE/lib/variants.test.ts` for the shared availability helpers (sizes for a colour, variant for a colour × size, default selection when the product has one variant)
- [X] T012 [P] [US1] E2E in `frontend/e2e/storefront-product.spec.ts` (Arabic, mobile and desktop, add to `withApi`): open a product from a category card, choose colour and size, add, see the header bag count change after approval, and reload with `?color=&size=` to keep the choice. Start with 4 pieces in the line and 6 in stock, then add 3 more and verify the error and unchanged bag count. Gallery-based fly-to-bag is verified in T024.
- [X] T063 [P] [US1] Write failing xUnit tests in `backend/tests/DarKhadija.Domain.Tests/Catalog/BagLineQuantityTests.cs` and integration tests in `API_TESTS/ValidateProductAddTests.cs`: accept quantities through the applicable limit, reject zero and invalid IDs, reject disabled, retired and unrelated variants, return 404 for hidden products, and reject a cumulative line of 7 against stock of 6 even with a valid display cap of 10. Change stock after a cached display read and verify the validation outcome uses current stock. Success and error responses carry no stock count. Cover threshold equality and the rule when the low-stock threshold is greater than 10.

### Implementation

- [X] T013 [US1] Move the availability logic out of `STORE/components/variant-picker/VariantPickerSheet.tsx` into pure helpers in `STORE/lib/variants.ts` and use them from the sheet and the product page; the 006 quick-add tests still pass (T011 passes)
- [X] T014 [P] [US1] Move `FlyToBag` and `flightFrom` out of `STORE/components/card/QuickAdd.tsx` into `STORE/components/FlyToBag.tsx` and use it from both places; 006 tests still pass
- [X] T015 [US1] Add product page URL parsers (`color`, `size` as slugs or ids, unknown values ignored) in `STORE/lib/product-params.ts` (nuqs, `shallow: true`, `history: replace`), separate from the listing parsers
- [X] T016 [US1] Build `PDP/_components/VariantSelector.tsx` (client): holds `{ colorId, sizeId, qty }` (colour and size in the URL), `ColorSwatches` and `SizePicker` from `UI/` fed by `STORE/lib/variants.ts`, `QuantityStepper` capped at the low-stock count when low and 10 otherwise, the "choose a size" highlight, pickers hidden for one colour + one size; shares the selection with the gallery and price block through a small context in `PDP/_components/selection.tsx`; no animation on pickers while interacting (T010 passes) (depends on T013, T015)
- [X] T064 [US1] Implement the Domain `BagLineQuantity` rule and the `ValidateProductAdd` use case in `APP/Storefront/Products/ValidateProductAdd.cs`. Validate positive IDs and line quantity with FluentValidation, use `VisibleToShoppers`, read the current stock and threshold from the database, and map the status and stock-count-free ProblemDetails described in plan.md. Register `POST /products/{id}/variants/validate-add` in `CatalogEndpoints.cs` as `validateProductAdd` with `Cache-Control: no-store`. Run `gen:api` once T063 passes (depends on T006, T061, T063).
- [X] T065 [US1] Add failing shop-store tests for cumulative adds, refusal and network failure leaving the line unchanged, and two tabs attempting to update one line. Extend the shared `ShopStore` add operation in `STORE/lib/shop/` to take product ID, variant ID and quantity. The browser adapter serializes the latest line read, server validation and write across tabs, commits the approved total only on success, and preserves reload and cross-tab behaviour. Route 006 card quick add through the same operation and run its regression tests (depends on T064).
- [X] T017 [US1] Build `PDP/_components/AddToBag.tsx` (client): the single primary button, calling the validated shop add from T065. Announce "أُضيفت إلى الحقيبة", update the count and play `FlyToBag` when its image is available after approval. Show localized feedback for refusal or network failure and leave the bag unchanged. Wire VariantSelector + AddToBag into the info column in `PDP/page.tsx` (T012 passes) (depends on T014, T016, T065).

**Checkpoint**: MVP. A shopper can open any product, choose a variant and add it to the bag.

---

## Phase 4: User Story 2 - Shopper sees stock status and low-stock warning (Priority: P1)

**Goal**: "متوفر / In stock", "بقي ٣ قطع فقط / Only 3 left" or "نفدت الكمية / Sold out" next to the price, kept fresh.

**Independent Test**: with threshold 5, a variant with 3 pieces shows "Only 3 left" after choosing it; before choosing, the product shows "In stock" and no count; a fully sold-out product shows a disabled "Sold out" button instead of Add.

### Tests

- [X] T018 [P] [US2] Component tests in `PDP/_components/StockBadge.test.tsx`: success "متوفر", warning with Arabic plurals for 1, 2, 3–10 and English one/other, danger "نفدت الكمية"; no count before a variant is chosen even if every variant is low; whole product sold out → Add replaced by a disabled "Sold out" button
- [X] T019 [P] [US2] Integration test in `API_TESTS/VariantAvailabilityTests.cs`: after `AdjustStock` through `AdminApi` drops a variant to 2 and another to 0, product detail returns `low` with 2 and `out` on the next read. The 006 availability route returns `inStock: true` with `lowStockCount: 2` and `inStock: false` without a count.

### Implementation

- [X] T020 [US2] Build `PDP/_components/StockBadge.tsx` and `PDP/_components/PriceBlock.tsx` (`Price lg` + `StockBadge` with `Badge` tones success/warning/danger and words, never colour alone); replace the price in `ProductInfo.tsx` with `PriceBlock` (T018 passes)
- [X] T021 [US2] Keep the stock display fresh in `PDP/_components/useLiveAvailability.ts`: TanStack Query on `getVariantAvailability` with a 60 s stale time and refetch on focus. Normalize the 006 wire format and use the refreshed variant rows in place of the initial server rows. VariantSelector, PriceBlock and AddToBag use that display map. The T064 validation call remains the authority for each add (spec Assumptions).
- [X] T022 [US2] In `AddToBag.tsx`: whole product sold out → disabled "نفدت الكمية / Sold out" button (016 replaces it with Notify me); server validation returns 404 → toast "لم يعد هذا المنتج متاحاً / This product is no longer available" and Add disabled; validation refuses the line → refresh display availability, and if the variant is now out, update the picker and ask for a size again (spec Edge Cases) (depends on T017, T021).

**Checkpoint**: stock status is right before and after choosing, and a sold-out or removed product cannot be added.

---

## Phase 5: User Story 3 - Shopper explores the gallery (Priority: P1)

**Goal**: 3:4 main image with thumbnails (vertical at inline-start on desktop, horizontal below on mobile), swipe with dots and counter, hover zoom, full-screen lightbox with pinch zoom, colour-linked images, optional video last.

**Independent Test**: on desktop, clicking a thumbnail cross-fades the main image and hovering zooms toward the pointer; on mobile, swiping changes images with dots and a counter; choosing a colour shows only its images (all when it has none); tapping opens the lightbox in the page's direction.

### Tests

- [X] T023 [P] [US3] Component tests in `UI/ProductGallery.test.tsx`: thumbnails select the main image, arrow keys move between thumbnails, counter text "٢ / ٥" in Arabic digits, video is the last item with its own control and no autoplay, lightbox opens on click and Enter and closes on Escape with focus back, reduced motion swaps zoom and cross-fade for an instant change
- [X] T024 [P] [US3] E2E in `frontend/e2e/storefront-product.spec.ts`: mobile swipe changes the counter; desktop thumbnail click; choosing a colour with linked images filters them; lightbox opens and closes; no layout shift while images load. Verify fly-to-bag uses the product image after an approved add.

### Implementation

- [X] T025 [US3] Build `UI/ProductGallery.tsx` (client, Embla main + thumbs, `aspect-[3/4]` with fixed sizes for CLS 0, first image `priority` + `sizes` for LCP, cross-fade with opacity only, desktop hover zoom with `transform-origin` at the pointer and `scale(2)`, dots + counter on mobile, logical layout so thumbnails sit at inline-start in both directions, video item) and `UI/ProductLightbox.tsx` (yet-another-react-lightbox with zoom plugin, `dir` from the page, labels passed in); export both from `frontend/packages/ui/src/index.ts` (T023 passes)
- [X] T026 [US3] Add the gallery and lightbox to `frontend/packages/ui/gallery/Shop.tsx` with sample images and a video in `gallery/sample-data.ts`, and describe them (anatomy, states, motion, RTL) in `docs/03-design-system.md`. Pass `frontend/e2e/gallery.spec.ts` before either component is integrated into the product page (depends on T025).
- [X] T027 [US3] Build `PDP/_components/Gallery.tsx` (client): images filtered by the selected colour from the selection context (fallback all), alt text in the page language, uses `StoredImage` widths; put it in the gallery column of `PDP/page.tsx` (T024 passes) (depends on T016, T017, T026).

**Checkpoint**: the gallery works on phone and desktop and follows the chosen colour.

---

## Phase 6: User Story 4 - Shopper reads details and decides (Priority: P2)

**Goal**: desktop tabs and mobile accordion for Details, Size & fit and Delivery & returns, with a size guide drawer, read-only tag chips and sharing. The Owner can save, reopen and clear both return summaries in Shipping (FR-005a).

**Independent Test**: a product in a category with a size guide shows "دليل المقاسات" which opens a drawer with the table; Delivery & returns shows the delivery range of active governorates, the Owner's return summary and a link to the returns policy; after the Owner saves a new summary, the page shows it; Share offers WhatsApp and copy link.

### Tests

- [X] T028 [P] [US4] Domain tests in `backend/tests/DarKhadija.Domain.Tests/Settings/SiteSettingsTests.cs`: return summary Arabic and English optional, trimmed, at most 300 characters each, plain text (no `<`), saved with the shipping version check
- [X] T029 [P] [US4] Integration tests in `API_TESTS/ProductDetailTests.cs`: size guide picked from the product's category, else the parent category, else the product type, else none; material, care, fit, model info, occasions and season in the page language; delivery `{ minDays, maxDays }` from active governorates only (none set → no delivery block); `returnSummary` in the page language and `returnPolicyUrl` only when the returns page is published. Verify a shipping save invalidates `settings` and the next read shows the saved values. Clear one language and verify that only its summary is removed, with the published policy link preserved.
- [X] T030 [P] [US4] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Settings/ShippingSettingsTests.cs`. Save both summaries via shipping PUT, read both in the PUT response and a fresh admin GET, clear one with explicit `null`, reopen and verify the other is preserved. Add the same round-trip to the dashboard component test in `frontend/apps/dashboard/app/[locale]/(admin)/settings/store/shipping/ShippingTab.test.tsx`. Cover Arabic RTL, English LTR, character counters, localized rejection of 301 characters and the shipping version.
- [X] T031 [P] [US4] Component tests in `PDP/_components/DetailsTabs.test.tsx` and `UI/Accordion.test.tsx`: tabs on desktop and accordion on mobile with the same three sections; a section with no content is left out; keyboard (arrow keys between tabs, Enter/Space on accordion headers, `aria-expanded`); the size guide link opens the drawer with a table that has header cells.
- [X] T067 [P] [US4] Write failing component tests in `PDP/_components/ShareButton.test.tsx`. Verify native sharing when available, WhatsApp and copy link when `navigator.share` is missing, and the localized copy announcement ("تم نسخ الرابط" in Arabic).

### Implementation

- [X] T032 [US4] Add `ReturnSummaryAr` and `ReturnSummaryEn` (optional, at most 300 characters, plain text) to `D/Settings/SiteSettings.cs` and take them in `UpdateShipping(...)` (T028 passes)
- [X] T033 [US4] Map the two columns in `SiteSettingsConfiguration` in `backend/src/DarKhadija.Infrastructure/Persistence/Configurations/SettingsConfigurations.cs` (`nvarchar(300)`, null) and add the migration `AddReturnSummary` with `dotnet ef migrations add` (see CLAUDE.md Commands) (depends on T032)
- [X] T034 [US4] Add both fields to the `UpdateShipping` command, validator and `ShippingSettings` in `APP/Settings/UpdateShipping.cs`. In `APP/Settings/GetAdminSettings.cs`, project the stored values into `AdminSettings.shipping` through `ReadAdminSettingsAsync` for both the admin GET and shipping PUT response. Keep the shipping version, audit entry and `IPublicSettingsChange`. Pass the API tests from T030 (depends on T030, T032, T033).
- [X] T035 [US4] Extend `GetProductDetail` in `APP/Storefront/Products/GetProductDetail.cs` with material, care, fit, model info, occasions, season, the size guide (category → parent category → product type, as `SizeGuide`'s doc comment says), delivery range (from `ListPublicGovernorates` rules in `APP/Settings/Governorates/Governorates.cs`, active only), `returnSummary` and `returnPolicyUrl` (only when `returns` is in `PublicSettings.publishedPages`). Regenerate the API client for both the admin and storefront contracts once T029 passes (depends on T034).
- [X] T036 [US4] Add the two summary fields to `ShippingTab.tsx` and the Zod schema in `frontend/apps/dashboard/app/[locale]/(admin)/settings/store/shipping/`, with dashboard messages in both languages. In `shipping.ts`, use `toValues` to reload both fields from the admin GET, and `toRequest` to send both summaries with the shipping version. Map each trimmed empty field to `null` independently. Pass the dashboard component tests from T030 (depends on T035).
- [X] T037 [P] [US4] Add and export `UI/Accordion.tsx` and `UI/SizeGuideTable.tsx` (scrolls internally, first column sticky at inline-start, header row with `scope`). Document and demonstrate the mobile accordion and the size guide table inside the existing Drawer in `docs/03-design-system.md` and `frontend/packages/ui/gallery/Shop.tsx` before T038.
- [X] T038 [US4] Build `PDP/_components/DetailsTabs.tsx` (`Tabs` from md up, `Accordion` below; Details: sanitised description HTML from the API only, material, care, fit, model info; Size & fit: `SizeGuideTable` + notes; Delivery & returns: "يصلكِ خلال {min}–{max} أيام", return summary, "اقرئي السياسة كاملة" link) and `PDP/_components/SizeGuideDrawer.tsx` (`Drawer` with the table, opened from a link beside the size picker) (T031 passes) (depends on T035, T037)
- [X] T039 [US4] Build `PDP/_components/ProductTags.tsx` using read-only `Chip`s with names such as "#فساتين_سهرة". Test localized labels and an inert keyboard tab order in 007. In `specs/008-search-filters-sort/spec.md`, extend the tag-search story and requirement with `/{locale}/search?tag={slug}` and exact filtering by tag slug. Record the 008 browser acceptance case that follows a product tag and checks the URL and matching results (depends on T061).
- [X] T040 [US4] Build `PDP/_components/ShareButton.tsx` with the native share sheet when `navigator.share` exists and a WhatsApp and copy-link fallback. The WhatsApp action uses the product name and canonical URL, and copying announces success. The URL stays LTR. Pass T067 before T041 integrates Share (depends on T067).
- [X] T041 [US4] Put DetailsTabs, SizeGuideDrawer, ProductTags and ShareButton into `PDP/page.tsx` with section reveals and title word reveals (Arabic by words) (depends on T038, T039, T040)

**Checkpoint**: details, size guide, delivery and returns, tags and share all work; the Owner controls the return summary.

---

## Phase 7: User Story 5 - Shopper sees the rating (Priority: P2)

**Goal**: average stars and count under the title only when the count is 3 or more. The rating input is 013's (spec Clarifications).

**Independent Test**: a product with `RatingCount` 2 shows nothing under the title and reserves no space; with count 3 and average 4.3 it shows the stars and "(٣ تقييمات)".

- [X] T042 [P] [US5] Component test in `PDP/_components/RatingSummary.test.tsx`: hidden below 3 with no empty space; count plurals in Arabic and English; stars have a text alternative ("٤٫٣ من ٥")
- [X] T043 [US5] Build `PDP/_components/RatingSummary.tsx` with `UI/Rating.tsx` and put it under the title in `ProductInfo.tsx` (T042 passes)

**Checkpoint**: the summary appears only for products with enough ratings.

---

## Phase 8: User Story 6 - Shopper continues shopping (Priority: P2)

**Goal**: "منتجات مشابهة / You may also like" (up to 12) and "شاهدتِ مؤخراً / Recently viewed" (from this device).

**Independent Test**: a dress tagged evening and satin shows similar products ranked by shared tags, then best seller, then newest, without itself and with sold-out ones last; after viewing three products, the third shows the first two under Recently viewed.

### Tests

- [X] T044 [P] [US6] Integration tests in `API_TESTS/SimilarProductsTests.cs` for `GET /products/{slug}/similar?take=12`: candidates share the category or at least one tag; order: in stock first, then more shared tags, same category, best seller, newest `PublishedAt`, and ascending product ID; current product, hidden and draft products excluded; `take` capped at 12; card shape is `ProductCardView` with only a low-stock count for low stock; product save clears it.
- [X] T045 [P] [US6] Integration tests in `API_TESTS/ProductCardsTests.cs` for `GET /products/cards?ids=`: keeps the asked order, drops unknown or hidden ids silently, refuses more than 12 ids or non-numbers with 400. With a grandfathered slug or alias named `cards` in the catalogue, verify the batch route returns the requested cards and the qualified detail route resolves the product or redirect.
- [X] T046 [P] [US6] Unit tests in `STORE/lib/recently-viewed.test.ts`: keeps the last 12 ids, newest first, no duplicates, ignores bad stored data, leaves out the current product
- [X] T066 [P] [US6] Write failing xUnit tests in `backend/tests/DarKhadija.Domain.Tests/Catalog/SimilarProductsRankerTests.cs`: exercise each ordering key in T044, including in-stock status overriding relevance and ascending ID breaking a full tie.

### Implementation

- [X] T047 [US6] Implement `D/Catalog/SimilarProductsRanker.cs` and use its order in the database query in `APP/Storefront/Products/GetSimilarProducts.cs` before taking the first 12. Use `VisibleToShoppers`, `ProductCard.ReadInOrderAsync` and a 30 minute cache under `product:{id}` and `catalog`. Add `GetProductCards(Language, ids)` (validator: 1–12 ids); map `GET /products/{slug}/similar` (`listSimilarProducts`) and `GET /products/cards` (`listProductCards`) in `CatalogEndpoints.cs`. Run `pnpm -C frontend gen:api` once T044, T045 and T066 pass (depends on T061 and all three test tasks).
- [X] T048 [US6] Add `STORE/lib/recently-viewed.ts` (the browser list, parsed as untrusted; not cart or favourites, so not in `ShopStore`) (T046 passes)
- [X] T049 [US6] Build `PDP/_components/SimilarProducts.tsx` (server, `getSimilarProducts` in `STORE/lib/api.ts`, a sideways row of `StoreProductCard` like the home rows, left out when empty) and `PDP/_components/RecentlyViewed.tsx` (client: records the current product, reads cards with TanStack Query from `GET /products/cards`, skeleton cards of fixed size so CLS stays 0, left out when empty); add both under the details in `PDP/page.tsx`; e2e in `frontend/e2e/storefront-product.spec.ts` for both rows (depends on T047, T048)

**Checkpoint**: both rows show the right products and never shift the page.

---

## Phase 9: User Story 7 - Mobile shopper always has the add button (Priority: P2)

**Goal**: on mobile, once the main Add button scrolls out of view, a sticky bar shows the price and "أضيفي إلى الحقيبة".

**Independent Test**: on a 375 px screen, scrolling past the Add button slides the bar up; scrolling back hides it; on desktop it never appears; the bar's button adds the selected variant, or scrolls to the size picker and highlights it when no size is chosen.

- [X] T050 [P] [US7] Component test in `PDP/_components/StickyAddBar.test.tsx` (mock IntersectionObserver): shows when the main button leaves the viewport, hides when it returns, hidden from md up, same disabled and sold-out states as the main button, no size → scrolls to the picker and shows the highlight; e2e in `frontend/e2e/storefront-product.spec.ts` on the mobile project
- [X] T051 [US7] Add `UI/StickyActionBar.tsx` (fixed at the block end, safe-area padding, slides with `transform` only, fades only under reduced motion), add it to the gallery and `docs/03-design-system.md`
- [X] T052 [US7] Build `PDP/_components/StickyAddBar.tsx` (client, IntersectionObserver on the main AddToBag, price + the same add action from the selection context; the main and sticky buttons are the same action, so the view still has one primary action) and add it to `PDP/page.tsx` (T050 passes) (depends on T051, T017)

**Checkpoint**: the add button is always within reach on a phone.

---

## Phase 10: SEO and structured data (FR-008)

**Purpose**: per-language metadata and rich results for every product page.

- [X] T053 [P] Tests in `PDP/metadata.test.ts`: title and description from the product's SEO fields, else name and short description; canonical and `alternates.languages` for ar and en; Open Graph image is the first image; JSON-LD `Product` with `offers` (price, `priceCurrency` EGP, availability from stock), `aggregateRating` only when the count is ≥ 3, and `BreadcrumbList`
- [X] T054 Add `createProductMetadata` to `STORE/lib/metadata.ts` and `generateMetadata` in `PDP/page.tsx`; add `PDP/_components/ProductJsonLd.tsx` typed with `schema-dts` (JSON escaped for `<`) (T053 passes); e2e checks the JSON-LD is in the HTML; check one page with the Rich Results test and record it in `quickstart.md` (SC-003)

---

## Phase 11: Polish & Cross-Cutting Concerns

- [X] T055 [P] Check the product page, size guide drawer, lightbox and sticky bar in Arabic light, then English and dark, from 320 to 1440 px in `frontend/e2e/storefront-a11y.spec.ts`: axe, keyboard through gallery, pickers, stepper, Add, tabs/accordion, drawer and lightbox (focus trapped, Escape, focus back), focus visible and hidden by nothing (including by the sticky bar), no sideways scroll; fix in `frontend/`
- [X] T056 [P] Measure on production builds with 200 products: Lighthouse mobile ≥ 90 and LCP < 2.0 s on `/ar/p/{slug}` (SC-001), CLS 0 including the rows and the sticky bar, variant change updates price and stock in < 50 ms with no network request (SC-002), page JS < 150 KB gz, p95 of `GET /products/by-slug/{slug}` < 150 ms cached and < 300 ms uncached, `/similar` and `/cards` < 300 ms; record the results in `specs/007-product-detail/quickstart.md`
- [X] T057 [P] Run `/security-review` on the branch: slug and query parameters, nothing admin-only in public answers (cost price, stock numbers above the threshold, drafts, hidden categories), only sanitised HTML rendered, redirect only to a current product slug, JSON-LD escaping, recently viewed data treated as untrusted, return summary plain text; fix findings in `backend/src/` and `frontend/apps/`
- [X] T058 [P] Verify the canonical docs updated in T061 against the implemented behaviour and the OpenAPI document, and check that the design-system entries landed before their screens. Record the 007 rules in `CLAUDE.md` (low-stock disclosure, server validation before an add, product page state in the URL, device-only recently viewed).
- [X] T059 Write `specs/007-product-detail/quickstart.md` with a manual check per story and follow it from a clean database. Document and exercise the T003 read-only preflight with legacy slug and redirect fixtures. Before rollout, inventory matching slugs in the target catalogue and verify their storefront resolution and the two collection endpoints (after T055 to T058).
- [X] T060 Show Andrew screenshots of the product page (Arabic, light, mobile and desktop, with the size guide drawer, the lightbox and the sticky bar; scale 0.5) and apply his changes (spec FR-011). 007 is not finished without his approval

---

## Dependencies & Execution Order

```text
Setup → Foundational → US1 (P1, MVP) ─┬─ US2 (P1) ───────────────┐
                                      ├─ US3 (P1) ───────────────┤
                                      ├─ US7 (P2) after US1 ─────┤
                     ├─ US4 (P2) ─────┤                          ├─ SEO → Polish → T060 (Andrew)
                     ├─ US5 (P2) ─────┤                          │
                     └─ US6 (P2) ─────┘──────────────────────────┘
```

- T061 gates all affected implementation. Within the MVP, run T063 → T064 → T065 → T017. **US2** needs US1's selection and Add action. **US3** can build the gallery components separately, then integrates them after the gallery/documentation gate T026 and the MVP Add action. **US7** uses the same validated Add action from T017. **US4**, **US5** and **US6** can start after Foundational.
- **SEO** (T053, T054) needs US5's rating data shape and is easier after US4 (page sections settled).
- **T060** waits for Andrew. Nothing depends on it, but 007 is not finished without it.
- Serialize `gen:api` in T006, T064, T035 and T047. `GetProductDetail.cs` is shared by T005 and T035. `CatalogEndpoints.cs` is shared by T006, T064 and T047. `PDP/page.tsx` is shared by T008, T017, T027, T041, T049, T052 and T054. `storefront-product.spec.ts` is shared by T012, T024, T049, T050 and T054. `AddToBag.tsx` is shared by T017 and T022.
- Within a story: failing tests first, then implementation in ID order, except tasks marked [P].

## Parallel Examples

```text
Setup:        T001, T002, T061, then T003 after T061
Foundational: T004, T062, then T005 after both
US1:          T010, T011, T012, T063, then T013 beside T014
              T064 after T063, then T065 before T017
US2:          T018, T019
US3:          T023, T024, then T025 → T026 → T027
US4:          T028, T029, T030, T031, T037, T067, then T040 after T067
US5:          T042
US6:          T044, T045, T046, T066, then T048 beside T047
US7:          T050, T051
Polish:       T055 to T058
```

## Implementation Strategy

1. **MVP**: Phases 1 to 3. Shoppers can open any product, choose a variant and add it to the bag; stop and check it on its own.
2. **Next**: US2 and US3 (stock status and gallery), which complete the P1 page.
3. **Then**: US4 (with the dashboard return summary), US5, US6 and US7, then SEO.
4. **Finish**: Polish, then Andrew's screenshot review (T060) and the pull request.

Commit after each task or small group, using Conventional Commits. Stop after each phase so the context can be cleared.
