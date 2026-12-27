# Dar Khadija — Design System (summary for building)

Source: the **Dar Khadija** design system in Claude Design (last changed 13 Dec 2026: brand cocoa brown replaced with burgundy #5C1F33). Exact values are in `design-tokens.json`; CSS variables ready to import are in `design-tokens.css`; React component props are in `design-system-components.d.ts`.

## 1. Brand

- Women's fashion house: dresses, abayas, bags, shoes. Slogan **أناقة مُفصلة لكِ** / "Elegance tailored for you".
- Logo: a butterfly carrying a dress on a hanger, soft bubbly lettering. Mood: **soft, playful, feminine, calm mint grounds, one loud pink for the next action.**
- Logo files (in Claude Design → Assets → Logos): `logo-mark-transparent.png` (header 52px desktop / 40px mobile, footer, favicon), `logo-full-on-pattern.png` (splash, about, social), `logo-full-outlined.png` (campaign art only), `logo-mark-on-white.png`. Never retype or redraw the logo; min 32px tall; never on pink or busy photos.
- Pattern: `pattern-background.png` (butterflies carrying dresses, bags, shoes, abayas in pattern-sage). Use behind hero, empty states, packaging. Never put body text directly on it.

## 2. Colour

Raw palette (brand art only): burgundy `#5C1F33`, sage `#9CCCAE`, pink `#FF66C4`, mist `#CCE4D2`, charcoal `#272727`, pattern-sage `#B1C1B0`.

Semantic tokens (use these in UI):

| Token                   | Light              | Dark              | Use                                             |
| ----------------------- | ------------------ | ----------------- | ----------------------------------------------- |
| surface                 | #F6FAF7            | #170D11           | Page                                            |
| surface-raised          | #FFFFFF            | #221519           | Cards, header, drawers, inputs                  |
| surface-sunken          | #E9F3EC            | #2B1C22           | Order summary, filters, placeholders            |
| surface-brand           | #CCE4D2            | #22302A           | Hero, newsletter, promo, product image ground   |
| surface-inverse         | #5C1F33            | #1E2B24           | Footer, announcement bar                        |
| on-inverse              | #F6FAF7            | #F3F7F4           | Text on inverse                                 |
| ink                     | #272727            | #F3F7F4           | Body, names, prices                             |
| ink-heading             | #5C1F33            | #CCE4D2           | Lemonada headings                               |
| ink-muted               | #5C5753            | #BCCBC1           | Meta, old prices                                |
| ink-subtle              | #6E6A66            | #A3B2A8           | Placeholders, captions (never on surface-brand) |
| line / line-strong      | #D7E5DB / #74897A  | #3D2A32 / #86707A | Dividers / control borders                      |
| primary / primary-hover | #FF66C4 / #F351B5  | #FF66C4 / #FF85D0 | The one main action per view                    |
| on-primary              | #4A1729            | #4A1729           | Text on pink (never white)                      |
| secondary / hover       | #5C1F33 / #7A2944  | #CCE4D2 / #E1EFE5 | Buy now, Apply, selected size                   |
| on-secondary            | #FFFFFF            | #5C1F33           |                                                 |
| accent-text             | #B0186F            | #FF8AD2           | Sale price, links, active nav                   |
| accent-soft             | #FFE3F4            | #3D1A2F           | Sale badge ground, active heart                 |
| selected                | #9CCCAE            | #477059           | Active filter chips                             |
| success / -soft         | #2B6A48 / #DDEFE3  | #8FD1A8 / #1E3328 | In stock                                        |
| warning / -soft         | #8A5300 / #FFF1D6  | #F2B866 / #3A2A12 | Low stock, stars                                |
| danger / -soft          | #B3261E / #FCE4E2  | #FF8A80 / #3D1C1A | Sold out, errors                                |
| focus                   | #B0186F            | #FF8AD2           | 2px ring, 2px offset                            |
| scrim                   | rgba(39,39,39,.48) | rgba(0,0,0,.64)   | Behind drawers/modals                           |

Rules: one `primary` per view; status colour always paired with a word; sage never carries text; never dim or invert product photos in dark mode.

## 3. Typography

- **Lemonada** (display, 300–700): `display-xl` 56/76 700, `display-lg` 44/60 700, `heading-1` 34/48 700, `heading-2` 26/38 600, `heading-3` 20/30 600. Headings in `ink-heading`. Never for body, buttons or prices. Never tighter than 1.3 line height.
- **Rubik** (text, 300–900): `title-lg` 20/28 600, `title` 16/24 500, `body-lg` 17/28, `body` 15/24, `body-sm` 13/20, `label` 14/20 500, `button` 15/20 600, `caption` 12/16 500, `overline` 12/16 600 +0.08em (Latin only), `price-lg` 26/34 600, `price` 16/24 600, `price-compare` 14/20.
- Hero uses `display-xl` on desktop, `display-lg` under 768px. Arabic is never letter-spaced, italic or uppercase-styled. Fonts are OFL; files are in Claude Design → fonts.

## 4. Spacing, layout, breakpoints

- 4px base: space-1 4 · 2 8 · 3 12 · 4 16 · 5 20 · 6 24 · 8 32 · 10 40 · 12 48 · 16 64 · 24 96.
- Section padding `space-16` desktop / `space-12` mobile; hero `space-24`; card gutter `space-6`; page gutter `space-6` / `space-4` mobile.
- `container-max` 1280px, `container-narrow` 760px (checkout, account).
  In Tailwind these tokens take over the `max` and `narrow` sizes: `max-w-max`, `w-max` and `min-w-max` all mean 1280px, not the content's width. For content width write `w-[max-content]` (006: the quick-add popover and the category menu's ruler).
