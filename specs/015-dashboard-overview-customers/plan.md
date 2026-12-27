# Implementation Plan: Dashboard overview, customers and reports

**Branch**: `015-dashboard-overview-customers` | **Date**: 2026-12-15, revised 2026-12-26 | **Spec**: [spec.md](./spec.md)

## Summary
The overview is put together from small cards that load on their own. Most of them read endpoints that exist since 004 to 014; three new ones give the figures of a period, the chart and the top lists. What revenue is stands in one place, `OrderRevenue`, and the overview, the reports, the coupon report by period and "total spent" all use it. Customers get a list, a page and a block with a reason; order staff get a search and a basic page from endpoints that hold nothing more. Six reports share one period and one total, each with a CSV. The menu gets the count of pending orders, the search box of the top bar gets its page, and each new order line keeps the cost price.

Revised after clarify and against the code of 010 to 014, and once more after analyze. What changed from the first version:

| Before | Now | Why |
|---|---|---|
| `GET /overview` with everything, "fields omitted per role" | three small endpoints with one permission each, and the existing ones for orders by status, stock, reviews, messages and searches | an answer that depends on the role is easy to get wrong; a part that fails does not take the others with it |
| 2-minute HybridCache, cleared by order events | no cache | there are no such events (011); with the indexes below the queries are fast enough, and the figures are always exact (SC-002). The speed test decides, see Speed |
| time buckets in SQL with `AT TIME ZONE` | SQL adds up by UTC hour, and `CairoTime` puts the hours into Cairo days | SQL Server and .NET have time zone tables of their own, and Egypt changed its summer time in 2023: two sources could put an order on two days |
| revenue summed from the order lines | `AmountToCollect − ShippingFee` of the order | 011 keeps both right through returns and corrections, so no lines are read. A test compares it with the lines |
| `GET /menu-counts` | `GET /admin/orders/counts` (011) | the other two counts are in the menu already |
| `GET /customers?q&…` | `POST /admin/customers/list` | names, phones and emails must not be in an address |
| one customer answer for all roles | `/customers/{id}` (basic) and `/customers/{id}/details` | FR-002a: order staff's answers do not even have the fields |
| Recharts, CsvHelper, a date-range picker | `BarChart` with a second series, `CsvWriter`, the two date fields of the search report | they exist |
| `stock/low` page | only its first rows on the overview | built in 004, with "adjust stock" |
| blocking sets `IsBlocked` | + reason, who and when; sessions ended for good | clarify; unblocking must not bring old sessions back |
| — | cost price on the order line; the page behind the top bar's search | clarify |

## Technical Context
**Language/Version**: C# 15 / .NET 11; TypeScript / Next.js 16.5
**Dependencies**: none new
**Storage**: SQL Server (below). Nothing in Redis
**Performance Goals**: overview < 1 s p95 for 30 days with 50k orders (SC-001); customers list < 1 s p95 with 50k customers and 50k orders (SC-003)
**Constraints**: a period is at most 366 days; a CSV at most 10,000 rows, as for the orders
**Scale**: 50k orders, 50k customers

## Constitution Check
| Gate | Status |
|---|---|
| I Rules in Domain (`Order.Revenue`, `Customer.Block`, `ReportPeriod`); queries in one selection each; endpoints only map | Pass |
| II Contracts in OpenAPI, stable error codes, generated client, lists paged | Pass |
| IV Both languages, RTL; phones, order numbers, codes and SKUs LTR; amounts in the page's digits; CSV headings in Arabic as in the existing files | Pass |
| V The overview follows `docs/design/001/dashboard-desktop.png`; everything else uses the exception named in the spec; new parts (below) go into docs/03 and the gallery first; approval from screenshots | Pass |
| VI Dashboard: numbers and bars do not move, as in 012 | Pass |
| VII The server alone decides what revenue is, who is blocked and what a role reads | Pass |
| VIII New permissions tested against the matrix; block, unblock and every export in the audit log without personal data; no personal data in logs or addresses | Pass |
| IX Nothing a shopper sees changes, so no cache tag. No read cache (above) | Pass |
| X Unit tests for the rules, reconciliation tests for every figure, Playwright for overview, block and search | Pass |

