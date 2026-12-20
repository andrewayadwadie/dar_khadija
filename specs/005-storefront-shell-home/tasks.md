# Tasks: Storefront shell and home page

**Input**: Design documents from `specs/005-storefront-shell-home/`

**Prerequisites**: plan.md, spec.md. This feature has no separate research.md, data-model.md or contracts/; "plan.md, Contracts" and so on mean the sections of plan.md.

**Tests**: Included. Constitution principle X requires them. Write each story's tests first and see them fail before implementing.

**Organization**: Tasks are grouped by user story so each story can be built and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story the task belongs to
- Paths are relative to the repository root. `STORE` means `frontend/apps/storefront`. `API_TESTS` means `backend/tests/DarKhadija.Api.IntegrationTests/Storefront`.
- Every screen task: Arabic and English messages in `frontend/packages/i18n/src/messages/`, semantic tokens, logical CSS, motion through `@dar-khadija/motion`, Arabic light checked first. The designs are `docs/design/001/storefront-home-desktop.png`, `storefront-home-mobile.png` and `storefront-menu-mobile.png`; open only the one being built, and read exact sizes from `docs/design/001/source/`.
- The hero's button is the only primary (pink) button on the home page.
- Every product or category read uses `VisibleToShoppers` in `backend/src/DarKhadija.Application/Catalog/ShopperVisibility.cs`.
- Every task that adds or changes a route ends with `gen:api` and no type errors.

---

## Phase 1: Setup

**Purpose**: a green pipeline to build on, and the designs agreed.

- [X] T001 [P] Bring over the test fix of pull request 12 (commit `eaede74`, `frontend/e2e/dashboard-admins.spec.ts`), which was merged into `004-catalog-management-3y9hir` after that branch had reached `main`, so `main` does not have it
- [X] T002 [P] Keep the `e2e-smoke` job in `.github/workflows/ci.yml` inside its time limit: it was cancelled at 10 minutes on every run since the 004 screens arrived. Find what takes the time, then raise `timeout-minutes` for that job with room for the 005 tests. Found on 2026-12-20: the tests on the real API share its data and run one at a time, 9 min 44 s on Andrew's Mac, of which `catalog-a11y` 184 s and `dashboard-two-factor` 111 s; everything else in the job is about 4 minutes. The limit is now 20. The cancel also hid two failing tests, now fixed: `settings-manager.spec.ts` still expected a Manager's picture upload to be refused (004 allows it), and `catalog-arrange.spec.ts` clicked save in the moment after a drop
- [X] T003 [P] Write `docs/design/005/README.md`: which 001 images and sources each part of 005 follows, and the differences decided in spec.md (Clarifications and Assumptions): category tiles as a managed section, rows kept together, one hero button, no eyebrow lines, no design for the desktop category menu

---

## Phase 2: Foundational (blocks all user stories)

**Purpose**: the product card data, the home endpoint and the page that draws its sections.

### Backend

- [X] T004 [P] Write failing unit tests in `backend/tests/DarKhadija.Domain.Tests/Catalog/ProductBadgesTests.cs` for the rules in plan.md (Backend design: badges): sale and percent rounded down, no sale when the old price is equal or lower, New on its last Cairo day and gone the day after, low stock against the threshold, sold out with no sellable variant, retired and inactive variants ignored, priority order
- [X] T005 Implement the badge and discount rules in `backend/src/DarKhadija.Domain/Catalog/ProductBadges.cs` (depends on T004)
- [X] T006 Write failing integration tests in `API_TESTS/HomeTests.cs`: shown sections in dashboard order, a hidden one left out, hero and promo texts, picture and button in each language, CustomerReviews and any list section with nothing in it left out, `?lang=` wins over the header, the answer follows a home settings save at once
- [X] T007 Implement `ProductCardView` and its projection in `backend/src/DarKhadija.Application/Storefront/Products/ProductCard.cs` (plan.md, Contracts: ProductCardView), used by US1, US2 and US5; write failing tests first in `API_TESTS/ProductCardTests.cs`, reading the projection from the database: at most 5 pictures in order and 4 colours with the number left over, names and alt texts in each language, badges and percent from T005, `inStock`, `hasVariants` and `defaultVariantId` with one, several and no sellable variants, and no cost price or stock number in the view (depends on T005)
- [X] T008 Implement GetHome with its cache key and tags in `backend/src/DarKhadija.Application/Storefront/Home/GetHome.cs` and `HomeViews.cs` for the sections without products (hero, promo band, newsletter), and map `GET /home` in `backend/src/DarKhadija.Api/Endpoints/Storefront/HomeEndpoints.cs` (depends on T006)

