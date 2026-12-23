# Checkout and orders

## Set up

Follow the [foundation setup](../001-foundation/quickstart.md) and the [customer accounts](../010-customer-auth-account/quickstart.md) one, because an order needs a signed-in customer. There is one migration (`Orders`); in development the API applies it when it starts.

An order also needs a shop that delivers: in the dashboard, **إعدادات الموقع › الشحن والمخزون**, switch on at least one governorate with a fee and delivery days, and publish a product with stock.

| Setting                                                      | Where                               | Meaning                                                                                   |
| ------------------------------------------------------------ | ----------------------------------- | ----------------------------------------------------------------------------------------- |
| **أقصى إجمالي للطلب** (maximum order total)                  | Dashboard, shipping tab, Owner only | Counts shipping. 20,000 EGP to begin with; empty means no maximum                         |
| **أقصى عدد طلبات مفتوحة للعميلة** (open orders per customer) | the same card                       | 3 to begin with, from 1 to 20. Pending, Confirmed, Preparing and Shipped are open         |
| `Checkout:AttemptsPer10Minutes`                              | the API's settings                  | Calls of place-order per network address, 100 by default. Raise it for browser tests only |

## Before launch

- [ ] At least one active governorate with its fee and delivery days (003).
- [ ] A phone with WhatsApp in the contact settings. Without one, every "ask us on WhatsApp" link is left out.
- [ ] The Owner has checked both limits.
- [ ] `ForwardedHeaders:TrustedNetworks` ([009](../009-favorites-cart/quickstart.md)). Without it the whole shop counts as one network address and shares 100 calls of place-order in 10 minutes.
- [ ] SC-001 measured, as below.
- [ ] Phases 1 to 7 are released together. Without the dashboard screens nobody at the shop sees an order.

## Try each story

1. **Order (US1).** Sign in, save an address and put two pieces in the bag. The bag's primary button is now **إتمام الطلب**. The default address is chosen and the total has its delivery, so one press of **تأكيد الطلب** leads to the confirmation with the order number. The bag is empty and the stock is lower. "Back" does not open the form again, and a reload shows the same order.
2. **Another address and recipient (US1).** Choose **عنوان آخر**, fill in the form and leave **احفظي هذا العنوان في حسابكِ** ticked. Tick **التوصيل إلى شخص آخر** and give a name and a phone. The address is in her account afterwards, the recipient only on the order.
3. **Something changes on the way (US1).** Open the checkout, change the price of a piece in the dashboard, then press **تأكيد الطلب**. Nothing is ordered; the page says what changed and she confirms again. The same happens when the fee changes or a piece sells out.
4. **The limits (US1).** Set the maximum below the total: the button is off and the message names the maximum. Set the open orders to 1 with one order open: the form gives way to links to her orders and to WhatsApp.
5. **Buy now (US1).** On a product press **اشتري الآن**, go back and press it again: the bag still holds one piece.
6. **Follow and cancel (US2).** Under **حسابي › طلباتي** open the order. While it is pending, **ألغي الطلب** asks for a reason and puts the pieces back. Once the shop confirmed it there is a WhatsApp link instead. Deleting the account is refused while an order is open.
7. **Work on orders (US3).** In the dashboard, **الطلبات** counts the orders per status and marks the ones that wait more than 24 hours. Leave the list open and place an order: within 20 seconds **طلبات جديدة** offers to load it. Search by number, a whole phone or a name in any spelling. Take an order through its steps, correct its address to another governorate (the new fee is shown first), and take one of two lines back once it was sent.
8. **Print and export (US4).** Print the invoice (A4) and the packing slip (A6) from an order; both are Arabic and light in a dark, English dashboard too. **تصدير CSV** gives the orders of the current filter and leaves an entry in the audit log.

## Automated checks

On a disposable database, with the API's settings of [010](../010-customer-auth-account/quickstart.md#automated-checks) and `Checkout__AttemptsPer10Minutes=1000`:

```sh
dotnet test --project backend/tests/DarKhadija.Domain.Tests
dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests
pnpm -C frontend test
pnpm -C frontend e2e --project=dashboard-api storefront-checkout storefront-account dashboard-orders storefront-a11y storefront-motion
```

`settings-pages` needs the API over https, because a picture in a page must have an https address. The other files also pass over http.

The speed test is skipped in the normal run. Run it alone:

```sh
CHECKOUT_SPEED=1 dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests --filter-class "*CheckoutSpeedTests" --output Detailed
```

## Speed (T058, 23 Dec 2026)

20,000 products, 10,000 customers and 50,000 orders, through the API. SQL Server 2025 and Redis ran in containers with 3.8 GB together. The laptop was on battery in low-power mode. The whole request is timed.

**No piece is sold twice (SC-002):** 100 customers confirm at the same moment, 5 pieces are left. Exactly 5 orders are placed, the stock ends at 0, and all 100 have their answer after 1.9 s.