## Project Structure
```text
backend/src/
├── DarKhadija.Domain/Orders/     Order (+ Revenue), OrderItem (+ CostPrice)
├── DarKhadija.Domain/Customers/  Customer (+ Block, Unblock), CustomerBlock, CustomerErrors (+ NotFound, BlockChanged)
├── DarKhadija.Domain/Reports/    ReportPeriod (first and last day, the period before, chart units), PeriodChoice
├── DarKhadija.Domain/Auditing/   AuditActions (+ CustomerBlocked, CustomerUnblocked, CustomersExported, ReportExported)
├── DarKhadija.Application/Abstractions/Auth/ Permissions (+ customers.full, customers.export, reports.read)
├── DarKhadija.Application/Orders/ OrderRevenue (what is delivered, what is expected, and how much, as queries)
├── DarKhadija.Application/Reports/ CairoHours (hours into days; public, for the unit tests), PeriodQuery (the period of a request), GetOverviewOrders, GetOverviewSales, GetOverviewTop,
│   ├── SalesReport, CategoryReport, ProductReport, GovernorateReport, CouponSalesReport, CancellationReport
│   └── ExportReport
├── DarKhadija.Application/Customers/Admin/ FindCustomers (+ isBlocked), ListCustomers, CustomerSelection, GetCustomer,
│   GetCustomerDetails, ListCustomerCoupons, BlockCustomer (+ UnblockCustomer), ExportCustomers
├── DarKhadija.Application/Orders/Admin/ OrderFilter (+ CustomerId), rows and page (+ customer id, isBlocked)
├── DarKhadija.Application/Contact/Admin/ SearchMessages (+ CustomerId)
├── DarKhadija.Application/Reviews/Admin/ ListReviewsForAdmins (+ CustomerId)
├── DarKhadija.Application/Promotions/ CouponUses (+ delivered in a period, + of one customer)
├── DarKhadija.Application/Checkout/ PlaceOrder (+ cost prices)
└── DarKhadija.Api/Endpoints/Admin/ OverviewEndpoints, ReportsEndpoints, CustomersEndpoints, ProductsEndpoints (+ search)
frontend/packages/ui/src/components/ StatTile (new), BarChart (+ second series and legend)
frontend/apps/dashboard/
├── app/[locale]/(admin)/ page.tsx, _overview/ (Figures, SalesChart, StatusStrip, Attention, TopLists)
├── app/[locale]/(admin)/customers/ page, CustomerList, CustomerFinder (order staff), filters.ts, columns, ExportButton,
│   [id]/{page, CustomerView, BlockDialog}, customers.ts
├── app/[locale]/(admin)/reports/ layout (tabs, period, CSV), sales, categories, products, governorates, coupons, cancellations
├── app/[locale]/(admin)/search/  page, SearchResults
├── components/ PeriodPicker, DateRange (taken out of SearchReport), TopBar, SidebarLink (+ pending orders)
└── lib/ navigation.ts (+ reports), search-text.tsx (the typed text, in memory), period.ts
```

## Data

| Table | Change |
|---|---|
| Customers | + BlockReason nvarchar(300)?, BlockedAt?, BlockedByAdminId? (`Restrict`) |
| OrderItems | + CostPrice decimal(18,2)? |

Check constraints: `CK_Customers_Blocked` (reason, time and admin exactly when `IsBlocked`); `CK_Customers_Deleted` also wants `BlockReason` empty; `CK_OrderItems_Cost` (0 or more).

Indexes:
| Index | For |
|---|---|
| Orders (Status, DeliveredAt) including AmountToCollect, ShippingFee, GovernorateId, CouponId — new | delivered revenue, reports |
| Orders (Status, PlacedAt) — now including AmountToCollect, ShippingFee | expected revenue |
| Orders (PlacedAt) — now including Status, CancelReason | orders placed, cancellations |
| Orders (CustomerId, Status) — now including PlacedAt, AmountToCollect, ShippingFee | a customer's figures, the list's sorting |
| OrderItems (OrderId) — now including ProductId, Quantity, LineTotal, Discount, ReturnedAt | products, categories, discounts |
| Customers (CreatedAt desc, Id desc) — new | the list, new customers |

