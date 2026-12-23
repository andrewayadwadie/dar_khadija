# Tasks: Checkout (cash on delivery) and order management

**Input**: Design documents from `specs/011-checkout-orders/`

**Prerequisites**: plan.md (revised 2026-12-23), spec.md (with Clarifications 2026-12-23). There is no separate research.md, data-model.md or contracts/; "plan.md, Data", "plan.md, Contracts" and so on mean the sections of plan.md.

**Tests**: Included. Constitution principle X requires them. Write each phase's tests first and see them fail before implementing.

**Organization**: One foundational phase for the order itself, then the user stories. US1 and US3 are split into a server phase and a screen phase to keep each reviewable.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story of spec.md that the task belongs to
- Paths are relative to the repository root. `STORE` means `frontend/apps/storefront`. `SHOP` means `frontend/apps/storefront/app/[locale]/(shop)`. `DASH` means `frontend/apps/dashboard`. `ORDERS` means `frontend/apps/dashboard/app/[locale]/(admin)/orders`. `UI` means `frontend/packages/ui/src/components`. `D` means `backend/src/DarKhadija.Domain`. `APP` means `backend/src/DarKhadija.Application`. `INFRA` means `backend/src/DarKhadija.Infrastructure`. `API` means `backend/src/DarKhadija.Api`. `D_TESTS` means `backend/tests/DarKhadija.Domain.Tests`. `APP_TESTS` means `backend/tests/DarKhadija.Application.Tests`. `API_TESTS` means `backend/tests/DarKhadija.Api.IntegrationTests`.
- **Reuse the 002–010 building blocks**:
  - Bag and prices: `CartPricing`, `CartView.PriceAsync` and `DescribeAsync` (`APP/Storefront/Shopping/CartView.cs`), `BagLineQuantity`, `CartLimits`. Fee: `Governorate.ShippingFor`. Stock: `ProductVariant.AdjustStock` (never set the stock directly), `StockReason.Order` and `OrderCancel`, `LowStockCount`.
  - Customer: `ICustomerLocks`, `ICurrentCustomer`, `MapCustomerGroup`, `AddressDetails` (its rules serve the typed address and the correction), `PhoneNumber.CreateEgyptianMobile`. Time: `IClock`, `CairoTime`. Names: `ArabicTextNormalizer`.
  - Pipeline: `ICommand` runs in one transaction that starts again after a deadlock; `IPublicChange` clears tags after the commit, and a tag that is known only in the handler is set as in `AdjustStock`; `ProductTags.Of`.
  - Storefront: `AccountFrame`, `useAddresses`, `useGovernorates`, `AddressForm`, `AccountCard`, `EmptyState`, `CartTotals`, `CartLineRow`, `signInPath`. UI parts: `OrderSummary`, `Badge`, `Checkbox`, `PhoneField`, `TextArea`, `Modal`, `Alert`, `Toast`, `Skeleton`, `whatsAppLink`.
  - Dashboard: `ProductList.tsx` with `filters.ts` and `columns.tsx` as the pattern of a list, `DataTable`, `PageHeader`, `PageGuard`, `CopyButton`, `useReadOnly`, `use-dialog-state`, `cairo-time`.
- Locks are always taken in the order customer, order, variants.
- Names, phones, addresses and notes never appear in logs, problem details, cache keys, audit values or addresses (URLs).
- Integration tests follow the existing pattern: `sealed class XTests(Backing backing) : IAsyncLifetime` with `AdminApi`, `FakeClock`, `Shopper`, `CustomerSignIn` and `CatalogSetup`.
- Every screen task: Arabic and English messages in `frontend/packages/i18n/src/messages/ar.json` and `en.json` (under `storefront` or `dashboard`), feminine "you", semantic tokens, logical CSS, order numbers, phones and codes LTR, `<bdi>` around names and addresses, motion through `@dar-khadija/motion`, Arabic light checked first. The messages of checkout and account are passed only to those pages, not through `ShopFrame`. No component scrolls the page when it mounts.
- There is no design image (spec Assumptions): build from design-system parts; open no design image. A new part goes into `UI/`, `frontend/packages/ui/gallery/` and `docs/03-design-system.md` before a page uses it.
- The API client is generated with `pnpm -C frontend gen:api` in the tasks that say "run `gen:api`". Each covers the routes changed since the last one and ends with no type errors. A new e2e spec that needs the API is added to `withApi` in `frontend/playwright.config.ts` and to a part in `.github/workflows/ci.yml`; unless it runs in the last part, it also joins that part's `--grep-invert` list.