### Frontend

- [X] T009 Add `getHome` to `STORE/lib/api.ts` with the tags `home`, `catalog`, `best-sellers` and `settings`, the 25-second refresh and the last good copy; write failing tests first in `STORE/lib/api.test.ts`: per-language copies, an API failure keeps the last answer, with no answer at all the default hero comes back (depends on T008)
- [X] T010 [P] Make the heart and quick add in `frontend/packages/ui/src/components/ProductCard.tsx` appear only when `onWish` or `onAdd` is given, with failing cases first in `frontend/packages/ui/src/components/commerce.test.tsx`; pass both in the gallery so it still shows the full card
- [X] T011 Build `STORE/components/StoreProductCard.tsx`: ProductCard filled from ProductCardView, with the most important badge, rating only from 3 ratings, the stored blur preview and a link to `/p/{slug}`; write failing tests first in `STORE/components/StoreProductCard.test.tsx` (depends on T007, T010)
- [X] T012 Build the section wrapper `STORE/components/home/HomeSection.tsx` (plan.md, Frontend design) and replace the placeholder in `STORE/app/[locale]/(shop)/page.tsx` with one component per section type, unknown types skipped; add a skeleton with the final heights in `STORE/app/[locale]/(shop)/loading.tsx`; write failing tests first in `STORE/components/home/HomeSection.test.tsx`: the first section is visible without animation, a linked title uses HoverTitle (depends on T009)

**T012 implementation note**: The production build with `(shop)/loading.tsx` sent the skeleton in `<main>` and placed the hero in a hidden element that needed JavaScript. The no-JavaScript tests failed on both mobile and desktop. `STORE/components/home/HomeSkeleton.tsx` now appears while a home link in the header is pending. Direct visits receive the sections in the initial HTML.

**Checkpoint**: `/ar` draws the hero and promo texts saved in the dashboard, in dashboard order.

---

## Phase 3: User Story 1 - Shopper browses the home page by category (Priority: P1) 🎯 MVP

**Goal**: category tiles and a row per category, both in dashboard order, each leading to its category.

**Independent Test**: with categories ordered B, A, C, the home page shows tiles and rows B, A, C, each row with up to its own number of products in order, and See all opens `/c/{slug}`.

### Tests

- [X] T013 [P] [US1] Write failing integration tests in `API_TESTS/HomeCategoriesTests.cs`: rows in tree order with each category's own limit; a main category's own products first, then its children's in order; a child's row has only its own; inactive, deleted, draft and archived items never appear; an inactive child's products do not count; an empty category has no row and no tile; sold-out products keep their place; totals; the number of SQL queries does not grow with the number of categories; a reorder, a price change and a stock change show at once
- [X] T014 [P] [US1] Write failing tests for the eighth section in `backend/tests/DarKhadija.Domain.Tests/Settings/HomeSectionTests.cs` and `backend/tests/DarKhadija.Api.IntegrationTests/Settings/HomeContentTests.cs`: eight sections, CategoryTiles right after the hero, moved, hidden and retitled like the others; and that the migration keeps an order the owner had already saved, wherever the hero is in it

### Implementation

