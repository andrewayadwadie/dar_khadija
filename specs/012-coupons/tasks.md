# Tasks: Coupons (discount codes) managed from the dashboard

**Input**: Design documents from `specs/012-coupons/`

**Prerequisites**: plan.md (revised 2026-12-23), spec.md (with Clarifications 2026-12-23). There is no separate research.md, data-model.md or contracts/; "plan.md, Data", "plan.md, Contracts" and so on mean the sections of plan.md.

**Tests**: Included. Constitution principle X requires them. Write each phase's tests first and see them fail before implementing.

**Organization**: One foundational phase for the coupon and its rules, then the user stories. US2 and US3 are split into a server phase and a screen phase to keep each reviewable. US2 covers the bag; applying at checkout comes with US3, because it needs the quote.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story of spec.md that the task belongs to
- Paths are relative to the repository root. `STORE` means `frontend/apps/storefront`. `DASH` means `frontend/apps/dashboard`. `COUPONS` means `frontend/apps/dashboard/app/[locale]/(admin)/coupons`. `UI` means `frontend/packages/ui/src/components`. `D` means `backend/src/DarKhadija.Domain`. `APP` means `backend/src/DarKhadija.Application`. `INFRA` means `backend/src/DarKhadija.Infrastructure`. `API` means `backend/src/DarKhadija.Api`. `D_TESTS` means `backend/tests/DarKhadija.Domain.Tests`. `API_TESTS` means `backend/tests/DarKhadija.Api.IntegrationTests`.
- **Reuse the 002–011 building blocks**:
  - Money and bag: `CartPricing`, `CartView`, `ShippingEstimate`, `Governorate.ShippingFor`, `CheckoutQuote`, `SeenQuote`, `GuestMerge`, `RequestShopper`, `ForShopper()`.
  - Orders: `Order`, `OrderLocks` (lock first, read second), `OrderSelection`, `CsvWriter`, `ExportOrders` (audited export, `EXPORT_TOO_LARGE`), `CairoTime`, `IClock`.
  - Admin: `MapAdminGroup`, `RequirePermission`, `RowVersion()`, `ToPageAsync`, `ValidPage`; `ProductStore.ForChangeAsync` as the pattern of a change with a version; `OtpLimits` as the pattern of a counter with an end from `IClock`.
  - Dashboard: `ProductList.tsx` with `filters.ts` and `columns.tsx`, `DataTable`, `StickyBar`, `use-settings-form`, `Conflict`, `BilingualFields`, `ActiveSwitch` of `Categories.tsx`, `CopyButton`, `cairo-time`, `use-error-text`, `useCategoryChoices`.
  - Storefront: `useCart`, `CartTotals`, `OrderSummary` (`promo`, tone `discount`), `Chip` with `onRemove`, `fakeShopApi.ts`, `accountPage.tsx`.
- Locks are always taken in the order customer, order, variants, coupon.
- A coupon is judged only in `CouponCheck`, its uses are counted only in `CouponUses`, and nothing about it is read through a cache.
- Customers' names and phones never appear in logs, problem details, cache keys, audit values or addresses (URLs). The try counters use hashed addresses.
- Integration tests follow the existing pattern: `sealed class XTests(Backing backing) : IAsyncLifetime` with `AdminApi`, `FakeClock`, `Shopper`, `Buyer`, `OrderDesk`, `OrderSetup` and `CatalogSetup`. Every new admin route gets a row in `API_TESTS/Admins/EndpointPolicyTests.cs`, and every one that is not a GET also in `API_TESTS/Auditing/WriteRoutesTests.cs`, in the task that adds the route.
- Every screen task: Arabic and English messages in `frontend/packages/i18n/src/messages/ar.json` and `en.json`, feminine "you", no exclamation marks, semantic tokens, logical CSS, codes LTR, `<bdi>` around names, motion through `@dar-khadija/motion`, Arabic light checked first.
- There is no design image (spec Assumptions): build from design-system parts; open no design image. A new part goes into `UI/`, `frontend/packages/ui/gallery/` and `docs/03-design-system.md` before a page uses it.
- The API client is generated with `pnpm -C frontend gen:api` in the tasks that say "run `gen:api`". A new e2e spec that needs the API is added to `withApi` in `frontend/playwright.config.ts` and to a part in `.github/workflows/ci.yml`.

---

## Phase 1: Setup

