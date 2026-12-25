# Reviews

## Set up

Follow the [coupons setup](../012-coupons/quickstart.md). There is one migration (`Reviews`); in development the API applies it when it starts. It gives every product an empty row in `ProductRatings`; nothing else moves, because nobody could send a review before 013. There are no new packages.

New settings, with their defaults:

| Setting                          | Default | Meaning                                                      |
| -------------------------------- | ------: | ------------------------------------------------------------ |
| `Reviews:SendsPerGuestPerHour`   |       5 | How often one guest sends or changes a review                |
| `Reviews:SendsPerCustomerPerDay` |      20 | The same for one customer                                    |
| `Reviews:SendsPerAddressPerHour` |      30 | The same for one network address, whoever sends              |

Reviews are decided in the dashboard under **التقييمات**, by the Owner or a Manager.

## Before launch

- [ ] `ForwardedHeaders:TrustedNetworks` ([009](../009-favorites-cart/quickstart.md)). Without it the whole shop counts as one network address and shares 30 reviews an hour.
- [ ] The API goes out first, then the storefront: the new storefront reads `stars`, `/reviews` and the reviews of the home page, which an old API does not have.
- [ ] Phases 1 to 5 are released together. Before Phase 5 a deleted account would leave its comments.
- [ ] SC-002 measured, as below.

## Try each story

1. **Rate a piece (US1).** Open a product without signing in and press **قيّمي المنتج**. Choose four stars, write a comment and press **إرسال التقييم**. The stars count at once, and the comment says **قيد المراجعة**. A comment with a link or an email address is refused at its field, and what she typed stays. Come back to the page: the block shows her rating with **تعديل** and **حذف**. A product shows its average from 3 ratings on.
2. **Keep it with an account (US1).** Sign in with the same browser: the review is hers now, signed with her first name and an initial. After an order with that piece is delivered, the order asks for a rating of each piece she kept, and her comment carries **شراء موثّق**.
3. **Decide (US2).** The number beside **التقييمات** in the menu says how many wait. Select some and press **اعتماد** or **رفض**; a declined one stops counting. Change a comment in the shop while its row is selected and decide then: that one is skipped, and the message says why. Open a row for the drawer with **تمييز في الصفحة الرئيسية** and **ملاحظة الإدارة**.
4. **Read them (US3).** An approved comment is on `/ar/reviews` and in **آراء عملائنا** on the home page within a minute, the featured ones first. Set it back with **إعادة للمراجعة** and it leaves both. The filter and **Load more** also work without JavaScript.
5. **Her own (US4).** **حسابي › تقييماتي** lists everything she sent: **قيد المراجعة**, **منشور**, **غير منشور**, or no word for stars alone. **حذف** asks first and puts the focus on the next review.

## Automated checks

On a disposable database, with the API's settings of [011](../011-checkout-orders/quickstart.md#automated-checks) and `Reviews__SendsPerGuestPerHour=1000`, `Reviews__SendsPerCustomerPerDay=1000`, `Reviews__SendsPerAddressPerHour=100000`:

```sh
dotnet test --project backend/tests/DarKhadija.Domain.Tests
dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests
pnpm -C frontend test
pnpm -C frontend e2e --project=dashboard-api storefront-reviews dashboard-reviews storefront-account storefront-home storefront-a11y storefront-motion
```

The speed test is skipped in the normal run. Run it alone:

```sh
REVIEW_SPEED=1 dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests --filter-class "*ReviewSpeedTests" --output Detailed
```

After the run every product's figures are compared with its reviews (SC-003), as after the tests of sending, deciding, merging and deleting an account.

## Speed (T054, 25 Dec 2026)

Through the API, with 20,000 products, 5,000 orders, 10,000 customers and 10,000 reviews, 500 of them of one product. SQL Server 2025 and Redis ran in containers with 2 processors and 3.8 GB together. The laptop was on battery in low-power mode. The whole request is timed.

| Request                                             | Limit (p95) | Median |    p95 | Slowest |
| --------------------------------------------------- | ----------: | -----: | -----: | ------: |
| A guest rates the product with 500 reviews (SC-004) |      300 ms |  15 ms |  21 ms |  245 ms |
| She changes it (SC-004)                             |      300 ms |  14 ms |  21 ms |   51 ms |
| Rating that product, 10 at the same time            |        none | 103 ms | 868 ms |  946 ms |
| A page of `/reviews`, not cached (SC-004)           |      200 ms |  64 ms |  74 ms |  519 ms |
| A page far down in `/reviews`, not cached (SC-004)  |      200 ms | 139 ms | 163 ms |  181 ms |
| The home page with its reviews, not cached          |     200 ms¹ |  85 ms |  89 ms |   94 ms |
| A page of her own reviews                           |     200 ms¹ |   6 ms |  15 ms |  127 ms |
| Dashboard: those that wait                          |     200 ms¹ |  46 ms | 110 ms |  179 ms |
| Dashboard: all, stars alone too                     |     200 ms¹ |  27 ms |  64 ms |   95 ms |
| Dashboard: one star of one product                  |     200 ms¹ |  16 ms |  26 ms |   60 ms |
| Dashboard: the counts of the tabs                   |     200 ms¹ |   7 ms |   9 ms |   25 ms |

