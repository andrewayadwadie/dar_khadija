# Tasks: Ratings, reviews moderation and "آراء عملائنا"

**Input**: Design documents from `specs/013-reviews-moderation/`

**Prerequisites**: plan.md (revised 2026-12-25), spec.md (with Clarifications 2026-12-25). There is no separate research.md, data-model.md or contracts/; "plan.md, Data", "plan.md, Contracts" and so on mean the sections of plan.md.

**Tests**: Included. Constitution principle X requires them. Write each phase's tests first and see them fail before implementing.

**Organization**: One foundational phase for the rating table and the review's rules, then the user stories. US1 is split into server, screens and account ties, and US2 into server and screens, to keep each phase reviewable.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story of spec.md that the task belongs to
- Paths are relative to the repository root. `STORE` means `frontend/apps/storefront`. `PDP` means `frontend/apps/storefront/app/[locale]/(shop)/p/[slug]`. `DASH` means `frontend/apps/dashboard`. `INBOX` means `frontend/apps/dashboard/app/[locale]/(admin)/reviews`. `UI` means `frontend/packages/ui/src/components`. `D` means `backend/src/DarKhadija.Domain`. `APP` means `backend/src/DarKhadija.Application`. `INFRA` means `backend/src/DarKhadija.Infrastructure`. `API` means `backend/src/DarKhadija.Api`. `D_TESTS` means `backend/tests/DarKhadija.Domain.Tests`. `API_TESTS` means `backend/tests/DarKhadija.Api.IntegrationTests`.
- **Reuse the 002–012 building blocks**:
  - Shoppers: `ShopperId`, `IShopper.Keep`, `ICurrentCustomer` (`Id`, `Ip`), `.ForShopper().StartsGuests()`, `ICustomerLocks`, `GuestMerge`; `SaveFavorite` as the pattern of a first write by a new guest.
  - Limits: `CouponTryLimits` as the pattern of a Redis counter, `CustomerKeys` for hashed keys, `CouponErrors.TooManyTries` for a refusal with a waiting time.
  - Locks: `CouponLocks` and `VariantLock` (many rows in id order, lock first, read second).
  - Public reads: `VisibleToShoppers`, `ReadVisibleSectionsAsync`, `ProductTags.Of`, `PublicChangesDecorator`; `ChangeOrderStatus` as the pattern of tags that the handler sets.
  - Admin: `MapAdminGroup`, `RequirePermission`, `RowVersion()`, `ToPageAsync`, `ValidPage`; `BulkProductsResult` as the pattern of an answer with skipped rows.
  - Dashboard: `coupons/` (list, filters, columns), `ProductList.tsx` with `BulkBar.tsx`, `DataTable`, `useDialogState` with `Drawer`, `SearchPicker` and `ProductPicker`, `WriteError.tsx`, `use-error-text`.
  - Storefront: `FilterButton.tsx` (import on first press), `serverShopStore.ts` (`inTurn`), `sendWithRenewal`, `useRefusalText` (waiting time), `createListingMetadata`, `OrderList.tsx` with `useOrders`, `FavoritesView.tsx` (focus after removing), `accountPage.tsx`, `fakeShopApi.ts`.
- **Locks** are always taken in the order customer, order, variants, coupon, product rating (several by product id). Every write to a review locks its product's rating row first and goes through `ReviewDesk`.
- Stars are counted only in `ReviewDesk`, always from the reviews themselves, never by adding or subtracting one.
- Comments, names, internal notes, internet addresses and guest ids never appear in logs, problem details, cache keys, audit values or addresses (URLs). The limit's keys are hashed.
- Integration tests follow the existing pattern: `sealed class XTests(Backing backing) : IAsyncLifetime` with `AdminApi`, `FakeClock`, `Shopper`, `Buyer`, `OrderSetup`, `CatalogSetup` and `StorefrontSpy`. Every new admin route gets a row in `API_TESTS/Admins/EndpointPolicyTests.cs`, and every one that is not a GET also in `API_TESTS/Auditing/WriteRoutesTests.cs`, in the task that adds the route.
- Every screen task: Arabic and English messages in `frontend/packages/i18n/src/messages/ar.json` and `en.json`, feminine "you", no exclamation marks, semantic tokens, logical CSS, `<bdi>` around names, `dir="auto"` on comments, motion through `@dar-khadija/motion`, Arabic light checked first.
- There is no design image (spec Assumptions): build from design-system parts; open no design image. A new part goes into `UI/`, `frontend/packages/ui/gallery/` and `docs/03-design-system.md` before a page uses it.
- The API client is generated with `pnpm -C frontend gen:api` in the tasks that say "run `gen:api`". A new e2e spec that needs the API is added to `withApi` in `frontend/playwright.config.ts` and to a part in `.github/workflows/ci.yml` (and left out of the part "rest" when another part has it).