- [X] T001 Write `docs/design/012/README.md`: no design image exists (spec Assumptions, constitution V exception); for each new screen and for what changes on the bag drawer, bag page, checkout, confirmation, her order, the dashboard order page, its return and delivery dialogs and the two printouts, the existing parts it reuses, the new parts of `packages/ui` (`BarChart`, `SearchPicker`), what is built from existing parts (`CouponField`, `CategoryPicker`, `ProductPicker`, `CustomerPicker`), the proposed Arabic and English words of the types, statuses and reasons, and the screenshot approval in T060. Docs 02, 04, 05 and 06 already match plan.md

---

## Phase 2: Foundational, the coupon and its rules (blocks everything)

**Goal**: the server knows what a coupon is, whether it fits a bag and what it gives, and can store it. No route yet.

### Tests

- [X] T002 [P] Write failing unit tests in `D_TESTS/Promotions/CouponCodeTests.cs`: cleaning (capitals, spaces, direction marks, Arabic-Indic and Persian digits, long dashes), 3 to 30 characters of `A–Z 0–9 -`, generated codes with their prefix and without 0, O, 1, I, L
- [X] T003 [P] Write failing unit tests in `D_TESTS/Promotions/CouponTests.cs`: the value of each type (whole percentage 1 to 100, whole pounds over 0, none for free shipping), a maximum only for a percentage, end after start, limits over 0, a scope with nothing chosen refused, titles and descriptions in both languages or neither; one code or a prefix of 2 to 15 characters with 1 to 1,000 codes and then no usage limit, their number fixed afterwards; the locks of a used coupon (code, type, a limit below its uses), an archived one cannot change; the status for every combination, the first of Archived, Disabled, Expired, Exhausted, Scheduled, Active, also exactly at start and end, and Exhausted for a batch once every code was used
- [X] T004 [P] Write failing table-driven tests in `D_TESTS/Promotions/CouponCheckTests.cs`: every reason of plan.md, Judging, and their order; both sides of each boundary; scope by category, parent category and product, excluded products, sale items left out; the minimums over the whole bag but only lines that can be bought; free delivery already; the three customer rules, and `checkedAtCheckout` for a guest; the per-customer limit over all codes of a batch, and a used code of a batch
- [X] T005 [P] Write failing unit tests in `D_TESTS/Promotions/DiscountTests.cs`. Amounts: 15% of 333 → 50, the maximum and the eligible subtotal as caps, a fixed amount above the eligible subtotal, 100%. Shares that are whole pounds, add up exactly, never pass their line and give the rest to the largest lines; amounts with piastres; many random bags (SC-003a)

### Implementation

- [X] T006 Implement `CouponCode`, `CouponTerms`, `Coupon` (with its codes and chosen customers), `CouponType`, `CouponScope`, `CouponStatus`, `CouponProblem` and `CouponErrors` in `D/Promotions/` (T002, T003)
- [X] T007 Add `LineProduct` to `D/Shopping/PricedCart.cs` (`PricedLine.Product`, `CartOffer.Product`, both optional so that the tests of 009 and 011 compile) and fill it in `D/Shopping/CartPricing.cs`, `APP/Storefront/Shopping/CartView.cs` and `VariantsShoppersSee()`; correct the names and comments in `D/Settings/Governorate.cs` and `APP/Settings/GetPublicSettings.cs` that say the threshold looks at the amount after discounts, the hint `freeShippingHint` of the shipping settings in `ar.json` and `en.json` (words in `docs/design/012/README.md`), and scenario 2 of shipping in `specs/003-site-settings-content/spec.md`
- [X] T008 Implement `CouponCheck`, `CouponUsage`, `CouponResult` and `DiscountShares` in `D/Promotions/` (T004, T005, after T006, T007)
- [X] T009 [P] Add the optional `Remaining` to `D/Common/Error.cs`, `API/Middleware/Problem.cs`, `API/Middleware/ApiErrors.cs` and `frontend/packages/api-client/src/errors.ts`, with a case in `API_TESTS/ErrorShapeTests.cs`
- [X] T010 Add the coupon columns to `D/Orders/Order.cs`, `OrderItem.cs` and `D/Shopping/Cart.cs`; `CouponConfigurations.cs` in `INFRA/Persistence/Configurations/`, the changed `OrderConfigurations.cs` and `CustomerListConfigurations.cs`, the `DbSet`s in `APP/Abstractions/IAppDbContext.cs` and `INFRA/Persistence/AppDbContext.cs`, `COUPON_CODE_TAKEN` in `INFRA/ExceptionTranslator.cs`, and the migration `Coupons` with every table, index and check of plan.md, Data (after T006). Orders placed before it have no discount
- [X] T011 Add `ICouponLocks` with `INFRA/Promotions/CouponLocks.cs` (lock first, read second), and `CouponUses.cs`, `CouponChecks.cs` and `CouponSelection.cs` in `APP/Promotions/`; integration tests in `API_TESTS/Promotions/CouponTablesTests.cs` for the checks, the unique code over coupons and batches, the lock, the count of uses with cancelled and returned orders, and that `CouponSelection` and `Coupon.StatusAt` agree on every status (after T008, T010)

