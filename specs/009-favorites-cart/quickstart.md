# Favourites and cart (guest)

## Set up

Follow the [foundation setup](../001-foundation/quickstart.md). There is no migration: a guest's lists live in Redis for 30 days after her last visit.

The API has two new settings:

| Setting                            | Meaning                                                                                                                                                                     |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ForwardedHeaders:TrustedNetworks` | The networks of the host's proxies, as CIDR ranges, for example `10.0.0.0/8`. The API believes `X-Forwarded-For` only from them and from its own machine. Empty by default. |
| `Shopping:NewGuestsPer10Minutes`   | How many times one address may start new lists in 10 minutes. 100 by default. Raise it only for browser tests, where every guest comes from one address.                    |

**`ForwardedHeaders:TrustedNetworks` has to be set before launch** ([016](../016-notifications-seo-launch/spec.md)). Without it all shoppers behind the host's proxy count as one address, so the 101st new guest in 10 minutes cannot add anything. The newsletter and search limits share the same rule. Check on the deployed site that two connections are told apart.

## Try each story

1. **Fill a bag (US1).** Open a category in a private window and press **أضيفي إلى الحقيبة** on two cards. The count in the header rises and the drawer stays closed. Press the bag icon: the drawer slides in with the newest line first. Raise a quantity and remove a line. **عرض الحقيبة** opens `/ar/cart` with the same lines. Close the browser and open the page again: the bag is as you left it.
2. **Keep favourites (US2).** Press a few hearts and open `/ar/favorites`: the newest is first, with today's price. **انقلي إلى الحقيبة** asks for a size when there is one, puts the piece in the bag and takes it off the list. A sold-out piece stays, marked, with a link to its page.
3. **See what changed (US3).** With pieces in the bag, open the dashboard. Change the price of one, lower the stock of another below her quantity, and archive a third. Open the bag: each line says what happened and the subtotal is current. Reload: the notices are still there. Close the drawer, or go from `/ar/cart` to another page, and open the bag again: only the archived line still has its notice, until it is removed.
4. **Follow the shipping (US5).** In the shipping settings set fees of 50, 70 and 90 and free shipping from 1,500. A bag of 1,300 says "يبدأ من ٥٠ ج.م" and "أضيفي ٢٠٠ ج.م للشحن المجاني" with a bar. At exactly 1,500 it says "مجاني".
5. **Block cookies.** Turn cookies off for the shop and press a heart or an add. Nothing is saved, the count stays, and a message says why.

US4, joining a guest's lists with her account, is part of 010.

## Automated checks

On a disposable database, with the API's settings of [008](../008-search-filters-sort/quickstart.md#automated-checks) and `Shopping__NewGuestsPer10Minutes=100000`:

```sh
dotnet test --project backend/tests/DarKhadija.Domain.Tests
dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests
pnpm -C frontend test
pnpm -C frontend e2e --project=dashboard-api storefront-bag storefront-favorites storefront-a11y storefront-motion
```

The speed test is skipped in the normal run. Run it alone:

```sh
CART_SPEED=1 dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests --filter-class "*CartSpeedTests" --output Detailed
```

## Speed (T049, 22 Dec 2026)

20,000 products, one request at a time through the API, with 8 guests who each filled a bag of 30 lines. SQL Server 2025 and Redis ran in containers with 3.8 GB together. The laptop was on battery in low-power mode, which halves its processor speed.

| Request                                      | Limit (p95) | Median |   p95 | Slowest |
| -------------------------------------------- | ----------: | -----: | ----: | ------: |
| One more piece, 30 lines in the bag (SC-001) |      150 ms |   4 ms |  8 ms |   12 ms |
| A new line, up to the 30th                   |      150 ms |   4 ms |  8 ms |   18 ms |
| Reading a bag of 30 lines                    |        none |   7 ms | 17 ms |  306 ms |

The first add and the first read after a start are slower (about 0.3 s each), because the queries are prepared then. The network between the shopper and the API is not in these figures.

## Page scripts (T052, 22 Dec 2026)

The gzipped scripts named in each page's HTML (1 KB = 1,024 bytes, without the one that only old browsers load). The budget is 265 KB. "Before" is the end of 008.

| Page                        |   Before |    After |  Added |
| --------------------------- | -------: | -------: | -----: |
| Home                        | 250.9 KB | 251.8 KB | 0.9 KB |
| Category, new, best sellers | 257.6 KB | 257.5 KB |   none |
| Product                     | 261.7 KB | 262.6 KB | 0.9 KB |
| Search                      | 258.3 KB | 258.3 KB |   none |
| Bag                         |          | 234.1 KB |        |
| Favourites                  |          | 247.6 KB |        |

The drawer loads on the first press of the bag icon, so it is not in these numbers. The product page has 2.4 KB left.

## Found by the last checks (T050 and T051)

Accessibility was checked with axe and the keyboard at 320, 390, 768, 1024, 1280 and 1440 px, in Arabic and English, light and dark: the drawer, the bag with and without notices, the empty bag, and favourites down to the empty list. Motion was checked at 390 and 1440 px. Three faults came up and are fixed:

- After a line was removed the focus went to the next line, but no focus ring showed there.
- Under reduced motion every drawer appeared at once. It now fades in 150 ms, as the design system asks. This also holds for the filter drawer, the size guide, the menu and the dashboard's drawers.
- The footer jumped when the bag or the favourites arrived (a layout shift of up to 0.15). Both pages are now at least one screen high, so the footer starts below the screen.

When the server takes longer than half a second to remove a line, the browser counts the lines below it moving up as a layout shift. They move because she removed something, so this was left as it is.

## The full run (T054, 22 Dec 2026)

| Suite                                                  | Result                                      |
| ------------------------------------------------------ | ------------------------------------------- |
| Backend (domain, application, architecture, API)       | 1,427 passed, the 2 speed tests are skipped |
| Frontend unit tests                                    | 1,274 passed                                |
| Browser tests with the API                             | 154 passed                                  |
| Browser tests of the shells and pages without its data | 106 passed                                  |
| Component gallery                                      | 60 passed                                   |

Two tests depend on timing and passed on a second run:

- `Saving_the_order_of_100_products_takes_under_a_second` fails when the machine is busy. Its class passed when it ran alone.
- "the home page is prebuilt" expects `HIT`. The page is `STALE` when its copy is older than 25 seconds, although it still comes from the cache.

Playwright uses servers that are already open on ports 3000 and 3001, so close development servers first. Three accessibility checks now wait until the menu or drawer has faded in.
