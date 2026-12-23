# Feature Specification: Checkout (cash on delivery) and order management

**Feature Branch**: `011-checkout-orders`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Online ordering with cash on delivery only. Checkout: address (saved or new), shipping fee by governorate, review and confirm. The server re-validates prices and stock and reserves stock. Customers track order status in their account and can cancel while pending. Admins see all current orders and their status in the dashboard, filter and search them, change status with notes, and print an invoice/packing slip. See docs/02-product-spec.md §2.8 and §3.5."

## Clarifications

### Session 2026-12-23
- Q: Can a customer keep part of an order and return the rest? → A: Yes, by whole lines. Staff mark the returned lines at the door or after delivery. The order stays Delivered with a lower amount to collect and becomes Returned once every line is back.
- Q: What can staff correct on an order after it is placed? → A: The delivery details and the extra phone, until it is Shipped. Each change is logged, and a new governorate changes the shipping fee. Another size or item means cancelling and ordering again.
- Q: How many orders may one customer have open at the same time? → A: 3 by default. The Owner can change the number in the settings, next to the maximum order value.
- Q: What happens to a new order that nobody confirms? → A: After 24 hours the dashboard marks it as late and counts it. Staff call again or cancel; the system never cancels an order by itself.
- Q: Can she send an order to someone else? → A: Yes, as an option at checkout: a name and phone kept on that order only. Otherwise her own name and phone are used. Saved addresses stay without a name (010).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Customer places a COD order (Priority: P1)
From the bag she taps Checkout, signs in if needed, picks or adds an address, sees shipping for her governorate and the total, sees "الدفع عند الاستلام / Cash on delivery" as the only payment method, adds a note, and taps "تأكيد الطلب / Place order". She sees a confirmation page with the order number.

**Why this priority**: This is how the store makes money.

**Independent Test**: With a signed-in customer and a 2-line bag, place an order; stock decreases, bag empties, order appears in account and dashboard as Pending.

**Acceptance Scenarios**:
1. **Given** a valid bag and address, **When** she places the order, **Then** an order `DK-YYMMDD-XXXX` is created as Pending, stock is decremented, the bag is cleared and she sees the confirmation.
2. **Given** a price changed since she opened checkout, **When** she places the order, **Then** the order is not created and she sees the updated total to confirm again.
3. **Given** a line's stock ran out or fell below her quantity, **When** she places the order, **Then** the order is not created. The checkout marks the line and shows it with the pieces she can still get, or sets it apart as left out, and she confirms again or changes her bag.
4. **Given** she double-taps Place order or the network retries, **When** requests arrive, **Then** only one order is created.
5. **Given** the selected governorate is inactive, **When** she reaches the address step, **Then** it is not offered.
6. **Given** she chooses "deliver to someone else", **When** she enters a name and phone and places the order, **Then** the order, the packing slip and the dashboard show that recipient next to her as the customer, and her account and saved addresses are unchanged.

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
3. **Given** an admin cancels an order, **When** saved, **Then** all its stock returns to the variants.
4. **Given** new orders arrive, **When** the orders page is open, **Then** it shows a "new orders" indicator without reload.
5. **Given** a Shipped order with two lines of which she keeps one, **When** the admin marks it Delivered with the other line returned, **Then** the order is Delivered, the amount to collect drops by that line's total, and the line's stock comes back only if the admin chose to restock it.
6. **Given** a Delivered order with one line already returned, **When** the admin returns the last one, **Then** the order becomes Returned.
7. **Given** a Confirmed order going to Giza, **When** the admin corrects the governorate to Alexandria, **Then** she sees the new shipping fee and total before saving, and the change is logged with her name.
8. **Given** a Shipped order, **When** the admin opens it, **Then** the delivery details can no longer be changed.
9. **Given** an order has been Pending for more than 24 hours, **When** the admin opens the orders page, **Then** the order is marked as late, and a count of late orders leads to exactly those orders.

---

### User Story 4 - Admin prints and exports (Priority: P2)
She prints an A4 invoice / A6 packing slip (Arabic RTL with logo, order number barcode/QR, items, totals, COD amount to collect) and exports filtered orders to CSV.