- One migration, `OverviewAndCustomers`. No customer is blocked yet, so nothing has to be filled in.
- The integration tests that set `IsBlocked` with an `UPDATE` (6 places) use a new helper `BlockAsync`, or the constraint stops them.
- `CostPrice` is `[NotAudited]` and in no view. Orders from before stay without one. A test goes through `openapi.json` and allows `costPrice` only in the product editor.

## Rules

**Revenue** (`Order.Revenue`, and `OrderRevenue` for queries; a test compares them for every status, with returns and coupons)
| | Which orders | On which day | How much |
|---|---|---|---|
| Delivered | Delivered | `DeliveredAt` | `AmountToCollect − ShippingFee` |
| Expected | Confirmed, Preparing, Shipped | `PlacedAt` | the same |
| Delivery fees | Delivered | `DeliveredAt` | `ShippingFee` (what she paid, 0 with a free-shipping coupon) |

So revenue and fees together are `AmountToCollect`, the cash. Returning a line lowers it, and a wholly returned order is Returned and in neither. Average order = delivered revenue ÷ delivered orders, empty without any. The reports by product and category sum `LineTotal − Discount` of the lines that were kept, which gives the same total.

**ReportPeriod** (days in Cairo, both included)
| Choice | Days | Compared with |
|---|---|---|
| Today | today | yesterday, until now |
| Last 7, last 30 | up to today | the 7 or 30 days before, until now |
| This month | the 1st to today | the 1st to the same day of last month, until now; all of last month when it was shorter |
| Custom | `from` to `to`, at most 366 days, not after today | as many days just before, until now when `to` is today |

"Until now" means that the last day of the earlier period ends at the present time of day in Cairo: today is not over, and a whole yesterday would show a fall every morning. `ReportPeriod` gets the present time and gives that moment beside its days. An hour that a clock change skips counts as the first one after it. Only the overview compares; the chart and the reports do not.

The chart has a bar per day up to 62 days, above that one per month (the first and last may be parts of a month). A period under 14 days still shows 14, ending with its last day. Weeks begin on Saturday.

**Days**: SQL groups by the UTC date and hour (`DeliveredAt.Value.Date` and `.Hour`), within the moments at which the first day begins and the last one ends in Cairo; `CairoHours` turns each hour into a day, week or month. Cairo is always whole hours from UTC, so nothing is lost, and a year is fewer than 8,800 rows. Not `DATEDIFF`: `EF.Functions.DateDiffHour` belongs to the SqlServer package, which Application does not reference. EF Core 11 translates the two properties into one grouped query (tried 2026-12-26).

**Customer.Block(reason, admin, now)**: 3 to 300 characters after trimming, `PlainText` on one or more lines. Blocking a blocked customer, or unblocking one who is not, gives `CUSTOMER_BLOCK_CHANGED`; the dashboard then reads her again. Unblocking empties all three columns, and so does `Customer.Delete`.

## Blocking
`BlockCustomer`: lock the customer (`ICustomerLocks`), `Block`, end all her sessions (`CustomerSessions.EndAllAsync`, with a reason of its own), write the audit entry `CustomerBlocked` with her id and nothing else, commit. `CustomerSessionCheck` runs on each request, so her next one is refused; an order she is placing at that moment waits for the lock and is refused by `PlaceOrder`. What she reads exists since 010 (`CUSTOMER_BLOCKED`, only after a correct code). Her orders, reviews, bag and favourites stay. A customer is never `IAudited`, so the entry is written by hand, as in `ExportOrders`.

## Permissions
| Permission | Owner | Manager | OrdersStaff | For |
|---|---|---|---|---|
| `overview.read` | ✓ | ✓ | ✓ | orders placed (exists) |
| `overview.full` | ✓ | ✓ | — | sales, chart, top lists, and every card of the overview that is not about orders (exists) |
| `reports.read` — new | ✓ | ✓ | — | reports and their CSV |
| `customers.read` | ✓ | ✓ | ✓ | find, basic page (exists) |
| `customers.full` — new | ✓ | ✓ | — | list, details, coupons |
| `customers.write` | ✓ | ✓ | — | block, unblock (exists) |
| `customers.export` — new | ✓ | — | — | customers CSV |