**Checkpoint**: all backend tests pass, and nothing in the shop has changed.

---

## Phase 3: User Story 1 - Admin creates a coupon (Priority: P1)

**Goal**: she fills in the form, saves, and sees the coupon with its status in the list.

**Independent Test**: create `EID20` (20%, at most 300 EGP, minimum 1,000, 1 to 5 April, 500 uses, 1 per customer); it is Scheduled before 1 April and Active during it.

### Tests

- [X] T012 [P] [US1] Write failing integration tests in `API_TESTS/Promotions/ManageCouponsTests.cs`: creating with every field, each refusal of spec US1 with its field, a code taken in another case and by an archived coupon, a free generated code, the list with status and search by name and code, one audit entry with the id lists, OrdersStaff refused
- [X] T013 [P] [US1] Write failing tests for the form in `COUPONS/CouponForm.test.tsx` and `coupon-form.test.ts`: the rules of T003 with their texts, fields that appear with the type and the scope, Generate, Cairo time in both directions, the sentence of `CouponSummary` in Arabic and English for each type

### Implementation

- [X] T014 [US1] Implement `CreateCoupon`, `GetCoupon`, `ListCoupons` (status, search and newest first; figures come in T045) and `NewCouponCode` in `APP/Promotions/Admin/` with `API/Endpoints/Admin/CouponsEndpoints.cs`; run `gen:api` (T012)
- [X] T015 [P] [US1] Build `UI/SearchPicker.tsx` (a search field, its results, the chosen ones as removable chips; keyboard and screen reader; it knows nothing about what it searches) with its test, its gallery entry, its name in `frontend/e2e/gallery.spec.ts` and `docs/03-design-system.md`. On it `ProductPicker.tsx` over `GET /admin/products`, and beside it `CategoryPicker.tsx` from existing `Checkbox`es as "Parent › Child", both in `DASH/components/pickers/` with their tests
- [X] T016 [US1] Build `CouponForm.tsx`, `coupon-form.ts`, `CouponSummary.tsx` and `new/page.tsx` in `COUPONS/`, with the coupon names of types and statuses in `frontend/packages/i18n` (T013, after T014, T015)
- [X] T017 [US1] Build the list, `COUPONS/page.tsx`, `CouponList.tsx`, `filters.ts` and `columns.tsx`: code with `CopyButton`, name, discount in words, status badge, validity, uses and limit, search and status chips, empty state (after T014)
- [X] T018 [US1] Add the texts and field formats of `Coupon` to the audit log (`DASH/app/[locale]/(admin)/settings/audit-log/filters.ts`, `use-entry-texts.ts` and its test, `dashboard.audit` messages) and write `frontend/e2e/dashboard-coupons.spec.ts`: she creates a coupon in Arabic and finds it in the list

**Checkpoint**: US1 works alone. Codes exist, and the shop does not take them yet.

---

## Phase 4: User Story 2, server - Shopper applies a coupon in the bag (Priority: P1)

**Goal**: the bag keeps a code, and every read says what it gives or why it waits.

### Tests

- [X] T019 [P] [US2] Write failing integration tests in `API_TESTS/Shopping/CartCouponTests.cs`, for a guest and a customer: applying each type, every reason with `remaining`, a refusal that leaves the older code, another code that replaces it, removing; a coupon that waits after a change, after switching off and after its end, and comes back; reading writes nothing; an empty bag answers `CART_EMPTY` also for an unknown code; the free-shipping progress does not move with a discount
- [X] T020 [P] [US2] Write failing integration tests in `API_TESTS/Shopping/CouponTryLimitTests.cs`: 10 unknown codes, then `RATE_LIMITED` with `retryAfter`, also for a right code; free again after 10 minutes; other refusals do not count; 100 per address over many guests; the keys hold no plain address
- [X] T021 [P] [US2] Extend `API_TESTS/Customers/GuestMergeTests.cs`: the guest's code replaces the account's, also without lines; the account's stays when the guest has none; a customer rule that a guest could not see makes the code wait after signing in

