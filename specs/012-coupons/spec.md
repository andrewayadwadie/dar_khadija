# Feature Specification: Coupons (discount codes) managed from the dashboard

**Feature Branch**: `012-coupons`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "A full coupon system controlled from the dashboard: add, edit, delete, activate/deactivate, validity dates, and everything related to a coupon (type percentage or fixed amount or free shipping, value, maximum discount, minimum order, total usage limit, per-customer limit, first order only, specific customers, applicable or excluded categories and products, exclude sale items). Shoppers apply a code in the bag and at checkout (cash on delivery). The server validates and calculates the discount; usage is counted safely; admins see each coupon's usage and results."

## Clarifications

### Session 2026-12-23
- Q: When she used a coupon and returns part of the order, how much is taken off the amount to collect? → A: What she paid for the returned lines: each line's total less its share of the discount. The coupon is not checked again, so she keeps the discount on the lines she keeps, also below the coupon's minimum.
- Q: What happens to an applied coupon when her bag no longer fits it, or the coupon ends? → A: It stays in the bag without a discount and says why. The discount comes back by itself when the coupon fits again. Only she takes it off, or replaces it. She can order without the discount.
- Q: Do "first order only" and per-customer limits start again for a customer who deleted her account and registers with the same phone? → A: Yes, she is a new customer. Nothing is kept to recognise her by, as 010 promised. The total usage limit still counts her old uses.
- Q: Is a percentage discount rounded to whole pounds? → A: Yes, up to the next whole pound (15% of 333 EGP is 50, not 49.95), because orders are paid in cash. It never passes the maximum discount or the eligible subtotal.
- Q: Can a coupon take away free delivery? → A: No. The free-shipping threshold is compared with the bag before the discount, so a coupon never makes an order dearer.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Admin creates a coupon (Priority: P1)
In Dashboard → Coupons → New she enters: code (or generates one), internal name, public description (ar/en, optional), type (percentage / fixed amount / free shipping), value, maximum discount (for percentage), minimum order subtotal, start and end date-time, total usage limit, per-customer limit (default 1), "first order only", "exclude items already on sale", scope (whole order / specific categories / specific products) with optional excluded products, eligibility (all customers / specific customers), and status Active. She saves.

**Why this priority**: Without creation nothing else exists.

**Independent Test**: Create `EID20` (20%, max 300 EGP, min order 1,000, 1–5 Apr, 500 uses, 1 per customer); it appears in the list as Scheduled before 1 Apr and Active during the window.

**Acceptance Scenarios**:
1. **Given** a code that already exists (case-insensitive), **When** she saves, **Then** she sees "الكود مستخدم بالفعل / Code already exists".
2. **Given** type percentage with value 120, **When** she saves, **Then** she sees "Percentage must be between 1 and 100".
3. **Given** an end date before the start date, **When** she saves, **Then** it is refused.
4. **Given** scope "specific categories" with none chosen, **When** she saves, **Then** it is refused.
5. **Given** she leaves the code empty and taps Generate, **Then** a unique readable code (e.g. `DK-7KQ4M2`, no 0/O/1/I) is filled.

---

### User Story 2 - Shopper applies a coupon in the bag or at checkout (Priority: P1)
In the bag or on the checkout review step she types a code and taps Apply. She sees the discount line, the new total and a chip with the code and a remove (×) button. If the code can't be used she sees exactly why.

**Why this priority**: The shopper-facing value of the feature.

**Independent Test**: With a 1,500 EGP bag, apply `EID20` → discount 300 (capped), total updated; remove it → total restored.

**Acceptance Scenarios**:
1. **Given** a valid percentage coupon, **When** she applies it, **Then** the discount = percentage × eligible subtotal, rounded up to a whole pound and capped by the maximum discount (15% of 333 EGP → 50 EGP, so she pays 283 and the shipping fee).
2. **Given** a fixed 150 EGP coupon and an eligible subtotal of 100, **When** applied, **Then** the discount is 100 (never more than eligible items).
3. **Given** a free-shipping coupon, **When** applied at checkout, **Then** shipping becomes 0 and the line reads "شحن مجاني / Free shipping".
4. **Given** subtotal below the minimum, **When** she applies, **Then** she sees "أضيفي ٢٥٠ ج.م لاستخدام الكود / Add 250 EGP to use this code".
5. **Given** an expired, not-started, disabled, exhausted or unknown code, **When** she applies, **Then** she sees the specific reason (unknown and disabled both show "الكود غير صالح / This code isn't valid").
6. **Given** she is a guest and the coupon has per-customer rules, **When** she applies in the bag, **Then** it shows as applied with a note "سيتم التأكد عند إتمام الطلب / Checked at checkout", and the rule is enforced after sign-in.
7. **Given** a coupon is applied and she changes the bag, **When** the bag updates, **Then** the discount is recalculated. If the coupon no longer fits, it stays in the bag without a discount and shows the reason, and the discount comes back by itself once it fits again.
8. **Given** a coupon already applied, **When** she applies another, **Then** the new one replaces it (one coupon per order). If the new one is refused, the old one stays.

