# Tasks: Favourites and cart (guest)

**Input**: Design documents from `specs/009-favorites-cart/`

**Prerequisites**: plan.md (revised 2026-12-22), spec.md (with Clarifications 2026-12-22). There is no separate research.md, data-model.md or contracts/; "plan.md, Data", "plan.md, Contracts" and so on mean the sections of plan.md.

**Tests**: Included. Constitution principle X requires them. Write each phase's tests first and see them fail before implementing.

**Organization**: Two foundational phases put both lists on the server, then one phase per user story. US4 of the spec moved to 010 and has no tasks here.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story the task belongs to
- Paths are relative to the repository root. `STORE` means `frontend/apps/storefront`. `SHOP` means `frontend/apps/storefront/app/[locale]/(shop)`. `UI` means `frontend/packages/ui/src/components`. `D` means `backend/src/DarKhadija.Domain`. `APP` means `backend/src/DarKhadija.Application`. `INFRA` means `backend/src/DarKhadija.Infrastructure`. `API` means `backend/src/DarKhadija.Api`. `D_TESTS` means `backend/tests/DarKhadija.Domain.Tests`. `API_TESTS` means `backend/tests/DarKhadija.Api.IntegrationTests`.
- **Reuse the 003–008 building blocks**:
  - Line limit: `BagLineQuantity` in `D/Catalog/`. Visibility: `VisibleToShoppers` in `APP/Catalog/ShopperVisibility.cs`. Cards: `ProductCard.ReadInOrderAsync` in `APP/Storefront/Products/ProductCard.cs`. Shipping rule: `Governorate.ShippingFor` in `D/Settings/Governorate.cs`.
  - Redis with a Lua script and the instance prefix: `INFRA/Newsletter/NewsletterRateLimit.cs`. Cookies: `API/Auth/AdminCookies.cs`. Shopper address: `API/Middleware/SearchRateLimit.cs`. Commands that only touch Redis are `IWithoutTransaction` (`APP/Abstractions/Messaging.cs`).
  - Storefront: `ShopProvider` hooks, `QuickAdd`, `FavoriteButton`, `VariantPickerSheet`, `FlyToBag`, `SearchLauncher` (the pattern for code that loads on first use).
  - UI parts: `Drawer`, `CartItem`, `OrderSummary`, `QuantityStepper`, `Alert`, `Price`, `Skeleton`, `ProductCard`. Missing: free-shipping progress.
- Every product or variant read uses `VisibleToShoppers`. No answer carries a stock number other than the low-stock count and a reduced line's quantity; no cost price. The guest id never appears in logs, problem details or audit entries.
- Integration tests follow the existing pattern: `sealed class XTests(Backing backing) : IAsyncLifetime` with `AdminApi`, `CatalogSetup` and `Browser` from `API_TESTS/Fixtures/`.
- Every screen task: Arabic and English messages in `frontend/packages/i18n/src/messages/ar.json` and `en.json` (under `storefront`), feminine "you", plurals with `count` + formatted `shown`, semantic tokens, logical CSS, motion through `@dar-khadija/motion`, Arabic light checked first. Client message groups are passed in deliberately; `ShopFrame` sends only the ones it lists.
- There is no design image (spec Assumptions): build from design-system parts; open no design image. A new or changed part goes into `UI/`, `frontend/packages/ui/gallery/` and `docs/03-design-system.md` before a page uses it.
- Every task that adds or changes a route ends with `pnpm -C frontend gen:api` and no type errors. A new e2e spec that needs the API is added to `withApi` in `frontend/playwright.config.ts`.

---

## Phase 1: Setup