---

## Phase 1: Setup

- [X] T001 Write `docs/design/011/README.md`: no design image exists (spec Assumptions, constitution V exception); for each new screen, and for what changes on the bag drawer, the bag page, the product page and the shipping settings, the existing parts it reuses, the new parts (`ChoiceCard`, `Timeline`, `SuccessMark`, the status colours, the two printouts) and the screenshot approval in T062. Docs 02, 04, 05 and 06 already match plan.md

---

## Phase 2: Foundational, the order itself (blocks everything)

**Goal**: the server knows what an order is, what it costs and which limits apply, and can store it. No order route yet.

### Tests

- [X] T002 [P] Write failing unit tests in `D_TESTS/Orders/OrderTests.cs`: placing copies every line, the address and the recipient (hers or another), sets the totals and `AmountToCollect` and adds the Placed entry; every pair of statuses of plan.md, Statuses, for a customer and for an admin; the time of each status; cancelling sets the amount to 0 and needs a reason from that actor's list; late only after more than 24 hours and only while Pending
- [X] T003 [P] Write failing unit tests in `D_TESTS/Shopping/CheckoutQuoteTests.cs`: only lines that can be bought, the others left out; a line with fewer pieces than she wanted counts what is left; fee, free from exactly the threshold, no total without a governorate; the maximum compared with the total including the fee, null for none. In `SeenQuoteTests.cs`: same → fine; fewer pieces → `OUT_OF_STOCK`; other lines → `BAG_CHANGED`; another unit price, fee or total → `PRICE_CHANGED`, also when two price changes give the same total
- [X] T004 [P] Write failing unit tests in `D_TESTS/Orders/OrderNumberTests.cs` (format, the first candidate that is free, none when all are taken; the day in Cairo just before and after midnight goes to `CairoTimeTests.cs` in `backend/tests/DarKhadija.Application.Tests/`, beside `CairoTime`), `DeliveryDetailsTests.cs` (recipient 2 to 100 characters, Egyptian mobile only, control characters refused, the address rules of 010) and in `D_TESTS/Catalog/StockTests.cs` whether shoppers see a stock change (40 → 39 no, over the threshold → low, low → lower, last piece, back in stock, a variant that is off)
- [X] T005 [P] Write failing integration tests in `API_TESTS/Auditing/AuditCaptureTests.cs` with rows in `API_TESTS/Fixtures/TestDbContext.cs`: an `IAuditedForAdmins` row leaves an entry for an admin and none without one; an `[AuditedWithoutValue]` field is named in the entry without its old or new value, also when nothing else changed
- [X] T006 [P] Write failing tests for the two limits: rules in `D_TESTS/Settings/ShippingTests.cs` (maximum over 0 with two decimals or null; open orders 1 to 20), saving, reading and an old version in `API_TESTS/Settings/ShippingSettingsTests.cs`, and the form in `DASH/app/[locale]/(admin)/settings/store/shipping/ShippingTab.test.tsx`

### Implementation

