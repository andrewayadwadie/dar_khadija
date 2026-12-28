# Notifications, SEO, performance and launch

T074 completes this page: setting up, trying each story, automated checks, page weights and what is measured on the opening day.

## Is SQL Server Express fast enough? (T002, 27 Dec 2026)

**Yes.** On this laptop Express is about as fast as the edition used until now (Developer, which has everything Enterprise has). One limit is missed, by both editions alike: the filter counts with 20,000 products. The overview of a whole year is close to its limit. Both are explained below.

Each speed test of 008 to 015 ran alone on Express with 3 GB, through the API, with the quantities of its own feature:

```sh
SQL_EDITION=Express CART_SPEED=1 dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests --filter-class "*CartSpeedTests" --output Detailed
```

`SQL_EDITION` starts the tests' own SQL Server as that edition and stops when the server says it is another one. Without it nothing changes. It does not start a server when `TEST_SQL_CONNECTION` names one, only checks it.

**Conditions**: containers with 2 processors and 3.8 GB together, beside two idle ones; SQL Server emulated, because it has no ARM version. The laptop was on battery in low-power mode, which halves its processor speed. The older times of 009, 011, 013 and 015 were taken in that mode too; those of 008 and 010 on mains power, and 012 does not say.

| Request                                              | Limit (p95) | Before | Express |
| ---------------------------------------------------- | ----------: | -----: | ------: |
| Suggestions, a phrase as it is typed (008)           |      150 ms |  40 ms |   78 ms |
| List with 3 filter groups (008)                      |      300 ms | 166 ms |  251 ms |
| The same list with a search text (008)               |      300 ms | 114 ms |  186 ms |
| **Filter counts with 3 groups (008)**                |  **300 ms** | 269 ms | **546 ms** |
| One more piece, 30 lines in the bag (009)            |      150 ms |   8 ms |    5 ms |
| Registering with 30 lines and 200 favourites (010)   |      300 ms |  65 ms |   93 ms |
| Signing in, the same lists joined (010)              |      300 ms |  41 ms |   64 ms |
| Placing an order of 5 lines, one at a time (011)     |      500 ms |  64 ms |   67 ms |
| Placing an order of 5 lines, 10 at the same time (011) |    500 ms | 354 ms |  271 ms |
| Placing an order of 30 lines (011)                   |      500 ms |  92 ms |  103 ms |
| Dashboard search by name (011)                       |    1,000 ms | 257 ms |  268 ms |
| Dashboard search by the customer's phone (011)       |    1,000 ms |  17 ms |  215 ms |
| A guest applies a coupon (012)                       |      200 ms |  17 ms |   29 ms |
| A customer applies a coupon (012)                    |      200 ms |  21 ms |   40 ms |
| Placing an order with a coupon (012)                 |      500 ms |  43 ms |   95 ms |
| A guest rates a product with 500 reviews (013)       |      300 ms |  21 ms |   25 ms |
| A page of `/reviews`, not cached (013)               |      200 ms |  74 ms |   77 ms |
| A page far down in `/reviews` (013)                  |      200 ms | 163 ms |  137 ms |
| The home page with its reviews (013)                 |      200 ms |  89 ms |  105 ms |
| The overview, 30 days (015)                          |    1,000 ms | 486 ms |  583 ms · 623 ms |
| **The overview, 366 days (015)**                     |    1,000 ms | 773 ms | **1,244 ms** · 939 ms |
| The customers list, the slowest of its 5 orders (015) |   1,000 ms | 333 ms |  363 ms |
| The reports of 366 days, the slowest (015)           |    1,000 ms | 306 ms |  331 ms |

The overview ran twice on Express, so it has two times. 014 has no speed test.

**What was checked where a limit was missed or came close:**

- **Filter counts.** Developer took 578 ms the same hour, so it is not the edition. 008 measured 584 ms in low-power mode as well, and 013 measured 301 ms on mains power, which Andrew accepted on 25 December. The time grows with the number of products: **with 2,000 instead of 20,000 it is 76 ms** on Express, in low-power mode. Nothing was changed. The times on mains power are still missing for Express.
- **The overview of a year.** Developer took 949 ms the same hour, and its 30 days had a p95 of 3,860 ms because the laptop was disturbed, so single runs differ a lot. The requirement (015, SC-001) is about 30 days, and those stay below 1 second. The slowest part on Express is the low stock, in both runs (median 699 and 761 ms, Developer 466 ms). An index on the stock made no difference, because in this test 54,856 of 120,000 variants are low and all have to be sorted by name. A real shop has a few dozen.
- **The customer's phone** in the order search takes 0.2 s where 011 had 17 ms. That is far below its limit, and it was not compared with Developer, so whether it is the edition or a later feature is not known.

