# Search, filters and sort

## Set up

Follow the [foundation setup](../001-foundation/quickstart.md). After the 008 migration, fill the search words of the products that already exist:

```sh
dotnet run --project backend/src/DarKhadija.Api -- admin rebuild-search
```

It can be run again at any time. 20,000 products took about 40 seconds. Every later save or rename keeps its own words up to date.

The storefront has one new setting beside `API_URL` and `REVALIDATION_SECRET`:

| Setting                  | Meaning                                                                                                                                                                                                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SHOPPER_ADDRESS_HEADER` | The request header in which the host puts the shopper's address, for example `cf-connecting-ip` behind Cloudflare. Name one that the host always overwrites. The storefront passes the address on to the API with `REVALIDATION_SECRET`, so that the search limit counts per shopper. |

Without it, searches drawn on the server share one limit, and the storefront warns once in its log. That is fine on a developer's machine. Searches made in the browser are not affected.

## Try each story

1. **Find by typing (US1).** Publish a few dresses and abayas. Open `/ar` and press the search field, or `/`. Type "فستان سهره": about 300 ms after the last letter, up to 6 products and 3 categories appear. Walk through them with the arrows and open one with Enter. Type a word with one wrong letter: "هل تقصدين" offers the right one. Enter in the field opens `/ar/search?q=…`. On a phone, search is in the menu and fills the screen. Turn JavaScript off: the header's field still opens the results.
2. **Narrow with filters (US2).** Open a category and press **تصفية**. Choose a colour and a size: the button counts the results before the drawer closes, and the pink button applies them. A colour and a size match only a product with that exact variant in stock. The chips take off one filter each, and Back undoes the last step. Copy the address to another browser: the same chips and results are there, already in the page's HTML.
3. **Follow a tag (US3).** Give a few pieces the same tag in the product editor. On the product page, press the tag: the search page lists every visible piece that has it, with the same filters and sorts. The tag words themselves can be typed in the search field too.
4. **See what shoppers look for (US4).** Search the shop for a piece you have and for one you do not. In the dashboard open **البحث** (`/ar/insights/search`): both are counted for the last 30 days, and the second is under **بحث بلا نتائج**. **إضافة مرادف** takes its words to the synonyms; join them with a word you do sell, and the same search finds the piece. **إضافة للشائعة** takes a text to the popular searches, which open under an empty search field. Reloading a results page or sorting it does not count a second search. What shoppers typed is only shown here.

## Automated checks

On a disposable database, with the API's settings of [007](../007-product-detail/quickstart.md#automated-checks) and `Search__ReadsPer10Seconds=5000`, because all the tests search from one address:

```sh
dotnet test --project backend/tests/DarKhadija.Domain.Tests
dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests
pnpm -C frontend test
pnpm -C frontend e2e --project=dashboard-api storefront-search storefront-filters storefront-a11y storefront-motion dashboard-search catalog-a11y
pnpm -C frontend e2e:gallery
```

The whole suite needs an API on `https`: page pictures must have an `https` address. Build the dashboard without `NEXT_PUBLIC_API_URL`, so that it forwards `/api` itself; the storefront needs that setting unless the API is on `https://localhost:7001`. The development certificate has to be trusted.

The speed test is skipped in the normal run. Run it alone, on mains power:

```sh
SEARCH_SPEED=1 dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests --filter-class "*SearchSpeedTests"
```

## Speed (T054, 22 Dec 2026)

20,000 products with 919,835 search words, nothing cached, one request at a time through the API. SQL Server 2025 ran in a container with 2 processors and 3.8 GB, on a laptop on mains power.

