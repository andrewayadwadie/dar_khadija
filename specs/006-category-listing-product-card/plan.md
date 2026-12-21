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
backend/src/DarKhadija.Domain/Catalog/ProductBadges.cs (005; low-stock rule changed)
backend/src/DarKhadija.Application/Storefront/
├── Categories/ GetCategoryPage.cs (ListCategoryTree.cs from 005)
└── Products/ ListProducts.cs, ProductListScope.cs, GetVariantAvailability.cs (ProductCard.cs from 005)
backend/src/DarKhadija.Api/Endpoints/Storefront/CatalogEndpoints.cs
frontend/packages/ui/src/components/ ProductCard.tsx, ProductCardMedia.tsx, Drawer.tsx (bottom side), Popover.tsx
frontend/apps/storefront/
├── next.config.ts (forwards /api/v1 to API_PROXY_TARGET, like the dashboard)
├── app/[locale]/(shop)/c/[slug]/ page.tsx, loading.tsx, not-found.tsx · new/page.tsx · best-sellers/page.tsx
├── components/listing/ ListingPage, ProductGrid, ListingSkeleton, LoadMore, SubcategoryChips, SortSelect, QuickChips
├── components/card/ FavoriteButton, QuickAdd · components/variant-picker/ VariantPickerSheet
└── lib/shop/ shopStore.ts, localShopStore.ts, ShopProvider.tsx
```

## Contracts
- `GET /categories` → ordered tree `[{ id, slug, name, imageUrl, children[] }]` (cached, tag `catalog`) — built in 005
- `GET /categories/{slug}` → `{ category: { id, slug, name, description, breadcrumbs[], children[], seo } | null, redirectTo: string | null }`; 404 `CATEGORY_NOT_FOUND`
- `GET /products?category={slug}|collection=new|best-sellers&sort=recommended|newest|price_asc|price_desc|best_selling|top_rated&page=1&pageSize=24&inStock&onSale&isNew` → `{ items: ProductCardDto[], page, pageSize, total }`
- `GET /products/{id}/variants/availability` → `{ options: { colors:[{id,name,hex,available}], sizes:[{id,code,available}] }, variants:[{ id, colorId, sizeId, inStock, lowStockCount? }] }` for the quick-add sheet

## Backend design
- Sort `recommended` = category `DisplayOrder` (or best-seller order on `/best-sellers`, `PublishedAt desc` on `/new`); a category's own products first, then each child's in child order; sold-out products last under every sort; stable tiebreaker `Id`.
- Category scope = category id + child ids (max depth 2).
- `ProductBadges` in Domain (built in 005, extended here): inputs (now, NewUntil, CompareAtPrice, IsBestSeller, total stock across in-stock variants, threshold; Low stock when 0 < total < threshold, showing the total) → ordered badges, max 2.
  - Change from 005 (clarify 2026-12-21): Low stock used to fire when *every* in-stock variant was below the threshold and carried no number; it now uses the total and returns the count for the card DTO.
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
- Unit: ProductBadges priority, max-2 and low-stock total rules; sort mapping.
- Integration: listing includes child categories, excludes drafts/deleted, paging totals.
- Component: card dots keyboard navigation; RTL swipe direction.
- E2E: quick add with size sheet adds to bag; Load more + back restores list.

## Complexity Tracking
| Deviation | Why | Simpler alternative rejected | Ends |
|---|---|---|---|
| Favourites and cart kept in the browser (localStorage), not Redis (constitution IX) | 009 builds the guest store; the card needs to work and be tested now (spec Clarifications Q1) | Hiding the heart and quick add until 009: the card's main actions and the fly-to-bag motion would go untested until then | 009 replaces the adapter. The browser data is never trusted: every add re-reads availability from the server, and 009 re-checks prices and stock |
