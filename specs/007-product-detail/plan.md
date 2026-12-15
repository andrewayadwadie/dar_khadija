# Implementation Plan: Product page

**Branch**: `007-product-detail` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
`GET /products/{slug}` returns everything the page needs (including the full variant availability map) so variant selection is client-side and instant; a separate uncached `GET /products/{id}/stock` refreshes stock levels. Similar products come from a ranked query. The page is an RSC with client islands for the gallery, variant selector, add-to-bag, rating input and sticky bar.

## Technical Context
**Primary Dependencies**: Next.js 16.5, Embla (gallery), yet-another-react-lightbox (zoom/fullscreen, RTL), Motion, TanStack Query, schema-dts (JSON-LD types)
**Performance Goals**: detail endpoint p95 < 150 ms cached; JS for page < 150 KB gz

## Constitution Check
VII (client shows stock, server re-validates in cart/checkout) ✓ · IV (gallery thumbnails at inline-start, lightbox RTL) ✓ · V (low stock uses `warning` badge + words) ✓ · VI ✓

## Project Structure
```text
backend/src/Application/Storefront/Catalog/
├── GetProductBySlug → ProductDetailDto
├── GetProductStock (uncached) → [{ variantId, stock: inStock|low|out, lowStockCount? }]
└── GetSimilarProducts (SimilarProductsRanker)
backend/src/Domain/Catalog/Services/ StockStatusPolicy.cs (threshold logic, shared with card/cart)
frontend/apps/storefront/app/[locale]/(shop)/p/[slug]/
├── page.tsx (generateMetadata, JSON-LD) · loading.tsx · not-found.tsx
└── _components/ Gallery.client, VariantSelector.client, PriceBlock, StockBadge, AddToBag.client, BuyNow.client,
                 DetailsTabs, SizeGuideDrawer.client, ShareButton.client, RateProduct.client,
                 SimilarProducts, RecentlyViewed.client, StickyAddBar.client
```

## Contracts
`GET /products/{slug}` →
```json
{ "id", "slug", "name", "shortDescription", "descriptionHtml", "category": { "slug", "name" }, "breadcrumbs": [],
  "price", "compareAtPrice", "discountPercent", "currency": "EGP",
  "images": [{ "url", "lqip", "alt", "width", "height", "colorId" }], "videoUrl",
  "colors": [{ "id", "name", "hex" }], "sizes": [{ "id", "code" }],
  "variants": [{ "id", "colorId", "sizeId", "price", "stock": "inStock|low|out", "lowStockCount", "maxQty" }],
  "tags": [{ "slug", "name" }], "material", "care", "fit", "modelInfo", "occasions": [], "season",
  "rating": { "average", "count", "distribution": { "5": 0, "4": 0, "3": 0, "2": 0, "1": 0 } },
  "sizeGuide": { "title", "table" }, "delivery": { "minDays", "maxDays" }, "returnPolicySummary",
  "isBestSeller", "isNew", "seo": { "title", "description", "ogImage", "alternates": { "ar", "en" } } }
```
- `maxQty` = min(stock, 10) so the client never learns exact high stock numbers; `lowStockCount` only when low.
- `GET /products/{id}/stock` → availability only (no cache, rate-limited).
- `GET /products/{slug}/similar?take=12` → `ProductCardDto[]`.
- 404 → `PRODUCT_NOT_FOUND`; old slug → `{ redirectTo }` → Next `permanentRedirect`.

## Backend design
- `StockStatusPolicy.Evaluate(qty, threshold)` → `Out` (0), `Low` (1..threshold-1), `InStock`.
- Similar: candidates = same category OR ≥ 1 shared tag, active, not current; score = 3×sharedTags + 2×sameCategory + 1×isBestSeller; order by score desc, inStock desc, PublishedAt desc; take 12. Cached per product 30 min, tag `product:{id}`, `catalog`.
- Delivery range = min/max of active governorates' delivery days (exact per governorate shown at checkout).

## Frontend design
- **VariantSelector** holds `{ colorId, sizeId, qty }` in URL (`?color=rose&size=L`) for shareable links; derives variant and availability from the map; sizes for the selected colour; colour swatches show a slash when the colour is fully sold out.
- **Gallery**: Embla main + thumbs; images filtered by selected colour (fallback all); desktop hover zoom via CSS `transform-origin` at pointer + scale 2 (transform only); lightbox on click.
- **PriceBlock**: `Price lg` + `StockBadge` (success "متوفر", warning "بقي {n} قطع فقط" with Arabic plural rules via ICU in next-intl, danger "نفدت الكمية").
- **AddToBag**: primary button (only primary on the view); fly-to-bag animation reused from 006; Buy now (secondary) → add then `router.push('/checkout')`.
- **StickyAddBar**: IntersectionObserver on main button; slides up with transform; hidden on desktop.
- **RecentlyViewed**: localStorage list of last 12 product ids → `GET /products/cards?ids=` (batch endpoint added here).
- **SEO**: `generateMetadata` (title, description, alternates.languages, openGraph images), JSON-LD `Product` with `offers` (price, availability, priceCurrency EGP), `aggregateRating` when count ≥ 3, `BreadcrumbList`.
- Section reveals and title word reveals for the lower sections; no animation on price or pickers while interacting.

## Testing
- Unit: StockStatusPolicy boundaries (0, 1, 4, 5 with threshold 5); similar ranking.
- Component: selecting colour disables sizes; quantity capped; Arabic plural for 1, 2, 3–10 pieces.
- E2E: choose variant → add → bag count; Buy now → checkout/login; JSON-LD present.

## Complexity Tracking
None.
