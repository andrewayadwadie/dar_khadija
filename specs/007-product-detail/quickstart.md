# Product page

## Start with a clean store

Follow the [foundation setup](../001-foundation/quickstart.md) with a new database and a disposable Redis database, and start the API in Development so it applies the migrations and seeds the settings and Owner. Wait for `GET /api/v1/categories` to answer, not only `/ping`: a new database is still being seeded when `/ping` first answers, and signing in then fails. Build and start both apps with the variables listed in the [category quickstart](../006-category-listing-product-card/quickstart.md#start-with-a-clean-store). Also set `SITE_URL` to the storefront's address, without which canonical links and structured data have no public origin.

Open the storefront in a new browser profile, Arabic and light first. In the dashboard:

1. In **Settings → Store → Shipping**, keep the low-stock threshold at 5, make the governorates available with 2 to 5 delivery days, and write a return summary in both languages.
2. Create a category **Dresses** with a size guide, and one tag.
3. Publish a pictured dress in black and rose, sizes S, M and L, with an old price, a video address and the tag. In black only L has stock, 3 pieces. Every rose size has 8. Link one picture to black and two to rose, and leave the cover unlinked.
4. Publish five more dresses. Two share the tag and one has no stock.

## Check each story

1. **Choose and add (US1).** Open `/ar/p/{slug}`. Choose black: S and M stay in place, dashed and struck through, and a screen reader hears "غير متوفر بهذا اللون". Press **أضيفي إلى الحقيبة** without a size: the sizes are outlined with "اختاري المقاس" and take the focus. Choose rose and L: the address becomes `?color={id}&size=L`, a reload keeps the choice, and Add raises the bag count. Raise the quantity to 10 and add: "لا تتوفر هذه الكمية الآن. جرّبي كمية أقل" shows, the bag stays as it was, and no stock number appears. Archive a product while its page is open, then press Add: "لم يعد هذا المنتج متاحاً".
2. **Stock status (US2).** Before any choice "متوفر" shows beside the price. Black L shows "بقي ٣ قطع فقط" and the quantity stops at ٣. A rose size shows "متوفر" and stops at ١٠. The product with no stock has a disabled "نفدت الكمية" button and nothing to add.
3. **Gallery (US3).** At 1280 px press a thumbnail: the picture cross-fades. Hover it: it zooms toward the pointer. Choose rose: only its pictures stay. Choose a colour with no pictures: all of them show. At 390 px (touch) swipe: the dots and the "٢ / ٤" counter follow the reading direction. Press the picture: the viewer opens, Tab stays inside it, and Escape gives focus back. The video is always last and loads nothing until played.
4. **Details (US4).** Tabs show from 768 px and an accordion below. **دليل المقاسات** opens the drawer. Tags are plain text until 008. **التوصيل والاسترجاع** shows "يصلكِ خلال ٢–٥ أيام" and the summary. Clear only the English summary in the dashboard and open Shipping again: the Arabic one is still there, and `/en/p/{slug}` no longer shows one. Publish the returns policy: the link to it appears. **شاركي المنتج** opens the device's share sheet, or WhatsApp and copy link where there is none.
5. **Rating (US5).** Nothing about ratings shows, and the structured data has no `aggregateRating`. Until 013 the only way to see the stars is `UPDATE Products SET RatingAverage = 4.7, RatingCount = 3 WHERE Id = ...` on a disposable database, followed by any catalogue save to clear the cache. Then "(٣ تقييمات)" shows.
6. **Continue shopping (US6).** "منتجات مشابهة" lists the dresses that share the tag first and the sold-out one last, never the open one. Open two other products and come back: "شاهدتِ مؤخراً" lists them, newest first. It stays on this device.
7. **Sticky bar (US7).** At 390 px scroll past Add: the bar slides up with the price and the same button, and the WhatsApp button (when a number is set) moves above it. Scroll back: it leaves. It never shows from 768 px.

## Reserved slug preflight

`best-sellers` and `cards` are list routes under `/products/`, so new products cannot take them. A product or redirect saved before that rule keeps working. Before rollout, run the two read-only queries in [plan.md](./plan.md#reserved-product-slug-preflight) against the target catalogue. For every match, check:

| Case | `GET /api/v1/products/by-slug/{word}` | `/ar/p/{word}` and `/en/p/{word}` |
| --- | --- | --- |
| Visible product with that slug | 200 with the product | the page |
| Old address of a visible product | 200 with `redirectTo` | permanent redirect (308), query kept |
| Hidden, archived, deleted or missing | 404 `PRODUCT_NOT_FOUND` | not-found page |

Then check that `GET /api/v1/products/best-sellers` still answers a list and `GET /api/v1/products/cards?ids=1,2` still answers cards in the asked order.

To rehearse it on a disposable database, publish two products, set their slugs straight in SQL to `best-sellers` and `cards`, and rename the second in the dashboard. The queries must list both.

**Rehearsed 22 Dec 2026** on the clean database: the first query listed the `best-sellers` product and the second listed the `cards` alias with its new slug. Every row of the table was as expected in both languages, archiving both products turned the answers into 404, both list routes kept working, and typing `cards` as a new slug was refused with `SLUG_INVALID`. The local development catalogue was also inventoried. It has no products, so no matches. **Still to do before rollout:** the same two queries on the production catalogue, which does not exist yet.

## Automated checks

On a disposable database, export the seeded Owner credentials and start the API with `Auth__AttemptsPerMinute=1000`.

```sh
dotnet test --project backend/tests/DarKhadija.Domain.Tests
dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests
pnpm -C frontend test
pnpm -C frontend e2e --project=dashboard-api storefront-product storefront-a11y settings-shipping
pnpm -C frontend e2e:gallery
```

The accessibility suite now has a product with every part the page can show, and checks it in Arabic light, then English light and both dark themes, at 320, 390, 768, 1024, 1280 and 1440 px, and on a touch phone at 320 and 390 px. It covers axe on each state, the keyboard through the gallery, the viewer, the colours and sizes, the quantity, Add, the tabs or accordion and the size guide drawer (focus kept inside, Escape, focus back), then the whole page from the skip link to the footer. At every stop the focus ring shows, nothing covers the control and it is clear of the header and the sticky bar. The page never scrolls sideways.

It found four problems, now fixed:

- The full-screen viewer's buttons had no focus ring.
- Tab could leave the viewer for the page behind it, where Escape no longer closed it.
- The Tab that scrolls the main button away could leave the focus under the opening sticky bar.
- The screenshots showed the quantity control stretched across the whole column. It now keeps its own width.

The run on 22 Dec 2026 started from a new database and Redis database. The story checks above were followed by a script and by these suites: 449 domain tests, 607 API integration tests, 1,073 frontend unit tests, the 4 product page, 12 accessibility and 6 shipping end-to-end tests, and 60 component gallery tests. Two traps came up:

- `Saving_the_order_of_100_products_takes_under_a_second` failed while lint and the unit tests ran beside it, and passed on its own. Run the integration tests alone.
- The accessibility suite's header check can fail when another suite adds or deletes categories at the same time. The project's single worker avoids this.

## Production-build measurements

Measured on 22 Dec 2026 on an Apple M4 with Next.js 16.5.1 production builds, the API built in Release (Development environment), SQL Server 2025 in Docker (Colima) and Redis 8. The catalogue had 406 published products with two uploaded pictures each. That is about twice the planned 200, because the fixture ran twice. The measured page had two colours, three sizes, four pictures, a video, a size guide and tags.

Lighthouse 13.9.1 with Chrome used the default simulated mobile profile on `/{locale}/p/{slug}`, three runs per language. A physical phone on 4G was unavailable.

| Product page | Budget | Arabic | English |
| --- | --- | --- | --- |
| Lighthouse performance, median (range) | ≥ 90 | 100 (94–100) | 100 (100–100) |
| Lighthouse accessibility and SEO | 100 | 100 in all runs | 100 in all runs |
| LCP, median (range) (SC-001) | < 2.0 s | 1.36 s (1.36–2.79 s) | 1.36 s (1.13–1.36 s) |
| CLS | 0 | 0 | 0 |

The 2.79 s run was the first one after the build, while the image optimizer was still resizing the pictures. A fresh deployment pays that once per picture size, as 006 found.

**Layout shift** was watched in Chromium as a Pixel 7 and at 1440 × 900 while scrolling the whole page down and up, with both rows filled and the sticky bar opening on the phone. No shift was recorded, with the browser's API calls answered at once or held for 800 ms. The same observer did record a shift that was forced as a control.

**Page scripts meet the corrected budget of 265 KB on first load.** The product page needs 260.8 KB of gzipped scripts. It was 294.5 KB before the shared scripts were reduced on 22 Dec 2026. Both builds were weighed the same way, in Chromium as a Pixel 7 with the same catalogue:

| Page | First load before | First load after | Saved | With prefetched scripts, before → after |
| --- | ---: | ---: | ---: | ---: |
| Policy (`/ar/policies/returns`) | 284.3 KB | 228.1 KB | 56.2 KB | 288.3 → 252.1 KB |
| Home | 287.9 KB | 250.1 KB | 37.8 KB | 287.9 → 250.1 KB |
| Category | 292.6 KB | 255.1 KB | 37.5 KB | 296.7 → 266.4 KB |
| Product | 294.5 KB | 260.8 KB | 33.7 KB | 298.5 → 272.1 KB |

"First load" is the scripts named in the page's HTML. The last column adds the scripts of other pages, which Next.js fetches ahead for the links in view. The saving came from four changes:

- The shared packages declare `sideEffects`, so a page no longer takes a whole package for one component.
- The language switch no longer pulls in Next.js's server code: `switchLocalePath` has its own file.
- The shared motion parts load only the Motion features they use, and the heart, the bag badge and the fly-to-bag picture run on the browser's own animations.
- `nuqs` loads only on the listings and the product page.

The plan first asked for 150 KB, which is not reachable with this stack. React and Next.js alone are about 139 KB. On the home page Motion adds about 45 KB, TanStack Query with the API client about 16 KB, and the translations' formatter about 12 KB. The rest is mostly the shop's own components, the picture carousel and `nuqs`. The Owner therefore set the budget to **265 KB on first load for any storefront page** on 22 Dec 2026. It also replaces the 120 KB for the home page in `specs/005-storefront-shell-home/plan.md`.

Lighthouse mobile after the change, all with CLS 0: product 96, 100 and 100; category 100; policy 100. The home page was compared in alternating runs: 95, 100 and 100 after, against 94, 99 and 99 before, with the median blocking time down from 93 ms to 52 ms. One earlier home run scored 74 because of a single 1.6 s task that Lighthouse could not attribute to any script. It did not come back.

After the change lint, type checks and the 1,073 unit tests pass, as do the storefront end-to-end suites (including motion, reduced motion and accessibility), the dashboard sign-in and profile suites, and the component gallery (60 passed, 8 skipped). The heart, badge and fly-to-bag animations were also sampled frame by frame, with and without reduced motion.

| Interaction | Budget | p50 | p95 | Max | Runs |
| --- | --- | ---: | ---: | ---: | ---: |
| Change colour: press to price and stock drawn (SC-002) | < 50 ms | 14.8 ms | 19.1 ms | 20.0 ms | 40 |

The 40 changes made no request except for the new colour's pictures.

API timings are from 30 sequential cold/warm pairs per route, with alternating languages, read directly from the API. Before each cold read, a product reorder in the dashboard cleared the `catalog` tag. The immediate repeat was the warm read.

| Public read | Budget (p95) | Cold p95 | Warm p95 |
| --- | --- | ---: | ---: |
| `GET /products/by-slug/{slug}`, the full product | 300 ms uncached, 150 ms cached | 83.7 ms | 5.1 ms |
| `GET /products/by-slug/{slug}`, 30 products | 300 ms uncached, 150 ms cached | 87.7 ms | 7.5 ms |
| `GET /products/{slug}/similar` | 300 ms | 67.1 ms | 10.6 ms |
| `GET /products/cards?ids=` (12 ids, never cached) | 300 ms | 43.8 ms | 39.5 ms |
| `GET /products/{id}/variants/availability` | (none set) | 49.9 ms | 5.9 ms |
| `POST /products/{id}/variants/validate-add` (never cached) | (none set) | 13.2 ms | — |

One cold `/similar` read, the slowest of its 30, took 333 ms.

## Defensive review

Reviewed the branch against `main` with `/security-review` on 22 Dec 2026. It found nothing exploitable.

- **Input.** Slugs pass `Slug.Create`, card ids are 1 to 12 positive whole numbers, `take` is capped at 12, and the add check's body is limited to 1 KB. There is no raw SQL. The address's colour and size are only compared with the product's own options.
- **Public answers.** Every read goes through `VisibleToShoppers` and leaves out inactive and retired variants and inactive tags. None has the cost price. The only stock number is `lowStockCount`, below the threshold.
- **HTML and links.** Descriptions are sanitised on every save and drawn as React nodes. Size guide text and the return summary are plain text, and a summary with `<` is refused. Every `<` in the structured data is escaped. Video addresses must be absolute `https`.
- **Redirects** go only to the current slug of a visible product, under a fixed path.
- **Browser data.** Recently viewed ids and the bag are parsed inside a try, checked and capped, and the API checks the ids again.
- **The storefront's "last good" copy** drops an address once the API says it is not found, so made-up addresses cannot grow it.

One limit is accepted. Someone who keeps asking `validate-add` for larger totals can work out the stock of a variant with fewer than 10 pieces. US1 scenario 4 requires that refusal, and hiding it would mean approving pieces that do not exist.

## Screenshot approval

The screenshots for T060 (Arabic, light, mobile and desktop, with the size guide drawer, the viewer and the sticky bar) were approved by Andrew on 22 Dec 2026.

## SEO and structured data

Set `SITE_URL` to the storefront’s public origin before building and serving it. Product canonicals, language alternates and structured-data links use this origin. The canonical URL excludes colour and size query parameters.

To check the server HTML locally, start the apps and API using the [foundation quickstart](../001-foundation/quickstart.md) and run the product SEO Playwright test with the development Owner credentials in the environment.

```sh
pnpm -C frontend e2e storefront-product.spec.ts --project dashboard-api --grep 'server HTML'
```

For SC-003, open [Google’s Rich Results Test](https://search.google.com/test/rich-results) and test a published product URL. For a local product, sign in if prompted, select **Code**, and paste the rendered product markup with public-format HTTPS URLs in the structured data. Review the Product snippets, Merchant listings and Breadcrumbs results. Use a product with a primary image and check that a product with fewer than three ratings omits `aggregateRating`.

### SEO verification record

- The API-backed Playwright test found localized metadata and both structured-data items in the Arabic and English server responses. The test product had an image, low stock and no ratings.
- The [Schema.org Markup Validator](https://validator.schema.org/) found `Product` and `BreadcrumbList` in the rendered Arabic test page with zero errors and zero warnings.
- Google’s Rich Results Test validated Product snippets, Merchant listings and Breadcrumbs for the Arabic test product in Code mode. The sample used the rendered JSON-LD with its localhost origins replaced by HTTPS fixture origins. Product snippets and Merchant listings had non-critical notices. The code test verified markup eligibility. Public image access can be checked on the deployed product. [Google validation report](https://search.google.com/test/rich-results/result?id=rkC-ORYQWIsTxVBgFvHXMg)
