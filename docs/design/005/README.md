# Designs for 005-storefront-shell-home

005 has no new images. The home page, header and mobile menu were designed with 001, and their images and sources are in [`../001/`](../001/README.md). Arabic light only; dark follows the design tokens.

## Which design each part follows

| Part | Desktop | Mobile | For |
|---|---|---|---|
| Announcement bar, header | `storefront-home-desktop.png` · `Main.dc.html` | `storefront-home-mobile.png` · `m/Home.dc.html` | US4 |
| Mobile menu | — | `storefront-menu-mobile.png` · `m/Menu.dc.html` | US4 |
| Hero | two panels, text and picture | one panel, picture (220 px high) above the text | US3 |
| Category tiles | "تسوّقي حسب القسم": cards in a row with a circle icon, name and number of pieces | "الأقسام": 64 px circles with a name, scrolling sideways, no number | US1 |
| Product rows (new in, categories, best sellers) | 4 columns | one row that scrolls sideways, not the grid in the image (see below) | US1, US2, US5 |
| Promo band | text and button side by side on `accent-soft` | stacked | US5 |
| Reviews | three cards | one card | US5, shown from 013 |
| Newsletter | one mobile number field and a button on `surface-brand` | not drawn: stack the desktop band | US5 |
| Footer | built in 003 | built in 003 | — |

Images are in `../001/`, sources in `../001/source/`. Read exact sizes from the sources.

## Where 005 differs from the designs

Decided with Andrew on 2026-12-20 (spec.md, Clarifications):

- **Category tiles** are a home section that the owner orders, hides and retitles. One title serves desktop and mobile: "تسوّقي حسب القسم".
- **Reviews** are hidden until there are approved ones.
- **Desktop category menu**: no image shows it open. It is built from existing parts and approved from screenshots (T036).
- **Product rows on mobile**: one row that scrolls sideways with snap, two cards and a hint of the third. The image shows a grid, two cards wide and two high.

Chosen while planning (spec.md, Assumptions):

- **Section order** comes from the dashboard. The category rows stay together; the design spreads them between other sections.
- **Hero**: one button. The design's second button and the small lines above the hero and promo titles have no setting in the dashboard.
- **Product cards**: no heart and no quick add until 006.
- **Counts on favourites and bag**: nothing at zero, until 009 supplies the numbers.

## Approvals

| What | Status |
|---|---|
| Desktop category menu and its "More" menu (T036) | Screenshots ready, awaiting Andrew’s approval |

### Desktop menu review

| Language and theme | Category menu | More menu |
|---|---|---|
| Arabic light | [Category](category-menu-review/ar-light-category.png) | [More](category-menu-review/ar-light-more.png) |
| Arabic dark | [Category](category-menu-review/ar-dark-category.png) | [More](category-menu-review/ar-dark-more.png) |
| English light | [Category](category-menu-review/en-light-category.png) | [More](category-menu-review/en-light-more.png) |
| English dark | [Category](category-menu-review/en-dark-category.png) | [More](category-menu-review/en-dark-more.png) |