- [X] T007 Implement `Order`, `OrderItem`, `OrderHistoryEntry`, `OrderStatus`, `OrderTransitions`, `OrderNumber`, `OrderPolicy`, `CancelReason`, `DeliveryDetails` and `OrderErrors` in `D/Orders/`: placing, changing the status and cancelling. Returns and corrections follow in T044. Add to `D/Catalog/ProductVariant.cs` the question whether shoppers see a stock change (T002, T004)
- [X] T008 [P] Implement `CheckoutQuote.cs` and `SeenQuote.cs` in `D/Shopping/` on top of `CartPricing` and `Governorate.ShippingFor` (T003)
- [X] T009 Add `IAuditedForAdmins` and `AuditedWithoutValueAttribute` to `D/Auditing/IAudited.cs` and teach them to `INFRA/Auth/AuditLogInterceptor.cs`; `ProductVariant` becomes `IAuditedForAdmins` (T005, after T007, which edits the same file)
- [X] T010 Add `MaxOrderTotal` and `MaxOpenOrders` to `D/Settings/SiteSettings.cs`, `APP/Settings/UpdateShipping.cs` and `GetAdminSettings.cs`; run `gen:api`; build `OrderLimitsCard.tsx` beside `ShippingTab.tsx` and its fields in `shipping.ts` (T006). Add both fields to `ShippingBody` in `API_TESTS/Fixtures/SettingsBodies.cs`, with defaults, and to the example settings in `frontend/e2e/support/dashboard.ts`; the e2e helpers that save these settings send back what they read, so they need no change
- [X] T011 Add `OrderConfigurations.cs` in `INFRA/Persistence/Configurations/`, the `DbSet`s in `APP/Abstractions/IAppDbContext.cs` and `INFRA/Persistence/AppDbContext.cs`, and the migration `Orders`: tables, indexes, the check constraint on `ErasedAt`, the foreign key of `StockMovements.OrderId` and the two settings with their first values (plan.md, Data) (after T007, T010)
- [X] T012 Add `APP/Abstractions/IOrderLocks.cs` with `INFRA/Orders/OrderLocks.cs`, and reading many variants in ascending order with one locked query to `IVariantLock` and `INFRA/Catalog/VariantLock.cs` (after T011)

**Checkpoint**: all backend tests pass, stock adjustments by admins still leave their audit entry, and the Owner can save both limits in the dashboard.

---

## Phase 3: User Story 1, server - Customer places a COD order (Priority: P1)

**Goal**: a signed-in customer's bag becomes an order over the API, exactly once and never oversold.

**Independent Test**: with a signed-in customer, an address and a 2-line bag, call `/checkout` and `/checkout/place-order`: the stock goes down with one movement per line, the bag is empty and the order is Pending.

### Tests

- [ ] T013 [US1] Write `API_TESTS/Fixtures/OrderSetup.cs` (a signed-in customer with address and bag, the `seen` part made from the quote, placing an order) and failing tests in `API_TESTS/Orders/CheckoutTests.cs`: lines and `leftOut`, fee and days per governorate, free from the threshold, no total without a governorate, one that is not served, `blockedBy` for both limits, reading writes nothing, 401 without a session, `no-store`
- [ ] T014 [P] [US1] Write failing tests in `API_TESTS/Orders/PlaceOrderTests.cs`: the independent test; another recipient; a typed address is not saved in her account; another customer's address is 404; every storefront error of plan.md, Contracts, each leaving stock, bag and orders as they were (not the clash of two order numbers, which cannot be forced here: T004 and T024 cover it); a price, fee or threshold changed by an admin on the way (SC-000); lines that were left out stay in the bag; the same key again gives the same order with 200; a blocked customer is refused while her earlier orders stay; nothing personal in the logs; no audit entry; tags cleared only when shoppers see a difference (`StorefrontSpy`); too many calls from one address (after T013)
- [ ] T015 [P] [US1] Write failing tests in `API_TESTS/Orders/PlaceOrderRaceTests.cs`: 20 customers for 5 pieces give 5 orders and 15 `OUT_OF_STOCK`; the same key twice at once gives one order; two different orders at once cannot pass the open-order limit together; two bags with the same products in opposite order both finish; the stock equals the sum of its movements after all of them (after T013)
- [ ] T016 [P] [US1] Write failing tests for `atLeast` in `API_TESTS/Shopping/CartWriteTests.cs`: it fills the line up to that many, never adds to a line that has them, keeps every refusal of the normal add, for guests and customers
- [ ] T017 [P] [US1] Write failing tests in `API_TESTS/Orders/MyOrderTests.cs` for one order: items, delivery, totals, timeline and `canCancel` in both languages; another customer's and an unknown number are the same 404; a product that was renamed or deleted since shows as it was ordered; a picture taken off the product since is still shown and its files stay, while the files of a picture nobody ordered are deleted (after T013)