### Edge Cases
- Two customers buy the last piece at the same moment → exactly one succeeds; the other gets OUT_OF_STOCK.
- Customer blocked after placing an order → existing orders unaffected; new orders refused.
- Shipping fee changed during checkout → treated like a price change (confirm again).
- Order with a product later renamed or deleted, or whose picture was removed later → order still shows the snapshot (name, image, price).
- She already has as many open orders as allowed → checkout says so before she fills anything in, with links to her orders and to WhatsApp; her bag is kept. Two orders sent at the same moment cannot pass the limit together.
- The order total is above the maximum COD value (setting) → she cannot confirm. The checkout names the maximum and links to her bag and to WhatsApp; her bag is kept.
- No WhatsApp number is set in the store settings → every link to WhatsApp is left out and the rest of the message stays.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: Checkout MUST require a signed-in customer with a verified phone.
- **FR-002**: Checkout MUST collect a delivery address (saved or new, optionally saved), use only active governorates and compute shipping by governorate, free above the threshold.
- **FR-002a**: Checkout MUST offer an optional recipient (name and Egyptian mobile phone) for that order only. Without it the order takes her own name and phone. The recipient's phone is not verified and never signs anyone in.
- **FR-003**: Payment method MUST be cash on delivery only.
- **FR-004**: A preview step MUST return server-calculated lines, subtotal, discounts (012), shipping and total, with warnings.
- **FR-005**: Placing an order MUST re-validate prices, stock, shipping and discounts, decrement stock atomically, snapshot all order data, generate a unique order number, take the ordered lines out of the bag and be idempotent.
- **FR-006**: Orders MUST follow the status machine: Pending → Confirmed → Preparing → Shipped → Delivered; Pending/Confirmed/Preparing → Cancelled; Shipped/Delivered → Returned (only when every line is returned). Every change MUST be logged with actor, time and note.
- **FR-007**: Cancelling MUST restore all of the order's stock. Returning MUST restore it by a choice per line. Both MUST record stock movements.
- **FR-007a**: Admins MUST be able to return whole lines of a Shipped or Delivered order. A line is returned once, with its whole quantity. The order MUST show the returned lines and the amount to collect: its total less the returned lines, with the shipping fee unchanged, and 0 once every line is returned. The customer sees the same on her order.
- **FR-008**: Customers MUST see their orders, details and timeline, and cancel while Pending.
- **FR-009**: Admins MUST list, search, filter, view, change status, add notes, print invoice/packing slip and export CSV.
- **FR-009a**: Admins MUST be able to correct the delivery details (address, recipient and extra phone) of a Pending, Confirmed or Preparing order. A new governorate MUST be an active one, and changing it MUST recalculate the shipping fee and total on the server by the same rule as checkout. Every correction MUST be logged with actor and time. Items, quantities and prices of a placed order MUST NOT be editable.
- **FR-009b**: An order that is Pending for more than 24 hours MUST be marked as late in the list and on its page, and the late orders MUST be counted and filterable. The system MUST NOT cancel an order by itself.
- **FR-010**: Order placement and status changes MUST be noticed in the app now: new orders in the dashboard's orders page, each status in her account. WhatsApp messages come in 016.
- **FR-011**: A maximum COD order total MUST be configurable.
- **FR-011a**: The number of open orders (Pending, Confirmed, Preparing or Shipped) per customer MUST be limited: 3 by default, changeable by the Owner. It MUST be checked on the server in the same step that places the order.
- **FR-012**: The product page (007) MUST gain a secondary "اشتري الآن / Buy now" button next to "Add to bag": it adds the chosen variant and goes straight to checkout (sign-in first if needed). Moved here from 007 (clarified 2026-12-21).
- **FR-013**: The bag drawer and the bag page (009) MUST gain "إتمام الطلب / Checkout" as their one primary button; "View bag" in the drawer becomes secondary. It is disabled while the bag has no available line. Moved here from 009 (2026-12-22).
- **FR-014**: Account deletion (010) MUST be refused while she has an open order. After a deletion her orders MUST keep their items, totals and governorate, lose every name, phone, address line and note (also the staff's), and show as "عميلة محذوفة / Deleted customer".

### Key Entities
- **Order** (number, customer, status, totals, recipient and address snapshot, notes, coupon info from 012), **OrderItem** (snapshot, returned or not, restocked or not), **OrderHistory** (statuses, returned lines, corrections), **StockMovement** (004).

## Success Criteria *(mandatory)*
- **SC-000**: 0 cases of a stale price being charged: placing an order re-validates every price (tested; moved from 009 on 2026-12-22).
- **SC-001**: Checkout from bag to confirmation in under 60 s for a returning customer with a saved address.
- **SC-002**: Zero oversold units under a 100-concurrent-buyer load test on a 5-piece variant.
- **SC-003**: Place-order p95 < 500 ms.
- **SC-004**: Admin finds any order by number or phone in under 5 s.

## Assumptions
- No delivery company integration yet; "Shipped" is set manually.
- No partial fulfilment: an order ships whole. A returned line is returned whole, never single pieces of it.
- Chosen in clarify without a question (2026-12-23):
  - Lines that already cannot be bought when she opens checkout are shown as left out. The order takes the available lines, and only those leave the bag.
  - "Buy now" adds the variant and checks out the whole bag, not that piece alone.
  - The maximum COD total starts at 20,000 EGP and counts shipping. Empty means no maximum.
  - Every admin who can see orders can export them (FR-009). Each export is recorded in the audit log, because the file holds names, phones and addresses.
- No Claude Design image exists for this feature, so its screens use the constitution V exception and need Andrew's approval from screenshots: checkout, order confirmation, her orders list and order page, the dashboard orders list and order page with their dialogs, the invoice and the packing slip. The same goes for what changes on existing screens: the checkout button in the bag drawer and on the bag page, "Buy now" on the product page, and the order limits in the shipping settings.