**What the live server changes**: 4 or more real x86 cores without emulation, against 2 emulated ones here. Memory was no problem: the test's SQL Server never used more than about 1.1 GB. T074 runs the tests once more on Express, with the laptop on mains power.

**A trap when renting**: Express uses 4 cores, but of *one* processor. Some rented machines show every core as a processor of its own, and Express would then run on a single core. `setup.sh` checks this (T067). To see it by hand, look for "using … logical processors" in the log of SQL Server.

## Weight and speed of the pages (T058, T059, 27 Dec 2026)

Both checks look at the production build with the API and both apps running, on a database without other products:

```sh
pnpm -C frontend demo-shop    # once: 18 pieces with pictures as heavy as photos
pnpm -C frontend page-weight  # --save writes page-weight.json anew after a wanted change
pnpm -C frontend lighthouse
```

**Scripts per page**, gzipped, at most 265 KB. "013" is the last time that all of them were weighed:

| Page                        |      013 |      Now |
| --------------------------- | -------: | -------: |
| Home                        | 254.3 KB | 252.8 KB |
| Category, new, best sellers | 258.4 KB | 256.9 KB |
| Product                     | 264.0 KB | 262.8 KB |
| Search                      | 259.2 KB | 257.8 KB |
| `/reviews`                  | 245.3 KB | 244.0 KB |
| Text page                   |          | 228.0 KB |
| Contact                     |          | 238.0 KB |
| Bag                         | 237.7 KB | 236.5 KB |
| Favourites                  | 248.4 KB | 247.2 KB |
| Sign-in                     | 250.0 KB | 248.7 KB |
| Checkout                    | 258.2 KB | 257.0 KB |
| Account, the heaviest       | 252.5 KB | 251.2 KB |

The visits, the reports of errors and the error pages would have taken the product page to 268.5 KB. Compiling the texts when building (`precompile` of next-intl) saved 8 KB on every page.

**Lighthouse**, as a phone, on a laptop on battery in low-power mode. Five times in a row, each time the median of three runs:

| Page     | Performance | Accessibility | SEO | Shift | Largest paint |
| -------- | ----------: | ------------: | --: | ----: | ------------: |
| Home     |     98 – 99 |           100 | 100 |     0 |         1.2 s |
| Category |    99 – 100 |           100 | 100 |     0 |         1.1 s |
| Product  |          99 |           100 | 100 |     0 |         1.1 s |

The limits are 90, 95, 100 and no shift at all. The machines of CI have not run it yet.

## The two tools, tried once with real ones (T056, 27 Dec 2026)

- **GlitchTip 7.0.3**: an error of the API, of a page and of the storefront's own server arrived. The errors held a phone number, an email address, a name in an address and a query; a search through everything GlitchTip had stored found none of them. It needed no Redis: `VALKEY_URL` empty, 0.2 GB of memory.
- **Umami 3.5.1** took the page views and the search event, of the other site only `google.com`. It has no column for network addresses.

## The live server, rehearsed (T060 to T068, 28 Dec 2026)

`infra/test/rehearsal.sh` goes through the server's whole life on one machine with Linux, with made-up settings and certificates: about 5 minutes, the building of the images included when they are still in Docker's cache. CI runs it on `main` and when a pull request touches the server. With `--keep` it leaves the server running at the end. On a Mac it needs a virtual machine with Docker and Rosetta (`colima start --profile rehearsal --vm-type vz --vz-rosetta --cpu 4 --memory 7`), and in it Node.js and the Chromium of Playwright.

Measured there (4 cores, 7 GB, SQL Server under Rosetta, 18 products):

| What | Result |
| --- | --- |
| A release while 6 visitors ask without a pause | 3,300 to 6,400 answers each time, none failed |
| Two pages opened before a release | filters, search and bag opened after it; the next page came from the new release |
| Copies that cannot start, tables that cannot be changed, a commit without images | the old one goes on |
| Everything deleted, brought back from the bucket, released again | 58 seconds, with an almost empty database |
| Restore test (`drill.sh`) | 12 seconds |

`setup.sh` was tried by hand on a fresh Ubuntu 26.04 (ARM, `DK_TRIAL=1`): 68 seconds until it asks for the settings, then 98 with images that were there already. From a second network only 22, 80 and 443 were open, over IPv4 and IPv6, also when a container published another port. The key of the workflows released, closed and opened, and was refused for everything else, copying a file too. After a restart of the machine the shop answered 11 seconds after the start.

Not tried, because it needs the real server: x86 and its number of cores, Let's Encrypt, Cloudflare in front, GitHub's workflows `Release` and `Open or close the shop`, R2, emails of the alarms (T070 to T072).
