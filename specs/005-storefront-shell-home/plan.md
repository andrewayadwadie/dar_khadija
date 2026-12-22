# Implementation Plan: Storefront shell and home page

**Branch**: `005-storefront-shell-home` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
One aggregated, cached `GET /home` endpoint returns ordered sections with their data. The storefront renders it with Server Components and wraps each section in motion primitives from `packages/motion`. Header, announcement bar, mega menu, mobile drawer and footer complete the shell.

## Technical Context
**Primary Dependencies**: Next.js 16.5 (tagged `fetch` with a 25-second refresh, as 003 built it), next-intl, Motion 15 through `packages/motion`. No new packages: rows and reviews use CSS scroll snap, which follows RTL by itself, so Embla and Lenis are not needed
**Performance Goals**: LCP < 2.0 s; hero image preloaded, `fetchPriority="high"`; JS for home < 265 KB gz on first load (scripts in the page's HTML; raised from 120 KB on 22 Dec 2026, see `specs/007-product-detail/quickstart.md`)

## Constitution Check
III (RSC first; client islands for motion/carousel) ✓ · V (tokens, one primary per view: hero CTA; the category menu has no design and is approved from screenshots, see Complexity Tracking) ✓ · VI (all motion via primitives + reduced motion) ✓ · IX (`home` tag) ✓

## Project Structure
```text
backend/src/DarKhadija.Domain/
├── Catalog/ProductBadges.cs                 # badges and discount percent
├── Settings/HomeSectionType.cs              # + CategoryTiles = 8
└── Newsletter/NewsletterSubscriber.cs
backend/src/DarKhadija.Application/Storefront/
├── Home/GetHome.cs, HomeViews.cs
├── Categories/ListCategoryTree.cs
├── Products/ProductCard.cs (view + projection, shared with 006), ListBestSellers.cs
└── Newsletter/JoinNewsletter.cs
backend/src/DarKhadija.Api/Endpoints/Storefront/ HomeEndpoints, CatalogEndpoints, NewsletterEndpoints
backend/tests/DarKhadija.Api.IntegrationTests/Storefront/
frontend/apps/storefront/
├── app/[locale]/(shop)/page.tsx             # reads /home, maps section.type to a component
├── app/[locale]/(shop)/best-sellers/page.tsx
├── components/Shell.tsx                     # exists: announcement, header, footer from real data
├── components/home/ HomeSection, Hero, CategoryTiles, CategoryRows, ProductRow, BestSellers, NewIn, ReviewsCarousel, PromoBand, Newsletter
└── components/StoreProductCard.tsx          # ProductCard filled from ProductCardView (006 extends it)
frontend/packages/ui/src/components/ Header.tsx (exists), CategoryMenu.tsx, MobileMenu.tsx
frontend/packages/motion/src/ ParallaxPattern.tsx, FlutterLogo.tsx (the rest exists)
```

## Contracts
All public, no sign-in; `?lang=ar|en` wins over `Accept-Language`, as in 003.

`GET /api/v1/home` → `{ sections: HomeSectionContent[] }`, the shown sections in order. One flat shape, like `PublicHomeSection`; fields that do not belong to a type are null:
`HomeSectionContent` = `{ type, title?, subtitle?, imageUrl?, buttonText?, buttonLink?, products?: ProductCardView[], rows?: [{ category: { id, slug, name }, products: ProductCardView[], total }], tiles?: [{ id, slug, name, imageUrl?, total }] }`

`ProductCardView` = `{ id, slug, name, categoryName, price, compareAtPrice?, discountPercent?, images: [{ url, width, height, lqip, alt }] (≤ 5), colors: [{ name, hex }] (≤ 4), moreColors, ratingAverage, ratingCount, badges: [SoldOut|Sale|LowStock|New|BestSeller] in that priority, inStock, hasVariants, defaultVariantId? }`

`GET /api/v1/categories` → ordered tree `[{ id, slug, name, imageUrl?, total, children[] }]` of categories shoppers can see. 006 reuses it.

`GET /api/v1/products/best-sellers?page&pageSize` → `{ items: ProductCardView[], page, pageSize, total }`, pageSize 24, at most 48.

`POST /api/v1/newsletter` `{ phone, locale }` → 204, also when the number had already joined. `PHONE_INVALID` (400) for anything but an Egyptian mobile. At most 5 a minute per address (429).

## Data model
- **HomeSectionType.CategoryTiles = 8**, config `none`, title "تسوّقي حسب القسم / Shop by category". `HomeSection.Count` becomes 8. The migration inserts it visible at the hero's DisplayOrder + 1 and moves the sections after the hero down by one, whatever order the owner has saved.
- **NewsletterSubscriber** — Id, Phone nvarchar(16) unique (E.164), Locale (ar, en), ConsentedAt. No soft delete.

## Backend design
- Every product read goes through `VisibleToShoppers` (004). Deleted, draft and archived products never appear.
- `GetHome` reads sections first and then only the data of the shown ones. A list section with nothing in it is left out of the answer, and so is CustomerReviews until 013.
- Category rows: visible categories with ShowOnHome, in tree order (parent, then its children). A main category's row takes its own products by DisplayOrder, then each active child's by child order and DisplayOrder; a child's row takes only its own. Up to the category's HomeProductsCount, in one query with `ROW_NUMBER`, not one query per category. `total` counts everything the category page will show.
- New in: PublishedAt descending, then Id descending. Best sellers: BestSellerOrder, then Id.
- Sold-out products stay in their place with the SoldOut badge.
- Badges and discount percent are Domain rules: Sale when CompareAtPrice > Price, percent rounded down; New while NewUntil is today or later in Cairo; LowStock when in stock but every sellable variant is below the store's threshold; SoldOut when no sellable variant has stock.
- HybridCache keys `home:{lang}`, `categories:{lang}`, `best-sellers:{lang}:{page}:{size}`; home has the tags `home`, `catalog`, `best-sellers` and `settings`; 10 minutes, so New badges end on time.
- Newsletter: an Egyptian mobile only, through `PhoneNumber`. Two simultaneous joins with one number end in one row and two 204 answers (unique index). The number is never logged.

## Frontend design
- Reads follow `lib/api.ts`: tagged fetch, 25-second refresh, last good copy when the API fails. With no copy at all, the page shows the hero with its default words.
- `HomeSection` = `SectionTransition` + the curved divider + `RevealWords` title, with `HoverTitle` when the title links somewhere. The first section never waits for an animation: its text and picture are visible in the server's HTML, which LCP depends on.
- Hero: one primary button, the only one on the page. `ParallaxPattern` at 0.3x scroll; `FlutterLogo` 4 s loop in CSS, paused off screen; both still with reduced motion.
- Rows: CSS scroll snap with 2.2 cards on mobile, a 4-column grid on desktop.
- Product card until 006: no heart and no quick add, because neither can do anything yet. `ProductCard` shows each only when it is given its handler.
- Header: hides on scroll down and returns on scroll up, with `transform` only and its height kept; stays while the menu is open or focus is inside it. The main categories come from `GET /categories`; those that do not fit on one line move into a "More" menu.
- Category menu (desktop): a button with `aria-expanded` beside each category that has children; opens by hover, click and keyboard; Escape closes it. Not in the approved designs: Andrew approves it from screenshots (spec.md, Clarifications).
- Mobile drawer: as `docs/design/001/storefront-menu-mobile.png`, with sub-categories opening under their category.
- Pictures through `StoredImage` / `next/image` with the stored `lqip` as the blur.

## Testing
- Integration: `/home` respects section order, visibility, per-category limits; cache cleared after a reorder, a price change, a stock change and a change of the low-stock threshold (the tag `settings`).
- Component: `RevealWords` splits Arabic sentence into words (snapshot), reduced-motion renders no transforms.
- E2E: Arabic home, See all navigation, header hide/show, mobile drawer; Lighthouse on `/ar` is measured by hand and recorded in quickstart.md, as in 003 and 004.

## Complexity Tracking
| Deviation | Why | Simpler alternative rejected |
|---|---|---|
| The desktop category menu is built before it is designed (principle V) | Andrew chose this on 20 Dec 2026: a panel of existing parts, approved from screenshots before 005 is finished | Plain links only: sub-categories would be out of reach from the desktop header |
