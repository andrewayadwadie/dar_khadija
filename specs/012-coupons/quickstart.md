# Coupons

## Set up

Follow the [checkout and orders setup](../011-checkout-orders/quickstart.md), because a coupon does its work on an order. There are two migrations (`Coupons` and `AddCustomerSearchName`); in development the API applies them when it starts. There are no new settings and no new packages.

A coupon is made in the dashboard under **الكوبونات › كوبون جديد**, by the Owner or a Manager. The orders staff see a coupon only on the orders that have it.

## Before launch

- [ ] `ForwardedHeaders:TrustedNetworks` ([009](../009-favorites-cart/quickstart.md)). Without it the whole shop counts as one network address and shares 100 wrong codes in 10 minutes.
- [ ] Phases 1 to 7 are released together. Before Phase 7 the checkout takes the discount off without showing it.
- [ ] A checkout page that was open during the release is reloaded once: placing an order now needs `seen.discount`, and the old page does not send it.
- [ ] SC-001 measured, as below.

## Try each story

1. **Create one (US1).** Under **كوبون جديد** press **إنشاء كود** or type `EID20`, give it a name, 20٪ with **أقصى خصم** 300 and **أقل مجموع للطلب** 1000, and save. **الخلاصة** beside the form reads the rules back in one sentence. The list shows it as **سارٍ**, with 0 uses. The same code a second time is refused at its field.
2. **Apply it (US2).** Put pieces for 1,500 in the bag and press **عندكِ كود خصم؟** in the drawer. `eid20` in small letters works too: the discount is 300, and the line **المجموع بعد الخصم** follows. Take a piece out until the bag is under 1,000: the code stays and says how much is missing, and the discount comes back by itself with the piece. A wrong code says **الكود غير صالح** and stays in the field.
3. **Order with it (US3).** At the checkout the total has the discount, and the order, the confirmation and **طلباتي** keep it. Apply the code again afterwards: **استخدمتِ هذا العرض بالعدد المسموح**. Cancel the order and the use comes back.
4. **Something changes on the way (US3).** Open the checkout with the code, then switch the coupon off in the dashboard and press **تأكيد الطلب**. Nothing is ordered; the page says why and shows the new total, and she confirms again.
5. **Look after it (US4).** Switch it off and on from the list, open **التقرير** from the row's menu and export the orders. Once an order has it, code and type are fixed, and **حذف** archives it instead. Take one of two lines of that order back: the amount to collect goes down by what she paid for the line, not by its price, and so do the figures of the report.
6. **Many codes (US5).** Choose **أكواد كثيرة، كل كود لمرة واحدة**, a prefix and 50. They are one row in the list, and the report opens with the codes and their CSV. Each code works for one order.
7. **For one customer (US6).** Choose **عميلات محددات** and search by a name in any spelling or by a whole phone. Everyone else reads **الكود غير متاح لحسابكِ**. A guest can apply it and reads **سيتم التأكد عند إتمام الطلب**.

## Automated checks

On a disposable database, with the API's settings of [011](../011-checkout-orders/quickstart.md#automated-checks):

```sh
dotnet test --project backend/tests/DarKhadija.Domain.Tests
dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests
pnpm -C frontend test
pnpm -C frontend e2e --project=dashboard-api dashboard-coupons dashboard-orders storefront-bag storefront-checkout storefront-a11y storefront-motion
```

The speed test is skipped in the normal run. Run it alone:

```sh
COUPON_SPEED=1 dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests --filter-class "*CouponSpeedTests" --output Detailed
```

## Speed (T056, 25 Dec 2026)

Through the API, with 30 lines in the bag and one coupon that has 50,400 uses, a limit of uses, a minimum, first orders only and chosen customers. SQL Server 2025 and Redis ran in containers with 3.8 GB together. The laptop was on battery in low-power mode. The whole request is timed.

**The last use is given once (SC-003):** 100 customers confirm at the same moment, one use is left. Exactly one order is placed, and all 100 have their answer after 1.3 s.

| Request                                       | Limit (p95) | Median |    p95 | Slowest |
| --------------------------------------------- | ----------: | -----: | -----: | ------: |
| A guest applies the code (SC-002)             |      200 ms |  15 ms |  17 ms |   28 ms |
| A customer applies the code (SC-002)          |      200 ms |  20 ms |  21 ms |   53 ms |
| Applying, 10 at the same time, just started   |        none |  67 ms | 156 ms |  402 ms |
| Applying, 10 at the same time, a moment later |        none |  67 ms | 110 ms |  125 ms |
| Reading the bag with the code                 |        none |  16 ms |  17 ms |   24 ms |
| Opening the checkout with the code            |        none |  17 ms |  18 ms |   39 ms |
| Placing the order with the code               |      500 ms |  37 ms |  43 ms |  248 ms |
| Dashboard: the coupons, the most used first   |        none |  97 ms | 138 ms |  138 ms |
| Dashboard: the report                         |        none | 112 ms | 116 ms |  116 ms |
| Dashboard: a page of its uses                 |        none |  11 ms |  31 ms |   31 ms |

