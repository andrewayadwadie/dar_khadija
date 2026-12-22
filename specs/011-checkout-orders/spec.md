# Feature Specification: Checkout (cash on delivery) and order management

**Feature Branch**: `011-checkout-orders`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Online ordering with cash on delivery only. Checkout: address (saved or new), shipping fee by governorate, review and confirm. The server re-validates prices and stock and reserves stock. Customers track order status in their account and can cancel while pending. Admins see all current orders and their status in the dashboard, filter and search them, change status with notes, and print an invoice/packing slip. See docs/02-product-spec.md §2.8 and §3.5."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Customer places a COD order (Priority: P1)
From the bag she taps Checkout, signs in if needed, picks or adds an address, sees shipping for her governorate and the total, sees "الدفع عند الاستلام / Cash on delivery" as the only payment method, adds a note, and taps "تأكيد الطلب / Place order". She sees a confirmation page with the order number.

**Why this priority**: This is how the store makes money.

**Independent Test**: With a signed-in customer and a 2-line bag, place an order; stock decreases, bag empties, order appears in account and dashboard as Pending.

**Acceptance Scenarios**:
1. **Given** a valid bag and address, **When** she places the order, **Then** an order `DK-YYMMDD-XXXX` is created as Pending, stock is decremented, the bag is cleared and she sees the confirmation.
2. **Given** a price changed since she opened checkout, **When** she places the order, **Then** the order is not created and she sees the updated total to confirm again.
3. **Given** a line's stock ran out, **When** she places the order, **Then** the order is not created and the line is flagged so she can remove or reduce it.
4. **Given** she double-taps Place order or the network retries, **When** requests arrive, **Then** only one order is created.
5. **Given** the selected governorate is inactive, **When** she reaches the address step, **Then** it is not offered.

---

### User Story 2 - Customer tracks and cancels her order (Priority: P1)
In My account → Orders she sees each order with a status chip; the detail page shows items, address, totals and a timeline (Pending → Confirmed → Preparing → Shipped → Delivered). While Pending she can cancel with a reason.

**Acceptance Scenarios**:
1. **Given** an order moved to Shipped, **When** she opens it, **Then** the timeline shows each step with date and time.
2. **Given** a Pending order, **When** she cancels, **Then** it becomes Cancelled and stock returns.
3. **Given** a Confirmed order, **When** she views it, **Then** Cancel is not available and she sees a WhatsApp contact link instead.

---

### User Story 3 - Admin manages current orders (Priority: P1)
In the dashboard Orders page she sees all orders (newest first) with status tabs and counts (Pending, Confirmed, Preparing, Shipped, Delivered, Cancelled, Returned), search by order number/phone/name, filters by date range and governorate, and opens an order to change status (with a note), edit the admin note, contact the customer on WhatsApp, and print.

**Acceptance Scenarios**:
1. **Given** a Pending order, **When** she sets Confirmed with a note, **Then** the status and a timeline entry with her name are saved and the customer sees the change.
2. **Given** an invalid transition (Delivered → Preparing), **When** she tries, **Then** it is refused.
3. **Given** an order is Cancelled or Returned by admin, **When** saved, **Then** stock returns to the variants (Returned: with a "restock?" choice per line).
4. **Given** new orders arrive, **When** the orders page is open, **Then** it shows a "new orders" indicator without reload.

---

### User Story 4 - Admin prints and exports (Priority: P2)
She prints an A4 invoice / A6 packing slip (Arabic RTL with logo, order number barcode/QR, items, totals, COD amount to collect) and exports filtered orders to CSV.

### Edge Cases
- Two customers buy the last piece at the same moment → exactly one succeeds; the other gets OUT_OF_STOCK.
- Customer blocked after placing an order → existing orders unaffected; new orders refused.
- Shipping fee changed during checkout → treated like a price change (confirm again).
- Order with a product later deleted → order shows the snapshot (name, image, price).
- Maximum COD order value (setting, e.g. 20,000 EGP) to limit risk → refused above it with a message.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: Checkout MUST require a signed-in customer with a verified phone.
- **FR-002**: Checkout MUST collect a delivery address (saved or new, optionally saved), use only active governorates and compute shipping by governorate, free above the threshold.
- **FR-003**: Payment method MUST be cash on delivery only.
- **FR-004**: A preview step MUST return server-calculated lines, subtotal, discounts (012), shipping and total, with warnings.
- **FR-005**: Placing an order MUST re-validate prices, stock, shipping and discounts, decrement stock atomically, snapshot all order data, generate a unique order number, clear the cart and be idempotent.
- **FR-006**: Orders MUST follow the status machine: Pending → Confirmed → Preparing → Shipped → Delivered; Pending/Confirmed/Preparing → Cancelled; Shipped/Delivered → Returned. Every change MUST be logged with actor, time and note.
- **FR-007**: Cancelling or returning MUST restore stock (returns: per line choice) and record stock movements.
- **FR-008**: Customers MUST see their orders, details and timeline, and cancel while Pending.
- **FR-009**: Admins MUST list, search, filter, view, change status, add notes, print invoice/packing slip and export CSV.
- **FR-010**: Order placement and status changes MUST trigger notifications (WhatsApp in 016; in-app now).
- **FR-011**: A maximum COD order total MUST be configurable.
- **FR-012**: The product page (007) MUST gain a secondary "اشتري الآن / Buy now" button next to "Add to bag": it adds the chosen variant and goes straight to checkout (sign-in first if needed). Moved here from 007 (clarified 2026-12-21).
- **FR-013**: The bag drawer and the bag page (009) MUST gain "إتمام الطلب / Checkout" as their one primary button; "View bag" in the drawer becomes secondary. It is disabled while the bag has no available line. Moved here from 009 (2026-12-22).

### Key Entities
- **Order** (number, customer, status, totals, address snapshot, notes, coupon info from 012), **OrderItem** (snapshot), **OrderStatusHistory**, **StockMovement** (004).

## Success Criteria *(mandatory)*
- **SC-000**: 0 cases of a stale price being charged: placing an order re-validates every price (tested; moved from 009 on 2026-12-22).
- **SC-001**: Checkout from bag to confirmation in under 60 s for a returning customer with a saved address.
- **SC-002**: Zero oversold units under a 100-concurrent-buyer load test on a 5-piece variant.
- **SC-003**: Place-order p95 < 500 ms.
- **SC-004**: Admin finds any order by number or phone in under 5 s.

## Assumptions
- No delivery company integration yet; "Shipped" is set manually.
- No partial fulfilment; returns are whole lines.