### Implementation

- [X] T022 [US2] Change `ICartStore.ReadAsync` to `StoredCart` and add `SaveCouponAsync` in `APP/Abstractions/ICartStore.cs`, `INFRA/Shopping/RedisCartStore.cs`, `SqlCartStore.cs` and `ShopperCartStore.cs`, with every caller (`CartView`, `MarkCartSeen`, `GetCheckout`, `PlaceOrder`, `GuestMerge`)
- [X] T023 [US2] Judge the code in `CartView.ReadAsync` and add `discount`, `discountedSubtotal` and `coupon` to the answer (T019, after T022)
- [X] T024 [US2] Implement `ICouponTryLimits` with `INFRA/Promotions/CouponTryLimits.cs`, and `ApplyCoupon` and `RemoveCoupon` in `APP/Promotions/Storefront/` with their routes in `API/Endpoints/Storefront/CartEndpoints.cs`; run `gen:api` (T019, T020, after T023)
- [X] T025 [US2] Carry the code through `GuestSnapshot`, `GuestMerge.ApplyAsync` and `IGuestLists` with `INFRA/Shopping/GuestLists.cs` (T021, after T022)

**Checkpoint**: the bag's answers are complete; the screens still ignore the coupon.

---

## Phase 5: User Story 2, screens - Shopper applies a coupon in the bag (Priority: P1)

**Independent Test**: with a 1,500 EGP bag she applies `EID20`: discount 300, after the discount 1,200; she removes it and the subtotal is back.

### Tests

- [X] T026 [P] [US2] Write failing component tests in `STORE/components/coupon/CouponField.test.tsx`: closed and open, Apply sends the typed text once, a refusal under the field that is announced while the text stays, a chip with the public title, removing, waiting with its reason, the guest's note, every reason with a text in both languages (SC-004). Extend `CartTotals.test.tsx`, `CartView.test.tsx` and `fakeShopApi.ts`
- [X] T027 [P] [US2] Extend `frontend/e2e/storefront-bag.spec.ts` (Arabic, mobile and desktop): apply in the drawer, see the same on the bag page after a reload, lower a quantity until the coupon waits and raise it until it is back, a wrong code, keyboard only

### Implementation

- [X] T028 [US2] Let `UI/OrderSummary.tsx` take a node as label with its own key, so a code can stand in a `<bdi dir="ltr">`; update its gallery entry and `docs/03-design-system.md` (coupon field, waiting coupon)
- [X] T029 [US2] Add `applyCoupon` and `removeCoupon` to `STORE/lib/shop/shopStore.ts` and `serverShopStore.ts` on top of `changeLine`, and to `useCart.ts`, where `settling` covers them; weigh the product page (at most 265 KB gz)
- [X] T030 [US2] Build `CouponField.tsx` and `useCouponText.ts` in `STORE/components/coupon/` and put them with the discount lines into `STORE/components/cart/CartTotals.tsx` and `CartView.tsx`; check the sticky totals of the drawer on a small phone with the keyboard open (T026, T027, after T028, T029)

**Checkpoint**: she sees the discount in the bag. **Do not release before Phase 7**: an order would still cost the full price.

---

## Phase 6: User Story 3, server - The order takes the discount and counts the use (Priority: P1)

**Goal**: an order is placed with exactly the discount she saw, and no limit is ever passed.

### Tests

