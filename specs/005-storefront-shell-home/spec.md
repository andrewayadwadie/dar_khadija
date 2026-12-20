# Feature Specification: Storefront shell and home page

**Feature Branch**: `005-storefront-shell-home`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Storefront header (logo, navigation with categories, search entry, favourites, account, bag with counts, language and theme switch), announcement bar, footer, and the home page built from the dashboard's ordered home sections: hero, best sellers, a row per category with a few products and a See all button, new in, customer reviews, promo band, newsletter. Every section animates in, sections transition into each other, titles/text/buttons react to scroll and hover. See docs/02-product-spec.md §2.1 and docs/03-design-system.md §8–9."

## Clarifications

### Session 2026-12-20
- Q: When a main category has sub-categories, which products should its home page row show? → A: Its own products first, in its dashboard order, then each active sub-category's products in sub-category order, until the row is full. This is the same set the category page (006) shows.
- Q: The approved home design has a "تسوّقي حسب القسم / Shop by category" tile strip that is not one of the seven managed home sections. How should 005 handle it? → A: It becomes an eighth home section, "Category tiles", that the Owner orders, hides and retitles in the dashboard like the others. It starts visible, right after the hero.
- Q: What should a shopper enter to join the newsletter? → A: An Egyptian mobile number only, as designed. The band says that news arrives on WhatsApp, so joining is consent to WhatsApp messages. No email.
- Q: Until there are approved reviews (013), what should the home page show for the reviews section? → A: Nothing. The section is hidden while it has no reviews, like best sellers. 005 builds the carousel and tests it with sample data; 013 supplies the reviews.
- Q: The approved header design shows no open desktop menu. How should 005 get the mega menu's design? → A: Build a simple panel from existing design-system parts, opening under a main category that has sub-categories. Andrew approves it from screenshots before 005 is finished.
- Q: On phones the approved design shows products as a 2 × 2 grid, while this spec asks for a row that scrolls sideways. Which one holds? → A: The sideways row, with snap, two cards and a hint of the third, for every product row on the home page.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Shopper browses the home page by category (Priority: P1)
She opens the home page and sees, in the order set in the dashboard, a row for each category with a few products (default 8) and a "عرضي الكل / See all" button that opens that category.

**Why this priority**: This is the main discovery path Andrew asked for.

**Independent Test**: With 3 categories ordered B, A, C in the dashboard, the home page shows rows B, A, C, each with up to N products in their category order, and See all links to `/c/{slug}`.

**Acceptance Scenarios**:
1. **Given** categories with ShowOnHome on, **When** the home page loads, **Then** each appears as a row in dashboard order with its first N products in dashboard order.
2. **Given** a row, **When** she taps See all, **Then** she lands on that category page.
3. **Given** a category with no active products, **When** the home page renders, **Then** its row is hidden. Products in its active sub-categories count.
4. **Given** a mobile screen, **When** she views a row, **Then** it scrolls horizontally with snap, showing 2 cards and a hint of the third.
5. **Given** the Category tiles section is visible, **When** the home page loads, **Then** each active main category with at least one product shoppers can see appears as a tile with its picture (a hanger icon when it has none), name and number of products, in dashboard order, and the tile opens the category.
6. **Given** the Owner opens home sections in the dashboard, **When** she moves, hides or retitles Category tiles and saves, **Then** the home page follows.

---

### User Story 2 - Shopper sees best sellers (Priority: P1)
A "الأكثر مبيعاً / Best sellers" section shows the flagged products, from any category, in their own order.

**Acceptance Scenarios**:
1. **Given** 10 best sellers, **When** the section renders, **Then** it shows them in best-seller order with a See all to `/best-sellers`.

---

### User Story 3 - Shopper experiences the brand through motion (Priority: P1)
The hero shows the slogan with the logo mark gently fluttering and the pattern moving in parallax. Every following section rises in as it enters, its title reveals word by word, cards stagger in, the next section's background slides up over the previous one, buttons and titles react to hover, and links underline from the inline start.

**Independent Test**: Scroll the home page in Arabic and English with normal and reduced motion; verify animations play once, never shift layout, and reduce to fades.

**Acceptance Scenarios**:
1. **Given** normal motion, **When** a section enters the viewport, **Then** it fades and rises (600 ms), its title reveals by words, and children stagger 60 ms.
2. **Given** reduced motion, **When** she scrolls, **Then** sections only fade (150 ms) and nothing moves or loops.
3. **Given** a desktop pointer, **When** she hovers a section title that links somewhere, **Then** it turns accent colour and a small butterfly appears at the inline start.

---

### User Story 4 - Shopper uses the header everywhere (Priority: P1)
The header stays at the top (shrinks on scroll), shows logo, a categories menu (mega menu on desktop, drawer on mobile), search, favourites with count, account, bag with count, language and theme switch. The announcement bar sits above it when active.