| Request                                             | Limit (p95) | Median |    p95 |  Slowest |
| --------------------------------------------------- | ----------: | -----: | -----: | -------: |
| Placing an order of 5 lines, one at a time (SC-003) |      500 ms |  30 ms |  64 ms |   329 ms |
| Placing an order of 5 lines, 10 at the same time    |      500 ms |  55 ms | 354 ms | 1,108 ms |
| Placing an order of 30 lines                        |      500 ms |  50 ms |  92 ms |   260 ms |
| Opening the checkout with 5 lines                   |        none |  10 ms |  23 ms |   730 ms |
| Dashboard search by order number (SC-004)           |    1,000 ms |   3 ms |   6 ms |    10 ms |
| Dashboard search by the recipient's phone (SC-004)  |    1,000 ms |  16 ms | 206 ms |   249 ms |
| Dashboard search by the customer's phone (SC-004)   |    1,000 ms |  14 ms |  17 ms |    19 ms |
| Dashboard search by name                            |    1,000 ms | 210 ms | 257 ms |   361 ms |
| The list without a filter                           |        none |  18 ms |  34 ms |    45 ms |
| The counts per status, asked every 20 s             |        none |  23 ms |  26 ms |    63 ms |

SC-004 allows 5 s for finding an order, typing included, so the search itself has to answer within 1 s.

The bag was measured again, because the checkout shares its rules: adding a piece with 30 lines in the bag has a p95 of 5 ms, reading them 13 ms.

## Measured by hand before launch

- **SC-001, from the bag to the confirmation in under 60 s.** Ask five people who have an account and a saved address to order two pieces that are already in their bag, on their own phone. Time each from the bag page until the order number shows. Each has to stay under 60 seconds. Note where anyone hesitates.

## Page scripts (T060, 23 Dec 2026)

The gzipped scripts named in each page's HTML (1 KB = 1,024 bytes, without the one that only old browsers load). The budget is 265 KB. "Before" is the end of 010.

| Page                        |   Before |    After |
| --------------------------- | -------: | -------: |
| Home                        | 253.2 KB | 252.7 KB |
| Category, new, best sellers | 259.0 KB | 258.5 KB |
| Product                     | 264.0 KB | 263.7 KB |
| Search                      | 259.8 KB | 259.3 KB |
| Bag                         | 235.5 KB | 235.2 KB |
| Favourites                  | 249.1 KB | 248.6 KB |
| Sign-in                     | 250.8 KB | 250.2 KB |
| Checkout                    |          | 256.4 KB |
| Confirmation                |          | 233.8 KB |
| Account: details            | 252.8 KB | 252.3 KB |
| Account: orders             | 232.3 KB | 234.8 KB |
| Account: one order          |          | 239.2 KB |
| Account: favourites         | 251.3 KB | 250.8 KB |
| Account: addresses          | 252.5 KB | 252.5 KB |

**The product page has 1.3 KB left.** The next feature that adds to it has to take something out first.

## Found by the last checks (T059, T061 and T062)

Accessibility was checked with axe and the keyboard in Arabic and English, light and dark. In the shop, at 320, 390, 768, 1024, 1280 and 1440 px: the checkout with a new address, another recipient and a piece that is no longer available, both limits, the confirmation, her orders, one order and the question before cancelling. In the dashboard: the list, an order and its dialogs, the invoice and the slip. Motion and layout shift were checked at 390 and 1440 px. Nothing shifts. One fault came up and is fixed:

- On a phone 320 px wide the order number in the title of her order was wider than the screen, so the page moved sideways. Below 360 px the title is now smaller.

The screenshots showed four more in the dashboard, fixed as well:

- Building, floor and apartment stood on the order page and on both prints as bare numbers ("12، 3، 5"). They now say what they are, as in the shop.
- In Arabic the phone numbers in the list and in the delivery card, and the order number on the prints, stood at the wrong side.
- The field of the staff note was narrower than its card.
- The room kept for the "new orders" notice was larger than the notice.

A security review of the branch, by a reviewer who had not written it, found one gap and it is fixed, with tests. The CSV put an apostrophe before a cell that begins like a formula, but Excel in Arabic (Egypt) splits a line at semicolons and ignores the quotes, so a customer named `Mona;=1+1` could have started a cell of her own. Semicolons, tabs and line breaks in a cell are now spaces.

It also noted things that stay as they are:

- For the same reason, Excel in Arabic (Egypt) opens the CSV with everything in one column. Import it with **Data › From Text/CSV** and choose the comma. An `.xlsx` export would open directly; it is not part of 011.
- The audit entry of an export names the filters but not that there was a search text too. The text itself has to stay out, because it can be a name or a phone.
- Staff can still write a private note on an order whose personal data was erased.

## The full run (T061, 23 Dec 2026)

| Suite                                                  | Result                                      |
| ------------------------------------------------------ | ------------------------------------------- |
| Backend (domain, application, architecture, API)       | 1,891 passed, the 4 speed tests are skipped |
| The speed tests of the checkout and of the bag, alone  | 2 passed                                    |
| Frontend unit tests                                    | 1,549 passed                                |
| Browser tests with the API                             | 186 passed                                  |
| Browser tests of the shells and pages without its data | 106 passed                                  |
| Component gallery                                      | 72 passed                                   |

Six of these passed only on a second run:

- `Saving_the_order_of_100_products_takes_under_a_second` is too slow while other tests run beside it. Its class passed when it ran alone, as in 009 and 010.
- Three tests of `settings-pages` failed because this run's API had no https address. They passed with one.
- Two tests of `storefront-checkout` found the free-delivery limit that another file had left in the settings. The shared setup now switches it off and puts it back. CI runs the two files apart, so it had not shown there.

The browser tests with the API ran one at a time and took 42 minutes.