- [X] T001 Align the canonical docs with spec.md and plan.md before code (constitution XII): `docs/02-product-spec.md` §2.6 (guest lists in 009, accounts and merge in 010, notices, "shipping from", no cookies), `docs/04-architecture.md` (Redis key contents, guest cookie and new-guest limit, `ShopStore` server adapter, remove Zustand and the "until 009" text), `docs/05-data-model.md` (Favorite, Cart and CartItem arrive in 010, `PriceSeen`; the Redis shapes of plan.md, Data), `docs/06-api-contract.md` (plan.md, Contracts and errors; remove `validate-add` and `GET /favorites/ids`)

---

## Phase 2: Foundational, server lists (blocks everything)

**Goal**: a guest's bag and favourites are kept in Redis and every write is checked by the server.

### Tests

- [X] T002 [P] Write failing unit tests in `D_TESTS/Shopping/CartLimitsTests.cs`: 30 lines, 200 favourites, a line total over 10 is `CART_LIMIT_QUANTITY` whatever the stock, a total above the stock is `OUT_OF_STOCK` with no number
- [X] T003 [P] Write failing integration tests in `API_TESTS/Shopping/GuestIdentityTests.cs`: a read without a cookie sets none and creates no key; the first write sets `guest_id` with the flags of plan.md; a bad value counts as no cookie; a write and `GET /shopper` extend the cookie and both keys to 30 days; an expired guest gets empty lists; the new-guest limit answers 429 `RATE_LIMITED`, also for invented ids, while a guest with stored lists is not limited; two shoppers behind a trusted proxy have separate limits, and `X-Forwarded-For` from an untrusted one is ignored; the id is in no log line
- [X] T004 [P] Write failing integration tests in `API_TESTS/Shopping/CartWriteTests.cs`: add, add again (summed), 409 and 404 codes of plan.md for add, a refusal leaves the line as it was and names no stock number, the 31st line, two adds at once keep both pieces, hidden product and inactive or retired variant, 503 while Redis is down (`TcpForwarder`)
- [X] T005 [P] Write failing integration tests in `API_TESTS/Shopping/FavoriteWriteTests.cs`: save and remove are repeatable, a hidden product is 404, the 201st is `FAVORITES_LIMIT`, a product hidden later leaves `GET /shopper` and returns when it is shown again
- [X] T006 [P] Write failing integration tests in `API_TESTS/Shopping/ImportListsTests.cs`: copies both lists, sending twice changes nothing, the larger quantity wins, lines are capped by stock and limits, unknown, hidden and sold-out ones are dropped, a body with bad ids or over 16 KB is refused

### Implementation

- [X] T007 [P] Implement `D/Shopping/ShopperId.cs`, `CartLine.cs`, `CartLimits.cs` and `ShoppingErrors.cs`, with `BagLineQuantity` as the line rule (T002)
- [X] T008 Define `APP/Abstractions/ICartStore.cs`, `IFavoritesStore.cs` and `IShopper.cs` (plan.md, Data) and implement `INFRA/Shopping/RedisCartStore.cs` and `RedisFavoritesStore.cs`: the line script with the expected quantity and the line count, 30-day expiry on writes and on the state read; a lost connection becomes `SERVICE_UNAVAILABLE` (after T007)
- [X] T009 Move the shopper-address rule out of `API/Middleware/SearchRateLimit.cs` into `API/Middleware/ShopperAddress.cs` and use it in both places; implement `API/Shopping/GuestCookie.cs`, `API/Shopping/GuestWriteFilter.cs` and `INFRA/Shopping/NewGuestLimit.cs` (100 per 10 minutes, setting `Shopping:NewGuestsPer10Minutes`); read `ForwardedHeaders:TrustedNetworks` in `API/Program.cs` (plan.md, Behind a proxy) (after T008)
- [X] T010 Implement `AddToCart`, `SaveFavorite`, `RemoveFavorite` and `GetShopperState` in `APP/Storefront/Shopping/` with validators, and map them in `CartEndpoints.cs`, `FavoritesEndpoints.cs` and `ShopperEndpoints.cs` in `API/Endpoints/Storefront/` with `no-store`, small body limits, and the write filter on add and save only (after T009)
- [X] T011 Implement `ImportLists` in `APP/Storefront/Shopping/ImportLists.cs` and map `POST /shopper/import` with the write filter; run `gen:api` (after T010)