"10 at the same time" has no limit, because it mostly measures the laptop: an earlier run had a p95 of 294 ms there, and still 31 ms and 41 ms one after the other.

The bag and the checkout were measured again, because both paths changed:

- Adding a piece with 30 lines in the bag has a p95 of 6 ms, reading them 11 ms.
- Placing an order of 5 lines without a coupon has a p95 of 17 ms one at a time. **10 at the same time is not steady on this laptop:** three runs gave 602, 379 and 190 ms with a limit of 500 ms. The code from before 012 gave 638 ms on the same evening, so coupons are not the reason.

## Measured by hand before launch

- **SC-001, a typical coupon in under 2 minutes.** Ask two people of the shop who have not seen the form to make this one: `EID20`, 20٪, at most 300 pounds off, for bags from 1,000 pounds, during the four days of the feast, 500 uses, once per customer. Time each from pressing **كوبون جديد** until the list shows it. Each has to stay under 2 minutes. Note where anyone hesitates.

## Page scripts (T058, 25 Dec 2026)

The gzipped scripts named in each page's HTML (1 KB = 1,024 bytes, without the one that only old browsers load). The budget is 265 KB. "Before" is the end of 011.

| Page                        |   Before |    After |
| --------------------------- | -------: | -------: |
| Home                        | 252.7 KB | 253.0 KB |
| Category, new, best sellers | 258.5 KB | 258.7 KB |
| Product                     | 263.7 KB | 263.9 KB |
| Search                      | 259.3 KB | 259.5 KB |
| Bag                         | 235.2 KB | 238.1 KB |
| Favourites                  | 248.6 KB | 248.8 KB |
| Sign-in                     | 250.2 KB | 250.5 KB |
| Checkout                    | 256.4 KB | 258.7 KB |
| Confirmation                | 233.8 KB | 234.5 KB |
| Account: details            | 252.3 KB | 252.6 KB |
| Account: orders             | 234.8 KB | 235.0 KB |
| Account: one order          | 239.2 KB | 239.8 KB |
| Account: favourites         | 250.8 KB | 251.1 KB |
| Account: addresses          | 252.5 KB | 252.9 KB |

**The product page has 1.1 KB left.** The next feature that adds to it has to take something out first.

## Found by the last checks (T057, T059 and T060)

Accessibility was checked with axe and the keyboard in Arabic and English, light and dark. In the shop, at 320, 390, 1024 and 1440 px: the code field open, refused, applied and waiting, in the drawer, on the bag page and at the checkout. In the dashboard: the list, the form with one code, with a batch, with chosen customers and locked, the report and the delete dialog. Motion and layout shift of the discount line were checked too: it only fades when reduced motion is asked for, and nothing shifts. One fault came up and is fixed:

- Switching a coupon on or off in the list with the keyboard lost the focus, because the switch was disabled while it saved. It now stays focusable and ignores a second press. **The switch in the list of categories (004) still has the same fault.**

The screenshots showed one more, fixed as well: on a desktop the average order in the report broke into two lines.

A security review of the branch, by a reviewer who had not written it, found nothing of high or medium severity. One low finding is fixed, with a test: the limit of wrong codes per network address counted every IPv6 address for itself, and one connection has billions of them. All limits per address now count an IPv6 network (/64) as one. **This changes the older limits too**: sign-in codes, search, new guests and placing an order.

It also noted things that stay as they are:

- A right code gives its try back without looking whether new ten minutes began in between. Used on purpose, that gives at most 9 more tries to a shopper and 99 to an address in ten minutes.
- An order that waits for another one is judged by the time at which it began to wait, so a coupon can still be used for that moment after its end.
- If a customer deletes her account in the same instant in which a colleague saves a coupon that names her, her number (never her name or phone) can stay in the list of that coupon.
- The names of chosen customers need only the right to read coupons. Today every role with that right can also read customers.

## The full run (T059, 25 Dec 2026)

| Suite                                                            | Result                                      |
| ---------------------------------------------------------------- | ------------------------------------------- |
| Backend (domain, application, architecture, API)                 | 2,110 passed, the 5 speed tests are skipped |
| The speed tests of coupons, the bag and the checkout, each alone | 3 passed                                    |
| Frontend unit tests                                              | 1,758 passed                                |
| Browser tests with the API                                       | 211 passed                                  |
| Browser tests of the shells and pages without its data           | 106 passed                                  |
| Component gallery                                                | 72 passed                                   |

The backend ran in three parts at the same time. Under that load `Saving_the_order_of_100_products_takes_under_a_second` (004) took 1.6 s; alone it passes. The browser tests ran on three copies of the shop at the same time. Nine of them expect the shop on port 3000, so they passed only when repeated there.

CI has two more browser jobs: a third part for the accessibility of the shop, and one for orders and coupons. Without them the new tests would have come close to the limit of 15 minutes.
