# Feature Specification: Favourites and cart (guest)

**Feature Branch**: `009-favorites-cart`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Everyone, logged in or not, has a favourites list and a cart. Guests are identified by a cookie and their favourites/cart live in Redis; customers' are saved permanently. On login the guest lists merge into the customer's. Cart drawer and cart page with quantities, price/stock warnings, subtotal, shipping preview and a free-shipping progress message. See docs/02-product-spec.md §2.6."

## Clarifications

### Session 2026-12-22
- Q: Customer login only arrives in 010; should 009 already build account storage and the merge on login? → A: No. 009 delivers the guest bag and favourites behind an interface ready for accounts. Account storage, the merge on login and the empty bag after logout move to 010.
- Q: Should the bag drawer open by itself after an add? → A: No. She stays on the page with the fly-to-bag motion and the count (006); the drawer opens when she taps the bag icon.
- Q: What does the bag say about shipping before there is an address? → A: "Shipping from" the lowest fee of an active governorate, and "Free" from the free-shipping threshold. The bag shows a subtotal and no grand total until checkout.
- Q: If stock drops below the quantity already in her bag, does the bag lower it by itself, even though the new quantity can reveal the real stock? → A: Yes. The line drops to what can be bought, with a note. This is the only exception to the 006/007 rule that a stock number shows only when low; a refused add or increase still never says how many are left.
- Q: What happens when the browser blocks cookies? → A: Nothing is saved; a message explains that the bag and favourites need cookies. No temporary in-page bag. Browsing still works.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Guest builds a cart (Priority: P1)
Without an account, she adds items, opens the bag drawer, changes quantities, removes items, and comes back days later to find the bag as she left it.

**Why this priority**: Required before checkout; Andrew asked that guests have a cart.

**Independent Test**: In a fresh browser add two variants, close the browser, reopen after a day; the bag still has both.

**Acceptance Scenarios**:
1. **Given** a new visitor, **When** she adds an item, **Then** a guest identity is created silently and the bag shows 1.
2. **Given** a bag item, **When** she increases the quantity, **Then** the stepper stops at the low-stock count for a low variant and at 10 otherwise (007); if the server still refuses the new total, the quantity stays as it was with a message that names no stock number.
3. **Given** 30 days without activity, **When** she returns, **Then** the guest bag is empty (expired).

---

### User Story 2 - Guest keeps favourites (Priority: P1)
She hearts products from cards or product pages, opens `/favorites`, and can move a favourite to the bag (choosing a variant if needed) or remove it.

**Acceptance Scenarios**:
1. **Given** 3 hearted products, **When** she opens favourites, **Then** she sees them newest first with current price and availability.
2. **Given** a favourite became sold out, **When** the list renders, **Then** it shows "Sold out" and Notify me.

---

### User Story 3 - Cart stays honest (Priority: P1)
The bag always shows current prices and stock. If something changed since she added it (price up/down, fewer pieces, variant removed, product archived), she sees a clear notice on that line and the subtotal uses current values.

**Acceptance Scenarios**:
1. **Given** a price change from 1,200 to 1,100, **When** she opens the bag, **Then** the line shows the new price and a note "تغيّر السعر / Price changed".
2. **Given** fewer pieces left than her quantity (1 left, she has 2; or 7 left, she has 9), **When** she opens the bag, **Then** the quantity is reduced to what is left, with a note.
3. **Given** a variant no longer exists, **When** she opens the bag, **Then** the line is marked unavailable and excluded from the subtotal, with a Remove button.

---

### User Story 4 - Lists follow her when she logs in (moved to 010)
Delivered by [010](../010-customer-auth-account/spec.md) with the login that triggers it (see Clarifications). The number is kept so that references stay valid.

---

### User Story 5 - She sees shipping and free-shipping progress (Priority: P2)
The bag shows the subtotal, a shipping line with the lowest fee of an active governorate ("الشحن يبدأ من ٥٠ ج.م / Shipping from EGP 50"), and no grand total, because the exact fee is known only at checkout. With no active governorate the line says "يُحسب عند إتمام الطلب / Calculated at checkout". When a free-shipping threshold exists: "أضيفي ٢٠٠ ج.م للشحن المجاني" with a progress bar, or "شحنك مجاني" once reached, and the shipping line then says "مجاني / Free". A coupon field appears here once 012 is delivered.

