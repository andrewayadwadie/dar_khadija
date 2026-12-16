# Implementation Plan: Storefront shell and home page

**Branch**: `005-storefront-shell-home` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
One aggregated, cached `GET /home` endpoint returns ordered sections with their data. The storefront renders it with Server Components and wraps each section in motion primitives from `packages/motion`. Header, announcement bar, mega menu, mobile drawer and footer complete the shell.

## Technical Context
**Primary Dependencies**: Next.js 16.5 (`'use cache'`, `cacheTag`, `cacheLife`), next-intl, Motion 15 (`whileInView`, `useScroll`, `useTransform`), Lenis (optional smooth scroll, disabled with reduced motion), Embla Carousel (rows/reviews, RTL support)
**Performance Goals**: LCP < 2.0 s; hero image preloaded, `fetchPriority="high"`; JS for home < 120 KB gz

## Constitution Check
III (RSC first; client islands for motion/carousel) ✓ · V (tokens, one primary per view: hero CTA) ✓ · VI (all motion via primitives + reduced motion) ✓ · IX (`home` tag) ✓

## Project Structure
```text
backend/src/Application/Storefront/Home/ GetHome (query) → HomeDto { sections: HomeSectionDto[] }
backend/src/Application/Storefront/Newsletter/ Subscribe
backend/src/Api/Endpoints/Storefront/ HomeEndpoints, NewsletterEndpoints
frontend/apps/storefront/
├── app/[locale]/(shop)/layout.tsx        # AnnouncementBar, Header, main; Footer and WhatsApp button reused from 003
├── app/[locale]/(shop)/page.tsx          # fetch /home, map section.type → component
├── app/[locale]/(shop)/best-sellers/page.tsx
├── components/home/ Hero, BestSellers, CategoryRow, NewIn, ReviewsCarousel, PromoBand, Newsletter
├── components/layout/ Header (client: scroll hide/show), MegaMenu, MobileMenuDrawer, BagButton, FavButton
└── components/product-card/ (shared with 006)
frontend/packages/motion/ SectionTransition, ParallaxPattern, FlutterLogo, HoverTitle
```

## Contracts
`GET /api/v1/home` (Accept-Language) →
```json
{ "sections": [
  { "type": "hero", "title": "...", "subtitle": "...", "imageUrl": "...", "cta": { "label": "تسوّقي الآن", "href": "/c/dresses" } },
  { "type": "bestSellers", "title": "...", "products": [ProductCardDto] },
  { "type": "categoryRows", "rows": [ { "category": { "id", "slug", "name" }, "products": [ProductCardDto], "total": 42 } ] },
  { "type": "newIn", "products": [ProductCardDto] },
  { "type": "reviews", "reviews": [] },
  { "type": "promo", ... }, { "type": "newsletter", ... } ] }
```
`ProductCardDto` = `{ id, slug, name, price, compareAtPrice?, discountPercent?, images:[{url, lqip, alt}] (≤ 5), colors:[{name, hex}] (≤ 4), ratingAverage, ratingCount, badges:[new|sale|bestSeller|lowStock|soldOut], inStock, hasVariants, defaultVariantId? }`

`GET /api/v1/products/best-sellers?page` · `POST /api/v1/newsletter` `{ email? , phone?, locale }` (rate-limited).

## Backend design
- `GetHome` builds sections in one round of queries: categories with `ShowOnHome` ordered; products per category using `ROW_NUMBER() OVER (PARTITION BY CategoryId ORDER BY DisplayOrder) <= HomeProductsCount` (EF `GroupBy` + `Take` translates to this); best sellers; new-in by `PublishedAt desc`.
- HybridCache key `home:{locale}`, tags `home`, `catalog`, `settings`; 10 min, invalidated on change.
- Projection to `ProductCardDto` shared with 006 (`ProductCardProjection` expression).

## Frontend design
- Page uses `'use cache'` + `cacheTag('home')`; revalidation webhook from 003 handles invalidation.
- Section wrapper `<HomeSection>` = `SectionTransition` (next section's background clips up: `clip-path: inset(8% 0 0 0 round 36px) → inset(0)` tied to `useScroll({ target, offset: ['start end','start 0.6'] })`) + curved divider SVG in `surface-brand`.
- Titles: `RevealWords` (Intl.Segmenter words; Arabic never split into letters) + `HoverTitle` when linked.
- Cards: `Stagger` 60 ms; hover lift/zoom/second image handled in ProductCard.
- Hero: `ParallaxPattern` (pattern image translateY at 0.3× scroll), `FlutterLogo` (CSS keyframes on wing path, 4 s loop, paused when off-screen and with reduced motion), CTA `Button primary lg` with arrow nudge.
- Rows on mobile: Embla with `direction: rtl|ltr`, snap, 2.2 cards visible; desktop: 4-column grid.
- Header: client component; `useScroll` velocity to hide/show with `transform` only; height reserved to avoid CLS; counts from cart/favourites store (populated in 009, zero until then).
- All images via `next/image` with `placeholder="blur"` from LQIP, sizes `(max-width: 768px) 50vw, 25vw`.

## Testing
- Integration: `/home` respects section order, visibility, per-category limits; cache invalidated after reorder.
- Component: `RevealWords` splits Arabic sentence into words (snapshot), reduced-motion renders no transforms.
- E2E: Arabic home, See all navigation, header hide/show, mobile drawer; Lighthouse CI budget on `/ar`.

## Complexity Tracking
None.