## Contracts
Paths are under `/api/v1/admin`. A period is `?period=Today|Last7|Last30|ThisMonth|Custom&from=&to=` (the days only with Custom); each answer names the days it is about.

| Method | Path | Permission | Answer |
|---|---|---|---|
| GET | /overview/orders | `overview.read` | `{ range, takenAt, isComparedUntilNow, placed }` |
| GET | /overview/sales | `overview.full` | `{ range, takenAt, isComparedUntilNow, delivered, expected, deliveredOrders, averageOrder, newCustomers, chart: { unit: Day\|Month, points: [{ from, to, delivered, expected }] } }` |
| GET | /overview/top | `overview.full` | `{ range, products: [{ id, nameAr, nameEn, cover?, isDeleted, pieces, revenue }], coupons: [{ id, code, isBatch, orders, discountTotal, revenue }] }`, 5 each, by revenue |
| GET | /reports/sales | `reports.read` | `?groupBy=Day\|Week\|Month` → rows `{ from, to, placed, delivered, revenue, discount, deliveryFees, collected }` and `total` |
| GET | /reports/categories | `reports.read` | main categories with their subcategories, `{ id, nameAr, nameEn, isDeleted, pieces, revenue, children[] }`, `total` |
| GET | /reports/products | `reports.read` | a page of 50, `{ id, nameAr, nameEn, isDeleted, pieces, revenue }`, best first, and `totals` |
| GET | /reports/governorates | `reports.read` | `{ id, nameAr, nameEn, orders, revenue, deliveryFees }`, `total` |
| GET | /reports/coupons | `reports.read` | `{ id?, code?, orders, discount, waivedDelivery, revenue }`; without `id`: the orders without a coupon; `total` |
| GET | /reports/cancellations | `reports.read` | `{ placed, open, delivered, cancelled, cancelledRate, byReason: [{ reason, by: Customer\|Staff, count }], returned, returnedRate, returnedLinesValue }` |
| POST | /reports/export | `reports.read` | `{ report, period, from?, to?, groupBy? }` → CSV of all rows, without a total row, so that a sum in the spreadsheet counts nothing twice; a main category has a row only for the products directly in it |
| POST | /customers/search | `customers.read` | exists (012); + `isBlocked` |
| POST | /customers/list | `customers.full` | `{ q?, gender?, ageFrom?, ageTo?, hasOrders?, isBlocked?, registeredFrom?, registeredTo?, sort, page, pageSize: 24 }` → a page of `{ id, name, phone, orders, totalSpent, lastOrderAt?, registeredAt, isBlocked }`. `sort`: Newest (default), Name, MostOrders, MostSpent, LastOrder |
| GET | /customers/{id} | `customers.read` | `{ id, name, phone, isBlocked, openOrders, addresses[] }` |
| GET | /customers/{id}/details | `customers.full` | `{ email?, gender, dateOfBirth, locale, registeredAt, lastSignInAt, orders, delivered, cancelled, returned, totalSpent, block?: { reason, by, at } }` |
| GET | /customers/{id}/coupons | `customers.full` | `[{ couponId, code, orderId, orderNumber, placedAt, status, discount }]`, newest first, paged |
| POST | /customers/{id}/block | `customers.write` | `{ reason }` → the details |
| POST | /customers/{id}/unblock | `customers.write` | → the details |
| POST | /customers/export | `customers.export` | the filter of the list → CSV |
| POST | /products/search | `catalog.read` | `{ q, page, pageSize }` → the rows of the product list. A POST, because the box takes names and phones too |

Changed: `POST /orders/search` and `POST /messages/search` take `customerId`, `GET /reviews` too (an id says nothing about her). Messages of a customer are those of her account and those with her phone, as in `DeleteAccount`. Order rows get `customer? { id, isBlocked }`; the order page has `customer? { name, phone }` since 011 and gains the same two.