---

## Phase 1: Setup

- [X] T001 Write `docs/design/013/README.md` after the model of `docs/design/012/README.md`: no design image exists (spec Assumptions, constitution V exception); for the rating block, the home section, `/reviews`, My reviews, the rating card of a delivered order, the reviews inbox with its drawer and the count in the menu: the existing parts each reuses, the new parts of `packages/ui` (`StarInput`, `RatingBars`), the states of the rating block (closed, loading, form, refused, thanks, already rated), status colours, the proposed Arabic and English words (block, form, refusals, states of her review, badge, inbox, result of a bulk decision, the new home-section hint, the account-deletion warning), and the screenshot approval in T055. Docs 02, 04, 05 and 06 already match plan.md

---

## Phase 2: Foundational, ratings in a table of their own and the review's rules (blocks everything)

**Goal**: products keep their rating in `ProductRatings`, and the server knows what a review is, how it is signed and what counts. No route yet; the shop looks the same.

### Tests

- [X] T002 [P] Write failing unit tests in `D_TESTS/Reviews/ReviewTests.cs`: every event of plan.md, Rules (sent, sent again with the same, another or no comment, decided, featured, joined to an account, erased) from every status, `Counts`, and that a customer's edit replaces a guest number by her name
- [X] T003 [P] Write failing unit tests in `D_TESTS/Reviews/ReviewCommentTests.cs` and `D_TESTS/Common/PlainTextTests.cs`: 1,000 and 1,001 characters, spaces only, line ends and more than two empty lines, control characters, HTML kept as text; links of every kind in plan.md refused also between Arabic words and in capitals; no link: "nice.Thanks", "4.5", "…", "ق.م"
- [X] T004 [P] Write failing unit tests in `D_TESTS/Reviews/ReviewNameTests.cs` (two and four words, one word, "المصري" → م, "عبد الرحمن محمد", "أم كلثوم", Latin names, numbers 42 and 12345 in both languages, no name), `ProductRatingTests.cs` (average to two places, all of one star, none, replacing) and `GuestKeyTests.cs` (same id same key, 32 bytes, `ToString` never shows the id)
- [X] T005 [P] Write failing integration tests in `API_TESTS/Reviews/ProductRatingTableTests.cs`: a new product and every product from before the migration has a rating row; changing it leaves the product's `RowVersion` and `UpdatedAt` alone, so an open editor still saves; the check constraints of plan.md refuse each wrong row

### Implementation