**Checkpoint**: both lists work through the API. The shop still uses the browser copy.

---

## Phase 3: Foundational, the shop uses the server lists (blocks US1, US2, US3, US5)

**Goal**: hearts, quick add, the product page and the header counts work as before, now from the server.

**Independent Test**: heart two products and add one in a fresh browser, reload, then close and reopen it: both counts are still there. Do the same with a 006 browser copy: it is taken over once.

### Tests

- [X] T012 [P] Write failing tests in `STORE/lib/shop/serverShopStore.test.ts`: state is read once per load and on focus; a heart changes at once and rolls back with a reason when it fails; an add waits for the server and maps every error code to its `AddOutcome`; adds from one page queue; with cookies off nothing is sent and the outcome is `noCookies`; a failed first read shows no counts and is tried again on focus
- [X] T013 [P] Write failing tests in `STORE/lib/shop/handOver.test.ts`: a valid `dk-shop` entry is sent once and removed only after a good answer; a broken entry is removed without a call; no entry means no call
- [X] T014 [P] Extend `STORE/components/card/QuickAdd.test.tsx`, `FavoriteButton.test.tsx` and the product page's `StickyAddBar.test.tsx`: messages for `full`, `noCookies`, the favourites limit and a failed heart
- [X] T015 [P] Write failing e2e tests in `frontend/e2e/storefront-bag.spec.ts` (add it to `withApi`): heart and add survive a reload and a new page in the same browser, the header counts agree, a 006 copy is taken over once, blocked cookies show the message; raise the new-guest setting for the browser tests

### Implementation

- [X] T016 Extend `STORE/lib/shop/shopStore.ts` (outcomes `full` and `noCookies`, the reason a heart failed) and implement `STORE/lib/shop/serverShopStore.ts` (after T012)
- [X] T017 Implement `STORE/lib/shop/handOver.ts` with the untrusted-data checks of `localShopStore.ts` (send `favorites` in the order the entry has them, oldest first; the API expects that), switch `STORE/lib/shop/ShopProvider.tsx` to the server store, and delete `localShopStore.ts`, `validateLine.ts` and their tests (after T016)
- [X] T018 Show the new messages in `STORE/components/card/QuickAdd.tsx`, `STORE/components/card/FavoriteButton.tsx` and `SHOP/p/[slug]/_components/AddToBag.tsx`; one shared toast for hearts, loaded only when needed (after T017)
- [X] T019 Remove `APP/Storefront/Products/ValidateProductAdd.cs`, its endpoint and body record in `API/Endpoints/Storefront/CatalogEndpoints.cs` and `API_TESTS/Storefront/ValidateProductAddTests.cs`, once T004 covers its cases; run `gen:api`; cap the stepper at 10 for a low variant too (`lineLimit` in `STORE/lib/variants.ts` and `BagLineQuantity.Limit`): with a low-stock setting above 10 they still allow the low count, which the bag now refuses with `CART_LIMIT_QUANTITY`; in the same change correct the 006 and 007 rules in `CLAUDE.md` (the server owns the lists, `validate-add` is gone); weigh the product page against 265 KB gz and cut before going on if it is over (after T018)

**Checkpoint**: nothing looks different, but the lists follow the cookie and not the browser's storage.

---

## Phase 4: User Story 1 - Guest builds a cart (Priority: P1) 🎯 MVP

**Goal**: she opens the bag as a drawer or a page, changes quantities and removes items.

**Independent Test**: add two variants, open the drawer, raise one and remove the other, open `/ar/cart`, close the browser and reopen: the bag is as she left it.

### Tests

