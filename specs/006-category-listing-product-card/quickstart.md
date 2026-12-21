# Category page and product card

## Start with a clean store

Follow the [foundation setup](../001-foundation/quickstart.md). Point `ConnectionStrings__Database` at a new database and use a disposable Redis database. Start the API in Development so it applies the migrations and seeds the settings and Owner. Sign in to the dashboard with that Owner.

The storefront calls the API from the browser for Load more and quick add, through its own `/api/v1` forwarding, so set `API_PROXY_TARGET` as well as `API_URL` before building. Production must also set `SITE_URL` for the canonical and language links.

```sh
export API_URL=http://localhost:7080            # or https://localhost:7001 with a trusted dev certificate
export API_PROXY_TARGET="$API_URL"
export IMAGES_ADDRESS="$API_URL/uploads"
export REVALIDATION_SECRET="$Storefront__RevalidationSecret"
export NEXT_PUBLIC_API_URL="$API_URL"            # the newsletter form posts here from the browser
pnpm -C frontend build
pnpm -C frontend --filter @dar-khadija/storefront start
# In another terminal:
pnpm -C frontend --filter @dar-khadija/dashboard exec next start --port 3001
```

Open `http://localhost:3000/ar` in a new browser profile, Arabic and light first. In the dashboard create a category **Abayas** with a child **Black abayas**, and a second category. Publish 50 pictured products in Abayas (a few with two or more pictures, one with sizes S, M and L where M has no stock, one with an old price above its price, one with no stock at all) and two in the child.

## Check each story

1. **Browse a category.** Open `/ar/c/{abayas slug}`. Breadcrumbs, the title and the count ("٥٢ قطعة") show, with a chip for the child. The grid has 2 columns at 390 px, 3 at 768 px and 4 at 1280 px, in dashboard order with the sold-out product last. Change the order in **Catalogue → Categories → Product order** and reload: the grid follows. Press **عرض المزيد**: placeholder cards appear at once, then 24 more products, the address shows `?page=2` and focus moves to the first new card. Reload and press Back and Forward: the same 48 products come back. Follow the child chip. Rename the category's slug and open the old address: it redirects to the new one. Hide the category and open it: a not-found page lists the categories. Repeat Load more with JavaScript off: the button is a link to `?page=2`. `/ar/new` and `/ar/best-sellers` use the same page.
2. **Flip pictures.** At 1280 px hover a card with several pictures: the second fades in and moving across the picture shows the others. Tab to its dots and use the arrow keys: the picture changes and a screen reader says "صورة ٢ من ٤". At 390 px (touch) swipe the picture: it follows the reading direction in Arabic and in English, and the page never scrolls sideways. With reduced motion on, pictures swap without the fade.
3. **Favourites and quick add.** Tap a heart: it fills and the header's favourites count goes up; reload and it stays filled. Quick add a product with one choice: the picture flies to the bag and the bag count rises (no flight with reduced motion). Quick add the product with sizes: at 1280 px a popover opens, at 390 px a bottom sheet; M is dashed, struck through and refused; Add stays off until S or L is picked; Tab stays inside it, Escape closes it and focus returns to quick add. In another tab, set S to zero stock in the dashboard and add S: "نفد اختياركِ للتو" shows. The sold-out card shows "نفدت الكمية" and "نبّهيني", which opens the product page. Favourites and the bag live in this browser only until 009.
4. **Price, rating and badges.** The product with an old price shows "−٢٠٪" and the struck-through old price; a product with 2 ratings shows no stars and one with 3 shows them. Set a product's stock below the low-stock setting: "بقي ٣ قطع فقط" shows, and no other stock number appears anywhere in the page or in `GET /api/v1/products`. At most two badges show on a card.
5. **Sort and chips.** Choose each sort: sold-out products stay last under all of them; "الأعلى تقييماً" puts products with 3 or more ratings first. Turn on **تخفيضات**, then Load more: the address keeps `sort`, `onSale` and `page`, and Back returns to the list before the chip. Turn on chips that match nothing: "مفيش قطع بالاختيارات دي" with "إلغاء الاختيارات", keeping the sort. Focus stays on the control you used after the list redraws.

## Automated checks

On a disposable database, export the seeded Owner credentials and start the API with `Auth__AttemptsPerMinute=1000` for the suites' repeated sign-ins. Stop any storefront on port 3000 that runs an older build before letting Playwright start the production builds.

```sh
dotnet test --project backend/tests/DarKhadija.Domain.Tests
dotnet test --project backend/tests/DarKhadija.Api.IntegrationTests -- --filter-namespace '*Storefront'
pnpm -C frontend test
pnpm -C frontend e2e --project=dashboard-api storefront-category storefront-a11y storefront-home
```

The accessibility suite now covers the category page, `/new`, `/best-sellers` and the home page in Arabic light, then English light and both dark themes, at 320, 390, 768, 1024, 1280 and 1440 px: axe, keyboard through the whole page, focus never hidden, no sideways scroll, each card's tab stops in order (current dot, heart, quick add, name) and the quick-add popover (focus kept inside both ways, Escape, focus back). A phone run checks the bottom sheet at 320 and 390 px in Arabic light and English dark.

Phase 8 fixed three problems these checks and the screenshots found. The desktop popover let Tab leave it while it was open; Tab and Shift+Tab now go round it. It was also 1280 px wide, because `w-max` is the container token here (docs/03, §4), so the suite now checks its width. With five or more categories, the screen-reader labels inside the home page's sideways rows stuck out of those rows, and at 320 px the whole page scrolled sideways. Each scrolling row now clips them. The shell and accessibility suites expect a catalogue with few categories: with ten others ahead of them, their test category moves into the header's "المزيد" menu and they fail.