### Implementation

- [ ] T018 [US1] Implement `GetCheckout.cs` in `APP/Checkout/` and `CheckoutEndpoints.cs` in `API/Endpoints/Storefront/`; share the reading of lines with `CartView` instead of repeating it (T013)
- [ ] T019 [US1] Build `APP/Orders/StockChanges.cs`, the one helper that takes and gives back the stock of an order's lines and collects the tags of the products whose change shoppers see (T014, after T018)
- [ ] T020 [US1] Implement `PlaceOrder.cs` with its validator in `APP/Checkout/` on `StockChanges`, in the steps and lock order of plan.md, Placing an order, with the limit of 100 calls per network address in `API/Auth/CustomerRateLimits.cs` (T014, T015, after T019)
- [ ] T021 [P] [US1] Add `atLeast` to `APP/Storefront/Shopping/AddToCart.cs` and its route in `API/Endpoints/Storefront/CartEndpoints.cs` (T016)
- [ ] T022 [US1] Implement `GetMyOrder.cs` in `APP/Orders/Customer/` and `MyOrdersEndpoints.cs` in `API/Endpoints/Storefront/`; let `DeleteProductImage` in `APP/Catalog/Images/ProductImageCommands.cs` keep the files of an ordered picture (plan.md, Data); run `gen:api` (T017, after T020, T021)

**Checkpoint**: orders can be placed over the API; no screen yet.

---

## Phase 4: User Story 1, screens - Customer places a COD order (Priority: P1) 🎯 MVP

**Goal**: from the bag or the product page to the confirmation.

**Independent Test**: on a phone in Arabic, add two products as a guest, tap "إتمام الطلب", sign in, choose the address, confirm, and see the order number.

### Tests

- [ ] T023 [P] [US1] Write failing tests in `UI/ChoiceCard.test.tsx` (radio semantics, arrow keys in RTL, a choice that is off says why) and `UI/SuccessMark.test.tsx` (still with reduced motion, hidden from screen readers)
- [ ] T024 [P] [US1] Write failing tests in `STORE/components/checkout/CheckoutView.test.tsx`: default address chosen, new address saved or only for this order, an address that is not served, no "save" with ten addresses, another recipient, left-out lines, the open-order limit, a total above the maximum (named, with the links to the bag and to WhatsApp), no WhatsApp link without a number, the empty bag; one key per visit; after each refusal the new quote, the marks and the focus; a lost answer can be tried again; `CONCURRENCY_CONFLICT` is tried once more by itself with the same key; the button is busy and works once; success opens the confirmation with `location.replace`
- [ ] T025 [P] [US1] Write failing tests for the ways in: `STORE/components/cart/CartLauncher.test.tsx` (the drawer) and `CartView.test.tsx` (checkout is the one primary button and off while no line can be bought), `SHOP/p/[slug]/_components/AddToBag.test.tsx` ("Buy now" adds with `atLeast`, opens the checkout, shows the refusals of the add), `STORE/proxy.test.ts` (`/checkout` without a session leads to the sign-in and back)
- [ ] T026 [P] [US1] Write a failing `frontend/e2e/storefront-checkout.spec.ts` with `frontend/e2e/support/orders.ts` (Arabic, mobile, then desktop): the independent test; a new address and another recipient; a price changed by an admin on the way; "Buy now", back, and again gives one piece; a reload of the confirmation; the header's bag count is 0 there and "back" does not open the form. Add it to `withApi`, to the login part of `ci.yml`, whose settings it needs, and to the `--grep-invert` list of the last part