- [X] T031 [P] [US3] Extend `D_TESTS/Shopping/CheckoutQuoteTests.cs` and `SeenQuoteTests.cs`: the total with each type, a waived fee, the threshold before and the maximum after the discount, a waiting coupon costs nothing, a total of 0, and a free-shipping coupon with and without a governorate; a coupon she saw that now gives nothing → its reason, another discount or one she did not see → `COUPON_CHANGED`, and pieces, lines and unit prices are still told first
- [X] T032 [P] [US3] Extend `D_TESTS/Orders/OrderTests.cs`: placing copies the coupon and the shares, also for an order of 0 EGP; returning one line of the 2 × 600 EGP order at 20% takes off 480, returning the last one leaves 0; another governorate keeps the discount and a free-shipping coupon keeps delivery free, with the waived fee changed
- [X] T033 [P] [US3] Write failing integration tests in `API_TESTS/Orders/OrderCouponTests.cs`: checkout and placing with each type, the code leaves the bag when it was used and stays when it waited; switched off, expired or used up between checkout and placing → the reason, edited to a smaller or larger value → `COUPON_CHANGED`, each time nothing saved, and the same key works after confirming; cancelling by her and by staff gives the use back, returning does not; editing the coupon later changes no order; the amounts on her order, the staff's order, the print data and the CSV; deleting the account removes her from the chosen customers
- [X] T034 [P] [US3] Write failing race tests in `API_TESTS/Orders/CouponRaceTests.cs`: 20 buyers for a coupon with one use → one order with the discount; one customer with two orders at once and a limit of 1 → one; an admin who switches the coupon off meanwhile

### Implementation

- [X] T035 [US3] Take `CouponCheck` into `CheckoutQuote.For` and `discount` and `couponCode` into `SeenQuote` (T031)
- [X] T036 [US3] Fill the coupon and the shares in `Order.Place`, and count the discount in `ReturnLines`, `QuoteDelivery` and `CorrectDelivery` (T032, after T035)
- [X] T037 [US3] Judge the coupon in `APP/Checkout/GetCheckout.cs`; in `PlaceOrder.cs` lock it after the variants, judge it again, and take a used code out of the bag (T033, T034, after T036)
- [X] T038 [US3] Add the discount to `GetMyOrder`, `GetOrder`, `GetOrderPrint` and `ExportOrders`, and delete her `CouponCustomers` rows in `APP/Customers/Profile/DeleteAccount.cs`; run `gen:api` and make the storefront, the dashboard and the e2e helpers compile with the new `seen` (T033, after T037)

**Checkpoint**: SC-003 holds in the race tests, and all tests of 011 pass unchanged except for `seen`.

---

## Phase 7: User Story 3, screens - Checkout and orders show the discount (Priority: P1) 🎯 MVP

**Independent Test**: she orders 1,500 EGP with `EID20`, pays 1,200 and the shipping fee, and the same amounts are on the confirmation, her order, the dashboard, the invoice and the slip.

### Tests

- [X] T039 [P] [US3] Extend the tests of `STORE/components/checkout/CheckoutView.test.tsx`, `OrderPlaced` and `STORE/components/account/OrderDetail`: apply and remove at checkout reads the quote again, `seen` carries what is shown, every coupon refusal has its own text and shows the new total, free shipping by a coupon. In `DASH`, the tests of `OrderView`, `ReturnDialog` (480 in the example) and `PrintedOrder`

### Implementation

- [X] T040 [US3] Put `CouponField` and the discount into `STORE/components/checkout/` (`CheckoutTotals`, `CheckoutView` with `explain()`, `STORE/lib/checkout/seenQuote.ts`), the confirmation and her order page; read the quote again when the bag drawer closes over the checkout page. Extend `frontend/e2e/storefront-checkout.spec.ts`: from the coupon in the bag to the order, a coupon applied in the drawer over the checkout, and one that is switched off or changed while she is at checkout (T039). Nothing can switch a coupon off or edit it before T045, so there the discount changes because a piece goes on sale, and the code ends because someone else used it for the last time; T033 has the switched-off and the edited one
- [X] T041 [US3] Put the discount, code and shares into `DASH`'s `orders/[id]/OrderView.tsx`, `ReturnDialog.tsx`, `DeliveryDrawer.tsx` and `print/orders/[id]/[kind]/PrintedOrder.tsx`; extend `frontend/e2e/dashboard-orders.spec.ts` with returning one line of a discounted order (T039)

**Checkpoint**: MVP. A coupon can be created, applied and used; stop and check it on its own.

---

## Phase 8: User Story 4 - Admin manages and monitors coupons (Priority: P1)

**Goal**: she sees what each coupon does, and can change, stop, copy and delete it.

### Tests

