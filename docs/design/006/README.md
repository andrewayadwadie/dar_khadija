# Designs for 006-category-listing-product-card

006 has no design image. Neither the category page nor the quick-add size sheet was drawn in Claude Design. Constitution principle V (1.1.0) allows this when a screen is built only from design-system parts, any part the system lacks goes into [`docs/03-design-system.md`](../../03-design-system.md) and the storefront gallery first, and Andrew approves the screen from screenshots (spec FR-009).

The 001 images are in [`../001/`](../001/README.md), sources in `../001/source/`. Open only the image for the piece being built. Arabic light only; dark follows the design tokens.

## Which design each part follows

| Part | Follows | Notes | For |
|---|---|---|---|
| Product card (picture, name, price, rating, colour dots, badge) | the product rows in `storefront-home-desktop.png` · `Main.dc.html` and `storefront-home-mobile.png` · `m/Home.dc.html` | 3:4 picture on `surface-brand`; the 005 `StoreProductCard` is the starting point | US2, US4 |
| Card pictures: hover, pointer zones, dots, swipe | no image | new design-system part "multi-picture card media", described in docs/03 and shown in the gallery before use | US2 |
| Heart and quick add on the card | the heart and bag icons on the 001 home card | heart fills with `accent-soft`; on touch devices quick add is an always-visible IconButton | US3 |
| Page frame: breadcrumbs, title, count, grid, Load more | the 005 `/best-sellers` page | grid 2 / 3 / 4 columns; `/best-sellers` and `/new` move onto the same layout | US1 |
| Sub-category chips, quick chips | the design-system `Chip` | scroll sideways on mobile | US1, US5 |
| Sort | the design-system `Select` | | US5 |
| Quick-add size sheet | no image | bottom `Drawer` on touch devices, new `Popover` on desktop, with `ColorSwatches` and `SizePicker`; both new parts go into docs/03 and the gallery first | US3 |
| Not-found page for a category | `not-found-desktop.png` through `NotFoundContent` | adds links to the main categories | US1 |

## Decisions that shape the screens

From spec.md, Clarifications (2026-12-21):

- **Favourites and quick add** go through a small favourites/cart client interface, kept in the browser (localStorage) until 009 swaps in the real API. The heart, the bag count and the fly-to-bag motion work now.
- **No design image**: the category page and the size sheet are built from design-system parts and the 001 card, and approved from screenshots.
- **Sold-out products** go to the end of the list under every sort, keep their order there and show the Sold out badge.
- **Best selling sort**: products marked Best seller first, in the dashboard best-seller order, then the rest in dashboard order. No sales data until 011.
- **"Only x left"** shows when the product's total stock across in-stock variants is below the low-stock threshold (default 5), with that total. Per-size warnings stay in the size sheet and on the product page (007).

## Approvals

Andrew approves from screenshots (Arabic, light, mobile and desktop, scale 0.5) in T052. 006 is not finished without this.

| What | Status |
|---|---|
| Category page (mobile and desktop) | Waiting (T052) |
| Quick-add size sheet (bottom sheet on mobile, popover on desktop) | Waiting (T052) |