- Breakpoints: sm 480, md 768, lg 1024, xl 1280. Product grid 2 cols < 768, 3 to 1024, 4 above.
- Header 72px (60 mobile) + announcement bar 36px; drawers 420px (full width on mobile). Product images always 3:4.
- z-index: sticky 100, drawer 200, modal 300, toast 400.

## 5. Shape and elevation

- Radius: xs 6 (checkbox), sm 10 (inputs, size chips), md 16 (product images), lg 24 (cards, panels), xl 36 (hero, newsletter), pill (buttons, chips, badges, steppers, swatches, search).
- Shadows are burgundy-tinted in light, black in dark: xs, sm (cards at rest), md (hover, dropdowns), lg (cart drawer, toasts), xl (modals), `shadow-pink` only on primary button hover.

## 6. Components (React 18, `window.DarKhadija` in the Claude Design bundle)

LocaleProvider, LanguageSwitch, ThemeToggle, Icon, Button (primary/secondary/outline/ghost/link; sm 36 / md 46 / lg 54), IconButton, Badge (new, sale, hot, brand, success, warning, danger, neutral), Price, Rating, TextField, Select, Checkbox, QuantityStepper, SizePicker (a size without stock stays in place, dashed and struck through, and its name says it is unavailable), ColorSwatches (a sold-out colour stays in place, faded with a slash, and its name says sold out through `disabledLabel`), Chip (ChipLink: the same chip as a link, `aria-current` drawn as selected; sub-category chips), Tabs, Breadcrumbs, Alert (also toast), AnnouncementBar, Header, Footer, ProductCard, ProductGallery, ProductLightbox, StickyActionBar, SuggestionsList, PriceRange, CartItem, OrderSummary, FreeShippingProgress.
Rebuild them as typed React components in the storefront (`packages/ui`) using `design-tokens.css`, matching the props in `design-system-components.d.ts`.

Icons: custom set on a 24px grid, 1.75 stroke, round caps (bag, heart, search, user, menu, close, plus, minus, check, chevron-down, chevron-end, arrow-end, logout, truck, trash, info, alert, hanger, filter, star, sun, moon, globe). Extra icons: Lucide at stroke-width 1.75. `chevron-end`/`arrow-end` mirror in RTL.

**Product details.** Use Tabs from the medium breakpoint and Accordion below it, with the same content and empty sections omitted. Accordion headers are buttons with a visible plus or minus and an expanded state. Enter and Space toggle the section. The size-guide action next to SizePicker opens the inline-end Drawer with measurements and notes. SizeGuideTable scrolls horizontally within its own focusable area, keeps the first column at inline-start, and uses column and row headers. Read-only Chip labels have no tab stop or interactive state. See the storefront component gallery for the accordion and drawer.

**Variant picker surfaces.** A bottom Drawer uses the native modal dialog, a handle, and safe-area padding. It scrolls internally and returns focus to its trigger. The desktop Popover anchors to its trigger at the inline edge, flips when space is limited, keeps Tab and Shift+Tab inside itself while open (`aria-modal`), closes on Escape or an outside press, and gives focus back to its trigger. Both surfaces use `surface-raised` and appear in the storefront gallery. Unavailable size tiles have a dashed border, struck-through text, and a spoken sold-out label.