¹ The spec names no limit here; this one is the test's own.

"10 at the same time" has no limit. Everybody who rates one product waits for its row, so the stars are always right, and ten at once stand in one queue. Different products do not wait for each other.

## Measured by hand before launch

- **SC-002, 50 waiting reviews in under 5 minutes.** Ask one person of the shop to decide 50 reviews in **التقييمات**: read each comment, select, approve or decline. Time it from opening the page until nothing waits.

## Page scripts (T050 and T055, 25 Dec 2026)

The gzipped scripts named in each page's HTML (1 KB = 1,024 bytes, without the one that only old browsers load). The budget is 265 KB. "Before" is the end of 012.

| Page                        |   Before |    After |
| --------------------------- | -------: | -------: |
| Home                        | 253.0 KB | 254.3 KB |
| `/reviews` (new)            |          | 245.3 KB |
| Category, new, best sellers | 258.7 KB | 258.4 KB |
| Product                     | 263.9 KB | 264.0 KB |
| Search                      | 259.5 KB | 259.2 KB |
| Bag                         | 238.1 KB | 237.7 KB |
| Favourites                  | 248.8 KB | 248.4 KB |
| Sign-in                     | 250.5 KB | 250.0 KB |
| Checkout                    | 258.7 KB | 258.2 KB |
| Confirmation                | 234.5 KB | 234.1 KB |
| Account: details            | 252.6 KB | 252.1 KB |
| Account: orders             | 235.0 KB | 234.6 KB |
| Account: one order          | 239.8 KB | 239.9 KB |
| Account: my reviews (new)   |          | 236.2 KB |
| Account: favourites         | 251.1 KB | 250.7 KB |
| Account: addresses          | 252.9 KB | 252.5 KB |

**The product page has 1.0 KB left.** Its form for a rating is loaded only when she presses the button. The next feature that adds to this page has to take something out first.

## Found by the last checks (T053, T054 and T055)

Accessibility was checked with axe and the keyboard in Arabic and English, light and dark, at six widths from 320 to 1440 px: the rating block closed, open, refused and sent, `/reviews` with its filter and **Load more**, My reviews with the delete dialog, and the inbox with its bulk bar and drawer. Two faults came up and are fixed:

- At 320 px a star filter that had the focus was partly hidden, because the filters stood in one row that scrolls sideways. They now wrap. **The subcategories of a category page (006) still have the same fault:** on phones of 320 and 390 px up to 80 of the 116 px of a focused one are hidden.
- In My reviews the word for the state jumped from the end of the line to the next line, depending on the name of the piece. It now stands beside the stars, as in the rating block, and the placeholders are as high as a card, so nothing moves when the reviews arrive.

Things that stay as they are:

- `/reviews?page=n` draws pages 1 to n up to page 5. Past it, it draws only page n, so that the link to the next page also works without JavaScript.
- The inbox says that the shopper changed a review after the list was opened. The same message comes when a colleague decided it or saved a note in between.
- Everybody who rates one product at the same moment waits in one queue (see Speed).

## The full run (T055, 25 Dec 2026)

| Suite                                                    | Result                                      |
| -------------------------------------------------------- | ------------------------------------------- |
| Backend (domain, application, architecture, API)         | 2,378 passed, the 6 speed tests are skipped |
| The speed tests of reviews and of customers, each alone  | 2 passed                                    |
| Frontend unit tests                                      | 1,895 passed                                |
| Browser tests with the API                               | 228 passed                                  |
| Browser tests of the shells and pages without its data   | 106 passed                                  |
| Component gallery                                        | 72 passed                                   |

The backend ran in the four parts of CI, three at a time. Under that load `Saving_the_order_of_100_products_takes_under_a_second` (004) took 6.3 s; alone it passes. The browser tests ran on three copies of the shop at the same time. Nine of them failed under that load, or because the tests of the account and of the checkout switched the governorates of one shop at the same time; each passed when repeated on a quieter machine.

The customers' speed test ran again because signing in now also moves her reviews: joining 30 lines and 200 favourites has a p95 of 24 ms.

CI has one more backend part (`orders-reviews`: orders, coupons and reviews, taken out of `rest`) and one more browser part (`reviews`). Without them `rest`, at 11.9 minutes before Phase 3, would have come close to the limit of 15 minutes. The new parts have not run on GitHub yet.