- [X] T015 [US1] Add CategoryTiles to `backend/src/DarKhadija.Domain/Settings/HomeSectionType.cs`, `HomeSection.cs` and `HomeSectionConfig.cs`, with a migration as in plan.md (Data model) in `backend/src/DarKhadija.Infrastructure/Persistence/Migrations/` (depends on T014)
- [X] T016 [US1] Add category rows and tiles to GetHome in `backend/src/DarKhadija.Application/Storefront/Home/GetHome.cs` (plan.md, Backend design: category rows) (depends on T007, T013, T015)
- [X] T017 [US1] Show Category tiles in the dashboard's home sections tab and remove "Products in each row" from Category rows, whose summary now says that each category sets its own number, in `frontend/apps/dashboard/app/[locale]/(admin)/settings/store/home-sections/HomeSectionsTab.tsx` and `home-sections.ts`; failing cases first in `HomeSectionsTab.test.tsx`, including that a save still sends the stored `itemCount` of Category rows, which the API requires; update the names in `frontend/e2e/settings-home.spec.ts` (depends on T015)
- [X] T018 [P] [US1] Build `STORE/components/home/ProductRow.tsx` (title, See all, scroll snap with 2.2 cards on mobile, 4 columns on desktop, Stagger) and `STORE/components/home/CategoryRows.tsx`; write failing tests first in `STORE/components/home/ProductRow.test.tsx`: See all address and its accessible name with the category, keyboard reach of every card, a two-line title (depends on T011, T012)
- [X] T019 [P] [US1] Build `STORE/components/home/CategoryTiles.tsx` (picture or hanger icon, name, number of products with the right plural in both languages), with failing tests first in `STORE/components/home/CategoryTiles.test.tsx` (depends on T012)
- [X] T020 [US1] Browser test in `frontend/e2e/storefront-home.spec.ts` in Arabic on mobile and desktop: three categories in a new order, tiles and rows follow it, See all goes to the right address, a row scrolls with snap and the page never scrolls sideways (depends on T016 to T019)

**Checkpoint**: MVP. A shopper can find every category from the home page.

---

## Phase 4: User Story 2 - Shopper sees best sellers (Priority: P1)

**Goal**: the flagged products in their own order, on the home page and on `/best-sellers`.

**Independent Test**: flag 10 products from several categories and order them; the section shows the first ones in that order and See all opens the whole list.

- [X] T021 [P] [US2] Write failing integration tests in `API_TESTS/BestSellersTests.cs`: the section's order and count across categories, hidden products left out, no section without best sellers; the paged list with bounded page sizes; reordering and unflagging show at once
- [X] T022 [US2] Add best sellers to `backend/src/DarKhadija.Application/Storefront/Home/GetHome.cs`, and ListBestSellers in `backend/src/DarKhadija.Application/Storefront/Products/ListBestSellers.cs` with `GET /products/best-sellers` in `backend/src/DarKhadija.Api/Endpoints/Storefront/CatalogEndpoints.cs` (depends on T021)
- [X] T023 [US2] Build `STORE/components/home/BestSellers.tsx` on ProductRow, and `STORE/app/[locale]/(shop)/best-sellers/page.tsx` with a grid of 2, 3 or 4 columns, page links, an empty state and metadata (depends on T018, T022)
- [X] T024 [US2] Add best sellers to `frontend/e2e/storefront-home.spec.ts`: order in the section, See all, second page and back (depends on T023)

**Checkpoint**: best sellers appear in dashboard order in both places.

---

## Phase 5: User Story 3 - Shopper experiences the brand through motion (Priority: P1)

**Goal**: the hero and every section move as docs/03-design-system.md §8 says, and stay still for those who ask.

**Independent Test**: scroll the home page in both languages with normal and reduced motion: animations play once, nothing shifts, reduced motion only fades.

- [ ] T025 [P] [US3] Build `frontend/packages/motion/src/ParallaxPattern.tsx` and `FlutterLogo.tsx` (plan.md, Frontend design: hero), failing tests first in `frontend/packages/motion/src/motion.test.tsx`: no transform and no loop with reduced motion, the flutter stops off screen; show both in `STORE/app/[locale]/gallery/page.tsx`
- [ ] T026 [US3] Build `STORE/components/home/Hero.tsx` as designed: dashboard title, subtitle, picture and one primary button, the logo on the pattern without a picture; the title and picture are in the first paint, the picture preloaded with high priority; failing tests first in `STORE/components/home/Hero.test.tsx` (depends on T012, T025)
- [ ] T027 [US3] Give every home section its place in the motion table of `docs/03-design-system.md` §8 in `STORE/components/home/`: curved divider, next background over the previous one, titles by words (RevealWords), body text by lines (RevealLines), cards 60 ms apart, hover on titles, links and buttons (depends on T018, T019, T023, T026)
- [ ] T028 [US3] Browser test in `frontend/e2e/storefront-motion.spec.ts`: layout shift 0 while scrolling the whole page at 390 and 1440 px, each section plays once, Arabic words are never split, reduced motion leaves no transform and no running loop, and every section is visible without JavaScript (depends on T027)

**Checkpoint**: the home page moves as designed with no layout shift.