**Contact links (014).** `SocialLinks` shows the store's pages on other platforms as 44px circles with a 22px SocialIcon, named after the platform, each in a new tab and in the order of the settings. On light surfaces the border is `line-strong` and the icon `ink`; `surface="inverse"` is the look of the Footer, which draws its own row with it. Without links nothing is left behind. `WhatsAppButton` takes a `text`, with which the chat opens; it names nobody. A Button with `href` and `newTab` opens another site and keeps the page with what she typed on it. See the gallery.

**Rating.** `StarInput` gives 1 to 5 stars: a radio group drawn as five 32px stars in 44px targets, the first at the reading start as in Rating. Every star up to the chosen one is filled in `warning`, the others are `line-strong`; under the mouse they fill up to it. The arrow keys move the way they point, as in SegmentedControl. The chosen number is also written beside the stars, and an error stands under them as under a field. `RatingBars` shows how the ratings are spread: five rows, the 5 first, each with its number, a 6px bar in `warning` on `line` that grows from the reading start, and how many. A bar is the share of all ratings. Screen readers hear one sentence for each row. Neither the stars nor the figures animate, except the fill of StarInput. Both appear in the gallery.

**Product card media.** The cover and up to four alternate pictures share a 3:4 frame with `radius-md` on `surface-brand`. The brand pattern and hanger fill the frame when a picture is missing. Hover loads the alternatives and fades to the second picture. Moving across the frame previews pictures in reading order. On touch screens, horizontal swipes advance in that direction and vertical gestures scroll the page. Dot buttons select pictures in either mode. Arrow keys move focus and selection, the current dot uses `aria-current`, and a polite announcement gives the localized position. Reduced motion swaps pictures without a cross-fade. The storefront gallery includes a multi-picture example.

**Product card actions.** The heart is a soft small IconButton in the top end corner of the picture, `aria-pressed` with the product's name in its label ("أضيفي {name} للمفضلة" / "Save {name} to favourites"). Quick add sits at the bottom of the picture, above the dots when there are several pictures: on desktop a secondary small Button that slides up on hover or keyboard focus within the card; on touch screens a soft bag IconButton that is always shown. A product with options opens the variant picker; an added item flies its cover picture to the bag (not under reduced motion). A sold-out card shows a secondary "Notify me" link in its place. Tab order in a card: the current dot, the heart, quick add, the name.

**Product card badges.** At most two badges stack in the top start corner of the picture, in priority order: Sold out > Sale > Low stock > New > Best seller. Sale reads "−٢٠٪" / "−20%" (`sale` tone). Low stock reads "بقي ٣ قطع فقط" / "Only 3 left" (`warning` tone) and appears only when the product's total stock is above 0 and below the low-stock setting. New uses `new` and Best seller `hot`. A sold-out card shows only the "نفدت الكمية" notice in place of the price. The old price is struck through with a screen-reader "was" before it; stars appear from 3 ratings; four colour dots, then "+N".

**Product gallery (007).** Anatomy: a 3:4 main picture (`radius-lg` on `surface-sunken`) and a thumbnail column 72px wide at the inline start from `md` up, or a scrolling row of 64px thumbnails under the picture on phones. The current thumbnail has a 1.5px `secondary` border. Others are borderless until hover (`line-strong`). An optional video is always the last item, and its thumbnail shows a play mark that never mirrors. Mouse: pressing a thumbnail cross-fades the main picture (opacity only, `duration-base`), and hovering the main picture zooms it to 2× with `transform-origin` at the pointer. Touch: the main picture swipes in the reading direction (vertical gestures scroll the page). Small dots at the bottom and a "٢ / ٥" counter at the top end are shown below `md`. Keyboard: thumbnails are one tab stop, with arrow keys in the reading direction plus Up/Down, Home and End. The current thumbnail uses `aria-current`, and a polite announcement gives "صورة ٢ من ٥". The main picture is a button ("اعرضي الصورة كاملة") that opens the lightbox on click or Enter. A video file plays in place with native controls, never autoplays, and loads nothing until played. A video page such as YouTube opens in a new tab from "شاهدي الفيديو". CLS 0: the frame is fixed before pictures load, the first picture is loaded with priority for LCP, and the rest are lazy. Reduced motion: pictures and zoom change at once. RTL: the thumbnails follow the inline start and the swipe and arrow-key order follow the page. Photos never mirror.

**Product lightbox.** Full-screen viewer on `surface` with `ink-muted` controls (`ink` when active): close, previous/next (hidden for a single picture), and pinch, wheel and double-tap zoom up to 2× the picture's pixels. Tab and Shift+Tab go round its own buttons, each with the page's `focus` ring drawn inside the button. Escape or a backdrop press closes it, and focus returns to the main picture that opened it. It takes its direction from the page and its labels from the component strings. It is loaded only on first open. Reduced motion removes the slide, fade and zoom animations.

