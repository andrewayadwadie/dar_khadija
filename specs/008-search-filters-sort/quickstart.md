# Search, filters and sort

Started with US1 and US2. The search log, the dashboard page and the final results are added in T057 and T058.

## Set up

Follow the [foundation setup](../001-foundation/quickstart.md). After the 008 migration, fill the search words of the products that already exist:

```sh
dotnet run --project backend/src/DarKhadija.Api -- admin rebuild-search
```

The storefront has one new setting beside `API_URL` and `REVALIDATION_SECRET`:

| Setting | Meaning |
| --- | --- |
| `SHOPPER_ADDRESS_HEADER` | The request header in which the host puts the shopper's address, for example `cf-connecting-ip` behind Cloudflare. Name one that the host always overwrites. The storefront passes the address on to the API with `REVALIDATION_SECRET`, so that the search limit counts per shopper. |

Without it, searches drawn on the server share one limit, and the storefront warns once in its log. That is fine on a developer's machine. Searches made in the browser are not affected.

## Try each story

1. **Find by typing (US1).** Publish a few dresses and abayas. Open `/ar` and press the search field, or `/`. Type "فستان سهره": about 300 ms after the last letter, up to 6 products and 3 categories appear. Walk through them with the arrows and open one with Enter. Type a word with one wrong letter: "هل تقصدين" offers the right one. Enter in the field opens `/ar/search?q=…`. On a phone, search is in the menu and fills the screen. Turn JavaScript off: the header's field still opens the results.
2. **Narrow with filters (US2).** Open a category and press **تصفية**. Choose a colour and a size: the button counts the results before the drawer closes, and the pink button applies them. A colour and a size match only a product with that exact variant in stock. The chips take off one filter each, and Back undoes the last step. Copy the address to another browser: the same chips and results are there, already in the page's HTML.

## Automated checks

On a disposable database, with the API's settings of [007](../007-product-detail/quickstart.md#automated-checks) and `Search__ReadsPer10Seconds=5000`, because all the tests search from one address:

```sh
dotnet test --project backend/tests/DarKhadija.Domain.Tests
dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests
pnpm -C frontend test
pnpm -C frontend e2e --project=dashboard-api storefront-search storefront-filters
pnpm -C frontend e2e:gallery
```

## Page scripts (T065, 22 Dec 2026)

The gzipped scripts named in each page's HTML, for the last commit before this work and after US1 and US2, both built and weighed the same way. The budget is 265 KB.

| Page | Before | After | Added |
| --- | ---: | ---: | ---: |
| Home | 250.3 KB | 250.9 KB | 0.6 KB |
| Category, new, best sellers | 255.3 KB | 257.4 KB | 2.1 KB |
| Product | 261.0 KB | 261.7 KB | 0.7 KB |
| Search | | 257.4 KB | |

The overlay and the filter drawer load on first use, so they are not in these numbers. The product page has 3.3 KB left.

**Layout shift** was watched on a filtered category and the search page, as a Pixel 7 and at 1440 × 900. None was recorded while they loaded. The chips are drawn on the server, so they do not push the grid down.