- [X] T006 Take `PlainText` out of `D/Orders/OrderNote.cs` into `D/Common/PlainText.cs` (`OrderNote` uses it, its tests stay as they are); implement `ReviewComment`, `ReviewName`, `GuestKey`, `ReviewStatus`, `Review` and `ReviewErrors` in `D/Reviews/`, with `IAuditedForAdmins`, `[AuditedWithoutValue]` and `[NotAudited]` as in plan.md, Data (T002, T003, T004)
- [X] T007 Implement `StarCounts` and `ProductRating` in `D/Reviews/`; in `D/Catalog/Product.cs` replace `RatingAverage` and `RatingCount` by `Rating`, made in `Product.Create` (T004)
- [X] T008 Map both tables, the sequence `ReviewGuestNumbers`, indexes and check constraints in `INFRA/Persistence/Configurations/ReviewConfigurations.cs`, change `CatalogConfigurations.cs`, add the sets to `IAppDbContext`, and create the migration `Reviews`, which adds a rating row for every existing product (T005, T006, T007)
- [X] T009 Read `product.Rating` instead of the old columns in `ProductCard.cs`, `ListProducts.cs`, `ProductSelection.cs`, `GetProductFacets.cs` and `GetProductDetail.cs` under `APP/Storefront/Products/`; add `stars` to `ProductRating` in the product detail and raise the version in its cache key; change the seeding in `API_TESTS/Storefront/ProductListSortTests.cs`, `API_TESTS/Search/SearchSpeedTests.cs` and `API_TESTS/Fixtures/FilterShop.cs`. The tests of 006 and 008 pass unchanged otherwise (T008)
- [X] T010 Run `SearchSpeedTests` alone with `SEARCH_SPEED=1` and compare with `specs/008-search-filters-sort/quickstart.md`; add or change an index of `ProductRatings` only if a limit is missed (T009). Result, 25 Dec 2026: every limit is met except the filter counts, p95 301 ms against 300, measured twice. The code from before this phase took 333 ms on the same day, so ratings are not the cause and an index of `ProductRatings` would not help; the counts now read the well-rated products once instead of joining them in every read (321 ms before). Andrew accepted the miss for now
- [X] T011 [P] Add the tag `reviews` to `CacheTags` in `APP/Abstractions/IPublicChange.cs` and to `STORE/lib/tags.ts` with its test

**Checkpoint**: `dotnet test backend` is green, cards and filters behave as before, and nothing can be rated yet.

---

## Phase 3: User Story 1, server - Shopper rates a product (Priority: P1)

**Goal**: a guest or a customer sends, reads, changes and deletes her review through the API, and the product's figures are right at once.

**Independent Test**: `PUT /products/{id}/my-review` as a guest with 4 stars and a comment: the stored count is 1, the average 4.00, the review Pending with number 1.

### Tests

- [X] T012 [P] [US1] Write failing integration tests in `API_TESTS/Reviews/SendReviewTests.cs`: guest and customer; a new guest gets one cookie; the same number for her second product; sending again changes the one row (same comment, another, none, and after a decline that the test sets in the database, because deciding comes with T038); the name of a customer; `REVIEW_COMMENT_HAS_LINK` and too long text cost no try; hidden, archived and deleted product 404; `dk_session` without a session 401; a blocked customer refused; deleting, also twice and for a hidden product; reading before and after; no comment, name or address in the logs
- [X] T013 [P] [US1] Write failing integration tests in `API_TESTS/Reviews/ReviewLimitTests.cs`: 5 an hour per guest, 20 a day per customer, 30 an hour per address over many guests, IPv6 by /64, `Retry-After`, each window ending with `FakeClock`, and hashed keys
- [X] T014 [P] [US1] Write failing integration tests in `API_TESTS/Reviews/RatingCountTests.cs`: stars, change and delete in the figures, and a review sent again after a decline; the tags of plan.md for a product with 0, 2, 3 and 4 ratings and for an approved comment (`StorefrontSpy`; the tests decide through `ReviewDesk` until T036 brings the routes); a race of 20 shoppers on one product and of one shopper with herself, held as in `CouponRaceTests.cs` (seen failing once without the lock); a random run of all events after which every product's row equals its reviews (SC-003, extended by T028 and T036)

### Implementation

- [X] T015 [P] [US1] Implement `IRatingLocks` with `RatingLocks` and `IGuestNumbers` with `GuestNumbers` in `INFRA/Reviews/`, and write the lock order with the product rating last into the comments of `ICouponLocks.cs` and `IOrderLocks.cs`
- [X] T016 [P] [US1] Implement `IReviewLimits`, `ReviewLimits` (one script, a window per counter) and `ReviewSettings` (section `Reviews`, checked at start) in `INFRA/Reviews/`, with the defaults in `API/appsettings.json` (T013)
- [X] T017 [US1] Implement `ReviewDesk` (lock, change, save, count again, tags) and `ReviewSelection` (`WhichCount`, `WhichArePublished`, `WithVerified`) in `APP/Reviews/`, with a test that `Review.Counts` and `Review.IsPublished` agree with the queries (T014, T015)
- [X] T018 [US1] Implement `GetMyReview`, `SendReview` (`IWithoutTransaction`, `IPublicChange`) and `DeleteMyReview` with their validators in `APP/Reviews/Storefront/` and their routes in `API/Endpoints/Storefront/ReviewsEndpoints.cs`; run `gen:api` (T012, T016, T017)

