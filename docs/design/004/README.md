# 004 · Catalogue management: screen designs

Arabic (RTL) designs for feature `004-catalog-management`, built from the Dar Khadija design system in Claude Design,
with the same dashboard shell as 002 and 003. Every screen comes in two themes: `light/` and `dark/` (same file names), and each
screen has a desktop PNG (1440 px wide) and a mobile PNG (390 px wide, `-mobile`).

Canvas: https://claude.ai/artifact/VatCGVRxL5bQ18mGFVCVgM (four pages: products, categories & ordering, lookups & size guides, stock).
On each page the top row is light and the row below it is dark. Every artboard also has a light/dark tweak.

Copy this folder to `docs/design/004/` in the repo.

**Status: approved by Andrew on 2026-12-19** (light and dark). T001 is done; the screen tasks are unblocked.

## Screens

| Files in `light/` and `dark/` (desktop · mobile) | Screen | For |
|---|---|---|
| `category-tree-edit-drawer.png` · `category-tree-mobile.png` · `category-edit-mobile.png` | Categories: two-level tree with drag handles, expand/collapse, image, name ar/en, slug, product count, "on home · N products" badge, active switch, "Arrange products" link, drop line while dragging, save-order bar. Edit drawer (mobile: full screen): name ar/en, slug with URL preview, parent (max two levels), description ar/en, square image + banner, show on home, home-row product count (stepper, default 8), active, SEO (collapsed), and the "has 24 products, can't delete: move them or deactivate" notice next to Delete | US1, FR-001, FR-002, `CATEGORY_HAS_PRODUCTS`, `CATEGORY_DEPTH_EXCEEDED` |
| `product-list-bulk-bar.png` · `product-list-mobile.png` | Products list: status chips with counts (all, published, draft, archived, low stock, out of stock), search (name, SKU, tag), category / best-seller / sort filters, table (thumb, name, SKU, variant count, category, price + compare-at, stock badge, status, best-seller position, edit / duplicate / more), pagination. Three rows selected → bulk bar: activate, deactivate, move to category, add to / remove from best sellers, "select all 124", clear. Mobile: cards + bottom bulk bar | US6, FR-014 |
| `product-editor.png` · `product-editor-mobile.png` | Product editor, two columns. Main: basics with AR / English tabs and completeness dots, name, slug with old-slug redirect note, short description with counter, rich-text description; images (dropzone with allowed formats and 10 MB limit, refused-file error, sortable thumbnails with cover and hover badges, colour per image, alt text ar/en); colours (swatches) × sizes (chips + size group) → variant matrix (quantity stepper, low / out badges, SKU, price override, active switch, "set all to N"); price, compare-at (must be higher), cost (private); organisation (visible tags, hidden keywords, material, fit, season, occasions, care, model info, video URL, weight); SEO. Side: status, publish date, new-until, category / type / age group, best-seller checkbox ("goes last, #13"), publish checklist (4 of 5). Sticky bar: discard, save draft, Publish disabled while English is missing. Mobile: section chips, colour groups with steppers, bottom save bar | US2, FR-004 to FR-007, FR-010, `PRODUCT_NOT_PUBLISHABLE`, `COMPARE_PRICE_INVALID`, `IMAGE_INVALID` |
| `arrange-in-category.png` · `arrange-in-category-mobile.png` | Arrange products in a category: category switcher, numbered cards with drag handle and move-to-top / bottom, one card lifted with its drop placeholder, keyboard live announcement ("position 2 of 12"), dashed line after the first 8 (home row), save-order bar | US3, FR-008 |
| `best-sellers.png` · `best-sellers-mobile.png` | Best sellers: products from any category (category under each name), same sortable grid, × removes the flag only, "add products", note that newly flagged products go last, home shows the first 8 | US3, FR-007 |
| `lookups-list.png` · `lookups-list-mobile.png` | Lookups: one tab per kind (types, age groups, colours, sizes, tags, materials, occasions, seasons, fits, size guides). Colours list: drag order, swatch, names ar/en, hex, "used in N products", active switch, edit, delete. Delete of an in-use colour → "used in 14 products, deactivate instead" with **Deactivate colour** | US4, FR-003, `LOOKUP_IN_USE` |
| `lookup-form.png` · `lookup-form-mobile.png` | New colour drawer: names ar/en, slug (filter URL), swatch with hex input and presets, live preview with the storefront swatches, active switch. The size form is the same with code, group and order | US4, FR-003 |
| `size-guide-editor.png` · `size-guide-editor-mobile.png` | Size guide editor: guides list, title ar/en, attached to a category or type, unit, editable table (column titles ar/en, rows by size code, drag, delete, add row / column), notes ar/en, customer preview. Mobile: one card per size | US4 (scenario 2) |
| `stock-history-adjust-dialog.png` · `stock-history-mobile.png` · `stock-adjust-mobile.png` | Stock history for one product: product strip with stock per variant, filters (variant, reason, period), ledger (date, variant, +/−, quantity after, reason badge: restock, damage, correction, return, order, order cancel, by, note). Adjust dialog (mobile: bottom sheet): add / remove, quantity, reason, note, current → change → after (3 → +10 → 13), "can't go below zero" hint | US5, FR-009, `STOCK_NEGATIVE` |
| `low-stock.png` · `low-stock-mobile.png` | Low stock: variants under the threshold (5, from Settings → Shipping & stock) or out, chips (all / low / out), category filter, search, product, variant, SKU, available badge, last sold, adjust stock, history | US5 |

If a task number in tasks.md does not match, go by the screen description.

## Notes for building

- Shell, sidebar, top bar and colours are the same as 002 and 003. Dark mode uses the design system's `[data-theme='dark']` tokens only; no extra colours. The sidebar gets a **Catalogue** group: all products, categories, best sellers, low stock (count badge), lookups & sizes.
- Switches: in RTL the knob sits on the physical left when on.
- Drag-and-drop everywhere (tree, arrange, best sellers, images, lookups, size-guide rows) uses dnd-kit with the keyboard path: Space / Enter to lift, arrows to move, Enter to drop, Esc to cancel, with a live announcement.
- SKUs, slugs, URLs and hex codes are always typed and shown left to right.
- Product photos are drawn as colour blocks with a hanger icon; the real images come from the image pipeline.
- Concurrent edits (409 `CONCURRENCY_CONFLICT`) use the same conflict pattern as `design/003/light/contact-social-conflict.png`.
- All names, prices, counts and dates are sample content.