- A figure of a period is `{ value, previous }`, and the dashboard works out the difference. `previous` ends at the same time of day when the period ends today (Rules); `isComparedUntilNow` says so, because the dashboard does not work out periods. `expected` has no `previous` (FR-001c): what was expected then has mostly been delivered since.
- Error codes: `CUSTOMER_NOT_FOUND` (404, also for a deleted one), `CUSTOMER_BLOCK_CHANGED` (409), and the existing `EXPORT_TOO_LARGE` and `VALIDATION_FAILED`. Without the permission the answer is 403, as everywhere.
- `cancelledRate` = cancelled ÷ placed; `returnedRate` = returned whole ÷ (delivered + returned). Empty when divided by 0. Who cancelled follows from the reason (`CancelReasons`). `returnedLinesValue` = `LineTotal − Discount` of the lines that came back, of the orders placed in the period, also of orders refused at the door.
- Finding a customer: a whole Egyptian mobile, a whole email, or words of the name. `FindCustomers` and `ListCustomers` share `CustomerSelection`; only the list knows emails.
- Deleted products and categories are read with the filter for deleted rows off, so the reports stay complete.
- The `discount` of a report counts kept lines only; the report by coupon has the delivery it waived beside it, in `waivedDelivery`. The top coupons show both in one number, `discountTotal`, as the coupon's own report does (012), or a free-shipping coupon would seem to cost nothing. `CouponUses` stays the only place that adds up coupons: it gets "delivered in this period" beside "since it exists".

## Frontend design
**Overview** (`/`), as in the design: greeting and date, `PeriodPicker`, the row of `StatTile`s (delivered revenue, expected revenue, orders placed, average order, new customers), orders by status, chart beside low stock, best sellers beside searches and coupons, reviews beside messages. On phones the best sellers and the coupons keep two columns, the name and the revenue: the number of pieces or orders stands under the name. Order staff see orders placed, the status strip and the late orders. Everything else is drawn and asked for only with `overview.full`, also the stock, the messages and the email warnings: order staff hold `catalog.read` and `messages.read`, so the permission of the endpoint alone would let these cards through.
- Each card has its own query, skeleton, empty text and "try again". The page shows one time, as "آخر تحديث ١٠:٤٢": the `takenAt` of `/overview/sales`, for order staff that of `/overview/orders`. `/overview/top` has none. The three are asked again together when the tab gets the focus and that time is over 2 minutes ago.
- The period is in the address (`?period=`, for Custom also the days); "today" is not written.
- Status strip: 7 tiles from `/orders/counts`, each a link to `/orders?status=`.
- "Needs attention": late orders (3, with the total and a link to `/orders?late=1`), low stock (4, `/stock/low`), reviews waiting and new messages (2 each, as in the design), `BrandEmailWarning` (003) and, while `emailsFail`, the inbox's warning. A part with nothing to do is not drawn, except the lists of the design, which say so in a line.
- Top searches come from `/insights/search` (008) for the same days, "بدون نتائج" where the average is 0.

**Parts new in docs/03**: `StatTile` (label, large number, difference with the period before, said in words for screen readers; red and green are never the only sign); the second series of `BarChart` (`accent-soft` with an outline in `accent-text` for expected, stacked on `secondary` for delivered, with a legend, a third column in the hidden table; one series looks as before). `PeriodPicker` is no new part but a combination of existing ones (Chips, and for "Custom" two date fields): it lives in the dashboard, docs/03 describes the combination, and the gallery does not show it.

**Customers** (`/customers`): with `customers.full` the pattern of the orders list: search kept out of the address, filters in it, `DataTable`, "blocked" as a `danger` badge, export for the Owner behind a dialog with the note about consent. Without it `CustomerFinder`: a search field and at most 10 rows; nothing before she typed.
**A customer** (`/customers/{id}`): name, phone (LTR, with call and WhatsApp), blocked `Alert` with reason, who and when; cards for figures, profile, addresses, orders, messages, reviews and coupons, each with its own query and "show more". The details are asked for beside the customer and the page opens with both; the four lists are shown together, so that none moves the next (T068). On phones each of her orders and coupons is a card, as in the reports. What the role may not read is not asked for. "حظر العميلة" is outline in `danger` and opens `BlockDialog`: how many orders are open, what a block does, the reason, and the one danger button.
- The order list and page show the badge too, and the customer's name on the order page links here.