### Implementation

- [ ] T027 [US1] Build `UI/ChoiceCard.tsx` and `UI/SuccessMark.tsx`, with gallery entries and `docs/03-design-system.md` (T023)
- [ ] T028 [US1] Take the signed-in API provider out of `STORE/components/account/AccountFrame.tsx` into `CustomerApi.tsx`; add `useCheckout.ts` and `seenQuote.ts` in `STORE/lib/checkout/`; let `STORE/proxy.ts` guard `/checkout` (T025)
- [ ] T029 [US1] Build `AddressStep.tsx` and `RecipientFields.tsx` in `STORE/components/checkout/` with `AddressForm` from 010 (T024, after T027, T028)
- [ ] T030 [US1] Build `CheckoutLines.tsx`, `CheckoutTotals.tsx`, `PlaceOrder.tsx` and `CheckoutView.tsx` in `STORE/components/checkout/`, and `page.tsx` with `layout.tsx` in `SHOP/checkout/` (plan.md, Frontend design: Checkout); success opens the confirmation with `location.replace` (T024, after T029)
- [ ] T031 [US1] Build `OrderPlaced.tsx` in `STORE/components/checkout/` and `SHOP/checkout/success/[number]/page.tsx` (after T030)
- [ ] T032 [US1] Add the checkout button to `CartDrawer.tsx` and `CartView.tsx` in `STORE/components/cart/`, and "Buy now" to `SHOP/p/[slug]/_components/AddToBag.tsx`; weigh the product page at once, since only 1.0 KB is left (T025, T026, after T031)

**Checkpoint**: the MVP works from bag to confirmation. "Track order" leads to the order page of Phase 5, so do not release before it.

---

## Phase 5: User Story 2 - Customer tracks and cancels her order (Priority: P1)

**Goal**: her orders and their timeline in the account area, cancelling while Pending, and an account deletion that respects orders.

**Independent Test**: place an order, see it in the account as Pending, cancel it with a reason, and see it Cancelled with the stock back. With another order open, deleting the account is refused.

### Tests

- [ ] T033 [P] [US2] Add failing tests to `API_TESTS/Orders/MyOrderTests.cs`: the list newest first, paged, hers only; cancelling with each reason gives back the stock with `OrderCancel` movements and clears the tags; `ORDER_NOT_CANCELLABLE` once Confirmed; cancelling twice at once gives the stock back once; no admin name, note or staff reason in any answer
- [ ] T034 [P] [US2] Add failing tests to `API_TESTS/Customers/DeleteAccountTests.cs`: `ORDER_OPEN` for each open status, before a code is sent and again with the code; afterwards every name, phone, address line and note of her orders is gone, also from the history and `SearchName`, while items, totals and governorate stay
- [ ] T035 [P] [US2] Write failing tests in `UI/Timeline.test.tsx` (ordered list, the current step, a cancelled end), `STORE/components/account/OrderList.test.tsx` and `OrderDetail.test.tsx` (status chips, load more, empty state, amounts with a returned line, cancel dialog with a reason, WhatsApp link with the order number once Confirmed and none without a WhatsApp number in the settings, read again on return to the tab), and the refusal in `DeleteAccount.test.tsx`
- [ ] T036 [P] [US2] Add the independent test to `frontend/e2e/storefront-account.spec.ts`

### Implementation