**Checkpoint**: the API takes reviews. Not for release: a deleted account would leave its comments until Phase 5.

---

## Phase 4: User Story 1, screens - The rating block (Priority: P1)

**Goal**: on the product page she rates, comments, changes and deletes.

**Independent Test**: at 390 px in Arabic, rate a product as a guest with the keyboard only, reload, open the block and see the same stars.

### Tests

- [X] T019 [P] [US1] Write failing component tests in `UI/StarInput.test.tsx` (radio group, names in both languages, arrow keys by the eye in RTL and LTR, hover, error) and `UI/RatingBars.test.tsx` (words of each row, no ratings, bar from the start edge)
- [X] T020 [P] [US1] Write failing component tests in `PDP/_components/RateLauncher.test.tsx` and `RatingForm.test.tsx`: import on the first press and for `#rate`, retry after a failed import; stars required; counter; each refusal of plan.md keeps the text, with the waiting time; the name above the button for a customer, a guest with and without a number; thanks takes the focus; already rated; delete asks first; calls wait their turn in the shop's queue

### Implementation

- [X] T021 [P] [US1] Build `StarInput` and `RatingBars` in `UI/`, export them, add them to `frontend/packages/ui/gallery/Forms.tsx` and `Shop.tsx`, `frontend/e2e/gallery.spec.ts` and `docs/03-design-system.md` (T019)
- [X] T022 [US1] Let other calls use the queue of `STORE/lib/shop/serverShopStore.ts` (`inTurn` in a module of its own, no other change on pages that do not rate), with its test
- [X] T023 [US1] Build `RateProduct` (server, `id="rate"`, scroll margin, average and `RatingBars` from 3 ratings on), `RateLauncher` and `RatingForm` in `PDP/_components/`, `useReviewErrorText` in `STORE/components/reviews/`, place the block before `SimilarProducts` in `PDP/page.tsx`, with the motion of plan.md, and its texts in `ProductMessages.tsx` (T018, T020, T021, T022)
- [X] T024 [US1] Weigh the product page as in `specs/012-coupons/quickstart.md`: at most 265 KB gzipped, `RatingForm` and `StarInput` not in the first load; no layout shift when the form opens. Over the limit: cut shared script first, as in 007, and stop to ask Andrew before raising it (T023). Result, 25 Dec 2026: 264.3 KB (263.9 before), the form is not in the first load, and nothing moves when it opens
- [X] T025 [US1] Write `frontend/e2e/storefront-reviews.spec.ts` with a guest who rates with a comment, reloads, changes the stars, deletes; add it to `withApi`, and the three limits of `Reviews` raised in the e2e job of `.github/workflows/ci.yml` (T023)

**Checkpoint**: a guest rates from the page. Stop and look at it in Arabic light.

---

## Phase 5: User Story 1, account ties - Sign-in, deleted account, delivered order (Priority: P1)

**Goal**: her reviews follow her into the account, leave with it, and her delivered order invites her to rate.

**Independent Test**: rate as a guest, sign in, open the product: the review is hers and still signed "عميلة ٠٠٤٢". Delete the account: the count stays, no text column of the database has her words.

### Tests

- [X] T026 [P] [US1] Write failing integration tests in `API_TESTS/Reviews/ReviewMergeTests.cs`: sign-in and registration; no double, a newer guest review, a newer account review; status, number and featuring kept (Approved, Declined and featured set in the database); her name after the next edit; figures and tags; a retried transaction moves them once
- [X] T027 [P] [US1] Extend `API_TESTS/Customers/DeleteAccountTests.cs`: her comment, name and an internal note in the search over every text column and her rows in `RowsOfAsync`; Pending, Approved, featured and Declined reviews; the figures unchanged; the tags; registering again and rating the same product
- [X] T028 [P] [US1] Write failing integration tests in `API_TESTS/Orders/RateOrderTests.cs`: `toRate` in every status, a returned line, two sizes of one product once, a hidden product, her stars after rating; `isVerified` before delivery, after it and after a full return. Add merge and account deletion to the random run of T014