- [X] T020 [P] [US1] Write failing unit tests in `D_TESTS/Shopping/CartPricingTests.cs`: line totals, subtotal and count, newest line first, the stepper's end is the low-stock count or 10, an empty bag
- [X] T021 [P] [US1] Write failing integration tests in `API_TESTS/Shopping/CartReadTests.cs`: names, colour and size in the asked language, current price, PATCH sets the total and refuses above stock without a number, PATCH on a missing line is `CART_LINE_NOT_FOUND`, DELETE is repeatable, neither creates a guest without a cookie, `no-store`, no cost or stock number
- [X] T022 [P] [US1] Write failing tests in `frontend/packages/ui/src/components/commerce.test.tsx`: `CartItem` with a link, a busy state and an unavailable state (no stepper, only Remove); `OrderSummary` without a total and without a button
- [X] T023 [P] [US1] Write failing tests in `STORE/components/cart/CartView.test.tsx` and `CartLauncher.test.tsx`: loading, empty, error with retry, quick stepper taps become one call, a refused quantity goes back with a message, removing moves the focus to a sensible place and is announced; the icon opens the drawer on a plain click, stays a link otherwise and on `/cart`
- [X] T024 [US1] Add failing e2e tests to `frontend/e2e/storefront-bag.spec.ts`: the independent test above on mobile and desktop, an add does not open the drawer, the bag icon works as a link without JavaScript

### Implementation

- [X] T025 [US1] Implement `D/Shopping/CartPricing.cs` and `PricedCart.cs` for available lines (T020)
- [X] T026 [US1] Implement `GetCart`, `UpdateCartLine` and `RemoveCartLine` in `APP/Storefront/Shopping/` and map them in `API/Endpoints/Storefront/CartEndpoints.cs`; run `gen:api` (after T025)
- [X] T027 [P] [US1] Extend `UI/CartItem.tsx` and `UI/OrderSummary.tsx`, with gallery samples in `frontend/packages/ui/gallery/Shop.tsx` and entries in `docs/03-design-system.md` (T022)
- [X] T028 [US1] Add `cart.update` and `cart.remove` to `STORE/lib/shop/shopStore.ts` and `serverShopStore.ts` (with tests in `serverShopStore.test.ts`: joined stepper taps, roll back with a reason, the header's count follows the bag's `itemsCount`), then build `STORE/lib/shop/useCart.ts` and `CartView.tsx`, `CartLineRow.tsx` and `CartTotals.tsx` in `STORE/components/cart/` (after T026, T027)
- [X] T029 [US1] Build `STORE/components/cart/CartDrawer.tsx` and `CartLauncher.tsx` (code loads on first use; one primary button "عرض الحقيبة / View bag") and wire them into `STORE/components/ShopHeader.tsx` and `UI/Header.tsx`, keeping `data-cart-target` and the count's motion (after T028)
- [X] T030 [US1] Build `SHOP/cart/page.tsx`: prebuilt frame, skeleton of the same height, sticky summary on desktop, empty state leading to `/new`, not indexed; weigh the home and product pages again (after T028, T029)

**Checkpoint**: MVP. A guest can fill, change and keep a bag.

---

## Phase 5: User Story 2 - Guest keeps favourites (Priority: P1)

**Goal**: `/favorites` lists what she saved and moves it to the bag.

**Independent Test**: heart 3 products, open `/ar/favorites` and see them newest first; move one with sizes to the bag through the picker; remove another; one that sold out shows "Notify me".

### Tests

- [X] T031 [P] [US2] Write failing integration tests in `API_TESTS/Shopping/FavoriteListTests.cs`: newest first, paging and totals, current price and availability, hidden products left out of items and total, the asked language, empty without a cookie
- [X] T032 [P] [US2] Write failing tests in `STORE/components/favorites/FavoritesView.test.tsx`: loading, empty, error, more pages, un-hearting takes the card away and moves the focus, "Move to bag" removes the favourite only after a successful add, a sold-out card has "Notify me"
- [X] T033 [P] [US2] Write failing e2e tests in `frontend/e2e/storefront-favorites.spec.ts` (add it to `withApi`): the independent test above