---

### User Story 3 - Usage is counted correctly when orders are placed (Priority: P1)
When the order is placed the coupon is validated again and a redemption is recorded atomically with the order. Total and per-customer limits can never be exceeded, even when many people use the last remaining use at the same moment. Cancelling an order gives the use back.

**Acceptance Scenarios**:
1. **Given** a coupon with 1 use left and two customers placing orders simultaneously, **When** both submit, **Then** exactly one order gets the discount; the other gets "انتهى عدد مرات استخدام الكود" and a refreshed total to confirm without it.
2. **Given** per-customer limit 1 and she already used it, **When** she checks out again with it, **Then** it is refused.
3. **Given** an order with a coupon is cancelled, **When** cancellation completes, **Then** the redemption is reversed and the use is available again.
4. **Given** an order with a coupon is returned after delivery, **When** returned, **Then** the use is not given back (policy), but the report shows the return.
5. **Given** an order of two lines of 600 EGP placed with a 20% coupon (she pays 960 and the shipping fee), **When** one line is returned, **Then** the amount to collect drops by 480 and the other line keeps its discount.
6. **Given** the admin edits the coupon value after orders used it, **When** she opens those orders, **Then** they keep the discount they were placed with.

---

### User Story 4 - Admin manages and monitors coupons (Priority: P1)
The coupons list shows code, type and value, status (Active, Scheduled, Expired, Exhausted, Disabled), validity, uses (used / limit), total discount given and revenue from orders with it. She can search, filter by status, sort, activate/deactivate with a toggle, edit, duplicate, delete, and open a coupon's report (redemptions with order number, customer, date, discount, order status; totals; uses per day chart).

**Acceptance Scenarios**:
1. **Given** an active coupon, **When** she toggles it off, **Then** it immediately stops applying for new carts and checkouts; bags that had it keep the code without a discount and show "الكود غير صالح / This code isn't valid" until she removes it.
2. **Given** a coupon never used, **When** she deletes it, **Then** it is removed after confirmation.
3. **Given** a coupon with redemptions, **When** she deletes it, **Then** it is archived (hidden from the list by default, kept for reports and orders) and the code cannot be applied.
4. **Given** a coupon with redemptions, **When** she edits, **Then** code and discount type are locked; value, limits, dates, scope and status can change and apply to future orders only.
5. **Given** she duplicates a coupon, **When** the form opens, **Then** all settings are copied with an empty code and status Disabled. A copy of a batch keeps the prefix and the number, and gets new codes when it is saved.
6. **Given** a Manager, **When** she opens coupons, **Then** she has full access; OrdersStaff has no access.

---

### User Story 5 - Admin generates a batch of unique codes (Priority: P2)
For influencer or customer-service campaigns she generates N codes (e.g. 50) from one template coupon with a prefix (e.g. `RAMADAN-`), each single-use, and exports them to CSV.

**Acceptance Scenarios**:
1. **Given** template settings and N = 50, prefix `RMD`, **When** she generates, **Then** 50 unique codes like `RMD-4H7K2P` exist in one batch, each usable once, listed on the batch's page and exportable.

---

### User Story 6 - Admin targets specific customers (Priority: P3)
She limits a coupon to chosen customers (search by name/phone) — e.g. an apology code for a customer with a late delivery.

**Acceptance Scenarios**:
1. **Given** a coupon for customer A only, **When** customer B applies it at checkout, **Then** she sees "الكود غير متاح لحسابكِ / This code isn't available for your account".