### Implementation

- [X] T029 [US1] Implement `ReviewMerge` in `APP/Reviews/` and call it as the last step of `GuestMerge.ApplyAsync`, also when the bag and favourites are empty, with its tags in the answer; make `VerifyCode` and `Register` an `IPublicChange` with the tags the handler sets (T026)
- [X] T030 [US1] Erase her reviews in `APP/Customers/Profile/DeleteAccount.cs` through `ReviewDesk` after her orders, and make it an `IPublicChange`; name reviews in `account.deletion.warning` under `storefront` in `ar.json` and `en.json` (T027)
- [X] T031 [US1] Add `toRate` to `MyOrderView` in `APP/Orders/Customer/GetMyOrder.cs` and to the answer of `CancelMyOrder`; run `gen:api` (T028)
- [X] T032 [US1] Build `RateOrderCard` in `STORE/components/account/` with its component test and show it under the lines in `OrderDetail.tsx`: the link to `/p/{slug}#rate`, or her stars with "تعديل" (T031)
- [X] T033 [US1] Extend `frontend/e2e/storefront-reviews.spec.ts`: a helper in `frontend/e2e/support/orders.ts` brings an order to Delivered; the customer opens the form from her order and rates; a guest rates, signs in and still sees her review. Run `CustomerSpeedTests` alone with `CUSTOMER_SPEED=1` (T029, T032). Result: p95 47 ms for registering and 25 ms for signing in with full lists, limit 300 ms

**Checkpoint**: US1 is complete.

---

## Phase 6: User Story 2, server - Admin moderates comments (Priority: P1)

**Goal**: the inbox, decisions for one and many, featuring and notes through the API.

**Independent Test**: three Pending comments: approve one, decline one; the declined one's stars are out of the average, both have an audit entry.

### Tests

- [X] T034 [P] [US2] Write failing integration tests in `API_TESTS/Reviews/ReviewInboxTests.cs`: each filter and their combination, `withComment` true by default, a deleted and a hidden product, a deleted account, no guest key or customer id beyond what plan.md names, counts with and without `withComment`, pages
- [X] T035 [P] [US2] Write failing integration tests in `API_TESTS/Reviews/ModerateReviewTests.cs`: 20 at once, 100 and 101; an old version, a review deleted meanwhile and Pending without a comment are skipped with their code while the rest change; leaving Approved ends featuring; featuring only Approved with a comment; notes; tags; one audit entry per review without its text; OrdersStaff refused; a shopper who changes her text while a decision waits for the lock
- [X] T036 [US2] Add decisions to the random run of T014 in `API_TESTS/Reviews/RatingCountTests.cs`

### Implementation

- [X] T037 [US2] Implement `ListReviewsForAdmins` and `CountReviews` with their validators in `APP/Reviews/Admin/` (T034)
- [X] T038 [US2] Implement `SetReviewStatus`, `FeatureReview` and `SaveReviewNote` with their validators in `APP/Reviews/Admin/` through `ReviewDesk` (T035, T036)
- [X] T039 [US2] Map the five routes in `API/Endpoints/Admin/ReviewsEndpoints.cs` with their rows in `EndpointPolicyTests.cs` and `WriteRoutesTests.cs`; run `gen:api` (T037, T038)

---

## Phase 7: User Story 2, screens - The inbox (Priority: P1)

**Goal**: the admin works through the pending comments in the dashboard.

**Independent Test**: 50 pending reviews: select, approve and decline them all in under 5 minutes (SC-002).