**Reports** (`/reports/{report}`): tabs as links that keep the period, period picker, CSV button, a sentence that says what is counted, a table with the total as its last row, and the chart on the sales report. On phones a row becomes a card, as in `DataTable`. The coupon report links to the coupon's own report and says that the other one counts orders on their way too. The coupon's own report (012) gets such a sentence as well: it counts uses on the day of the order, also of orders still on their way.

**Search** (`/search`): the form of the top bar puts the text into `SearchTextProvider` (in `Shell`, in memory only) and moves to `/search`; nothing is in the address, in storage or in a query key. Three groups with their own queries, shown together (T068), and the focus goes to the line above them. "Show all" keeps to the page and shows one group with pages of 24, because the product list has its search in the address.

**Menu**: `PendingOrders` in `SidebarLink`, every 60 seconds and after each change; the orders page keeps asking every 20 seconds with the same query. "التقارير / Reports" comes after the coupons.

Words for all screens go into `docs/design/015/README.md` first and need Andrew's approval, as in 013 and 014.

## Speed
`OverviewSpeedTests` (alone, with `OVERVIEW_SPEED=1`): 50k orders of one year with lines, returns and coupons, 50k customers, 10k reviews (as in 013), 5k messages and 100k searches. Overview for 30 and 366 days, with every request it makes for the Owner at once: its three endpoints, `/orders/counts`, the late orders, `/stock/low`, the reviews waiting and `/reviews/counts`, the new messages and `/messages/counts`, `/insights/search` and `/settings`; every sort and filter of the customers list, each report for 366 days; p95 under 1 s. If the sales miss it, they are cached for at most 2 minutes, which FR-001c allows, and `takenAt` says so; another request that misses it gets a better query or index.
Placing an order writes to wider indexes and reads the cost prices, so `CheckoutSpeedTests` runs again.

**Measured on 27 December 2026** ([quickstart](./quickstart.md#times-t069-27-dec-2026)): the whole overview has a p95 of 486 ms for 30 days and 773 ms for 366 days, the customers list 333 ms, the slowest report 306 ms. So nothing is cached, and no query or index had to change.

## Testing
- **Unit**: `OrderRevenueTests` (every status, returned lines, both kinds of coupon), `ReportPeriodTests` (lengths of months, 31 March, leap day, the two days on which the clock changes, weeks from Saturday), `CustomerBlockTests`, `PermissionsTests` with the new rows.
- **Integration**, `Reports/`: one seeded shop, `SalesShop`, whose orders are made with the domain classes at fixed times and saved through the database, as in `CheckoutSpeedTests` (through the API the clock would have to move by months, which is slow and ends every session); every figure compared with sums over the lines worked out by hand in the test; all reports of a period with one total; orders just before and after midnight in Cairo, in summer and winter; partial and whole returns after delivery; deleted product, moved product, deleted customer; empty shop. `Customers/`: search, filters, sorting, order staff's answers field by field, block ends a session and an order in progress, two blocks at once, export for the Owner only, no personal data in logs and audit. `Orders/`: the cost is kept, also when the price of the product changes later, and appears in no answer.
- **Frontend unit**: `period.ts`, `BarChart` with two series, `StatTile` in both languages, cards that fail alone, `SearchTextProvider`.
- **Playwright** (`dashboard-overview`, `dashboard-customers`, `dashboard-reports`, `dashboard-find`): the overview as Owner and as order staff; a customer blocked while her shop is open in a second browser; the orders list from an overview number; a phone typed in the top bar that is in no address; keyboard and axe. Two CI parts of their own, `customers` (with the search page) and `overview-reports`; `dashboard` leaves these files out. The backend tests in `Reports` and `Customers` get the part `customers-reports`, and `rest` (8.8 of its 15 minutes before 015) leaves them out.

## Release notes
- The API goes out before the dashboard. The migration adds three indexes (one of them for the foreign key of `BlockedByAdminId`) and widens four, which takes moments while the shop is small.
- Orders placed before this feature have no cost price, and never get one.
- Fill in the cost price of the products soon: only orders placed after that can show a profit one day.

## Handed to later features
- **016**: messages about orders also go to blocked customers, whose orders go on; the privacy page names that the shop can block an account; a profit report can be built on `OrderItems.CostPrice`.

## Complexity Tracking
None.
