# Tasks: Dashboard overview, customers and reports

**Input**: Design documents from `specs/015-dashboard-overview-customers/`

**Prerequisites**: plan.md (revised 2026-12-26), spec.md (with Clarifications 2026-12-26). There is no separate research.md, data-model.md or contracts/; "plan.md, Data", "plan.md, Contracts" and so on mean the sections of plan.md.

**Tests**: Included. Constitution principle X requires them. Write each phase's tests first and see them fail before implementing.

**Organization**: One foundational phase for what revenue, a period and a block are, with the tables, then the user stories. US1, US2 and US3 are each split into server and screens, to keep each phase reviewable. US4, US5 and US6 are small and share a phase.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story of spec.md that the task belongs to
- Paths are relative to the repository root. `DASH` means `frontend/apps/dashboard`. `ADMIN` means `frontend/apps/dashboard/app/[locale]/(admin)`. `UI` means `frontend/packages/ui/src/components`. `D` means `backend/src/DarKhadija.Domain`. `APP` means `backend/src/DarKhadija.Application`. `INFRA` means `backend/src/DarKhadija.Infrastructure`. `API` means `backend/src/DarKhadija.Api`. `D_TESTS` means `backend/tests/DarKhadija.Domain.Tests`. `APP_TESTS` means `backend/tests/DarKhadija.Application.Tests`. `API_TESTS` means `backend/tests/DarKhadija.Api.IntegrationTests`.
- **Reuse the 002–014 building blocks**:
  - Orders: `OrderSelection`, `CountOrders`, `OrderTransitions`, `CancelReasons.For`, `CouponUses` (the only place that adds up coupons), `ExportOrders` with `CsvWriter` (limit, audit entry, `EXPORT_TOO_LARGE`).
  - Customers: `FindCustomers`, `ICustomerLocks`, `CustomerSessions.EndAllAsync`, `CustomerSessionCheck`, `DeleteAccount` (which messages are hers).
  - Days: `CairoTime`; `GetSearchInsights` and `GetCouponReport` as patterns of a period.
  - Admin: `MapAdminGroup`, `RequirePermission`, `ToPageAsync`, `ValidPage`, `PlainText`.
  - Dashboard: `orders/` (list, filters, columns, `ExportButton`, `NewOrders`), `messages/messages.ts` (counts), `insights/search/SearchReport.tsx` (date fields), `coupons/[id]/report/`, `DataTable`, `Card`, `LoadError`, `BrandEmailWarning`, `use-error-text`, `download-csv`.
  - Tests: `AdminApi`, `FakeClock`, `OrderSetup`, `Buyer`, `OrderDesk`, `CouponBodies`, `RowWaits`, `Speed`, `WithoutOutboxJob()` in tests that count queries.
- Names, phones, emails, birth dates, addresses, reasons of a block and what is typed into a search never appear in logs, problem details, query keys, audit values or addresses (URLs). The only exception is the phone in a `wa.me` or `tel:` link.
- What revenue is stands only in `Order.Revenue` and `OrderRevenue`; what a period is only in `ReportPeriod`. No handler or component works either out again.
- Every new admin route gets a row in `API_TESTS/Admins/EndpointPolicyTests.cs`, and every one that is not a GET also in `API_TESTS/Auditing/WriteRoutesTests.cs` (searches and lists among those that leave no entry), in the task that adds the route.
- Every screen task: Arabic and English messages in `frontend/packages/i18n/src/messages/ar.json` and `en.json` with the words of `docs/design/015/README.md`, feminine "you", no exclamation marks, semantic tokens, logical CSS, `<bdi>` around names, phones, codes, SKUs and order numbers in LTR, Arabic light checked first.
- The overview follows `docs/design/001/dashboard-desktop.png`; open it only for T025 and T026. The other screens have no design image. A new part goes into `UI/`, `frontend/packages/ui/gallery/` and `docs/03-design-system.md` before a page uses it.
- The API client is generated with `pnpm -C frontend gen:api` in the tasks that say "run `gen:api`". A new e2e spec is added to `withApi` in `frontend/playwright.config.ts` and to a part in `.github/workflows/ci.yml` (and left out of every other part that would match it).