---

## Phase 6: User Story 4 - Shopper uses the header everywhere (Priority: P1)

**Goal**: a header with the real categories that hides and returns while scrolling, with a menu on desktop and a drawer on mobile.

**Independent Test**: on any page, scroll down and up; open a category with sub-categories on desktop by mouse and by keyboard, and the drawer on mobile.

### Tests

- [ ] T029 [P] [US4] Write failing integration tests in `API_TESTS/CategoryTreeTests.cs`: dashboard order at both levels, hidden parents hide their children, totals, both languages, a category change shows at once

### Implementation

- [ ] T030 [US4] Implement ListCategoryTree in `backend/src/DarKhadija.Application/Storefront/Categories/ListCategoryTree.cs` and map `GET /categories` in `backend/src/DarKhadija.Api/Endpoints/Storefront/CatalogEndpoints.cs` (depends on T029)
- [ ] T031 [US4] Use real data in `STORE/components/Shell.tsx`: categories through a new `getCategories` in `STORE/lib/api.ts` (tag `catalog`), the announcement from the settings or no bar at all, New in to `/new` and Sale to `/search?onSale=true`; failing tests first in `STORE/lib/api.test.ts`; an API failure keeps the last menu (depends on T030)
- [ ] T032 [P] [US4] Build the desktop menu `frontend/packages/ui/src/components/CategoryMenu.tsx` (plan.md, Frontend design: category menu) with the "More" menu for categories that do not fit; failing tests first in `frontend/packages/ui/src/components/navigation.test.tsx`: hover, click, keyboard, Escape returns focus, a category without children is a plain link, long Arabic names
- [ ] T033 [US4] Move the drawer's content out of `frontend/packages/ui/src/components/Header.tsx` into `frontend/packages/ui/src/components/MobileMenu.tsx`, add sub-categories that open under their category and the favourites link from the design; failing tests first in `frontend/packages/ui/src/components/navigation.test.tsx`, after T032's cases (depends on T032)
- [ ] T034 [US4] Make `frontend/packages/ui/src/components/Header.tsx` hide on scroll down, return on scroll up and shrink, by transform only, staying while a menu is open or focus is inside; links underline from the inline start; failing tests first in `frontend/packages/ui/src/components/navigation.test.tsx` (depends on T032, T033)
- [ ] T035 [US4] Extend `frontend/e2e/storefront-shell.spec.ts`: hide and return without layout shift, the menu by mouse and keyboard, the drawer from the inline start in both languages, an announcement saved in the dashboard appears and disappears (depends on T031, T034)
- [ ] T036 [US4] Take screenshots of the desktop menu and the "More" menu (Arabic and English, light and dark), get Andrew's approval and record it in `docs/design/005/README.md` (depends on T035)

**Checkpoint**: the header works on every page with the real categories.

---

## Phase 7: User Story 5 - Shopper sees new arrivals, reviews, promo and newsletter (Priority: P2)

**Goal**: the remaining sections, and a newsletter that stores mobile numbers.

**Independent Test**: publish a product and see it first in New in; join the newsletter twice with one number and get the same thank-you, with one row stored.

### Tests

- [ ] T037 [P] [US5] Write failing tests in `API_TESTS/NewsletterTests.cs` and `backend/tests/DarKhadija.Domain.Tests/Newsletter/NewsletterSubscriberTests.cs`: a local number, `+20` and Arabic digits all store one E.164 number with language and consent time; foreign numbers and landlines get `PHONE_INVALID`; a repeat and two simultaneous joins get 204 with one row; the sixth try in a minute gets 429; the number never reaches the logs
- [ ] T038 [P] [US5] Write failing cases for New in (order, count, a product put back on sale keeps its first date) in `API_TESTS/HomeTests.cs`

### Implementation