### Implementation

- [X] T034 [US2] Implement `APP/Storefront/Shopping/ListFavorites.cs` with `ProductCard.ReadInOrderAsync` and map `GET /favorites`; run `gen:api` (after T031)
- [X] T035 [US2] Give `STORE/components/card/QuickAdd.tsx` a label and an "added" callback instead of copying it, and build `MoveToBag.tsx` and `FavoritesView.tsx` in `STORE/components/favorites/` (after T034)
- [X] T036 [US2] Build `SHOP/favorites/page.tsx`: prebuilt frame, skeleton, empty state leading to `/new`, not indexed (after T035)

---

## Phase 6: User Story 3 - Cart stays honest (Priority: P1)

**Goal**: anything that changed since she added it is said on its line, and the subtotal uses current values.

**Independent Test**: with items in the bag, an admin changes a price, lowers a stock and archives a product; open the bag and see one notice on each line and a correct subtotal; refresh on focus keeps the notices; close the drawer and reopen: the price and quantity notices are gone, the unavailable line is still there.

### Tests

- [ ] T037 [P] [US3] Extend `D_TESTS/Shopping/CartPricingTests.cs`: every warning alone and together, price up and down, reduced from 2 to 1 and from 9 to 7, sold out against unavailable, both outside the subtotal but inside the count
- [ ] T038 [P] [US3] Write failing integration tests in `API_TESTS/Shopping/CartNoticesTests.cs`: reading twice gives the same warnings and writes nothing; `POST /cart/seen` ends the price and quantity ones, except on a line whose price or stock changed again after it was shown; an add from a card does not end one; changing a line ends its own; archived product, retired variant, deleted category; a line comes back when the product is shown again; no cookie gives 204 and creates nothing
- [ ] T039 [P] [US3] Extend `STORE/components/cart/CartView.test.tsx`: the text of each notice, an unavailable line has only Remove, "seen" is sent once with the shown values on closing the drawer and on leaving the page, never on a refresh or without notices
- [ ] T040 [US3] Add the independent test above to `frontend/e2e/storefront-bag.spec.ts`

### Implementation

- [ ] T041 [US3] Add the warnings to `D/Shopping/CartPricing.cs` and `CartWarning.cs`, and `MarkCartSeen` in `APP/Storefront/Shopping/` with its endpoint; run `gen:api` (after T037, T038)
- [ ] T042 [US3] Show the notices in `STORE/components/cart/CartLineRow.tsx`, announce them once when the bag opens, and send "seen" from `CartDrawer.tsx` and the bag page (after T041)

---

## Phase 7: User Story 5 - Shipping and free-shipping progress (Priority: P2)

**Goal**: the bag says from what fee shipping starts and how far she is from free shipping.

**Independent Test**: fees of 50, 70 and 90 and a threshold of 1,500: at 1,300 the bag says "from EGP 50" and "200 more"; at exactly 1,500 it says free.

### Tests

- [ ] T043 [P] [US5] Write failing unit tests in `D_TESTS/Shopping/ShippingEstimateTests.cs`: lowest active fee, none active, exactly the threshold, no threshold, empty bag, unavailable lines do not count
- [ ] T044 [P] [US5] Write failing integration tests in `API_TESTS/Shopping/CartShippingTests.cs`: a change of fees or threshold in the dashboard shows on the next read
- [ ] T045 [P] [US5] Write failing tests in `frontend/packages/ui/src/components/commerce.test.tsx` and `STORE/components/cart/CartTotals.test.tsx`: the progress bar's role and value text, the reached state, "calculated at checkout" with no active governorate

### Implementation