**Acceptance Scenarios**:
1. **Given** active governorates at 50, 70 and 90 and no threshold, **When** she opens the bag, **Then** shipping says "from EGP 50" and no progress bar shows.
2. **Given** a threshold of 1,500 and a subtotal of 1,300, **When** she opens the bag, **Then** it says 200 more ships free, with a progress bar.
3. **Given** a subtotal of exactly 1,500, **When** she opens the bag, **Then** shipping is free.

### Edge Cases
- Cookies blocked → an add or a heart is not saved, the count does not change, and a message explains that the bag and favourites need cookies.
- The same guest editing the bag in two tabs → last write per line wins; counts refresh on focus.
- Maximum 30 distinct lines and 10 pieces per line.
- Bots creating guest identities → an identity is created only by an add, a heart or the one-time copy (FR-011), and is rate-limited per IP.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: The system MUST give every visitor a persistent anonymous identity on first cart/favourite action (secure, HttpOnly cookie, 30-day sliding).
- **FR-002**: Guests' favourites and carts MUST be stored in the cache store with a 30-day sliding expiry, behind an interface to which 010 adds account storage in the database.
- **FR-003**: Shoppers MUST add, update quantity and remove cart lines by variant; add and remove favourites by product.
- **FR-004**: Cart reads MUST re-price and re-check stock and return per-line warnings (price changed, quantity reduced, out of stock, unavailable). A notice MUST stay until she closes the drawer, leaves the bag page or changes the line; a refresh MUST NOT remove it. Only what she was shown counts as seen: a change that arrives while the bag is open MUST still be noticed.
- **FR-005**: Moved to 010 (merge on login).
- **FR-006**: The header MUST show live bag and favourites counts. The bag count is the pieces of every line in the bag, unavailable ones included until she removes them. After a stock drop the header may show the old quantity until the bag is next opened, and then follows the bag.
- **FR-007**: The bag MUST be available as a drawer (from any page) and a full page, showing lines, subtotal, shipping estimate and free-shipping progress. The drawer MUST open from the header's bag icon and MUST NOT open by itself after an add.
- **FR-008**: Favourites MUST show current price and availability and allow moving to bag.
- **FR-009**: Limits: 30 lines, 10 pieces per line, 200 favourites. Reaching one MUST be explained in a message.
- **FR-010**: When cookies are blocked, nothing MUST be saved and a message MUST explain why.
- **FR-011**: The favourites and bag that 006 kept in the browser MUST be copied to the guest's lists once and then removed from the browser; copying twice MUST NOT add pieces twice.
- **FR-012**: New guest identities MUST be limited per network address, also when a caller invents its own ids. Shoppers behind the host's proxy MUST be told apart by their own address.

### Key Entities
- **Guest cart** and **guest favourites**, in the cache store, keyed by guest id. The customer's **Cart**, **CartItem** and **Favorite** come in 010.

## Success Criteria *(mandatory)*
- **SC-001**: Add to bag p95 < 150 ms at the API.
- **SC-002**: The bag never shows a stale price as current, and the browser never sends a price that is used (tested here). "0 cases of a stale price being charged" is measured in 011, where orders are placed.
- **SC-003**: Moved to 010 (merge time).

## Assumptions
- Defaults chosen in clarify without a question:
  - No design image exists for the bag drawer, the bag page (`/cart`) and the favourites page (`/favorites`). They use the exception of constitution principle V: built from the design system (CartItem, order summary, product card), and Andrew approves them from screenshots (Arabic, light, mobile and desktop) before 009 is finished.
  - Checkout arrives in 011. Until then neither the drawer nor the page shows a checkout button (as 007 did with "Buy now"); the drawer's one primary button opens the bag page. 011 adds "إتمام الطلب / Checkout".
  - A favourite whose product is hidden or archived is left out of the list and the count, and returns if the product is shown again.
  - "Notify me" on a sold-out favourite links to the product page until 016 (006).
- No "save for later" or multiple carts.
- Guest data loss when Redis is flushed is acceptable (persistence enabled on Redis to reduce risk).
- 006 kept favourites and the cart in the browser (localStorage) behind a favourites/cart client interface. 009 replaces that adapter with the API. On first load, browser-stored favourites and cart from 006 are copied into the guest store once, re-checked against stock, then cleared.