- [X] T040 [P] [US2] Write failing component tests in `INBOX/ReviewList.test.tsx`, `BulkBar.test.tsx`, `ReviewDrawer.test.tsx` and `DASH/components/Sidebar.test.tsx`: 50 a page, filters in the address, the counts with and without the filter "with comment", the result with skipped reviews, focus after a row leaves, read-only without `reviews.write`, a conflict in the drawer, the count only with `reviews.read`
- [X] T041 [US2] Build `page.tsx`, `ReviewList.tsx`, `filters.ts`, `columns.tsx`, `BulkBar.tsx` and `reviews.ts` in `INBOX/` (T039, T040)
- [X] T042 [US2] Build `INBOX/ReviewDrawer.tsx` with the whole comment, the three decisions, featuring and the note (T041)
- [X] T043 [US2] Show the number of Pending reviews in `DASH/components/Sidebar.tsx` and `SidebarLink.tsx`, asked every 60 seconds and after each decision; add the entity `Review` with its texts to `settings/audit-log/` and the new hint of the reviews section to `settings/store/home-sections/` (T041)
- [X] T044 [US2] Write `frontend/e2e/dashboard-reviews.spec.ts`: filter, approve one, feature, note, a text that changed meanwhile, and 50 pending reviews decided from one page with two bulk decisions, timed against SC-002; add it to `withApi` (T042, T043)

**Checkpoint**: every comment can be decided.

---

## Phase 8: User Story 3 - "What our customers say" (Priority: P1) 🎯 MVP

**Goal**: approved comments on the home page and on `/reviews`.

**Independent Test**: with 13 approved reviews and no account, `/ar/reviews` shows 12, Load more shows the last one, and the home section shows the featured ones first.

### Tests

- [ ] T045 [P] [US3] Write failing integration tests in `API_TESTS/Reviews/PublicReviewsTests.cs`: 12 a page, order, star filter, only Approved with a comment and a visible product, both languages, the overall figures over all counting ratings and independent of the filter; `GET /home` with 0, 2 and 13 featured, the fill of 4 and 5 stars, the item count, hidden when empty; approved, un-approved and changed reviews on the next read; nothing personal beyond the public name
- [ ] T046 [P] [US3] Write failing component tests in `STORE/components/reviews/ReviewCard.test.tsx`, `ReviewList.test.tsx` and `STORE/components/home/ReviewsCarousel.test.tsx`, change `HomeSection.test.tsx` (the section is no longer skipped), and cover `use-load-more.ts` by the existing tests of `LoadMore`

### Implementation

- [ ] T047 [US3] Implement `ListReviews` with its validator in `APP/Reviews/Storefront/` and its route, and the reviews of `APP/Storefront/Home/GetHome.cs` and `HomeViews.cs`; run `gen:api` (T045)
- [ ] T048 [US3] Build `ReviewCard`, use it in `ReviewsCarousel`, wire `CustomerReviews` in `STORE/components/home/HomeSections.tsx` with its texts and a title that links to `/reviews`; `STORE/lib/api.ts` keeps working for a prebuilt page without an API (T046, T047)
- [ ] T049 [US3] Take `use-load-more.ts` out of `STORE/components/listing/LoadMore.tsx`, build `STORE/app/[locale]/(shop)/reviews/page.tsx` with `ReviewList` (pages 1 to n for `?page=n`, at most 5), `StarFilter`, metadata, empty and error states, and link it in the footer of `STORE/components/Shell.tsx` (T046, T047)
- [ ] T050 [US3] Extend `frontend/e2e/storefront-reviews.spec.ts`: guest sends → admin approves → `/ar/reviews` and home within a minute → set back to Pending → gone; Load more without JavaScript. Weigh home and `/reviews` (T048, T049)

**Checkpoint**: all P1 stories work together. This is the MVP; stop and check it on its own.

---

## Phase 9: User Story 4 - Customer sees her reviews (Priority: P3)

**Goal**: `/account/reviews` with each review's state, changing and deleting.

**Independent Test**: a customer with a Pending, an Approved, a Declined and a stars-only review sees four rows with the right words and deletes one with the keyboard.