- [ ] T039 [US5] Implement NewsletterSubscriber in `backend/src/DarKhadija.Domain/Newsletter/NewsletterSubscriber.cs` with its configuration and migration (plan.md, Data model), JoinNewsletter in `backend/src/DarKhadija.Application/Storefront/Newsletter/JoinNewsletter.cs`, and the rate-limited `POST /newsletter` in `backend/src/DarKhadija.Api/Endpoints/Storefront/NewsletterEndpoints.cs` (depends on T037)
- [ ] T040 [US5] Add New in to `backend/src/DarKhadija.Application/Storefront/Home/GetHome.cs` and build `STORE/components/home/NewIn.tsx` on ProductRow with See all to `/new` (depends on T018, T038)
- [ ] T041 [P] [US5] Build `STORE/components/home/PromoBand.tsx` as designed, hidden when it has no title, with a button that is not primary (depends on T012)
- [ ] T042 [P] [US5] Build `STORE/components/home/ReviewsCarousel.tsx` (scroll snap, previous and next buttons, position for screen readers, never moving by itself) and show it with sample reviews in `STORE/app/[locale]/gallery/page.tsx`; failing tests first in `STORE/components/home/ReviewsCarousel.test.tsx`. Nothing calls it on the home page until 013
- [ ] T043 [US5] Build `STORE/components/home/Newsletter.tsx`: one mobile field shown LTR, a fixed line that says messages arrive on WhatsApp, translated errors and the too-many-tries message, a thank-you announced to screen readers; failing tests first in `STORE/components/home/Newsletter.test.tsx`; change the dashboard's newsletter summary in `frontend/packages/i18n/src/messages/` from "mobile number or email" to mobile number only (depends on T039)
- [ ] T044 [US5] Add New in, the promo band and the newsletter (valid, repeated, wrong) to `frontend/e2e/storefront-home.spec.ts` (depends on T040, T041, T043)

**Checkpoint**: every home section works and follows the dashboard.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T045 [P] Check the home page, `/best-sellers` and the header in Arabic light, then English and dark, from 320 to 1440 px in `frontend/e2e/storefront-a11y.spec.ts`: axe, keyboard, focus hidden by neither header nor snap, no sideways scroll; fix in `frontend/`
- [ ] T046 [P] Measure on production builds with 10 categories and 200 products: Lighthouse mobile on `/ar` and `/en` (SC-001), LCP (SC-002), long tasks while scrolling (SC-003), home JavaScript against 120 KB gz, p95 of `GET /home`, `/categories` and `/products/best-sellers` against 300 ms with a cold and a warm cache, and the time from a dashboard save to the changed page; record the results in `specs/005-storefront-shell-home/quickstart.md`
- [ ] T047 [P] Run `/security-review` on the branch: newsletter input, rate limit and personal data, links and pictures from settings, nothing admin-only (cost price, stock numbers, drafts) in public answers; fix findings in `backend/src/` and `frontend/apps/storefront/`
- [ ] T048 [P] Align `docs/02-product-spec.md` (§2.1), `docs/03-design-system.md` (§9), `docs/04-architecture.md`, `docs/05-data-model.md`, `docs/06-api-contract.md` and `CLAUDE.md` with what was built
- [ ] T049 Write `specs/005-storefront-shell-home/quickstart.md` with a manual check per story, then follow it from a clean database (after T045 to T048)

---

## Dependencies & Execution Order

```text
Setup → Foundational → US1 (P1, MVP) → US2 (P1) → US3 (P1) ─┐
                     │              └─ US5 (P2) ────────────┼─ Polish
                     └─ US4 (P1) ───────────────────────────┘
```

- **US2** and **US5** use US1's ProductRow (T018). **US3** finishes the motion of the sections built in US1 and US2; sections from US5 follow the same rules as they are built. **US4** needs only Foundational.
- **T036** waits for Andrew. Nothing else depends on it, but 005 is not finished without it.
- Within a story: failing tests first, then implementation in ID order, except tasks marked [P].
- Migrations (T015, T039) change the same snapshot, and `gen:api` (T008, T015, T016, T022, T030, T039) the same generated files, so never run two of either at once. T008, T016, T022 and T040 all change GetHome.cs; T032 to T034 share one test file.

## Parallel Examples

```text
Setup:        T001, T002, T003
Foundational: T004, T006, T010
US1:          T013, T014        then  T018, T019 beside T016
US4:          T029, T032
US5:          T037, T038        then  T041, T042 beside T039
Polish:       T045 to T048
```

## Implementation Strategy

1. **MVP**: Phases 1 to 3. The home page leads to every category; stop and check it on its own.
2. **Next**: US2, then US3 for the full brand experience, and US4 for the header.
3. **Finish**: US5 and Polish, then open the pull request.

Commit after each task or small group, using Conventional Commits. Stop after each phase so the context can be cleared.