- [ ] T037 [US2] Implement `ListMyOrders.cs` and `CancelMyOrder.cs` in `APP/Orders/Customer/` with their routes in `MyOrdersEndpoints.cs`; run `gen:api` (T033)
- [ ] T038 [P] [US2] Refuse open orders in `APP/Customers/Profile/SendDeletionCode.cs` and `DeleteAccount.cs`, and erase the personal columns and notes of her orders there (plan.md, Deleting an account) (T034)
- [ ] T039 [P] [US2] Build `UI/Timeline.tsx` with its gallery entry and `docs/03-design-system.md`, add the status colours there, and the status names for both apps to `frontend/packages/i18n/src/messages/` (T035)
- [ ] T040 [US2] Build `OrderList.tsx`, `OrderCard.tsx`, `OrderDetail.tsx` and `CancelOrder.tsx` in `STORE/components/account/`, `SHOP/account/orders/page.tsx` and `[number]/page.tsx`; keep `OrdersEmpty`; mark the orders link in `AccountFrame.tsx` also on an order's page; say `ORDER_OPEN` in `DeleteAccount.tsx` (T035, T036, after T037 to T039)

**Checkpoint**: everything the customer needs is complete.

---

## Phase 6: User Story 3, server - Admin manages current orders (Priority: P1)

**Goal**: find, move, return and correct orders over the API.

**Independent Test**: as orders staff, find an order by phone, take it to Shipped, return one of two lines and see it Delivered with the lower amount and the stock as chosen.

### Tests

- [ ] T041 [P] [US3] Add failing unit tests to `D_TESTS/Orders/OrderTests.cs`: the returns table of plan.md, a line returned once, amounts with an unchanged fee, 0 when all is back; correcting the delivery until Shipped, the same governorate keeps the fee, another one changes fee, total and amount, history names the fields only, `SearchName` follows the new recipient
- [ ] T042 [P] [US3] Write failing tests in `API_TESTS/Orders/OrderSearchTests.cs`: number with and without `DK-`, phone in every form of 010, the customer's and the recipient's name with أ/ا and ة/ه, status, late, days in Cairo, governorate, pages; counts and `newestId`; a deleted customer; 403 without `orders.read`; the search text is not in the logs
- [ ] T043 [P] [US3] Write failing tests in `API_TESTS/Orders/OrderChangeTests.cs`: every status with its history, the admin's name and stock; returns with and without restocking, also for an archived or deleted product and an erased order; the delivery quote and `PRICE_CHANGED` when it no longer fits; a governorate that is switched off; after a corrected recipient the search finds the new name and no longer the old one; an old `version`; her cancelling against an admin confirming; every admin error of plan.md, Contracts; tags; permissions of each role. Add the write routes to `API_TESTS/Auditing/WriteRoutesTests.cs` with entries free of personal data, and `/orders/search` to its exceptions

### Implementation

- [ ] T044 [US3] Implement `ReturnLines` and `CorrectDelivery` (which builds `SearchName` again) in `D/Orders/Order.cs` (T041)
- [ ] T045 [US3] Implement `SearchOrders.cs`, `CountOrders.cs` and `GetOrder.cs` in `APP/Orders/Admin/` and `OrdersEndpoints.cs` in `API/Endpoints/Admin/` (T042)
- [ ] T046 [US3] Implement `ChangeOrderStatus.cs` and `ReturnOrderLines.cs` in `APP/Orders/Admin/` with their routes, on `IOrderLocks` and `StockChanges` (T043, after T044, T045)
- [ ] T047 [US3] Implement `QuoteDelivery.cs`, `CorrectDelivery.cs` and `UpdateOrderNote.cs` in `APP/Orders/Admin/` with their routes; run `gen:api` (T043, after T046)

**Checkpoint**: staff can do everything over the API; the audit log names no customer.

---

## Phase 7: User Story 3, screens - Admin manages current orders (Priority: P1)

**Goal**: the orders list and the order page in the dashboard.

**Independent Test**: with the list open, a new order shows the "طلبات جديدة" hint within 20 seconds; open the order, confirm it with a note, and the customer sees Confirmed.

### Tests

