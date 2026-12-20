# Implementation Plan: Category page and product card

**Branch**: `006-category-listing-product-card` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
A public product listing query (`GET /products`) with category scope, paging and sort (filters extended in 008), `GET /categories` tree and `GET /categories/{slug}`, plus the shared `ProductCard`, `VariantPickerSheet` and `ProductGrid` components and the category route.

## Technical Context
**Primary Dependencies**: Next.js 16.5 (RSC + `searchParams`), nuqs (typed URL state), Embla (card swipe), Motion (`layoutId` fly-to-bag), TanStack Query (mutations)
**Performance Goals**: listing query p95 < 120 ms (cached), < 250 ms uncached

## Constitution Check
III ✓ · IV (swipe direction RTL-aware, chevrons mirrored) ✓ · V (badges via `Badge` tokens) ✓ · VI (heart pop, fly-to-bag with reduced-motion fallback = count fade) ✓

## Project Structure
```text
backend/src/Application/Storefront/Catalog/
├── GetCategoryTree, GetCategoryBySlug (with child ids, breadcrumbs, redirect info)
├── ListProducts (ProductListQuery: categorySlug?, sort, page, pageSize, + filters from 008)
└── Projections/ ProductCardProjection.cs, BadgeCalculator.cs
backend/src/Api/Endpoints/Storefront/ CategoriesEndpoints, ProductsEndpoints
frontend/packages/ui/product-card/ ProductCard.tsx (RSC-safe shell) + ProductCardMedia.client.tsx + FavoriteButton.client.tsx + QuickAdd.client.tsx
frontend/apps/storefront/
├── app/[locale]/(shop)/c/[slug]/page.tsx (+ loading.tsx skeleton grid, not-found.tsx)
├── app/[locale]/(shop)/new/page.tsx
├── components/listing/ ProductGrid, LoadMore.client, SortSelect.client, QuickChips.client, SubcategoryChips
└── components/variant-picker/ VariantPickerSheet.client.tsx
```

## Contracts
- `GET /categories` → ordered tree `[{ id, slug, name, imageUrl, children[] }]` (cached, tag `catalog`) — built in 005
- `GET /categories/{slug}` → `{ id, slug, name, description, breadcrumbs[], children[], seo }` or 301-style `{ redirectTo }`
- `GET /products?category={slug}&sort=recommended|newest|price_asc|price_desc|best_selling|top_rated&page=1&pageSize=24` → `{ items: ProductCardDto[], page, pageSize, total }`
- `GET /products/{id}/variants/availability` → `{ options: { colors:[{id,name,hex,available}], sizes:[{id,code,available}] }, variants:[{ id, colorId, sizeId, inStock, lowStockCount? }] }` for the quick-add sheet

## Backend design
- Sort `recommended` = category `DisplayOrder` (or best-seller order on `/best-sellers`, `PublishedAt desc` on `/new`); stable tiebreaker `Id`.
- Category scope = category id + child ids (max depth 2).
- `BadgeCalculator` in Domain: inputs (now, NewUntil, CompareAtPrice, IsBestSeller, total stock, lowest in-stock variant qty, threshold) → ordered badges, max 2.
- Card images: cover + up to 4 more ordered images (cover first, hover = second).
- Cache: `products:list:{hash(query)}:{locale}` 5 min, tags `catalog`, `category:{id}`.

## Frontend design
- **ProductCard**: `<article>` with link overlay on name/image; media area 3:4 `radius-md` on `surface-brand`.
  - Desktop: on `pointerenter` preload remaining images; cross-fade to image 2; pointer x position across the media splits into N zones → image index; dots under image are buttons (`aria-label="صورة ٢ من ٤"`).
  - Mobile: Embla carousel with `dragFree: false`, `direction` from locale, `touch-action: pan-y`.
  - Hover: lift `shadow-sm → shadow-md`, image scale 1.03 (200 ms), quick-add bar slides up from bottom; on touch devices quick add is an always-visible IconButton.
  - Heart: optimistic toggle, Motion spring 1 → 1.25 → 1, fill `accent-soft`.
- **QuickAdd**: if `hasVariants` → `VariantPickerSheet` (bottom sheet on mobile, popover on desktop) fetching availability; else `POST /cart/items` with `defaultVariantId`.
- **Fly-to-bag**: clone of cover image animated with Motion to the header bag icon's bounding rect (portal), 500 ms; bag count `animate={{ scale: [1, 1.3, 1] }}`.
- **URL state**: `nuqs` for `sort`, `page`, chips; server page reads `searchParams` and fetches page 1..n (n ≤ 5 server-side, rest client-side).
- Skeleton grid with shimmer matches card dimensions exactly (CLS 0).

## Testing
- Unit: BadgeCalculator priority and max-2 rule; sort mapping.
- Integration: listing includes child categories, excludes drafts/deleted, paging totals.
- Component: card dots keyboard navigation; RTL swipe direction.
- E2E: quick add with size sheet adds to bag; Load more + back restores list.

## Complexity Tracking
None.