**Sticky action bar (007).** A bar fixed at the block end of the screen on `surface-raised` with a `line` top border and `shadow-lg`, at `z-sticky`, with 12px block padding plus the safe-area inset and 12px between its parts. On the product page it holds the price at inline-start and the medium primary "أضيفي إلى الحقيبة" filling the rest, and it exists only below `md`. It slides up once the main Add to bag has scrolled up under the header and slides back down when that button returns; it stays hidden while she has not reached the button yet. It moves with `transform` only (`duration-drawer`, ease-out); under reduced motion it fades instead (`duration-fast`). Its button is the same action as the main one, and the two are never visible together, so the view keeps one primary button. Closed, it is inert (no tab stop, nothing read out). Open, it is a region named "إضافة سريعة إلى الحقيبة" / "Quick add to bag" and sets `--sticky-bar-space`, which lifts the WhatsApp button above it and adds block-end scroll padding so focused fields are not hidden behind it. If the Tab that scrolled the main button away left the focus under the opening bar, the page scrolls that control clear. When it asks for a missing colour or size, the page scrolls the picker to the centre of the screen and highlights it. See the storefront component gallery.

**Search overlay and SuggestionsList (008).** The overlay is a native modal dialog on `surface-raised`: the whole screen on phones, and from `md` a `narrow` panel (`radius-lg` at its bottom corners, `shadow-xl`) that hangs under the header. At the top is a pill field on `surface-sunken` with a close IconButton; below it, in order: "هل تقصدين" with the corrected text as a link-like button, the suggestions, and an outline "عرض كل النتائج". SuggestionsList draws named groups. The team's popular searches ("عمليات بحث شائعة", at most five, `search` icon) are a group above the categories; they show before she types and when no product matches, never beside products, and the group is left out when the list is empty. A product row has a 48×64 picture on `surface-brand` (the hanger when there is none), its name on up to two lines and a small Price; other rows have an 18px icon. Rows are at least 44px high; hover uses `surface-sunken`, and the row that the arrow keys are on uses `selected` with an inner `focus` ring. The field keeps the focus (an ARIA combobox), the arrows go round, Enter opens the active row or the results page, and Escape closes and returns the focus. Rows come in 40ms apart (opacity and an 8px rise) on the first opening only; under reduced motion they only fade. Four placeholder rows show before the first answer, and later ones replace each other without a flash.

**PriceRange (008).** Two native range inputs on one 4px `line-strong` track with the chosen part in `secondary`. The thumbs are 24px, `surface-raised` with a 2px `secondary` border, in a 44px high area, and show the `focus` ring. Both values stand above the track in EGP with the page's digits, "من" at inline-start and "إلى" at inline-end. It mirrors in Arabic: the lowest price is on the right, and the left arrow key raises a value. The thumbs may meet but never cross.

**Filter drawer (008).** Opened by an outline "تصفية" Button with the filter icon and the number of active filters in a `selected` pill. It is the inline-end Drawer with a sticky header (title, close) and a sticky footer (ghost "مسح الكل" and the one primary button "عرض {n} نتيجة"). Groups are Accordion sections in this order: price (always open), category (sub-categories set in), type, age, size (Chips), colour (20px dot beside the name); then the checkboxes in stock, on sale and 4 stars and more; then material, occasion, season and fit; then new and best seller. A group with a choice starts open, and its header has a note with the number chosen. Every option carries its count in `ink-muted`; on a chosen size Chip the count is `ink`, because muted text on `selected` is too faint. Groups and options with nothing to choose are left out, unless they are on. Choices are a draft: only the primary button changes the page, and its number dims while the next count is on its way. The row of applied chips follows what she chose, not the answer: a removed chip leaves at the press, and a new one has a chip-sized Skeleton in its place until the server names it, so the grid does not move when the results arrive.

**Applied chips (008).** Under the sort and quick chips, one removable Chip per value ("إزالة {name}" on its button), one for the price range, then a link Button "مسح الكل". They are drawn by the server, so the grid does not move. The quick chips are not repeated there. After a chip is removed the focus goes to the filter button.