### Edge Cases
- Codes are case-insensitive and trimmed; Arabic-Indic digits typed in a code are converted to Latin; codes display LTR.
- Brute-force guessing → wait message after too many unknown codes (FR-016).
- Coupon expires while the shopper is on checkout → placing the order returns the reason and a refreshed total without the coupon.
- An admin changes the coupon while the shopper is on checkout, so the discount is another one than she saw → the order is not placed, she sees "تغيّرت قيمة الخصم / The discount changed" with the new total, and confirms again. The same goes for a discount that became larger.
- Scope excludes every item in the bag → "الكود لا ينطبق على المنتجات في حقيبتكِ / This code doesn't apply to items in your bag".
- Fixed discount on a multi-line eligible subtotal → split proportionally across eligible lines (for returns and reports), like a percentage. The shares are whole pounds when the line totals are, add up exactly to the discount, and are never more than their line; the remainder goes to the largest lines first.
- Free-shipping threshold vs coupon → the threshold is checked against the subtotal before the discount, in the bag, at checkout and when staff correct the governorate, so a coupon never adds a shipping fee.
- Discount can never make the total negative; minimum total = shipping fee (or 0 with free shipping). An order of 0 EGP is allowed (100% off and free delivery): it is placed, printed and followed like any other, with 0 to collect.
- Timezone: start/end entered and shown in Cairo time, stored in UTC.
- Deleted (archived) category/product in a coupon scope → ignored; admin sees a warning on the coupon.
- She deletes her account and registers again with the same phone → she is a new customer: "first order only" and per-customer limits start again. Her old redemptions still count in the total limit and the report, where she shows as "عميلة محذوفة / Deleted customer". Her row in any coupon's customer list is deleted with the account.

## Requirements *(mandatory)*

### Functional Requirements
**Management**
- **FR-001**: Admins (Owner, Manager) MUST create, view, edit, duplicate, activate/deactivate and delete coupons.
- **FR-002**: A coupon MUST have: unique code (3–30 chars, A–Z, 0–9, `-`, case-insensitive), internal name, optional public title/description (ar/en), discount type (Percentage, FixedAmount, FreeShipping), value, optional maximum discount (Percentage), optional minimum order subtotal, optional minimum item count, start date-time, optional end date-time, optional total usage limit, per-customer limit (default 1, empty = unlimited), first-order-only flag, exclude-sale-items flag, scope (AllProducts, Categories, Products) with selected ids, optional excluded products, eligibility (AllCustomers, SpecificCustomers) with selected customers, active flag.
- **FR-003**: The system MUST derive the displayed status: Disabled (inactive), Scheduled (before start), Active, Expired (after end), Exhausted (uses ≥ limit), Archived (deleted with history). When several are true the first of Archived, Disabled, Expired, Exhausted, Scheduled is shown.
- **FR-004**: Coupons with redemptions MUST NOT be hard-deleted (archive instead) and MUST lock code and discount type. A total limit below the uses so far MUST be refused. An archived coupon cannot be restored, only duplicated, and its code is never used again.
- **FR-005**: Admins MUST generate batches of unique single-use codes from a template and export them, at most 1,000 at a time.
- **FR-005a**: A batch MUST be one coupon with many single-use codes: one row in the list, one report, and one place to change its rules, switch it off or delete it. The per-customer limit counts over all its codes, so with the default of 1 a customer can use one code of the batch, and with an empty limit as many as she has. Single codes of a batch cannot be switched off or edited, and their number is fixed once the batch is created. A batch has no usage limit of its own: it is Exhausted when every code was used.
- **FR-006**: Admins MUST see per-coupon reports: uses, unique customers, total discount, orders revenue, average order value, redemption list, uses over time (days in Cairo time); and export redemptions to CSV. Cancelled orders and returned lines leave the discount and the revenue; the list still shows them with their status. Revenue is what the lines she kept cost after the discount, without shipping. The list and the CSV show the customer's name and the order number, never her phone, and each export is audit-logged.
- **FR-007**: Every coupon change MUST be audit-logged.