The clean-database run on 21 Dec 2026 started from a new database and Redis database. It passed the 400 domain tests, 39 Storefront API tests, 969 frontend unit tests and the 14 storefront end-to-end tests listed above. Three setup traps came up. The API tests' SQL Server container ran out of memory while the end-to-end run was using Docker, so run them on their own. The newsletter form posts to `NEXT_PUBLIC_API_URL`, which is fixed when the storefront is built and defaults to `https://localhost:7001`, so set it when the API is elsewhere. A new build's home page can hold only the hero until its first refresh, so open it once and wait 25 seconds before the home suite. The story checks above were exercised by those suites and on the measurement catalogue below. Andrew approved the screenshots of the category page and the quick-add picker (Arabic, light, mobile and desktop) on 21 Dec 2026 (T052).

## Production-build measurements

Measured on 21 Dec 2026 on an Apple M4 with Next.js 16.5.1 production builds, the API built in Release (Development environment), SQL Server 2025 in Docker (Colima) and Redis 8. The fixture had 10 categories with 20 published products each (200 in all), two uploaded pictures per product cut from the checked-in design (900 × 1200, stored as WebP), sizes on 50 products, an old price on 40, 30 best sellers and 10 sold out.

Lighthouse 13.9.1 with Chrome 159 used the default simulated mobile profile on `/{locale}/c/measure-1`, three runs per language, each with a new browser profile. A physical phone on 4G was unavailable.

| Category page | Budget | Arabic | English |
| --- | --- | --- | --- |
| Lighthouse performance, median (range) | ≥ 90 | 100 (100–100) | 100 (100–100) |
| Lighthouse accessibility | 100 | 100 in all runs | 100 in all runs |
| LCP, median (range) | < 2.0 s | 1.21 s (1.21–1.36 s) | 1.21 s (1.13–1.21 s) |
| CLS | 0 | 0 | 0 |
| Scripts, gzipped | (none set) | 298.9 KB | 298.9 KB |

The first Arabic run on the previous build, made while the image optimizer had not yet resized the pictures, scored 86 with an LCP of 4.20 s. The next runs scored 100 at 1.21 s. A fresh deployment pays that first resize once per picture size.

Load more (SC-001, CLS 0) was measured on `/ar/new` in Chromium as a Pixel 7 and at 1440 × 900 with a `layout-shift` observer, from loading through Load more and a scroll. The first measurement found a real problem. When the next page arrived, the Load more block and the footer moved down. That shift was excused only because the local API answered within 500 ms. With the browser's product calls held for 800 ms, CLS was 0.41 on the phone and 0.37 on desktop. Load more now shows placeholder cards as soon as it is pressed and gives the button a new block for each page. Measured again with the 800 ms hold and without it, CLS is 0 on both. The only shift left happens 14–21 ms after the press, and the press excuses it.

The card timings used Chromium at 1440 × 900 against the same services. "Drawn" means the first animation frame after the change.

| Card interaction | Budget | p50 | p95 | Max | Runs |
| --- | --- | ---: | ---: | ---: | ---: |
| Quick add, one choice: press to bag count drawn (SC-002) | < 400 ms p95 | 31.0 ms | 46.6 ms | 130.2 ms | 25 |
| Quick add with sizes: press to picker drawn | — | 43.6 ms | 59.6 ms | 304.2 ms | 20 |
| Picker Add: press to bag count drawn (SC-002) | < 400 ms p95 | 31.3 ms | 31.4 ms | 31.9 ms | 20 |
| Hover flip after a first hover: pointer arrives to second picture drawn (SC-003) | one frame | 13.2 ms | 17.7 ms | 17.9 ms | 30 |

Quick add asks the API for current availability before adding, so on a real network these times include one round trip through the storefront's `/api/v1` forwarding. The hover flip was never later than the frame after the pointer arrived. The p95 sits 1 ms over a 16.7 ms frame because of the gap between the event's timestamp and the headless frame clock.

API timings are p95 from 30 sequential cold/warm pairs per route, with alternating locales, read directly from the API. Before each cold read, a dashboard product reorder in one of five categories cleared the `catalog` tag. The immediate repeat was the warm read. Timings include reading the JSON body.

| Public read | Budget | Cold p95 | Warm p95 |
| --- | --- | ---: | ---: |
| `GET /api/v1/products?category={slug}` (24 a page) | 250 ms cold, 120 ms cached | 35.5 ms | 3.3 ms |
| `GET /api/v1/products?collection=new&sort=price_asc&onSale=true` | 250 ms cold, 120 ms cached | 29.5 ms | 2.7 ms |
| `GET /api/v1/categories/{slug}` | 300 ms | 17.3 ms | 3.1 ms |
| `GET /api/v1/products/{id}/variants/availability` | 300 ms | 18.1 ms | 3.1 ms |

## Defensive review

Reviewed the branch against `main` for the listing query (page size capped at 48, sort and collection checked against allow-lists in the validator and in `lib/listing-params.ts`, slugs parsed by `Slug.Create`, no raw SQL) and for public answers. Every new read goes through `VisibleToShoppers`. No answer carries the cost price, drafts, hidden categories or inactive variants. The only stock numbers are the card's low-stock count and the picker's per-variant `lowStockCount`, both only below the threshold. Cache keys are built only from validated values. An old slug redirects only to the current slug of a visible category, under a fixed `/{locale}/c/` path. The browser's favourites and bag are parsed inside a try, version-checked and limited to positive whole ids and counts; anything else falls back to empty. The `/api/v1` forwarding takes its host only from `API_PROXY_TARGET`. Nothing was exploitable. One robustness fix came out of it: the storefront kept a "last good" entry for every unknown category address anyone asked for, so made-up addresses could grow its memory. Not-found answers now remove the entry instead.