- [ ] T048 [P] [US3] Write failing tests in `ORDERS/OrderList.test.tsx`, `filters.test.ts` and `NewOrders.test.tsx`: tabs with counts, late chip, filters in the address but never the search text, empty and failed states; the hint appears for a higher `newestId`, stops asking while the page is hidden, and moves nothing by itself
- [ ] T049 [P] [US3] Write failing tests in `ORDERS/[id]/OrderView.test.tsx`: only allowed next statuses, one primary button, the note says that it stays in the dashboard, cancel reasons, returning lines with the new amount, correcting with the new fee and total first, an old version asks to load again, the WhatsApp links to the customer and to another recipient, read-only without `orders.write`, a deleted customer, `<bdi>` and LTR
- [ ] T050 [P] [US3] Write a failing `frontend/e2e/dashboard-orders.spec.ts`: the independent test, a partial return, a corrected governorate, a search by phone. Add it to `withApi`; the `dashboard-` part of `ci.yml` already covers it

### Implementation

- [ ] T051 [US3] Build `page.tsx`, `OrderList.tsx`, `filters.ts`, `columns.tsx` and `NewOrders.tsx` in `ORDERS/` (T048)
- [ ] T052 [US3] Build `page.tsx`, `OrderView.tsx`, `StatusDialog.tsx` and `ReturnDialog.tsx` in `ORDERS/[id]/` (T049, after T051)
- [ ] T053 [US3] Build `DeliveryDrawer.tsx` and the admin note in `ORDERS/[id]/`; add orders to the names and filters of the audit log in `DASH/app/[locale]/(admin)/settings/audit-log/`, with fields that have no values (T049, T050, after T052)

**Checkpoint**: 011 is usable by the shop from order to delivery.

---

## Phase 8: User Story 4 - Admin prints and exports (Priority: P2)

**Goal**: invoice, packing slip and a file for Excel.

**Independent Test**: open an order, print the A4 invoice and the A6 slip with the amount to collect, and export the orders of one day.

### Tests

- [ ] T054 [P] [US4] Write failing tests in `APP_TESTS/CsvWriterTests.cs` (quotes, line breaks, cells that Excel would run, phones, byte-order mark) and `API_TESTS/Orders/OrderExportTests.cs` (the same filters as the search, more than 10,000 refused, the audit entry without the search text, 403) and the print answer with its QR code; add the export to `WriteRoutesTests.cs`
- [ ] T055 [P] [US4] Write failing tests in `DASH/app/[locale]/print/orders/[id]/[kind]/PrintedOrder.test.tsx`: invoice and slip, returned lines, another recipient, always Arabic; printing starts only once fonts, logo and QR code are there; an unknown kind is not found; without `orders.read` only the no-access message; light also when the dashboard is dark. Add both pages and the export to `frontend/e2e/dashboard-orders.spec.ts`

### Implementation

- [ ] T056 [US4] Take the QR code out of `INFRA/Auth/TotpService.cs` into `INFRA/QrCodes.cs` behind `APP/Abstractions/IQrCodes.cs`; implement `GetOrderPrint.cs`, `CsvWriter.cs` and `ExportOrders.cs` in `APP/Orders/Admin/` with their routes, and the action `OrdersExported` in `D/Auditing/AuditActions.cs`; run `gen:api` (T054)
- [ ] T057 [US4] Describe both printouts in `docs/03-design-system.md`; build `page.tsx` and `PrintedOrder.tsx` in `DASH/app/[locale]/print/orders/[id]/[kind]/` with `@page` for A4 and A6, their own check of `orders.read` and always the light theme, the print buttons in `ORDERS/[id]/OrderView.tsx` and the export button in `ORDERS/OrderList.tsx` (T055, after T056)

**Checkpoint**: all four stories are complete.

---

## Phase 9: Polish & Cross-Cutting

