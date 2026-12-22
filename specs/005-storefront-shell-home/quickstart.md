# Storefront shell and home page

## Start with a clean store

Follow the [foundation setup](../001-foundation/quickstart.md). Point `ConnectionStrings__Database` at a new database and use a disposable Redis instance or database. Start the API in Development so it applies the migrations and seeds the settings and Owner. Use the Owner credentials from that environment to sign in to the dashboard.

For a production storefront build against the local API, trust the API's development certificate and set the same webhook secret on both processes.

```sh
export API_URL=https://localhost:7001
export API_PROXY_TARGET="$API_URL"
export IMAGES_ADDRESS="$API_URL/uploads"
export REVALIDATION_SECRET="$Storefront__RevalidationSecret"
pnpm -C frontend build
pnpm -C frontend --filter @dar-khadija/storefront start
# In another terminal:
pnpm -C frontend --filter @dar-khadija/dashboard exec next start --port 3001
```

Open `http://localhost:3000/` in a new browser profile. It opens `/ar` in the light theme on a light device. On the empty catalogue, the hero and shell are usable and empty catalogue sections are hidden. Open **Settings → Store → Home sections** in the dashboard and check that Category tiles is visible directly after Hero, with eight sections in total.

## Check each story

1. **Browse by category.** Add three categories (B, A, C), set each to show on home, and add an active child to B. Publish five pictured products in B and one in its child. Set B's row limit to four, then remove or move two of B's products so its child's product can appear. On `/ar`, tiles and non-empty rows follow category order. B's own products precede its child's. **See all** uses `/ar/c/{slug}`. Keep an unlisted draft and verify that it never appears. At 390 px, the row shows two cards with a preview of the next and snaps as you swipe. Tab through the row to the last card.
2. **Best sellers.** Flag products from more than one category, reorder them from **Best-sellers order**, and reload the home page. The flagged cards follow this order. Follow **See all** to `/ar/best-sellers`. With 25 or more flagged products, check the next page and back.
3. **Motion.** In Arabic and English, scroll from the top past every section and back again. The hero is visible immediately. Subsequent sections animate once and Arabic headings reveal whole words. Enable reduced motion and repeat. Only fades remain. Disable JavaScript and reload the page to check that the sections and links remain readable.
4. **Header and announcement.** Turn on a bilingual announcement with a shop link and verify its text and destination. Turn it off and verify that its space disappears. Scroll down and up to check that the header returns. At 1440 px, open B's sub-categories by pointer and keyboard, then close with Escape and verify focus returns. At 320 and 390 px, open the drawer, expand B, find Search, and close it with Escape. The drawer opens from the inline start after switching to English.
5. **New arrivals, promo and newsletter.** Publish a product and verify that it comes first in New in. Set a bilingual title and secondary action on Promo band and verify both locales. Clear the title and verify it disappears. Submit a test landline and verify the translated error. With a disposable database and a fictional Egyptian mobile number, submit the number and then its equivalent international form. Both return the same thank-you. Verify one `NewsletterSubscribers` row with the original locale and UTC consent time. The live home omits reviews until approved reviews are available in feature 013. The gallery build has a sample carousel for keyboard and reduced-motion checks.

Category and product links already use their final routes. Their destination pages arrive in features 006 and 007.

## Automated checks

On a disposable database, export the seeded Owner credentials and start the API with `Auth__AttemptsPerMinute=1000` for the suite's repeated sign-ins. Stop any local frontend servers using the test ports before letting Playwright start the production builds.

```sh
dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests -- --filter-namespace '*Storefront'
pnpm -C frontend e2e --project=dashboard-api storefront-home storefront-motion storefront-shell storefront-a11y settings-home
```

The storefront accessibility suite checks Arabic light first, then English light and both dark themes. It covers widths 320, 390, 768, 1024, 1280 and 1440 px and uses axe, keyboard navigation, focus visibility and overflow assertions.

The clean-database walkthrough verified the default Arabic home and the eight seeded sections before creating catalogue data. All 19 browser checks passed, and SQL Server recorded one original consent after the two equivalent newsletter submissions. The sample carousel passed keyboard and axe checks in Arabic light at 390 px and English dark at 1440 px.

## Production-build measurements

Measured on 21 Dec 2026 on an Apple M4 with Next.js 16.5.1 production builds, a Release API, SQL Server 2025 in Docker and dedicated Redis 8. The fixture used 10 categories, 20 published products per category, eight cards per category row, 30 best sellers, four colours and three sizes on clothing, and uploaded WebP pictures. The hero, announcement, promo, newsletter and all populated list sections were enabled. Pictures used a shared crop from the checked-in design for consistent fixture size.

Lighthouse 13.9.1 and Chrome 159 used the default simulated mobile profile. Each route ran three times with a fresh browser profile against the local services. JavaScript is the sum of gzip sizes of script assets requested in those runs. LCP is a lab estimate for throttled mobile. A physical phone over 4G was unavailable.

| Home metric | Budget | Arabic | English |
| --- | --- | --- | --- |
| Lighthouse performance, median (range) | ≥ 90 | 96 (83–100) | 100 (100–100) |
| Lighthouse accessibility | 100 | 100 in all runs | 100 in all runs |
| LCP, median (range) | < 2.0 s | 1.39 s (1.36–2.69 s) | 1.43 s (1.07–1.44 s) |
| CLS | 0 | 0 | 0 |
| Home scripts, gzipped | < 120 KB | 251.8 KB | 251.8 KB |
| Scroll frame rate (95th-percentile frame interval) | 60 fps | 56.6 fps (33.3 ms) | 58.5 fps (16.8 ms) |
| Tasks longer than 50 ms during scroll | 0 | 0 | 0 |

The scroll run used a 412 × 823 Chromium viewport, 4× CPU throttling and a continuous 1,250 px/s scroll after the initial load. The JavaScript and frame-rate budgets remain open. (22 Dec 2026: the script budget is now 265 KB on first load, and the home page loads 250.1 KB; see `specs/007-product-detail/quickstart.md`. The frame-rate budget is still open.) Arabic also missed the LCP and Lighthouse performance targets in individual runs.

API timings are p95 from 30 sequential cold/warm pairs per route, alternating locales. A dashboard category reorder invalidated the catalogue tag before each cold read. The immediate repeat was the warm read. Timings include reading the JSON response. SQL Server and the API stayed running throughout.

| Public read | Cold p95 | Warm p95 |
| --- | ---: | ---: |
| `GET /api/v1/home` | 96.4 ms | 4.4 ms |
| `GET /api/v1/categories` | 15.0 ms | 1.4 ms |
| `GET /api/v1/products/best-sellers` | 51.0 ms | 2.2 ms |

Five saves from the dashboard announcement form reached the reloaded Arabic home in 452–880 ms, with a median of 492 ms. The shopper browser polled every 100 ms.

## Defensive review

Reviewed newsletter validation, address-based limits, consent persistence and log fields, settings links and uploaded pictures, and the three public catalogue responses. The newsletter now caps the body at 4 KiB. The image optimizer accepts the configured upload origin and path and refuses redirects. The storefront keeps fallback copies only for renderable best-sellers pages. Verified the 413 response against Kestrel, duplicate and rate-limit behavior in API tests, and the public projections against the seeded catalogue.