**CartItem and OrderSummary in the bag (009).** A line is a 96px 3:4 picture, the name (a link; the picture leads to the same place but is no second Tab stop), the colour and size in `ink-muted`, a small QuantityStepper, the line's price and a trash IconButton named "إزالة {name}". Busy: the picture fades and the line takes no presses, but it keeps the focus. The words never fade, or they would lose their contrast. Unavailable: the picture is faded, there is no stepper, price or link, a `warning` note says why, and only Remove is left. Changed since she last saw it: a `warning` note under the stepper for the price (new and old, for one piece) and one for the lowered quantity, under each other; they are announced once, as a count of lines, when the bag opens. A label of OrderSummary is a text, or a node with a `key` when it holds a code or a number that keeps its own direction (012). OrderSummary shows a grand total and a button only when it is given them; in the bag it has the button "إتمام الطلب" / "Checkout" but no grand total, because the shipping depends on the address (011). While the server works the numbers out again they fade to 60%.

**FreeShippingProgress (009).** Below the shipping estimate, show the localized amount remaining and a native progress bar. Its accent fill starts at the reading edge and its raised track uses a strong line. The bar has a localized accessible name and uses the amount remaining as its value text. At the threshold it is replaced by a success message. The bag omits the component when there is no threshold or the bag is empty.

**Bag drawer and bag page (009).** The header's bag icon opens the inline-end Drawer: a sticky header (title, close), the lines, newest first, and a sticky summary at the end with the one primary button "إتمام الطلب" / "Checkout" and under it "عرض الحقيبة" / "View bag" as a secondary button (011). The primary one waits while a change of the bag is on its way, and is off while no line can be bought. It never opens by itself after an add. `/cart` shows the same lines with the summary beside them from `lg`, where it stays in view, and below them on smaller screens. Loading shows three line skeletons of the same height. The bag and favourites pages are at least one screen high, so the footer does not move when the content arrives. Empty: a bag icon, "حقيبتكِ فارغة" and a primary link to the new pieces. After a removal the focus goes to the next line, or to that link when the bag is empty.

**Favourites page (009).** The product grid shows the most recently saved pieces first. Its quick-add action reads "انقلي إلى الحقيبة" / "Move to bag", including on touch screens, and uses the same variant picker. A sold-out piece keeps the Notify me link. When a piece leaves the grid, focus moves to the next piece, the previous one if she was at the end, or the link to new pieces when the list is empty.

## 7. Bilingual and theming rules

- URLs `/ar/...` and `/en/...`; server renders `<html lang dir>`. Logical CSS only.
- Mirrors: layout, alignment, drawer side, badge/heart corners, stepper, directional icons. Never mirrors: logo, photos, bag/heart/search/truck icons, star fill start, size codes.
- Numbers: Arabic pages use Arabic-Indic digits + ج.م (١٬٢٩٥ ج.م); English pages Latin + EGP (1,295 EGP). Emails, phones, URLs, codes, order numbers always LTR. Wrap Latin words inside Arabic in `<bdi>`.
- Arabic labels are 20–30% longer: no fixed widths on buttons, tabs, badges.
- Theme: `data-theme="light|dark"` on `<html>`, saved in `localStorage` key `dk-theme`, follows the device until chosen; set it in an inline head script to avoid a flash.
- Copy: feminine "you" in Arabic ("أضيفي إلى الحقيبة", "تسوّقي الآن"), sentence case English, no emoji, no exclamation marks. Product names: cut then fabric/detail ("فستان ميدي بكسرات").

## 8. Motion and animation (extends the design system)

The design system defines 150–200ms ease for hover/press/colour, 250ms drawers from the inline end, product image zoom 3% on card hover, and reduced-motion fallbacks (fades only). The site's richer animation requirement is built on top of that:

**Library:** Motion (`motion/react`, formerly Framer Motion) for components; CSS for simple hovers; optional Lenis for smooth scrolling. Use `whileInView` with `viewport={{ once: true, amount: 0.2 }}`. Shared parts draw with `m` from `motion/react-m` inside `<Animated>`, not with `motion`, which adds features no page uses to every page. `animate` from `packages/motion` is the small build: it takes CSS properties (`translate`, `scale`, `opacity`) and `type: spring`.

