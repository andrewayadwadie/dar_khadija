# Overview, customers and reports

## Set up

Follow the [contact setup](../014-contact-messages/quickstart.md). There is one migration (`OverviewAndCustomers`: why a customer is blocked, the cost price of an order line, and indexes); in development the API applies it when it starts. There is no new package and no new setting.

Three permissions are new, and the roles have them by themselves: `customers.full` and `reports.read` for the Owner and Managers, `customers.export` for the Owner alone.

## Before launch

What Andrew arranges:

- [ ] The cost price of every product, in the product editor. An order line keeps the cost of the moment it is ordered and never gets it later, so every order placed before that stays without one. No page shows it yet: it is there for a profit report one day.

What the release needs:

- [ ] Phases 1 to 9 go out together, the API first, then the dashboard. The pages of the shop did not change.
- [ ] The migration adds three indexes and widens four. That takes moments while the shop is small.

[016](./plan.md#handed-to-later-features) still has to say in the privacy page that the shop can block an account, and to decide about messages on the orders of a blocked customer.

## Try each story

1. **The overview (US1).** Sign in as the Owner and choose **آخر ٣٠ يوماً**: the days are in the address, so a reload keeps them. Confirm an order: **مبيعات متوقعة** grows by its amount without the delivery fee. Deliver it, and the amount moves to **مبيعات تم توصيلها**. Sign in as order staff: there is the number of new orders, the orders by status and the late ones, and nothing else.
2. **Customers (US2).** Open **العملاء**, search for a phone and open the customer. Press **حظر العميلة**, give a reason and confirm. Her open shop asks her to contact you as soon as she does anything with her account, she cannot sign in, and her orders carry **محظورة**. **إلغاء الحظر** lets her in with a new code. Order staff get a search instead of the list, and a page without email, birth date or total. Only the Owner has **تصدير CSV**, after a note about marketing.
3. **Reports (US3).** Open **التقارير** and go through the first five for the same days: the revenue at the end is the same in each, and with the delivery fees it is the cash that was collected. A partial return lowers it on the day of delivery.
4. **Low stock (US4).** Set a variant to 0: it stands first in **المخزون القليل** on the overview. Restock it on the low-stock page, and it is gone from both.
5. **The menu (US5).** The number of orders waiting for a confirmation stands beside **الطلبات**. Confirm one, and it goes down without a reload.
6. **The search of the top bar (US6).** Type a phone: her account and her orders show, and the phone is in no address. After a reload the page asks for a text again.

## Automated checks

On a disposable database, with the API's settings of [014](../014-contact-messages/quickstart.md#automated-checks).

```sh
dotnet test --project backend/tests/DarKhadija.Domain.Tests
dotnet test --project backend/tests/DarKhadija.Application.Tests
dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests
pnpm -C frontend test
pnpm -C frontend e2e --project=dashboard-api dashboard-overview dashboard-customers dashboard-reports dashboard-find
```

The speed test runs alone:

```sh
OVERVIEW_SPEED=1 dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests --filter-class "*OverviewSpeedTests" --output Detailed
```

## Times (T069, 27 Dec 2026)

Through the API, with 50,000 orders of one year (1 to 3 lines each, 20 coupons, some of them cancelled, returned in part or refused at the door), 50,000 customers, 20,000 products, 10,000 reviews, 5,000 messages and 100,000 searches. SQL Server 2025 and Redis ran in containers with two processors and 3.8 GB together, and the laptop was on battery in low-power mode. The whole request is timed. The limit is a p95 of 1 second.

| What                                                       | Median |    p95 |  Slowest |
| ---------------------------------------------------------- | -----: | -----: | -------: |
| **The overview, 30 days** (SC-001), all 12 requests at once | 298 ms | 486 ms | 2,096 ms |
| **The overview, 366 days**, all 12 requests at once        | 649 ms | 773 ms |   814 ms |
| **The customers list** (SC-003), the slowest of its 5 orders | 182 ms | 333 ms |   390 ms |
| The reports of 366 days, the slowest of them (products)    | 264 ms | 306 ms |   348 ms |
| The sales report of 366 days, by day                       | 258 ms | 272 ms |   339 ms |

- Only one of the 20 overviews of 30 days took longer than a second, very likely the first, when nothing is in memory yet.
- The figures (`/overview/sales`) take 276 ms (p95) for 30 days and 323 ms for a year. The slowest parts are the low stock for 30 days (486 ms), and the searches (773 ms) and the top lists (740 ms) for a year.
- The customers list was asked in every order with no filter and with 10 different ones, three pages each: 165 requests.
- So nothing is cached: the figures are always the ones of this moment (SC-002).

**Placing an order** writes to wider indexes since 015 and reads the cost prices. `CheckoutSpeedTests` stays below its 500 ms: with 5 lines, one after the other, a p95 of 46 ms; with 30 lines 79 ms. **10 at the same time is still not steady on this laptop** ([012](../012-coupons/quickstart.md)): 616 ms beside three idle servers, 391 ms when it ran alone. 011 had 354 ms.

**The speed tests of three other areas** ran again, each alone, because 015 adds a filter to the reviews of the inbox, two queries to `CouponUses`, and columns and an index to the customers. All of them pass:

| What                                                             | Limit (p95) |   p95 |
| ---------------------------------------------------------------- | ----------: | ----: |
| Rating a product with 500 reviews                                |      300 ms | 23 ms |
| A page of `/reviews`, not cached                                 |      200 ms | 73 ms |
| Applying a coupon, as a guest                                    |      200 ms | 26 ms |
| Applying a coupon, as a customer                                 |      200 ms | 35 ms |
| Placing an order with a coupon                                   |      500 ms | 80 ms |
| Signing in with 30 lines and 200 favourites of a guest to join   |      300 ms | 47 ms |

`SearchSpeedTests` and `CartSpeedTests` did not run: 015 changes neither the search and its filters nor the add to the bag.

## Measured by hand before launch

- **SC-004, a customer found by phone and her last order seen in under 20 seconds.** Give one person of the shop a phone number. Time it from the search box of the top bar until the order is open.

## Found by the last checks (T068, 27 Dec 2026)

Accessibility was checked with axe and the keyboard in Arabic and English, light and dark, at six widths from 320 to 1440 px: the overview with something on every card and both warnings, the days of a chosen period with their error; the customers list with its filters, the note before the file, a customer's page, blocked and not blocked, and both dialogs; every report; the search page with results, with one group, and without any. axe found nothing. The keyboard found one fault:

- **Search page:** after a search the focus was lost, because the search field is drawn anew. It now goes to the line above the results, which a screen reader reads out.

What moved while the answers came in was measured with the answers in two orders, at 390 and 1440 px (limit 0.01). Five places did, and are fixed:

- **Search page (0.13):** each group pushed the next one down. The three now appear together.
- **Cancellations report (0.10):** the figures came with the answer and pushed the table down. They keep their place now, and the note about open orders comes together with the table.
- **Customers list (0.02):** the note stood right under the empty table. It now comes with the rows.
- **One customer (0.01):** her orders pushed away the messages, reviews and coupons, and the reason of a block the figures. Her lists now appear together, and the page opens with the reason.
- **Overview (0.01):** the line "today is not over" came with the figures. The page knows it from the days alone.

The best-selling products and coupons take the height of their rows, so what stands below them still moves. They begin below the first screen of a laptop and of a phone.

The screenshots of a phone (390 px, T071) showed columns that began beyond the edge, where only a swipe finds them:

- **Best-selling products and coupons:** the revenue, which they are sorted by. On phones the number of pieces or orders now stands under the name, and the discount is left to the report.
- **One customer:** the date and the total of her orders, the status and the discount of her coupons. Each is a card now, as in the reports.

The browser tests of both pages now check that no column is cut off at 390 and 375 px. The lists of all orders and all customers still scroll sideways, as before.

One helper of another feature changed: `ReviewSpeedTests` picks the products that were sold in the database. With 50,000 orders its list in memory ran out of time.

## The full run (T070, 27 Dec 2026)

| Suite                                            | Result                                                   |
| ------------------------------------------------ | -------------------------------------------------------- |
| Backend (domain, application, architecture, API) | 2,872 passed, 1 failed¹, the 7 speed tests are skipped   |
| Frontend unit tests                              | 2,186 passed                                             |
| Browser tests, all 14 parts of CI                | 376 passed, 8 failed¹, the 72 of the gallery are skipped |
| Component gallery, with its own build            | 72 passed, 8 skipped (they are for a build without it)   |

¹ Every one passes now:

- **Backend:** `OrderingTests` wants the order of 100 products saved within a second. It misses that while another part runs, as in the features before, and passed alone.
- **Browser, 2 of 015:** the overview in English, light and dark. They found the revenue of the best-selling products beyond the edge of a phone (above). With the correction the part `overview-reports` passed as a whole (16 of 16).
- **Browser, 6 of the shop**, which 015 did not change. Two looked for a submenu that the demo categories of that copy had pushed out of the header; on a copy without them they passed. In the other four a page or a request was not ready in time, with several parts running at once in low-power mode: twice the product page, once the bag, once the sign-in. They passed when repeated.

The browser tests ran in the installed Chrome 159, because Playwright's own browser is missing from the laptop's cache. CI uses Playwright's. To put it back: `pnpm -C frontend exec playwright install --only-shell chromium`.

**CI.** There is one more backend part, `customers-reports`: 11 minutes here beside another part, where `orders-reviews` took 16 (and 11 on GitHub). There are two more browser parts, `customers` (with the search of the top bar) and `overview-reports`. As one part they had 11 minutes of tests here, too close to the limit of 15 with the set-up. In the last run before 015 every job took 4 to 11 minutes. The new parts have not run on GitHub yet.