- [ ] T051 [US4] Write failing integration tests in `API_TESTS/Reviews/MyReviewsTests.cs` (only hers, order, the four states, no note or moderator, a hidden product without a slug, 401 without a session); implement `ListMyReviews` with its validator in `APP/Reviews/Storefront/` and map `GET /me/reviews` in `API/Endpoints/Storefront/ReviewsEndpoints.cs`; run `gen:api`
- [ ] T052 [US4] Write failing component tests in `STORE/components/reviews/MyReviewList.test.tsx` (states, empty, delete asks first and moves the focus to the neighbour) and change `STORE/components/account/AccountFrame.test.tsx`; build `STORE/app/[locale]/(shop)/account/reviews/page.tsx` and `MyReviewList.tsx`, add the tab in `AccountFrame.tsx` and the texts in `STORE/app/[locale]/(shop)/account/layout.tsx` (T051)
- [ ] T053 [US4] Extend `frontend/e2e/storefront-reviews.spec.ts` with My reviews (states, change through the product page, delete with the keyboard) and change the list of tabs in `frontend/e2e/storefront-account.spec.ts` (T052)

---

## Phase 10: Polish & Cross-Cutting

- [ ] T054 [P] Write `API_TESTS/Reviews/ReviewSpeedTests.cs` (`REVIEW_SPEED=1`, alone): 10,000 reviews, 500 of one product, sending, `/reviews` uncached, the inbox and the home query against SC-004. Add the rating block, `/reviews`, My reviews and the inbox to the axe and keyboard specs (320 to 1440 px, both languages and colours), and give them a CI part if a job would pass 15 minutes
- [ ] T055 Write `specs/013-reviews-moderation/quickstart.md` with the checks, times and page weights; run all backend, unit, browser and gallery tests; check the time of every backend and e2e part in `.github/workflows/ci.yml` and split one that comes near its 15 minutes, changing "rest" with it; add the rules of reviews to `CLAUDE.md` (lock order, `ReviewDesk`, `ProductRatings`, tag `reviews`, personal data, `REVIEW_SPEED`); take screenshots of every screen named in the spec's Assumptions (Arabic, light, mobile and desktop) for Andrew's approval

---

## Dependencies & Execution Order

```text
Setup → Foundational → US1 server ─┬→ US1 screens → US1 account ties ─┬→ US4 ─┐
                                   ├→ US2 server → US2 screens ───────┼───────┼→ Polish → T055 (Andrew)
                                   └→ US3 (MVP with US1 and US2) ─────┘───────┘
```

- **US2** and **US3** need `ReviewDesk` and `ReviewSelection` (T017). Their integration tests make reviews through the API of US1; the e2e of US3 uses the inbox routes of US2 (T039). **US4** needs T018 for deleting and T023 for changing.
- Do not release before Phase 5 is finished: until then a deleted account would leave its comments. The API goes out before the storefront (plan.md, Release notes).
- Serialize `gen:api` in T018, T031, T039, T047 and T051. T009 changes the product detail's answer and is generated with T018. There is one migration (T008); a later change of the tables goes into it while the branch is not merged.
- Shared files: `RatingCountTests.cs` (T014, T028, T036), `ReviewSelection.cs` (T017, T047), `storefront-reviews.spec.ts` (T025, T033, T050, T053), `Storefront/ReviewsEndpoints.cs` (T018, T047, T051), `docs/03-design-system.md` (T021), `ar.json` and `en.json` (every screen task).
- Within a phase: failing tests first, then implementation in ID order, except tasks marked [P].

## Parallel Examples

```text
Foundational: T002 to T005; T011 beside T006 to T010
US1 server:   T012 to T014; then T015 beside T016
US1 screens:  T019, T020; then T021 beside T022
US1 account:  T026 to T028
US2 server:   T034, T035
US3:          T045, T046; then T048 before T049 (both touch ReviewCard)
```

## Implementation Strategy

1. **MVP**: Phases 1 to 8, all P1 stories. Look at the block after Phase 4 and at the whole after Phase 8.
2. **Next**: US4.
3. **Finish**: Polish, then Andrew's screenshot review (T055) and the pull request.

Commit after each task or small group, using Conventional Commits. Stop after each phase so the context can be cleared.