- [ ] T058 [P] Measure SC-002, SC-003 and SC-004 with an opt-in test in `API_TESTS/Orders/CheckoutSpeedTests.cs` (skipped unless `CHECKOUT_SPEED=1`): 100 buyers of 5 pieces, place-order p95 under 500 ms, search by number and phone among 50,000 orders; run `CartSpeedTests` again, because the add changed
- [ ] T059 [P] Add the checkout, the confirmation, her orders and an order to `frontend/e2e/storefront-a11y.spec.ts`, the dashboard's orders pages to `frontend/e2e/dashboard-orders.spec.ts` (Arabic and English, light and dark, keyboard only), and the confirmation, dialogs, reduced motion and layout shift to `frontend/e2e/storefront-motion.spec.ts`
- [ ] T060 Weigh the pages against 265 KB gz and write `specs/011-checkout-orders/quickstart.md`: how to try each story, the settings, the launch requirements of plan.md, how to measure SC-001 by hand, the results of T058 and the weights. Add the 011 rules to `CLAUDE.md` (lock order, `CheckoutQuote` and `seen`, stock only through `StockChanges`, tags only for visible changes, the files of ordered pictures stay, what the customer never sees, erasing orders, no personal data in addresses) and check that docs 02 to 06 match what was built
- [ ] T061 Run a security review of the branch, then every check once: `dotnet build backend`, `dotnet test backend`, `pnpm -C frontend lint`, `typecheck`, `test`, `build`, `e2e`, `e2e:gallery`; fix what fails
- [ ] T062 Show Andrew screenshots of the checkout (saved address, new address, a changed price, both limits), the confirmation, the bag drawer and bag page with the checkout button, the product page with "Buy now", her orders list and order page, the dashboard list and order page with their dialogs, the order limits card, the invoice and the slip (Arabic, light, mobile and desktop where it applies, scale 0.5) and apply the changes Andrew asks for (constitution V). 011 is not finished without this approval

---

## Dependencies & Execution Order

```text
Setup → Foundational → US1 server → US1 screens (MVP) → US2 ─┐
                            └────→ US3 server → US3 screens → US4 → Polish → T062 (Andrew)
```

- **US1 server** gives orders to everything after it. **US2** needs the confirmation page's link target and `GetMyOrder` (T022). **US3** needs orders (T020) and `StockChanges` (T019), not the shop's screens, so it can start before US2 is done; its independent test looks at the customer's page of US2. **US4** needs the search (T045) and the order page (T052).
- Do not release between Phase 4 and Phase 7: before Phase 5 a customer cannot follow her order, and before Phase 7 the shop cannot see it.
- Serialize `gen:api` in T010, T022, T037, T047 and T056. There is one migration (T011); a later change of the tables goes into it while the branch is not merged.
- Shared files: `Order.cs` (T007, T044), `ProductVariant.cs` (T007, T009), `OrderTests.cs` (T002, T041), `MyOrdersEndpoints.cs` (T022, T037), `MyOrderTests.cs` (T017, T033), `OrdersEndpoints.cs` (T045 to T047, T056), `WriteRoutesTests.cs` (T043, T054), `AccountFrame.tsx` (T028, T040), `OrderView.tsx` (T052, T053, T057), `dashboard-orders.spec.ts` (T050, T055, T059), `docs/03-design-system.md` (T027, T039, T057), `ar.json` and `en.json` (every screen task).
- Within a phase: failing tests first, then implementation in ID order, except tasks marked [P].

## Parallel Examples

```text
Foundational: T002 to T006, then T008 beside T007
US1 server:   T016 beside T013, then T014, T015 and T017; later T021 beside T018 to T020
US1 screens:  T023 to T026
US2:          T033 to T036, then T038 and T039 beside T037
US3 server:   T041 to T043
US3 screens:  T048 to T050
US4:          T054, T055
Polish:       T058, T059
```

## Implementation Strategy

1. **MVP**: Phases 1 to 4. She orders and sees her number; stop and check it on its own.
2. **Next**: US2, then US3, which complete the P1 scope. Only then can the shop sell.
3. **Then**: US4.
4. **Finish**: Polish, then Andrew's screenshot review (T062) and the pull request.

Commit after each task or small group, using Conventional Commits. Stop after each phase so the context can be cleared.