**Acceptance Scenarios**:
1. **Given** she scrolls down, **When** she scrolls up again, **Then** the header reappears (hide on scroll down, show on scroll up) without layout shift.
2. **Given** mobile, **When** she opens the menu, **Then** a drawer slides from the inline-start side with categories and sub-categories.
3. **Given** a desktop pointer or keyboard, **When** she opens a main category that has active sub-categories, **Then** a panel under the header lists them with a link to the whole category; Escape closes it and focus returns to the category. A category without sub-categories is a plain link.

---

### User Story 5 - Shopper sees new arrivals, reviews, promo and newsletter (Priority: P2)
"وصل حديثاً / New in" shows the newest products; "آراء عملائنا" shows approved reviews in a carousel (hidden until 013 supplies them); a promo band and newsletter band follow, all configurable in home sections.

**Acceptance Scenarios**:
1. **Given** she submits a valid Egyptian mobile number in the newsletter, **When** saved, **Then** she sees a thank-you message; a number that already joined gets the same message and is stored once.
2. **Given** she submits something that is not an Egyptian mobile number, **When** she taps Join, **Then** the field explains the expected format and nothing is saved.

### Edge Cases
- No best sellers flagged, no new products, no categories to show, or no approved reviews → that section is hidden.
- Slow network → skeleton cards with shimmer, no layout jump when data arrives.
- Very long Arabic category names → wrap to two lines, never truncated mid-word on headings.
- Dashboard hides all sections except hero → page still has header, hero, footer.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: The home page MUST render sections in the order and visibility set in the dashboard.
- **FR-002**: Category rows MUST follow dashboard category order and show the first N products shoppers can see per category, with a See all link. A main category's row takes its own products in dashboard order, then those of its active sub-categories in sub-category order.
- **FR-002a**: The home sections MUST include an eighth type, Category tiles, managed in the dashboard like the other seven. Existing stores MUST get it visible, right after the hero, with the order of their other sections unchanged.
- **FR-002b**: How many products a row shows MUST come from the category itself (4 to 24, default 8). The "Products in each row" number in the Category rows section has no effect, so it MUST be removed from the dashboard form.
- **FR-003**: The best-sellers section MUST show flagged products in best-seller order, across categories.
- **FR-004**: The new-in section MUST show the most recently published products (count configurable).
- **FR-005**: The header MUST provide navigation to all active categories, search, favourites, account, bag, language and theme switches, with favourites and bag counts (nothing shown at zero; 009 supplies the numbers).
- **FR-006**: The announcement bar MUST show the active announcement text and link from settings, and MUST disappear, with its space, when there is none.
- **FR-007**: Every section MUST animate in, transition from the previous section, and its titles, body text and buttons MUST react to scroll and hover as defined in the motion spec, with reduced-motion fallbacks.
- **FR-008**: The home page MUST be server-rendered, cached and refreshed when catalogue or home settings change.
- **FR-009**: Newsletter sign-up MUST store the mobile number once, with locale and consent time, MUST say that messages arrive on WhatsApp, MUST be rate-limited, and MUST NOT reveal whether a number had already joined. Sending messages is out of scope.
- **FR-010**: Product cards on the home page MUST be the same card as in feature 006.

### Key Entities
- **HomeSection** (from 003, plus the type CategoryTiles), **NewsletterSubscriber** (mobile number, unique; locale; consentedAt).

## Success Criteria *(mandatory)*
- **SC-001**: Home page Lighthouse mobile ≥ 90 performance, 100 accessibility, CLS 0.
- **SC-002**: LCP < 2.0 s on a mid-range phone over 4G.
- **SC-003**: All animations run at 60 fps on a mid-range phone (no long tasks > 50 ms during scroll).

## Assumptions
- Product card interactions (image flip, heart, quick add) are delivered in 006; until then the card is display-only.
- The reviews section stays hidden until 013 supplies approved reviews; the carousel itself is built here.
- Category rows stay together as one section in the dashboard order. The design spreads them between other sections, which the managed order cannot express.
- The hero has one button, the one set in the dashboard. The design's second button ("شوفي الجديد") and the small line above the hero and promo titles have no setting and are left out.
- Until the owner uploads a hero picture, that side shows the logo mark on the brand pattern, as designed.
- Links already use their final addresses. Category, product, search, favourites, bag and account pages show "not found" until their own features are built (006 to 011). "New in" opens `/new` (006) and "Sale" opens `/search?onSale=true` (008).
- 005 builds `/best-sellers` as a plain paged grid; 006 gives it the shared listing layout and sort.
- Newsletter numbers have no dashboard screen in 005.