**Application and calculation**
- **FR-008**: Shoppers MUST apply and remove one coupon in the bag and at checkout; the applied code MUST persist with the cart (guest and customer) and survive sign-in merge.
- **FR-008a**: Applying MUST save a code only when it gives a benefit at that moment; a refused code changes nothing in the bag. A saved code that stops fitting MUST stay in the bag as "waiting": no discount, the reason shown, evaluated again on every read, and removed only by her or by another code. Reading the bag MUST NOT change it (009). An order placed while the code waits has no coupon and no redemption.
- **FR-008b**: When a guest with a code signs in, her code MUST go to her account's bag and replace the one there, because she typed it last. Without one, the account's code stays.
- **FR-009**: The server MUST validate in this order and return a specific reason code: exists & not archived → active → started → not expired → total limit → eligible items exist → minimum subtotal / item count (of the whole bag: its available lines before the discount) → delivery is not already free (FreeShipping only) → (signed-in only) customer eligibility → first order → per-customer limit.
- **FR-009a**: A free-shipping coupon MUST NOT use up a redemption when delivery costs nothing anyway: it waits with "الشحن مجاني بالفعل / Shipping is already free". Before she has chosen a governorate only the free-shipping threshold decides this; afterwards the governorate's own fee does too.
- **FR-010**: Eligible subtotal MUST include only lines in scope, minus excluded products, minus sale items when "exclude sale items" is on.
- **FR-011**: Discount MUST be: Percentage → eligible subtotal × value%, rounded up to a whole pound, then capped by the maximum discount and the eligible subtotal; FixedAmount → min(value, eligible subtotal); FreeShipping → shipping fee waived. A percentage is a whole number from 1 to 100; a fixed value, a maximum discount and a minimum order are whole pounds.
- **FR-012**: The discount MUST be distributed across eligible order lines and stored per line.
- **FR-012a**: Returning lines (011, FR-007a) MUST lower the amount to collect by each line's total less its stored discount. The coupon's conditions MUST NOT be checked again after the order is placed.
- **FR-013**: At order placement the coupon MUST be re-validated and the redemption recorded in the same transaction as the order, with total and per-customer limits enforced under concurrency.
- **FR-014**: Cancelling an order MUST reverse its redemption; returning MUST NOT.
- **FR-015**: Orders MUST snapshot coupon code, type, value and discount amounts so later edits don't change them. When staff correct the governorate of an order (011, FR-009a), the free-shipping threshold MUST be compared with the subtotal before the discount as everywhere else, the discount MUST stay, and a free-shipping coupon MUST keep delivery free.
- **FR-016**: Apply attempts MUST be rate-limited: after 10 "isn't valid" answers in 10 minutes a visitor waits, and after 100 a network address does, since many phones share one address. A refusal because of her bag, the dates or a limit MUST NOT count.
- **FR-017**: Discount and coupon code MUST appear on the order detail (customer and dashboard), the order confirmation page, the invoice, the packing slip's amount to collect, and the orders CSV. The WhatsApp confirmation comes in 016. OrdersStaff see them there although they have no access to the coupons pages.

### Key Entities
- **Coupon**: code or batch prefix, names, type, value, caps, minimums, dates, limits, flags, scope with its categories and products, eligibility, active, archived.
- **CouponCode**: every code there is, unique over all coupons. A normal coupon has one, a batch has many.
- **CouponCustomer**: the customers a coupon is limited to.
- **Order and OrderItem (011)**: gain the coupon's code, type and value, the discount, the waived shipping fee, and each line's share of the discount.
- **Redemption (use)**: an order with a coupon that was not cancelled. It is not stored a second time, so cancelling gives the use back by itself.

## Success Criteria *(mandatory)*
- **SC-001**: An admin creates a typical coupon in under 2 minutes.
- **SC-002**: Applying a code returns in < 200 ms p95.
- **SC-003**: Zero over-redemptions under a 100-concurrent-checkout test on a 1-use coupon.
- **SC-003a**: Every amount to collect is a whole number of pounds when prices, shipping fees and coupon values are (tested over percentages, splits and returns).
- **SC-004**: 100% of failure reasons map to a translated, specific message (ar/en).
- **SC-005**: Coupon report totals equal the sum of the stored discounts of the lines that were not cancelled or returned, plus the waived shipping fees of orders that were not cancelled or returned whole (reconciliation test).

## Assumptions
- One coupon per order; coupons don't stack. Automatic promotions (no code) are out of scope (possible later feature).
- Coupons apply on top of compare-at (sale) prices unless "exclude sale items" is set.
- Shipping discount only via FreeShipping type (no partial shipping discounts).
- Usage given back on cancel, not on return (configurable later if needed). A parcel refused at the door is a return.
- Chosen in clarify without a question (2026-12-23):
  - The minimum order and the minimum item count look at the whole bag, not only at the items the coupon applies to.
  - The maximum COD total (011) is compared with the total after the discount.
  - The public title and description appear next to an applied code. There is no public list of coupons, and no link that applies a code by itself.
  - A coupon cannot be added to, or taken off, an order that is already placed.
  - "First order only" means she has no order that was not cancelled. A returned order counts as an order.
  - A category in the scope includes its subcategories, also ones added later.
  - Start and end are a date and a time in Cairo, as for the announcement bar. The coupon ends at that minute.
  - The bag has no grand total (009), so with a coupon it shows the discount and the subtotal after it. The new total is shown at checkout.
- No Claude Design image exists for this feature, so its screens use the constitution V exception and need Andrew's approval from screenshots: the coupon field and discount line in the bag drawer, on the bag page and at checkout; the discount on the confirmation page, her order page, the dashboard order page and the invoice; and the dashboard's coupons list, coupon form and report (with the codes of a batch).