| Element                                | Animation                                                                                                                                    | Timing                                      |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Section enter                          | Fade + rise 24px; children stagger 60ms                                                                                                      | 600ms, ease-out `cubic-bezier(.22,1,.36,1)` |
| Between sections                       | Next section's background slides/clips up over the previous one (clip-path or scale 0.98 → 1), soft curved divider shapes in `surface-brand` | Scroll-linked                               |
| Section titles                         | Reveal **word by word** (Arabic: never split letters), slight blur 4px → 0                                                                   | 500ms, 50ms per word                        |
| Body text                              | Line fade-in on scroll                                                                                                                       | 400ms                                       |
| Hero                                   | Logo mark floats gently (butterfly wing flutter loop, 4s), pattern parallax at 0.3x scroll                                                   | Loop / scroll                               |
| Product cards                          | Enter with stagger; hover: lift (shadow-sm → md), image zoom 3%, second image cross-fade, quick-add slides up                                | 200ms                                       |
| Buttons                                | Hover: background to `primary-hover` + `shadow-pink`; press: scale 0.97; arrow icon nudges 4px toward inline end                             | 150ms                                       |
| Links / nav                            | Underline grows from inline start                                                                                                            | 200ms                                       |
| Headings on hover (interactive titles) | Colour to `accent-text`, small butterfly icon fades in at inline start                                                                       | 200ms                                       |
| Heart (favourite)                      | Pop scale 1 → 1.25 → 1 with fill to `accent-soft`                                                                                            | 300ms spring                                |
| Add to cart                            | Small thumbnail flies to the bag icon; bag count bounces                                                                                     | 500ms                                       |
| Drawers / modals                       | Slide from inline end / fade + scale 0.96 → 1, scrim fade; under reduced motion a drawer only fades (150ms)                                  | 250ms                                       |
| Page transitions                       | Cross-fade 200ms (View Transitions API where supported)                                                                                      | 200ms                                       |
| Numbers (price, counts)                | Count-up on first view only in stats                                                                                                         | 800ms                                       |
| Skeletons                              | Shimmer on `surface-sunken`                                                                                                                  | 1.2s loop                                   |

Rules: never animate layout-shifting properties on scroll (use transform/opacity); respect `prefers-reduced-motion` (replace movement with 150ms fades, no parallax, no flutter); keep CLS = 0; no animation on prices or form inputs while typing.

## 9. Page recipes (from the design system)

- **Home:** AnnouncementBar + Header, then the visible dashboard-ordered sections, then Footer. Start with the hero on surface-brand (radius-xl, display-xl, one primary button, uploaded picture or brand mark on the pattern), followed by category tiles. Best sellers, category rows grouped together, and New in use sideways snap on mobile and four columns on desktop. Tiles have a category picture or hanger icon. Reviews ("آراء عملائنا") use a manual carousel and are hidden while empty. The promo uses a secondary action. The newsletter has one LTR phone field and explains WhatsApp consent.
- **Category:** Breadcrumbs, heading-1 + count in ink-muted, sub-category ChipLinks, a sort Select, Chip quick filters (In stock, On sale, New; an empty result offers to clear them) + filter Button opening the filter drawer (008), removable applied chips, grid (2 / 3 / 4 columns, dimmed while new results load), "عرض المزيد" outline button (a real link to `?page=n+1`; with JavaScript it appends in place and shows the Button loading state).
- **Product:** 3:4 gallery with thumbnails; info column: heading-1 name, Rating, Price lg (+ low-stock warning badge), ColorSwatches, SizePicker + size-guide link, QuantityStepper, primary "أضيفي إلى الحقيبة", secondary "اشتري الآن" (from 011), wishlist IconButton outline; Tabs on desktop and Accordion on mobile (details, size & fit, delivery & returns); similar products row; sticky add-to-bag bar on mobile.
- **Cart:** CartItem list + OrderSummary (sticky on desktop), FreeShippingProgress.
- **Checkout:** container-narrow single column, TextField/Select groups (contact, address, governorate), payment = cash on delivery, compact OrderSummary, one primary "تأكيد الطلب".
- **Contact (014):** heading and one line, then two columns (one on phones): the contact details from the settings with an outline WhatsApp button, and the form in a card with the one primary button "إرسال الرسالة". 65px stay free under the button for the human check. After sending, a success message takes the form's place and the focus.
- **Account (to design):** profile, orders list with status chips, order detail timeline, favourites grid, addresses.
- **Dashboard (to design):** same tokens, denser: sidebar nav on `surface-raised`, data tables with `line` borders, status badges, drag handles for ordering.

### Customer registration fields

- `PhoneField`: an Egyptian mobile number, left to right in both languages, after a fixed "+20" in `ink-muted`. It takes Arabic and Persian digits, and drops the zero or the country code of a number that is typed or pasted whole.
- `DateOfBirthField`: day, month and year as three labelled Selects in one group; on phones the year has a row of its own. Months go by name, digits follow the language, and the days follow the month and the year. One message for the group.
- `SegmentedControl`: two to four short options side by side, all in view, on inputs' height. They are radio buttons: the chosen one is `surface-brand` with a `secondary` border and semibold text, and the arrow keys move the way they point, also from right to left.
- `Checkbox` takes an `error`, which replaces its description and draws the box in `danger`.

