# Implementation Plan: Product page

**Branch**: `007-product-detail` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
`GET /products/by-slug/{slug}` provides the first availability map for instant variant selection. The 006 availability endpoint refreshes the display, and a separate uncached validation endpoint checks the proposed bag line against current stock before every add. Similar products come from a ranked query. The page is an RSC with client islands for the gallery, variant selector, Add to bag and sticky bar.

## Technical Context
**Primary Dependencies**: Next.js 16.5, Embla (gallery), yet-another-react-lightbox (zoom/fullscreen, RTL), Motion, TanStack Query, schema-dts (JSON-LD types)
**Performance Goals**: detail endpoint p95 < 150 ms cached; JS for page < 265 KB gz on first load (scripts in the page's HTML; raised from 150 KB on 22 Dec 2026, see `quickstart.md`)

## Constitution Check
- **IV–VI.** Use logical gallery placement, localized labels and shared motion with reduced-motion support. Each new design-system part appears in the documentation and storefront gallery before product-page integration. Owner screenshot approval remains a release gate (FR-011).
- **VII.** The MVP validates current stock and the proposed line total on the server before each browser bag update. The cart and checkout recheck their own operations in 009 and 011.
- **IX.** Reuse the temporary 006 guest storage decision recorded below. Cache display reads with tagged invalidation. Read current stock for every add validation.
- **X.** Write Domain unit tests and endpoint integration tests before implementing each new stock or ranking rule.
- **XII.** Update the canonical product spec, data model and API contract in setup (T061). Complete that task before affected implementation work in this pull request.

## Project Structure
```text
backend/src/DarKhadija.Application/Storefront/Products/
├── GetProductDetail → ProductDetailAnswer
├── GetVariantAvailability (006 display refresh) · ValidateProductAdd (uncached)
└── GetSimilarProducts · GetProductCards
backend/src/DarKhadija.Domain/Catalog/
└── ProductVariant.cs (existing LowStockCount) · BagLineQuantity.cs · SimilarProductsRanker.cs
frontend/apps/storefront/app/[locale]/(shop)/p/[slug]/
├── page.tsx (generateMetadata, JSON-LD) · not-found.tsx
└── _components/ Gallery.client, VariantSelector.client, PriceBlock, StockBadge, AddToBag.client,
                 DetailsTabs, SizeGuideDrawer.client, ShareButton.client,
                 SimilarProducts, RecentlyViewed.client, StickyAddBar.client
```

## Contracts
`GET /products/by-slug/{slug}` →
```json
{ "id", "slug", "name", "shortDescription", "descriptionHtml", "category": { "slug", "name" }, "breadcrumbs": [],
  "price", "compareAtPrice", "discountPercent", "currency": "EGP",
  "images": [{ "url", "lqip", "alt", "width", "height", "colorId" }], "videoUrl",
  "colors": [{ "id", "name", "hex" }], "sizes": [{ "id", "code" }],
  "variants": [{ "id", "colorId", "sizeId", "price", "stock": "inStock|low|out", "lowStockCount" }],
  "tags": [{ "slug", "name" }], "material", "care", "fit", "modelInfo", "occasions": [], "season",
  "rating": { "average", "count" },
  "sizeGuide": { "title", "table" }, "delivery": { "minDays", "maxDays" }, "returnSummary", "returnPolicyUrl",
  "isBestSeller", "isNew", "seo": { "title", "description", "ogImage", "alternates": { "ar", "en" } } }
```
- Display responses disclose only `lowStockCount` for a low variant. The stepper caps at that count for a low variant and at 10 otherwise (FR-002a).
- `rating` is empty until 013 (count 0); the page hides the summary and `aggregateRating` below 3.
- `returnSummary` is the corresponding language of `SiteSettings.ReturnSummaryAr` and `SiteSettings.ReturnSummaryEn`. Include `returnPolicyUrl` when the full returns page is published.
- `PUT /admin/settings/shipping` accepts both summaries with the current shipping version. The shared `AdminSettings.shipping` projection includes both values for `GET /admin/settings` and the PUT response. A cleared language is sent and stored as `null`.
- `GET /products/{id}/variants/availability` retains the 006 wire format, including `inStock` and optional `lowStockCount`. Normalize those fields to the page's `inStock | low | out` status and replace its variant rows with the refreshed set.
- `POST /products/{id}/variants/validate-add` accepts `{ variantId, lineQuantity }` as positive integers. `lineQuantity` is the proposed total for that variant after the add. Responses use `Cache-Control: no-store`. Approval is `204`. Errors are `400 VALIDATION_FAILED` for malformed input, `404 PRODUCT_NOT_FOUND` when the product is hidden or unknown, and `409 OUT_OF_STOCK` when the variant cannot fill the proposed total under the stock and line limits. Error responses use ProblemDetails and omit quantity fields.
- `GET /products/{slug}/similar?take=12` and `GET /products/cards?ids=` → `ProductCardView[]`.
- Detail returns `404 PRODUCT_NOT_FOUND` for hidden or unknown products. A visible product's old slug returns `{ redirectTo }` and Next calls `permanentRedirect` to the current localized address. The `by-slug` segment allows those lookups even for `best-sellers` and `cards`, while the literal routes remain collections.

## Backend design
- Reuse `ProductVariant.LowStockCount(threshold)` for low stock. The detail read derives `out` for zero stock, `low` when a low count is present and `inStock` otherwise.
- `ValidateProductAdd` reads the current sellable variant for a shopper-visible product and the current threshold from the database. The Domain line policy checks the proposed total against actual stock and the line limit of the low-stock count or 10. The result approves only that total. The temporary browser bag persists the approved line, and 011 owns inventory reservation.
- Similar products are shopper-visible and share the category or at least one tag. Exclude the current product. Apply the Domain ranker in the database query and take up to 12, ranking by stock status, shared tag count, same category, best seller, newest publication date, then ascending ID. Cache per product and language for 30 minutes under `product:{id}` and `catalog`.
- Delivery range = min/max of active governorates' delivery days (exact per governorate shown at checkout).
- For new product slug assignments, reject typed `best-sellers` and `cards` and skip them during auto-generation. Existing products can keep a reserved word they already own. Preserve existing redirects, including the old address when a grandfathered slug is renamed. The preflight inventories current slugs and product aliases matching the reserved words and verifies their detail resolution before rollout. It is read-only.
- Persist the two shipping summaries through the versioned update and audit flow. Project them from `SiteSettings` through `ReadAdminSettingsAsync` so a fresh Shipping load and the save response see the same state. Keep `IPublicSettingsChange` on the write.

### Reserved product slug preflight

Before rollout, run these queries against the target catalogue with a read-only SQL account. The second query uses `SlugOwner.Product` (2) and includes aliases whose target no longer exists.

```sql
SELECT Id, Slug, Status, IsDeleted
FROM dbo.Products
WHERE Slug IN ('best-sellers', 'cards')
ORDER BY Slug, Id;

SELECT redirect.OldSlug, redirect.EntityId, product.Slug AS CurrentSlug,
       product.Status, product.IsDeleted
FROM dbo.SlugRedirects AS redirect
LEFT JOIN dbo.Products AS product ON product.Id = redirect.EntityId
WHERE redirect.Owner = 2 AND redirect.OldSlug IN ('best-sellers', 'cards')
ORDER BY redirect.OldSlug, redirect.EntityId;
```

On the release candidate, verify that each shopper-visible match returns detail or the expected redirect through `GET /api/v1/products/by-slug/{slug}`. Check both localized storefront URLs. Hidden, deleted or missing targets should return 404. Independently verify that `GET /api/v1/products/best-sellers` returns its collection and `GET /api/v1/products/cards?ids=...` returns the requested cards. T059 exercises these checks with test fixtures before the rollout.

## Frontend design
- **VariantSelector** holds `{ colorId, sizeId, qty }` in URL (`?color=rose&size=L`) for shareable links; derives variant and availability from the map; sizes for the selected colour; colour swatches show a slash when the colour is fully sold out.
- **Gallery**: Embla main + thumbs; images filtered by selected colour (fallback all); desktop hover zoom via CSS `transform-origin` at pointer + scale 2 (transform only); lightbox on click.
- **PriceBlock**: `Price lg` + `StockBadge` (success "متوفر", warning "بقي {n} قطع فقط" with Arabic plural rules via ICU in next-intl, danger "نفدت الكمية").
- **Shipping settings** use `toValues` to hydrate both fields and `toRequest` to send both values, mapping trimmed empty input to `null` independently per language. The product page receives the summary in the page language.
- **Product tags** render as localized read-only chips in 007. Feature 008 owns the `/{locale}/search?tag={slug}` link and exact tag filter. Its browser acceptance test opens a chip from a product page and checks the URL and tagged results.
- **AddToBag**: the primary action uses the shared `ShopProvider` add operation, also used by the sticky action and 006 quick add. The browser adapter serializes the latest line read, server approval and write across tabs. It saves exactly the approved total. A failed request leaves the bag untouched and surfaces localized feedback. Fly-to-bag and the bag count update follow success. Fully sold-out products show a disabled "Sold out" button. Buy now arrives in 011 (FR-012).
- **StickyAddBar**: IntersectionObserver on main button; slides up with transform; hidden on desktop.
- **RecentlyViewed**: localStorage list of last 12 product ids → `GET /products/cards?ids=` (batch endpoint added here).
- **SEO**: `generateMetadata` (title, description, alternates.languages, openGraph images), JSON-LD `Product` with `offers` (price, availability, priceCurrency EGP), `aggregateRating` when count ≥ 3, `BreadcrumbList`.
- Section reveals and title word reveals for the lower sections; no animation on price or pickers while interacting.

## Testing
- Domain unit tests: stock boundaries (0, 1, 4, 5 with threshold 5), proposed line quantity limits including cumulative adds, and similar-product ranking.
- API integration tests: validation reads current stock despite cached display reads, rejects invalid or unavailable lines, and keeps stock quantities out of validation responses.
- Compatibility tests cover typed and generated reserved slugs, grandfathered product addresses and old redirects, and the separate collection routes.
- Return summaries round-trip through shipping PUT, a fresh admin GET and the localized product detail. Verify saving both values and clearing either language independently.
- Details tests cover tabs, accordion, and the size guide drawer. Share has separate tests for native sharing, the WhatsApp and copy-link fallback, and the copy announcement.
- Component: selecting colour disables sizes; quantity capped; Arabic plural for 1, 2, 3–10 pieces.
- E2E: choose variant → add → bag count; stepper caps (low count / 10); JSON-LD present; return summary saved in dashboard appears on the page.

## Complexity Tracking
| Deviation | Reason | Alternative considered | Exit |
|---|---|---|---|
| Principle IX guest cart and favourites storage remains browser-backed behind the shop store, continuing the [approved 006 decision](../006-category-listing-product-card/plan.md#complexity-tracking). | Product-page adds and favourites need the existing guest experience before the cart feature. The server validates each proposed bag line. | Moving Redis-backed guest cart persistence into 007 would pull forward 009. | 009 replaces the browser adapter with the cart and favourites API and takes over add validation through the server cart operation. |
