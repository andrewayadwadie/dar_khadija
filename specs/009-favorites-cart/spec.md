# Feature Specification: Favourites and cart (guest and customer)

**Feature Branch**: `009-favorites-cart`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Everyone, logged in or not, has a favourites list and a cart. Guests are identified by a cookie and their favourites/cart live in Redis; customers' are saved permanently. On login the guest lists merge into the customer's. Cart drawer and cart page with quantities, price/stock warnings, subtotal, shipping preview and a free-shipping progress message. See docs/02-product-spec.md §2.6."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Guest builds a cart (Priority: P1)
Without an account, she adds items, opens the bag drawer, changes quantities, removes items, and comes back days later to find the bag as she left it.

**Why this priority**: Required before checkout; Andrew asked that guests have a cart.

**Independent Test**: In a fresh browser add two variants, close the browser, reopen after a day; the bag still has both.

**Acceptance Scenarios**:
1. **Given** a new visitor, **When** she adds an item, **Then** a guest identity is created silently and the bag shows 1.
2. **Given** a bag item, **When** she increases quantity beyond stock, **Then** the quantity stops at stock with a message.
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
2. **Given** only 1 piece left and her quantity is 2, **When** she opens the bag, **Then** quantity is reduced to 1 with a note.
3. **Given** a variant no longer exists, **When** she opens the bag, **Then** the line is marked unavailable and excluded from the subtotal, with a Remove button.

---

### User Story 4 - Lists follow her when she logs in (Priority: P1)
When she logs in or registers (010), her guest bag and favourites merge into her account and from then on are saved to her account on any device.

**Acceptance Scenarios**:
1. **Given** guest bag has variant A×1 and account bag has A×2 and B×1, **When** she logs in, **Then** the bag is A×3 (capped by stock) and B×1.
2. **Given** guest favourites X, Y and account favourites Y, Z, **When** she logs in, **Then** favourites are X, Y, Z.
3. **Given** she logs out, **When** she continues browsing, **Then** she has a fresh, empty guest bag (the account bag is not shown).

---

### User Story 5 - She sees shipping and free-shipping progress (Priority: P2)
The bag shows subtotal, an estimated shipping line ("calculated at checkout" or the lowest fee), and when a free-shipping threshold exists: "أضيفي ٢٠٠ ج.م للشحن المجاني" with a progress bar, or "شحنك مجاني" once reached. A coupon field appears here once 012 is delivered.

### Edge Cases
- Cookies blocked → bag works for the session only (in-memory) and a notice explains.
- Same customer on two devices editing the bag → last write per line wins; counts refresh on focus.
- Maximum 30 distinct lines and 10 pieces per line.
- Bots creating guest identities → identity only created on first write, rate-limited per IP.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: The system MUST give every visitor a persistent anonymous identity on first cart/favourite action (secure, HttpOnly cookie, 30-day sliding).
- **FR-002**: Guests' favourites and carts MUST be stored in the cache store with a 30-day sliding expiry; customers' MUST be stored in the database.
- **FR-003**: Shoppers MUST add, update quantity and remove cart lines by variant; add and remove favourites by product.
- **FR-004**: Cart reads MUST re-price and re-check stock and return per-line warnings (price changed, quantity reduced, unavailable).
- **FR-005**: On login/registration, guest favourites and cart MUST merge into the customer's (sum quantities, cap by stock and line limits), then the guest data MUST be cleared.
- **FR-006**: The header MUST show live bag and favourites counts.
- **FR-007**: The bag MUST be available as a drawer (from any page) and a full page, showing lines, subtotal, shipping estimate and free-shipping progress.
- **FR-008**: Favourites MUST show current price and availability and allow moving to bag.
- **FR-009**: Limits: 30 lines, 10 pieces per line, 200 favourites.

### Key Entities
- **Cart** / **CartItem** (customer), **Favorite** (customer), guest cart and guest favourites in cache keyed by guest id.

## Success Criteria *(mandatory)*
- **SC-001**: Add to bag p95 < 150 ms at the API.
- **SC-002**: 0 cases of a stale price being charged (checkout re-validates; tested).
- **SC-003**: Merge on login completes in < 300 ms for 30 lines.

## Assumptions
- No "save for later" or multiple carts.
- Guest data loss when Redis is flushed is acceptable (persistence enabled on Redis to reduce risk).
- 006 kept favourites and the cart in the browser (localStorage) behind a favourites/cart client interface. 009 replaces that adapter with the API. On first load, browser-stored favourites and cart from 006 are copied into the guest store once, re-checked against stock, then cleared.