---

## Phase 1: Setup

- [x] T001 Write `docs/design/015/README.md` after the model of `docs/design/014/README.md`: which image the overview follows and what is added to it (period picker, expected revenue, late orders, top coupons), and that the customers, reports and search screens have none (constitution V exception); for each screen the existing parts, the new ones (`StatTile`, second series of `BarChart`) and the period picker put together from Chips and date fields, its states (loading, empty, failed, not allowed) and tones; the proposed Arabic and English words (figures and what each counts, periods, comparisons, statuses, "needs attention", customer list and page, block dialog and its consequences, consent note, six reports with their sentences and columns, the sentence for the coupon's own report of 012, a file with more than 10,000 customers or report rows (the text of `EXPORT_TOO_LARGE` speaks of orders only), search page, menu count, audit log entries, CSV headings); the screenshot approval in T071. Docs 02, 04, 05 and 06 already match plan.md

**Checkpoint**: Andrew approves the words before a screen is built.

---

## Phase 2: Foundational, revenue, periods, blocks and the tables (blocks US1, US2 and US3)

**Goal**: the server knows what revenue, a period and a block are, and new order lines keep their cost. No route yet; nothing looks different.

### Tests

- [x] T002 [P] Write failing unit tests in `D_TESTS/Orders/OrderRevenueTests.cs`: `Order.Revenue` for every status; one line and all lines returned at the door and after delivery; percentage, fixed and free-shipping coupon; a corrected governorate; always equal to `LineTotal − Discount` of the kept lines, and with the fee to `AmountToCollect` (FR-001a)
- [x] T003 [P] Write failing unit tests in `D_TESTS/Reports/ReportPeriodTests.cs`: each choice of plan.md, Rules with its period before, which ends at the same time of day when the period ends today, and with a whole day when it does not; the same on the two days on which the clock changes; all of last month when it was shorter; "this month" on the 1st, on 31 March and on 29 February; custom of 1, 366 and 367 days, backwards and after today; the chart's days or months at 62 and 63 days and 14 days for a short period; weeks from Saturday across a new year (FR-001c)
- [x] T004 [P] Write failing unit tests in `D_TESTS/Customers/CustomerBlockTests.cs`: a reason of 2, 3, 300 and 301 characters, spaces only and with control characters; blocking and unblocking twice; unblocking and deleting the account empty reason, time and admin (FR-003)
- [x] T005 [P] Add `customers.full`, `customers.export` and `reports.read` to the matrix in `APP_TESTS/Admins/PermissionsTests.cs`, and write failing unit tests in `APP_TESTS/CairoHoursTests.cs`: hours into days, weeks and months around midnight in summer and winter and on the two days on which the clock changes
- [x] T006 [P] Write failing integration tests in `API_TESTS/Reports/OrderRevenueTests.cs` (the queries agree with `Order.Revenue` and with sums over the lines for one order of every kind) and `API_TESTS/Customers/CustomerTablesTests.cs` (the three check constraints of plan.md, Data)
- [x] T007 [P] Write failing integration tests in `API_TESTS/Orders/OrderCostTests.cs`: a new line keeps the product's cost price, also when it changes later, and none when there is none; it stays after the account is deleted; it is in no order answer, print data, CSV or audit entry; and in `API_TESTS/ApiContractTests.cs` that only the product editor's schemas have a `costPrice` (FR-008)

### Implementation

- [x] T008 Add `Revenue` to `D/Orders/Order.cs`, and `CostPrice` to `D/Orders/OrderItem.cs` (`[NotAudited]`) and to `OrderedProduct` (T002)
- [x] T009 [P] Implement `PeriodChoice` and `ReportPeriod` in `D/Reports/` (T003)
- [x] T010 [P] Implement `CustomerBlock`, `Customer.Block` and `Unblock` in `D/Customers/`, empty the columns in `Customer.Delete`, add `NotFound` and `BlockChanged` to `CustomerErrors.cs` and `Blocked` to `RevokeReason` in `D/Auth/SessionToken.cs` (T004)
- [x] T011 Map the new columns, check constraints and indexes of plan.md, Data in `INFRA/Persistence/Configurations/CustomerConfigurations.cs` and `OrderConfigurations.cs` and create the migration `OverviewAndCustomers`; add the helper `BlockAsync` to `API_TESTS/Fixtures/` and use it in the six tests that set `IsBlocked` with an update (T006, T008, T010)
- [x] T012 Read the cost prices of the ordered products in `APP/Checkout/PlaceOrder.cs` before the variants are locked, and hand them to the order; `CartView` and its answers do not learn them (T007, T008, T011)
- [x] T013 Implement `OrderRevenue` in `APP/Orders/` and `CairoHours` (public, because `APP_TESTS` sees no internals; it takes the UTC dates and hours by which SQL groups, plan.md, Rules, without a function of the SqlServer package) and `PeriodQuery` in `APP/Reports/`, which has no validator of its own because `ReportPeriod` checks everything (T005, T006, T009)
- [x] T014 Add the three permissions to `APP/Abstractions/Auth/Permissions.cs` and to the type in `DASH/lib/auth/use-permissions.ts` (T005)

**Checkpoint**: `dotnet test backend` is green; an order placed now has a cost price in the database and nowhere else.

---

## Phase 3: User Story 1, server - The figures of a period (Priority: P1)

**Goal**: three endpoints give the overview's figures, chart and top lists, each to those who may see them.

**Independent Test**: with the seeded shop, every figure equals the sum worked out by hand in the test; order staff get orders placed and a refusal for the rest.

### Tests

- [x] T015 [P] [US1] Write the fixture `API_TESTS/Fixtures/SalesShop.cs` (known orders of every status over 14 months with returns, coupons, delivery fees, a deleted and a moved product, a deleted customer, and orders one minute before and after midnight in Cairo in summer and winter), made with `Order.Place`, `ChangeStatus` and `ReturnLines` at fixed times and saved through the database as in `API_TESTS/Orders/CheckoutSpeedTests.cs`, never through the API with a clock moved by months; and failing integration tests in `API_TESTS/Reports/OverviewTests.cs`: placed, delivered, expected, delivered orders, average order and new customers for every choice of period, each with the period before (an order of yesterday evening is not in it at noon) and `expected` without one; an order that moves from expected to delivered; a later return lowers its delivery day; the chart in days and in months and its 14 days for "today"; an empty shop; a period refused; `takenAt`; order staff get only `/overview/orders` (FR-001 to FR-001c, SC-002)
- [x] T016 [P] [US1] Write failing integration tests in `API_TESTS/Reports/OverviewTopTests.cs`: 5 products and 5 coupons by delivered revenue, ties, kept lines only, a deleted product with its name, a batch as one coupon, a free-shipping coupon with the delivery it waived in `discountTotal`, no use without delivery

### Implementation

- [x] T017 [US1] Implement `GetOverviewOrders` and `GetOverviewSales` in `APP/Reports/` as in plan.md, Rules, reading only orders and customers, no lines (T013, T015)
- [x] T018 [US1] Add "delivered in this period" to `APP/Promotions/CouponUses.cs` and implement `GetOverviewTop` in `APP/Reports/` (T013, T016)
- [x] T019 [US1] Map the three routes in `API/Endpoints/Admin/OverviewEndpoints.cs` with `overview.read` and `overview.full` and their rows in `EndpointPolicyTests.cs`; give the namespaces `Reports` and `Customers` a backend part `customers-reports` in `.github/workflows/ci.yml` and leave them out of `rest`; run `gen:api` (T014, T017, T018)

---

## Phase 4: User Story 1, screens - The overview (Priority: P1)

**Goal**: the first page shows how the shop does and what needs a hand.

**Independent Test**: at 390 px and 1440 px in Arabic, change the period: figures, chart and top lists follow, the status strip stays; "بانتظار التأكيد" (7) opens the orders list with those 7.

### Tests

- [x] T020 [P] [US1] Write failing component tests in `UI/StatTile.test.tsx` (rise, fall, no change, nothing to compare, the difference in words) and extend `UI/BarChart.test.tsx` (two series stacked, legend, third column of the hidden table, one series as before)
- [x] T021 [P] [US1] Write failing tests in `DASH/lib/period.test.ts` and `DASH/components/PeriodPicker.test.tsx`: the period in the address and back, "today" not written, nonsense ignored, custom days backwards or over 366 refused in words, tabs of a report keep it
- [x] T022 [P] [US1] Write failing component tests in `ADMIN/_overview/Overview.test.tsx`: each card alone loading, empty and failed with "try again"; without `overview.full` only the orders placed, the status counts and the late orders are asked for, although the role has `catalog.read` and `messages.read`; one time of the last update, from the sales or, for order staff, from the orders placed; the strip's links; late orders, reviews and messages with their totals and links; the two email warnings; searches without results marked; asked again on focus after 2 minutes

### Implementation

- [x] T023 [P] [US1] Build `UI/StatTile.tsx` and the second series with its legend in `UI/BarChart.tsx`, show both in `frontend/packages/ui/gallery/` and describe them in `docs/03-design-system.md`, and there also the period picker as a combination of Chips and date fields, which the gallery does not show (T020)
- [x] T024 [US1] Take the date fields out of `ADMIN/insights/search/SearchReport.tsx` into `DASH/components/DateRange.tsx`; build `DASH/lib/period.ts` and `DASH/components/PeriodPicker.tsx` (T021)
- [x] T025 [US1] Build `ADMIN/page.tsx` with `Figures`, `SalesChart` and `StatusStrip` in `ADMIN/_overview/`; order staff see orders placed and the strip; the time of the last update as in plan.md, Frontend design (T001, T019, T022, T023, T024)
- [x] T026 [US1] Build `Attention` (late orders, reviews waiting, new messages, brand email, emails that fail) and `TopLists` (products, searches from `/insights/search`, coupons) in `ADMIN/_overview/` from the endpoints of 003, 008, 011, 013 and 014; all but the late orders only with `overview.full` (T025)
- [x] T027 [US1] Write `frontend/e2e/dashboard-overview.spec.ts`: an order from the shop is placed, confirmed and delivered, and moves through the figures; the period in the address after a reload; the orders list from the status strip; order staff's overview; add it to `withApi` and give it a CI part `customers-reports` in `.github/workflows/ci.yml`, left out of `dashboard` (T026)

**Checkpoint**: US1 is complete. Stop and look at the overview as Owner and as order staff.

---

## Phase 5: User Story 2, server - Customers (Priority: P1)

**Goal**: list, find, read, block and export customers through the API.

**Independent Test**: block a customer while she is signed in: her next request is refused, she cannot sign in or order, and after unblocking she signs in again but her old session stays ended.

### Tests

- [x] T028 [P] [US2] Write failing integration tests in `API_TESTS/Customers/CustomerListTests.cs`: whole phone however typed, whole email, words of the name in another order and spelling, nothing found; each filter and their combination, ages on the birthday; every sort with ties; number of orders, total spent and last order against `SalesShop`; pages; no deleted customer; and extend `FindCustomersTests.cs`: `isBlocked`, at most 10, no search by email (FR-002, FR-002a)
- [x] T029 [P] [US2] Write failing integration tests in `API_TESTS/Customers/CustomerPageTests.cs`: the basic answer has exactly the fields of plan.md, Contracts; details and coupons for the Owner and Managers only; orders, messages (her account and her phone, no Spam) and reviews by `customerId`; `customer` with `id` and `isBlocked` on order rows, and on the order page beside the name and phone it has since 011, empty after she deleted her account; 404 for an unknown and a deleted one
- [x] T030 [P] [US2] Write failing integration tests in `API_TESTS/Customers/BlockCustomerTests.cs`: sessions on two devices end at once and stay ended after unblocking; sign-in refused after a correct code without the reason; an order being placed at that moment (`RowWaits`); open orders, reviews and bag unchanged; two admins at once, the second gets `CUSTOMER_BLOCK_CHANGED`; one audit entry each with her id and without the reason; order staff refused; no reason in the logs (FR-003, FR-009, SC-005)
- [x] T031 [P] [US2] Write failing integration tests in `API_TESTS/Customers/CustomerExportTests.cs`: the columns of FR-005 and no other, the filter and the search of the list, text that starts like a formula, 10,001 rows refused, the audit entry with the number of rows and without what was searched, Managers refused

### Implementation

- [x] T032 [US2] Implement `CustomerSelection` and `ListCustomers` with its validator in `APP/Customers/Admin/`, and let `FindCustomers` use the selection and give `isBlocked` (T013, T028)
- [x] T033 [US2] Add "of one customer" to `APP/Promotions/CouponUses.cs`; implement `GetCustomer`, `GetCustomerDetails` and `ListCustomerCoupons` in `APP/Customers/Admin/` (T029, T032)
- [x] T034 [P] [US2] Add `customerId` to `OrderFilter` and `SearchOrders` (and `customer` with `id` and `isBlocked` to its rows, and both to `AdminOrderCustomer` of `GetOrder`) in `APP/Orders/Admin/`, to `SearchMessages` in `APP/Contact/Admin/` and to `ListReviewsForAdmins` in `APP/Reviews/Admin/`; "which messages are hers" is one query that `DeleteAccount` uses too (T029)
- [x] T035 [US2] Implement `BlockCustomer` and `UnblockCustomer` in `APP/Customers/Admin/` as in plan.md, Blocking, with `CustomerBlocked` and `CustomerUnblocked` in `D/Auditing/AuditActions.cs` (T010, T030)
- [x] T036 [US2] Implement `ExportCustomers` in `APP/Customers/Admin/` with `CustomersExported` in `AuditActions.cs` (T031, T032)
- [x] T037 [US2] Map the routes in `API/Endpoints/Admin/CustomersEndpoints.cs` with the permissions of plan.md and their rows in `EndpointPolicyTests.cs` and `WriteRoutesTests.cs`; run `gen:api` (T014, T033 to T036)

---

## Phase 6: User Story 2, screens - Customers (Priority: P1) 🎯 MVP

**Goal**: the staff find a customer, see what they need and can block her.

**Independent Test**: find a customer by phone and open her last order, in under 20 seconds (SC-004); block her, and see the badge on her orders; as order staff, see only a search and the basic page.

### Tests

- [ ] T038 [P] [US2] Write failing component tests in `ADMIN/customers/filters.test.ts`, `CustomerList.test.tsx` and `CustomerFinder.test.tsx`: the search never in the address or a query key; filters in it; sorting; the blocked badge; order staff see the finder, nothing before she typed; the export only for the Owner, with the note on consent before it, and `EXPORT_TOO_LARGE` in words about customers, which ask her to narrow the list
- [ ] T039 [P] [US2] Write failing component tests in `ADMIN/customers/[id]/CustomerView.test.tsx` and `BlockDialog.test.tsx`: each card alone; order staff's page asks for nothing more; the number of open orders before blocking; a short reason refused at its field; a conflict reads her again; reason, who and when; unblocking; names that turn the direction

### Implementation

- [ ] T040 [US2] Build `page.tsx`, `CustomerList.tsx`, `CustomerFinder.tsx`, `ExportButton.tsx`, `filters.ts`, `columns.tsx` and `customers.ts` in `ADMIN/customers/` (T001, T037, T038)
- [ ] T041 [US2] Build `ADMIN/customers/[id]/page.tsx` and `CustomerView.tsx` with the cards of plan.md, Frontend design (T039, T040)
- [ ] T042 [US2] Build `ADMIN/customers/[id]/BlockDialog.tsx` and unblocking, with the blocked `Alert` (T041)
- [ ] T043 [US2] Show the blocked badge in `ADMIN/orders/columns.tsx` and on `ADMIN/orders/[id]/OrderView.tsx`, where her name links to her page; add the entity and the three new actions with their texts to `ADMIN/settings/audit-log/` (T037)
- [ ] T044 [US2] Write `frontend/e2e/dashboard-customers.spec.ts`: a customer signed in to the shop in a second browser is found by phone (timed, SC-004), blocked, thrown out, refused at sign-in without the reason, unblocked and signed in again; the Owner's file; order staff; add it to `withApi` and to the part `customers-reports` (T027, T042, T043)

**Checkpoint**: both P1 stories work together. Stop and check them on their own.

---

## Phase 7: User Story 3, server - Sales reports (Priority: P2)

**Goal**: six reports over any period, all with the same total, each as a CSV.

**Independent Test**: for one month of `SalesShop`, the reports by period, category, product, governorate and coupon have one total, equal to the overview's; with the delivery fees it is the cash collected.

### Tests

- [ ] T045 [P] [US3] Write failing integration tests in `API_TESTS/Reports/SalesReportTests.cs`: rows by day, week from Saturday and month, parts of a week and month at both ends, days without sales; orders placed on their day and delivered on theirs; discounts of kept lines; revenue and fees together equal the sum of `AmountToCollect` (FR-004)
- [ ] T046 [P] [US3] Write failing integration tests in `API_TESTS/Reports/BreakdownReportTests.cs`: categories under their main one, a moved product in today's category, a deleted product and category; products in pages with the totals of all; governorates; coupons with a batch, waived delivery and the row without a coupon; all four with the total of the sales report and of the overview, to the piastre (SC-002)
- [ ] T047 [P] [US3] Write failing integration tests in `API_TESTS/Reports/CancellationReportTests.cs`: every reason with who cancelled; whole returns at the door and after delivery; the value of returned lines after discounts, also of orders that were kept in part or refused at the door; open orders; rates, and none when divided by 0 (FR-004a)
- [ ] T048 [P] [US3] Write failing integration tests in `API_TESTS/Reports/ReportExportTests.cs`: each report's file has all its rows, which add up to the total of the screen, no total row, Arabic headings, names that start like a formula; more than 10,000 rows refused with `EXPORT_TOO_LARGE`; the audit entry names the report, the days and the number of rows; order staff refused everywhere

### Implementation

- [ ] T049 [US3] Implement `SalesReport` in `APP/Reports/` (T013, T045)
- [ ] T050 [P] [US3] Implement `CategoryReport` and `ProductReport` in `APP/Reports/`, reading deleted rows too (T013, T046)
- [ ] T051 [P] [US3] Implement `GovernorateReport` and `CouponSalesReport` in `APP/Reports/`, the second through `CouponUses` (T018, T046)
- [ ] T052 [P] [US3] Implement `CancellationReport` in `APP/Reports/` (T047)
- [ ] T053 [US3] Implement `ExportReport` in `APP/Reports/` with `ReportExported` in `AuditActions.cs`; map the seven routes in `API/Endpoints/Admin/ReportsEndpoints.cs` with `reports.read` and their rows in `EndpointPolicyTests.cs` and `WriteRoutesTests.cs`; run `gen:api` (T014, T048 to T052)

---

## Phase 8: User Story 3, screens - Reports (Priority: P2)

**Goal**: the Owner and Managers read and download the reports.

**Independent Test**: choose last month on the sales report, move through the tabs: the period stays and every total is the same; the file opens in a spreadsheet with Arabic headings.

### Tests

- [X] T054 [P] [US3] Write failing component tests in `ADMIN/reports/Reports.test.tsx`: tabs keep the period; each table with its total; the sentence that says what is counted; days, weeks and months; pages of products; rates without a value; open orders said; the link to a coupon's own report; loading, empty, failed; the CSV with the shown period, and `EXPORT_TOO_LARGE` in words about a report; "no access" for order staff; and in `ADMIN/coupons/[id]/report/CouponReport.test.tsx` the sentence that says what a coupon's own report counts

### Implementation

- [ ] T055 [US3] Build `ADMIN/reports/layout.tsx` (tabs, `PeriodPicker`, CSV button) and `sales/page.tsx` with its chart; `/reports` leads to it; add the section `reports` after the coupons to `DASH/lib/navigation.ts` (T001, T024, T053, T054)
- [ ] T056 [US3] Build `categories`, `products`, `governorates`, `coupons` and `cancellations` in `ADMIN/reports/`; say in `ADMIN/coupons/[id]/report/CouponReport.tsx` (012) that it counts uses on the day of the order, also of orders on their way; link the lists of best products and coupons in `ADMIN/_overview/TopLists.tsx` to their reports, whose pages did not exist in Phase 4 (T055)
- [ ] T057 [US3] Add `ReportExported` with its texts to `ADMIN/settings/audit-log/` (T053)
- [ ] T058 [US3] Write `frontend/e2e/dashboard-reports.spec.ts`: one period through all tabs with one total, the file of a report, order staff kept out; add it to `withApi` and to the part `customers-reports` (T044, T056)

**Checkpoint**: compare the reports with a few orders by hand before going on.

---

## Phase 9: User Stories 4, 5 and 6 - Low stock, menu count, top bar search (Priority: P2)

**Goal**: nothing waits unseen, and the search box finds what is typed.

**Independent Test (US4)**: take a variant below the threshold: it is on the overview; restock it from the low-stock page: it is gone.
**Independent Test (US5)**: with 3 pending orders the menu shows 3 beside Orders, also in the drawer; confirm one: it shows 2 without a reload.
**Independent Test (US6)**: type a customer's phone in the top bar: her account and orders show, and no address holds the phone.

### Tests

- [X] T059 [P] [US4] Extend `ADMIN/_overview/Overview.test.tsx`: up to 4 variants, sold out first, with colour and size, the total and the link; none left said in a line; not asked for by order staff (FR-006)
- [X] T060 [P] [US5] Extend `DASH/components/Sidebar.test.tsx`: the count beside Orders with its words, nothing at 0, unchanged links when it fails, asked again every 60 seconds and after an order changed, one request together with the orders page (FR-007)
- [X] T061 [P] [US6] Write failing integration tests in `API_TESTS/Catalog/ProductSearchTests.cs`: `POST /products/search` finds what the product list finds, in pages, for every role; what was typed is in no log (FR-010)
- [X] T062 [P] [US6] Write failing component tests in `DASH/lib/search-text.test.tsx`, `DASH/components/TopBar.test.tsx` and `ADMIN/search/SearchResults.test.tsx`: the text in no address, storage or query key; three groups of at most 5, each alone; "show all" with pages; nothing found; an empty box; after a reload it asks for a text; a second search from the page itself (FR-010)

### Implementation

- [X] T063 [P] [US4] Add `LowStock` to `ADMIN/_overview/` from `GET /stock/low` (T026, T059)
- [X] T064 [P] [US5] Show pending orders in `DASH/components/SidebarLink.tsx` with one shared query for the menu, `ADMIN/orders/OrderList.tsx` and the overview (T060)
- [X] T065 [US6] Map `POST /products/search` in `API/Endpoints/Admin/ProductsEndpoints.cs` onto `ListProducts`, with its rows in both route tests; run `gen:api` (T061)
- [X] T066 [US6] Build `DASH/lib/search-text.tsx`, use it in `DASH/components/Shell.tsx` and `TopBar.tsx`, and build `ADMIN/search/page.tsx` with `SearchResults.tsx` (T037, T062, T065)
- [X] T067 [US6] Write `frontend/e2e/dashboard-find.spec.ts`: a phone, a name, an order number and a product from the top bar, on a phone screen too, with every requested address checked for the text; and extend `dashboard-overview.spec.ts` with a low variant restocked and the menu count after a new and a confirmed order; add the new file to `withApi` and to the part `customers-reports` (T058, T063, T064, T066)

**Checkpoint**: all stories work together.

---

## Phase 10: Polish & Cross-Cutting

- [ ] T068 [P] Check the overview, customers list and page, block dialog, every report and the search page with axe and the keyboard (320 to 1440 px, both languages and colours) in the four new e2e specs in `frontend/e2e/`; nothing shifts while cards load
- [ ] T069 Write `API_TESTS/Reports/OverviewSpeedTests.cs` (`OVERVIEW_SPEED=1`; the overview with every request of plan.md, Speed at once, not only its own three endpoints) and run it alone, then `CheckoutSpeedTests` with `CHECKOUT_SPEED=1`; if the sales miss 1 second, cache them for at most 2 minutes, if another request does, improve its query or index, and say so in plan.md (SC-001, SC-003)
- [ ] T070 Write `specs/015-dashboard-overview-customers/quickstart.md` with the checks, times and what Andrew does before launch (cost prices, plan.md, Release notes); run all backend, unit, browser and gallery tests; check the time of every part in `.github/workflows/ci.yml`; add the rules to `CLAUDE.md` (revenue only in `Order.Revenue` / `OrderRevenue`, periods only in `ReportPeriod` and hours in `CairoHours`, basic and full customer endpoints, block through the lock with its reason kept out of the audit log, `CostPrice` in no answer, text of the top bar only in memory, the speed test)
- [ ] T071 Take screenshots of every screen named in the spec's Assumptions (Arabic, light, mobile and desktop; the overview as Owner and as order staff) for Andrew's approval, correct what comes up, and note the approval in `docs/design/015/README.md`

---

## Dependencies & Execution Order

```text
Setup → Foundational ─┬→ US1 server → US1 screens ─┬→ (MVP) → US3 server → US3 screens → US4, US5, US6 → Polish
                      └→ US2 server → US2 screens ─┘
```

- **US1 and US2** need only the foundation and could be built side by side; the tests of US2 use the fixture `SalesShop` (T015).
- **US3** uses the figures of coupons (T018) and the period picker (T024) of US1.
- **US4** is a card of the overview (T026). **US5** needs nothing of the other stories. **US6** shows the customers of T037.
- Serialize `gen:api` in T019, T037, T053 and T065. There is one migration (T011); a later change of the tables goes into it while the branch is not merged.
- Shared files: `CouponUses.cs` (T018, T033, T051), `AuditActions.cs` (T035, T036, T053), `EndpointPolicyTests.cs` and `WriteRoutesTests.cs` (T019, T037, T053, T065), `settings/audit-log/` (T043, T057), `Overview.test.tsx` (T022, T059), `OrderList.tsx` (T043, T064), `ci.yml` (T019, T027, T044, T058, T067), `playwright.config.ts` (T027, T044, T058, T067), `docs/03-design-system.md` (T023), `ar.json` and `en.json` (every screen task).
- Within a phase: failing tests first, then implementation in ID order, except tasks marked [P].

## Parallel Examples

```text
Foundational: T002 to T007; then T009 beside T010, and T014 beside T011 to T013
US1 server:   T015, T016
US1 screens:  T020 to T022; then T023 beside T024
US2 server:   T028 to T031; then T034 beside T032 and T033
US2 screens:  T038, T039
US3 server:   T045 to T048; then T049 to T052
US4 to US6:   T059 to T062; then T063 beside T064
```

## Implementation Strategy

1. **MVP**: Phases 1 to 6, the two P1 stories. Look at the overview after Phase 4 and at both after Phase 6.
2. **Then**: the reports (Phases 7 and 8), and the three small stories (Phase 9).
3. **Finish**: Polish, then Andrew's screenshot review (T071) and the pull request.

Commit after each task or small group, using Conventional Commits. Stop after each phase so the context can be cleared.