| Request                                       | Limit (p95) | Median |    p95 | Slowest |
| --------------------------------------------- | ----------: | -----: | -----: | ------: |
| Suggestions, a phrase as it is typed (SC-001) |      150 ms |  22 ms |  40 ms |   59 ms |
| Suggestions, one word                         |      150 ms |  42 ms |  80 ms |  255 ms |
| List with 3 filter groups (SC-003)            |      300 ms | 103 ms | 166 ms |  233 ms |
| The same list with a search text              |      300 ms |   9 ms | 114 ms |  166 ms |
| Filter counts with 3 groups                   |      300 ms | 256 ms | 269 ms |  458 ms |
| Filter counts of the whole shop               |        none | 268 ms | 291 ms |  470 ms |

Three changes came out of the first run:

- Suggestions for several words took 5.7 s, because SQL Server chose a bad plan for the join per word. The words are now read once from the index and combined in code.
- The filter counts took 582 ms. The unique index on variants now also holds `IsActive`, `IsRetired` and `StockQuantity` (migration `VariantStockInIndex`), and the counts check a colour or size only when one is chosen.
- The very first search after a start still takes about a second.

**The filter counts have little room.** On battery with low-power mode on, which halves this laptop's processor speed, the same test failed: the list took 343 ms and the counts 584 ms, while suggestions stayed at 187 ms for one word and 81 ms for a phrase. The figures above are from before the test was made to fill its shop in parallel; the requests it measures are the same. Measure again on the real server before the shop grows to thousands of pieces.

## Page scripts (T065 and T058, 22 Dec 2026)

The gzipped scripts named in each page's HTML, for the last commit before this work and at the end of it, both built and weighed the same way. The budget is 265 KB.

| Page                        |   Before |    After |  Added |
| --------------------------- | -------: | -------: | -----: |
| Home                        | 250.3 KB | 250.9 KB | 0.6 KB |
| Category, new, best sellers | 255.3 KB | 257.6 KB | 2.3 KB |
| Product                     | 261.0 KB | 261.7 KB | 0.7 KB |
| Search                      |          | 258.3 KB |        |

The overlay and the filter drawer load on first use, so they are not in these numbers. The product page has 3.3 KB left.

**Layout shift** was watched on a filtered category and the search page, as a Pixel 7 and at 1440 × 900. None was recorded while they loaded. The chips are drawn on the server, so they do not push the grid down. When a filter is chosen, its chip's place is there at once, also while a slow answer is on its way. The cards then take their places in the new list, which is the change that was asked for.

## Lighthouse (T058, 22 Dec 2026)

Lighthouse 13.9.1, mobile, on `/{locale}/c/dresses` and the search page with 8 results, three runs each. The laptop was in low-power mode. A physical phone on 4G was unavailable.

| Page              | Simulated (default) | Slow network and processor really applied |
| ----------------- | ------------------- | ----------------------------------------- |
| Category, Arabic  | 85 (85–86)          | 94 (93–94)                                |
| Category, English | 85 (85–85)          | 94 (89–94)                                |
| Search, Arabic    | 100 (100–100)       | 94 (93–94)                                |
| Search, English   | 84 (84–84)          | 94 (94–94)                                |
| Accessibility     | 100 in all runs     | 100 in all runs                           |
| Layout shift      | 0 in all runs       | below 0.001 in all runs                   |

**Three of the four pages miss 90 in the default mode.** It estimates 4.1 to 4.4 s for the largest paint, which is a card picture, while the measured largest paint with a slow network came after about 1.6 s, together with the first one. The code of `main` before 007 and 008 scored 82 to 85 on the same category and data, so 008 did not cause it. Loading the first pictures with a high priority changed nothing and was taken out. Check it again on the deployed site.

## Found by the full run (T060, 22 Dec 2026)

The full browser run also found faults outside search. All are fixed:

- With a WhatsApp number set, its floating button covered links that had the keyboard focus. The page now keeps that much room free when it scrolls to them.
- The dashboard's table made its buttons anew whenever the page around it was drawn again, so the message after copying a product could get lost.
- The list of tags in the product editor showed no focus ring once there were tags to choose.
- The placeholders of seven dashboard lists had a name that screen readers ignore.