- [X] T042 [P] [US4] Write `API_TESTS/Promotions/ChangeCouponsTests.cs` (beside `ManageCouponsTests.cs`, which has the creating): editing with a version, a used coupon refuses another code or type and a limit below its uses, an old version, switching on and off, deleting an unused coupon, archiving a used one (also one with only a cancelled order) whose code stays taken, an archived one cannot change; the filters and the three orders of the list; a deleted category or product named as a warning
- [X] T043 [P] [US4] Write failing integration tests in `API_TESTS/Promotions/CouponReportTests.cs`: the figures against the orders with cancelled, partly and wholly returned ones (SC-005), days in Cairo around midnight, the uses list without phones and with a deleted customer, the CSV and its audit entry
- [X] T044 [P] [US4] Write failing component tests for the row menu, the switch, the locked fields, the filled form of a copy (empty code, switched off; a batch keeps prefix and number) and the report in `COUPONS/*.test.tsx`, and for `BarChart` in `UI/BarChart.test.tsx` (right to left, a table for screen readers, no bars without numbers)

### Implementation

- [X] T045 [US4] Implement `UpdateCoupon`, `SetCouponActive` and `DeleteCoupon` in `APP/Promotions/Admin/`, all through `ICouponLocks`, and the filters, orders and figures of `ListCoupons` (T042)
- [X] T046 [US4] Implement `GetCouponReport`, `ListCouponUses` and `ExportCouponUses` on `CouponUses`, with the new action in `D/Auditing/AuditActions.cs`; run `gen:api` (T043, after T045)
- [X] T047 [P] [US4] Build `UI/BarChart.tsx` with its gallery entry and `docs/03-design-system.md`, and take `downloadCsv` out of `DASH/app/[locale]/(admin)/orders/ExportButton.tsx` into `DASH/lib/download-csv.ts`
- [X] T048 [US4] Finish the list (type, sorting, discount given, revenue, switch, row menu, delete dialog that says "deleted" or "archived") and build `COUPONS/[id]/page.tsx` with the locks, the conflict message and `new?from={id}` (T044, after T045)
- [X] T049 [US4] Build `COUPONS/[id]/report/page.tsx`, `CouponReport.tsx` and `UsesTable.tsx`, and the texts of the export in the audit log; extend `frontend/e2e/dashboard-coupons.spec.ts`: switch off and see it wait in a shopper's bag, copy, archive, and one use in the report after an order (after T046, T047)

**Checkpoint**: all P1 stories are complete.

---

## Phase 9: User Story 5 - Admin generates a batch of unique codes (Priority: P2)

**Independent Test**: 50 codes with the prefix `RMD` are one row in the list; each works once, and the CSV has all 50.

- [X] T050 [P] [US5] Write failing tests: `API_TESTS/Promotions/CouponBatchTests.cs` (50 and 1,000 different codes with one audit entry, each works once, the per-customer limit over the batch, a search by one code finds the batch, switching off and archiving the whole, the codes list and its CSV) and the batch fields in `COUPONS/CouponForm.test.tsx`
- [X] T051 [US5] Accept `codePrefix` and `codesCount` in `CreateCoupon`, and implement `ListCouponCodes` and `ExportCouponCodes`; run `gen:api` (T050)
- [X] T052 [US5] Add "one code / many single-use codes" to `CouponForm.tsx`, the prefix and number to the list, and `CodesTable.tsx` with its CSV button to the report; extend `frontend/e2e/dashboard-coupons.spec.ts` (after T051)

**Checkpoint**: US5 works alone.

---

## Phase 10: User Story 6 - Admin targets specific customers (Priority: P3)

**Independent Test**: a coupon for customer A; customer B reads "الكود غير متاح لحسابكِ / This code isn't available for your account".

- [X] T053 [P] [US6] Write failing tests: `API_TESTS/Customers/FindCustomersTests.cs` (by name and by phone typed in any usual way, at most 10, no deleted ones, `customers.read`, nothing typed in the log), the chosen customers in `ChangeCouponsTests.cs` (none chosen refused, at most 200, the audit entry names no one) and in `CartCouponTests.cs`, and `CustomerPicker.test.tsx`
- [X] T054 [US6] Implement `FindCustomers` in `APP/Customers/Admin/` with `API/Endpoints/Admin/CustomersEndpoints.cs`, and the chosen customers in creating, reading and changing a coupon; run `gen:api` (T053)
- [X] T055 [US6] Build `DASH/components/pickers/CustomerPicker.tsx` on `SearchPicker` (the query key leaves the text out) and the Customers section of `CouponForm.tsx`; extend the e2e with customers A and B (after T054)

