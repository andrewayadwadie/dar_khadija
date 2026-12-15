# Feature Specification: Storefront shell and home page

**Feature Branch**: `005-storefront-shell-home`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Storefront header (logo, navigation with categories, search entry, favourites, account, bag with counts, language and theme switch), announcement bar, footer, and the home page built from the dashboard's ordered home sections: hero, best sellers, a row per category with a few products and a See all button, new in, customer reviews, promo band, newsletter. Every section animates in, sections transition into each other, titles/text/buttons react to scroll and hover. See docs/02-product-spec.md §2.1 and docs/03-design-system.md §8–9."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Shopper browses the home page by category (Priority: P1)
She opens the home page and sees, in the order set in the dashboard, a row for each category with a few products (default 8) and a "عرضي الكل / See all" button that opens that category.

**Why this priority**: This is the main discovery path Andrew asked for.

**Independent Test**: With 3 categories ordered B, A, C in the dashboard, the home page shows rows B, A, C, each with up to N products in their category order, and See all links to `/c/{slug}`.

**Acceptance Scenarios**:
1. **Given** categories with ShowOnHome on, **When** the home page loads, **Then** each appears as a row in dashboard order with its first N products in dashboard order.
2. **Given** a row, **When** she taps See all, **Then** she lands on that category page.
3. **Given** a category with no active products, **When** the home page renders, **Then** its row is hidden.
4. **Given** a mobile screen, **When** she views a row, **Then** it scrolls horizontally with snap, showing 2 cards and a hint of the third.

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

---

### User Story 5 - Shopper sees new arrivals, reviews, promo and newsletter (Priority: P2)
"وصل حديثاً / New in" shows the newest products; "آراء عملائنا" shows approved reviews in a carousel (wired fully in 013); a promo band and newsletter band follow, all configurable in home sections.

**Acceptance Scenarios**:
1. **Given** she submits a valid phone or email in the newsletter, **When** saved, **Then** she sees a thank-you message; duplicates are accepted silently.

### Edge Cases
- No best sellers flagged → section hidden.
- Slow network → skeleton cards with shimmer, no layout jump when data arrives.
- Very long Arabic category names → wrap to two lines, never truncated mid-word on headings.
- Dashboard hides all sections except hero → page still has header, hero, footer.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: The home page MUST render sections in the order and visibility set in the dashboard.
- **FR-002**: Category rows MUST follow dashboard category order and show the first N active products per category in dashboard product order, with a See all link.
- **FR-003**: The best-sellers section MUST show flagged products in best-seller order, across categories.
- **FR-004**: The new-in section MUST show the most recently published products (count configurable).
- **FR-005**: The header MUST provide navigation to all active categories, search, favourites, account, bag, language and theme switches, with live favourites and bag counts.
- **FR-006**: The announcement bar MUST show the active announcement text and link from settings.
- **FR-007**: Every section MUST animate in, transition from the previous section, and its titles, body text and buttons MUST react to scroll and hover as defined in the motion spec, with reduced-motion fallbacks.
- **FR-008**: The home page MUST be server-rendered, cached and refreshed when catalogue or home settings change.
- **FR-009**: Newsletter sign-up MUST store the contact with locale and consent time.
- **FR-010**: Product cards on the home page MUST be the same card as in feature 006.

### Key Entities
- **HomeSection** (from 003), **NewsletterSubscriber** (email or phone, locale, consentedAt).

## Success Criteria *(mandatory)*
- **SC-001**: Home page Lighthouse mobile ≥ 90 performance, 100 accessibility, CLS 0.
- **SC-002**: LCP < 2.0 s on a mid-range phone over 4G.
- **SC-003**: All animations run at 60 fps on a mid-range phone (no long tasks > 50 ms during scroll).

## Assumptions
- Product card interactions (image flip, heart, quick add) are delivered in 006; until then the card is display-only.
- Reviews carousel shows placeholder state until 013.