- [ ] T046 [US5] Implement `D/Shopping/ShippingEstimate.cs`, sharing the threshold comparison with `D/Settings/Governorate.cs`, and add it to `GetCart`; run `gen:api` (after T043, T044)
- [ ] T047 [P] [US5] Add `UI/FreeShippingProgress.tsx` with a gallery sample and an entry in `docs/03-design-system.md` (T045)
- [ ] T048 [US5] Show both in `STORE/components/cart/CartTotals.tsx` for the drawer and the page, and add the case to `frontend/e2e/storefront-bag.spec.ts` (after T046, T047)

---

## Phase 8: Polish & Cross-Cutting

- [ ] T049 [P] Measure SC-001 with an opt-in test in `API_TESTS/Shopping/CartSpeedTests.cs` (skipped unless `CART_SPEED=1`): add p95 under 150 ms with 30 lines in the bag and 20,000 products
- [ ] T050 [P] Add the drawer, `/cart` and `/favorites` to `frontend/e2e/storefront-a11y.spec.ts`: Arabic and English, light and dark, keyboard only, focus returns to the bag icon
- [ ] T051 [P] Check motion in `frontend/e2e/storefront-motion.spec.ts`: the drawer slides and only fades under reduced motion, removing a line and the skeletons cause no layout shift
- [ ] T052 Weigh the pages a last time against 265 KB gz and write `specs/009-favorites-cart/quickstart.md`: how to try each story, the settings (`ForwardedHeaders:TrustedNetworks` as a launch requirement), the results of T049 and the weights
- [ ] T053 [P] Add the 009 rules to `CLAUDE.md` (T019 already corrected 006 and 007; reading never writes, stock and price only through `CartPricing`, the guest id is never logged) and re-check that `docs/02`, `docs/04`, `docs/05` and `docs/06` match what was built
- [ ] T054 Run every check once: `dotnet build backend`, `dotnet test backend`, `pnpm -C frontend lint`, `typecheck`, `test`, `build`, `e2e`; fix what fails
- [ ] T055 Show Andrew screenshots of the drawer, `/cart` with notices, the empty bag and `/favorites` (Arabic, light, mobile and desktop, scale 0.5) and apply the changes Andrew asks for (constitution V). 009 is not finished without this approval

---

## Dependencies & Execution Order

```text
Setup → Server lists → Shop uses them ─┬─ US1 (P1, MVP) ─┬─ US3 (P1) ─┐
                                       │                 └─ US5 (P2) ─┼─ Polish → T055 (Andrew)
                                       └─ US2 (P1) ───────────────────┘
```

- **US2** needs Phase 3 only. **US3** and **US5** need `CartPricing`, `GetCart` and the bag view from US1.
- Serialize `gen:api` in T011, T019, T026, T034, T041 and T046.
- Shared files: `serverShopStore.ts` (T016, T028), `CartEndpoints.cs` (T010, T026, T041), `CartPricing.cs` (T025, T041), `CartTotals.tsx` (T028, T048), `CartLineRow.tsx` (T028, T042), `QuickAdd.tsx` (T018, T035), `commerce.test.tsx` (T022, T045), `storefront-bag.spec.ts` (T015, T024, T040, T048), `ar.json` and `en.json` (every screen task).
- Within a phase: failing tests first, then implementation in ID order, except tasks marked [P].

## Parallel Examples

```text
Server lists: T002 to T006
Shop:         T012 to T015
US1:          T020 to T023, then T027 beside T025
US2:          T031 to T033
US3:          T037 to T039
US5:          T043 to T045, then T047 beside T046
Polish:       T049, T050, T051
```

## Implementation Strategy

1. **MVP**: Phases 1 to 4. A guest can fill, change and keep a bag; stop and check it on its own.
2. **Next**: US2 and US3, which complete the P1 scope.
3. **Then**: US5.
4. **Finish**: Polish, then Andrew's screenshot review (T055) and the pull request.

Commit after each task or small group, using Conventional Commits. Stop after each phase so the context can be cleared.