**Checkpoint**: every story is done.

---

## Phase 11: Polish & Cross-Cutting

- [X] T056 [P] Measure SC-002 and SC-003 with an opt-in test in `API_TESTS/Promotions/CouponSpeedTests.cs` (skipped unless `COUPON_SPEED=1`): applying with a 30-line bag and a coupon with 50,000 uses, p95 under 200 ms, and 100 buyers for one use; run `CartSpeedTests` and `CheckoutSpeedTests` again, because both paths changed
- [X] T057 [P] Add the coupon field, open, refused, applied and waiting, to `frontend/e2e/storefront-a11y.spec.ts`, the coupons pages to `frontend/e2e/dashboard-coupons.spec.ts` (Arabic and English, light and dark, keyboard only), and reduced motion and layout shift of the discount line to `frontend/e2e/storefront-motion.spec.ts`
- [X] T058 Weigh the pages against 265 KB gz and write `specs/012-coupons/quickstart.md`: how to try each story, the results of T056, the weights, how to measure SC-001 by hand. Add the 012 rules to `CLAUDE.md` (lock order with the coupon last, `CouponCheck` and `CouponUses` as the only places, a code waits and is never removed by the server, whole pounds, the threshold before the discount, no cache) and check that docs 02 to 06 match what was built
- [X] T059 Run a security review of the branch, then every check once: `dotnet build backend`, `dotnet test backend`, `pnpm -C frontend lint`, `typecheck`, `test`, `build`, `e2e`, `e2e:gallery`; fix what fails
- [X] T060 Show Andrew screenshots of the coupon field in the drawer, on the bag page and at checkout (applied, waiting, refused, free shipping), the confirmation, her order, the dashboard order page with the return dialog, the invoice and the slip, the coupons list, the form (one code, batch, chosen customers, locked), the report and the delete dialog (Arabic, light, mobile and desktop where it applies, scale 0.5) and apply the changes Andrew asks for (constitution V). 012 is not finished without this approval

---

## Dependencies & Execution Order

```text
Setup → Foundational → US1 ─────────────────────────────────────┐
              └→ US2 server → US2 screens → US3 server → US3 screens (MVP) → US4 → US5 → US6 → Polish → T060 (Andrew)
```

- **US1** gives the admin a way to make coupons. **US2** and **US3** can create theirs in tests without it, but their e2e tests use its routes. **US3** needs the code in the bag (T022) and `CouponField` (T030). **US4** needs orders with a coupon (T037) for its figures. **US5** and **US6** need the form (T016) and the report (T049, US5 only) and are independent of each other.
- Do not release between Phase 5 and Phase 7: the bag would show a discount that the order does not give.
- Serialize `gen:api` in T014, T024, T038, T046, T051 and T054. There is one migration (T010); a later change of the tables goes into it while the branch is not merged.
- Shared files: `Order.cs` (T010, T036), `CartView.cs` (T007, T022, T023), `PlaceOrder.cs` and `GetCheckout.cs` (T022, T037), `CouponsEndpoints.cs` (T014, T045, T046, T051), `ListCoupons` (T014, T045), `ManageCouponsTests.cs` (T012, T042, T053), `CartCouponTests.cs` (T019, T053), `EndpointPolicyTests.cs` and `WriteRoutesTests.cs` (every admin route), `CouponForm.tsx` (T016, T048, T052, T055), `columns.tsx` (T017, T048, T052), `dashboard-coupons.spec.ts` (T018, T049, T052, T055, T057), `docs/03-design-system.md` (T015, T028, T047), `ar.json` and `en.json` (every screen task).
- Within a phase: failing tests first, then implementation in ID order, except tasks marked [P].

## Parallel Examples

```text
Foundational: T002 to T005, then T009 beside T006 to T008
US1:          T012, T013; then T015 beside T014
US2 server:   T019 to T021
US2 screens:  T026, T027
US3 server:   T031 to T034
US4:          T042 to T044; then T047 beside T045
Polish:       T056, T057
```

## Implementation Strategy

1. **MVP**: Phases 1 to 7. A coupon goes from the form to the order; stop and check it on its own.
2. **Next**: US4, which completes the P1 scope.
3. **Then**: US5 and US6.
4. **Finish**: Polish, then Andrew's screenshot review (T060) and the pull request.

Commit after each task or small group, using Conventional Commits. Stop after each phase so the context can be cleared.