### Checkout (011)

- `ChoiceCard`: one of several choices that need more than a word, such as an address. It is a radio button drawn as a card with a 22px round mark at the inline start, a semibold label, an optional Badge and one or two lines; the whole card is the target, so it holds no button or link. Chosen: `surface-brand` with a `secondary` border, as in `SegmentedControl`. The others are `surface-raised` with a `line-strong` border. One that cannot be chosen stays in place, keeps its words at full contrast and says why in a `warning` panel; the arrow keys pass over it. They move the way they point, also from right to left.
- `SuccessMark`: a 96px round on `surface-brand` with the check in `accent-text`. The round fades in and grows from 0.8 (`duration-base`), then the check is drawn from left to right in both languages (`clip-path`, 400ms), once. With reduced motion it is simply there. It is hidden from screen readers; the heading beside it says what happened.
- `CartItem` with `readOnly` shows a piece of an order: the quantity as text, no stepper and no Remove.
- `Timeline`: how far an order is, as an ordered list with a 24px round mark per step and a 2px line between them. Steps that happened have a check on `secondary` and their time in `ink-muted`; the current one is semibold `ink-heading`; those to come are an empty `line-strong` ring with `ink-muted` words, and screen readers hear "لم تتم بعد / Not yet". An order that was cancelled or returned ends there, with a cross on `surface-sunken`, and shows nothing to come. It does not move.
- Order statuses are a Badge, always with the word and with the same tone in both apps:

  | Status | Tone | Words |
  |---|---|---|
  | Pending | `warning` | بانتظار التأكيد / Pending |
  | Confirmed | `brand` | تم التأكيد / Confirmed |
  | Preparing | `brand` | قيد التجهيز / Preparing |
  | Shipped | `brand` | خرج للتوصيل / Out for delivery |
  | Delivered | `success` | تم التوصيل / Delivered |
  | Cancelled | `neutral` | ملغي / Cancelled |
  | Returned | `danger` | مرتجع / Returned |

### Coupons (012)

- **Coupon field** (`CouponField`, in the shop): her discount code, in the `promo` slot of OrderSummary, between the lines and the buttons. It has four states, and the gallery shows them under OrderSummary. *Closed*: a link Button, "عندكِ كود خصم؟ / Have a discount code?". *Open*: a TextField with `dir="ltr"` and beside it a secondary "تطبيق / Apply" that waits while the bag is changing; a refusal stands under the field in `danger` and what she typed stays. *Applied*: a removable Chip with the code in a `<bdi dir="ltr">`, the public title beside it in `ink-muted`, and in the lines "الخصم (EID20)" in `accent-text`, in the bag followed by "المجموع بعد الخصم / After the discount". A guest also reads "سيتم التأكد عند إتمام الطلب / Checked at checkout" when the coupon has rules about the customer. *Waiting*: the same Chip without a discount line, and under it the reason in `warning` with its icon, because nothing is wrong. It stays until she removes it, and the discount comes back by itself.
  - Applying, removing, waiting and a refusal are announced. The focus follows what took the place of the button she pressed: the field, the Chip or the closed button.
  - A free-shipping code changes the shipping line to "شحن مجاني / Free shipping", and the free-shipping progress is hidden, since nothing is missing any more.
  - In the bag drawer the summary stays in view at the end. On a screen lower than 720px it does so only without a code, and lower than 480px never: it scrolls along with the lines, which it would otherwise cover.
  - Only the Chip and the discount lines fade in (`appear` on a line of OrderSummary). Numbers never move.
- `SearchPicker`: a few of many things, such as the products of a coupon. A search field on inputs' height with the results under it (`surface-raised`, `line` border, `radius-md`, `shadow-lg`, over a sticky save bar), and below them the chosen ones as Chips to remove, with their number. A row is at least 44px high and holds a name, an optional picture and an optional second line in `ink-muted`; a chosen one has a check in `secondary`, and the row that the arrow keys are on uses `selected` with an inner `focus` ring. The field keeps the focus (an ARIA combobox) and the list stays open, so that she can take several from one search. Enter takes a row or puts it back and never sends the form; Escape closes the list. Loading, nothing found and a failed search with "إعادة المحاولة / Try again" show in the same panel. From ten before the limit it says how many can still be added; at the limit the other rows fade. It does not know what it searches: its owner asks for the results.
- `BarChart` (012): one number per day, as a single row of bars in `secondary` on a `line` base, 160px high. Time runs in the reading direction, so in Arabic from right to left. A dashed `line` at the top carries the highest value, and the first and the last day stand below, all in `caption` and `ink-muted`; pointing at a bar shows its own day and number. The picture is hidden from screen readers, which get the same numbers as a table. When every value is zero it is one line of text that the page gives, never empty axes. It does not move.
  - With a second number per bar (015) that one is stacked on the first in `accent-soft` with an outline in `accent-text`, without a gap, and the dashed line carries the highest sum. A legend above it has a 12px square and the word of each, and the hidden table gets a third column. One number looks as before.
- `StatTile` (015): one figure of a period on a card (`surface-raised`, `line` border, `radius-lg`, 20px inside): its name in `label` and `ink-muted`, the figure in the display font (`heading-2`, from `xl` `heading-3`) with tabular digits, then the change against the period before, and a line on what it counts. A rise is `success` with "+", a fall is `danger` with "−", and no change or nothing to compare with is `ink-muted` in words: colour is never the only sign, and screen readers hear "زيادة ١٢٪ عن…" instead of the sign. An amount differs in percent, a number in numbers. While it loads its name and its line stand already and Shimmer holds the place of the rest. Several stand in a `<dl>` with a name of its own. It does not move.
- **Period** of the overview and the reports (015) is no part of its own but a combination that lives in the dashboard (`PeriodPicker`), so the gallery does not show it: a row of Chips (اليوم, آخر ٧ أيام, آخر ٣٠ يوماً, هذا الشهر, أيام محددة) of which one is chosen. "أيام محددة" opens two date fields and a secondary button on `surface-sunken`, as on the search report (`DateRange`), and nothing changes until she presses it. Days that make no period are refused in words at their field. The period is in the address, so it survives a reload and moves along between the reports.

### Account area (010)

- `AccountNav`: links to the pages of her account, each with an icon, and last what is no page, such as "تسجيل الخروج" as a ghost Button. On phones it is one row of pills that scrolls sideways and brings the current page into view; from `lg` it is a column beside the page, with a `line` above the last entry. The current page is `surface-brand` with semibold `ink-heading` text, and on phones a `secondary` border.
- Each page of the account is a column beside it, no wider than `container-narrow`: a heading-1, then cards (`surface-raised`, `radius-lg`, `shadow-sm`). The one primary button saves the page's own form; other steps, such as a new phone number, use secondary and outline buttons.
- Addresses: a card each, with its name (or its city) and a `brand` Badge on the default; every typed part keeps its own direction. One the shop does not deliver to stays, with a `warning` panel. "أضيفي عنواناً" below the list is the page's primary button; the form takes the place of the list, and its save button becomes the primary one. Deleting asks in a Modal with a secondary button. After a change the focus goes to the address it was about.
- Favourites use the listing's cards, three beside the links on wide screens. An empty list is the same `surface-sunken` panel everywhere (bag, favourites, orders, addresses): an icon, a heading-2, an optional line and one primary button.
- Orders (011): a card each, the newest first, and the whole card leads to the order: the number as its title, the day, the status Badge, up to four 44px pictures (the last place says "+3" when there are more), the pieces and the total. "اعرضي طلبات أكثر" is an outline button below them; placeholder cards hold the place of the next ones. An order's page has four cards: status with the Timeline and one outline button (cancel while Pending, afterwards WhatsApp), pieces, delivery with her note, and the OrderSummary, which takes returned pieces off as a line of its own. Cancelling asks for a reason in a Modal with a secondary button; afterwards the focus goes to the status card's title.
- Deleting the account: an outline button opens a danger Alert that says what is erased and that it is final, before the code is sent. The code does not send itself here: she presses a secondary button that names what happens.

### Order invoice and packing slip (011)

Both sheets use Arabic, RTL, the light surface and ink tokens, and the Dar Khadija logo. The order number, phones and SKUs read LTR. The QR encodes the order number. A print-only page removes dashboard controls, and the print dialog waits for the Arabic fonts, logo and QR image.

- **Invoice (A4 portrait)** uses 12 mm margins and the display heading style. It shows the order number and date, customer and delivery details, the item snapshot with quantities and prices, returned items with a text label, shipping, total and COD amount.
- **Packing slip (A6 portrait)** uses 7 mm margins. It shows the recipient and phones, address, pieces still being sent and the COD amount in the largest type on the sheet.
- Use the line token to separate sections. Repeat the item header when the invoice spans pages, keep rows together, and use plain surfaces so both sheets remain readable in black and white.
