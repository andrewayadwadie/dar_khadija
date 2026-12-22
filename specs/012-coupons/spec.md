# Feature Specification: Coupons (discount codes) managed from the dashboard

**Feature Branch**: `012-coupons`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "A full coupon system controlled from the dashboard: add, edit, delete, activate/deactivate, validity dates, and everything related to a coupon (type percentage or fixed amount or free shipping, value, maximum discount, minimum order, total usage limit, per-customer limit, first order only, specific customers, applicable or excluded categories and products, exclude sale items). Shoppers apply a code in the bag and at checkout (cash on delivery). The server validates and calculates the discount; usage is counted safely; admins see each coupon's usage and results."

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
1. **Given** a valid percentage coupon, **When** she applies it, **Then** the discount = percentage × eligible subtotal, capped by the maximum discount, rounded to 2 decimals.
2. **Given** a fixed 150 EGP coupon and an eligible subtotal of 100, **When** applied, **Then** the discount is 100 (never more than eligible items).
3. **Given** a free-shipping coupon, **When** applied at checkout, **Then** shipping becomes 0 and the line reads "شحن مجاني / Free shipping".
4. **Given** subtotal below the minimum, **When** she applies, **Then** she sees "أضيفي ٢٥٠ ج.م لاستخدام الكود / Add 250 EGP to use this code".
5. **Given** an expired, not-started, disabled, exhausted or unknown code, **When** she applies, **Then** she sees the specific reason (unknown and disabled both show "الكود غير صالح / This code isn't valid").
6. **Given** she is a guest and the coupon has per-customer rules, **When** she applies in the bag, **Then** it shows as applied with a note "سيتم التأكد عند إتمام الطلب / Checked at checkout", and the rule is enforced after sign-in.
7. **Given** a coupon is applied and she changes the bag, **When** the bag updates, **Then** the discount is recalculated, or removed with a message if no longer valid.
8. **Given** a coupon already applied, **When** she applies another, **Then** the new one replaces it (one coupon per order).

---

### User Story 3 - Usage is counted correctly when orders are placed (Priority: P1)
When the order is placed the coupon is validated again and a redemption is recorded atomically with the order. Total and per-customer limits can never be exceeded, even when many people use the last remaining use at the same moment. Cancelling an order gives the use back.

**Acceptance Scenarios**:
1. **Given** a coupon with 1 use left and two customers placing orders simultaneously, **When** both submit, **Then** exactly one order gets the discount; the other gets "انتهى عدد مرات استخدام الكود" and a refreshed total to confirm without it.
2. **Given** per-customer limit 1 and she already used it, **When** she checks out again with it, **Then** it is refused.
3. **Given** an order with a coupon is cancelled, **When** cancellation completes, **Then** the redemption is reversed and the use is available again.
4. **Given** an order with a coupon is returned after delivery, **When** returned, **Then** the use is not given back (policy), but the report shows the return.
5. **Given** the admin edits the coupon value after orders used it, **When** she opens those orders, **Then** they keep the discount they were placed with.

---

### User Story 4 - Admin manages and monitors coupons (Priority: P1)
The coupons list shows code, type and value, status (Active, Scheduled, Expired, Exhausted, Disabled), validity, uses (used / limit), total discount given and revenue from orders with it. She can search, filter by status, sort, activate/deactivate with a toggle, edit, duplicate, delete, and open a coupon's report (redemptions with order number, customer, date, discount, order status; totals; uses per day chart).

**Acceptance Scenarios**:
1. **Given** an active coupon, **When** she toggles it off, **Then** it immediately stops applying for new carts and checkouts; carts that had it show it removed with a message.
2. **Given** a coupon never used, **When** she deletes it, **Then** it is removed after confirmation.
3. **Given** a coupon with redemptions, **When** she deletes it, **Then** it is archived (hidden from the list by default, kept for reports and orders) and the code cannot be applied.
4. **Given** a coupon with redemptions, **When** she edits, **Then** code and discount type are locked; value, limits, dates, scope and status can change and apply to future orders only.
5. **Given** she duplicates a coupon, **When** the form opens, **Then** all settings are copied with an empty code and status Disabled.
6. **Given** a Manager, **When** she opens coupons, **Then** she has full access; OrdersStaff has no access.

---

### User Story 5 - Admin generates a batch of unique codes (Priority: P2)
For influencer or customer-service campaigns she generates N codes (e.g. 50) from one template coupon with a prefix (e.g. `RAMADAN-`), each single-use, and exports them to CSV.

**Acceptance Scenarios**:
1. **Given** template settings and N = 50, prefix `RMD`, **When** she generates, **Then** 50 unique codes like `RMD-4H7K2P` exist in one batch, each with total limit 1, listed under the batch and exportable.

---

### User Story 6 - Admin targets specific customers (Priority: P3)
She limits a coupon to chosen customers (search by name/phone) — e.g. an apology code for a customer with a late delivery.

**Acceptance Scenarios**:
1. **Given** a coupon for customer A only, **When** customer B applies it at checkout, **Then** she sees "الكود غير متاح لحسابك / This code isn't available for your account".

### Edge Cases
- Codes are case-insensitive and trimmed; Arabic-Indic digits typed in a code are converted to Latin; codes display LTR.
- Brute-force guessing → 10 failed apply attempts per 10 minutes per visitor/IP, then wait message.
- Coupon expires while the shopper is on checkout → placing the order returns the reason and a refreshed total without the coupon.
- Scope excludes every item in the bag → "الكود لا ينطبق على المنتجات في حقيبتك / This code doesn't apply to items in your bag".
- Fixed discount on a multi-line eligible subtotal → split proportionally across eligible lines (for returns and reports); rounding remainder goes to the largest line.
- Free-shipping threshold vs coupon → the threshold is checked against the subtotal after discount.
- Discount can never make the total negative; minimum total = shipping fee (or 0 with free shipping).
- Timezone: start/end entered and shown in Cairo time, stored in UTC.
- Deleted (archived) category/product in a coupon scope → ignored; admin sees a warning on the coupon.
- To decide in clarify (from 010): a customer who deletes her account and registers again with the same phone is a new customer, so "first order only" and per-customer limits start again. Either accept this, or keep something of the old account to recognise her by, which weakens the deletion promised in 010.

## Requirements *(mandatory)*

### Functional Requirements
**Management**
- **FR-001**: Admins (Owner, Manager) MUST create, view, edit, duplicate, activate/deactivate and delete coupons.
- **FR-002**: A coupon MUST have: unique code (3–30 chars, A–Z, 0–9, `-`, case-insensitive), internal name, optional public title/description (ar/en), discount type (Percentage, FixedAmount, FreeShipping), value, optional maximum discount (Percentage), optional minimum order subtotal, optional minimum item count, start date-time, optional end date-time, optional total usage limit, per-customer limit (default 1, empty = unlimited), first-order-only flag, exclude-sale-items flag, scope (AllProducts, Categories, Products) with selected ids, optional excluded products, eligibility (AllCustomers, SpecificCustomers) with selected customers, active flag.
- **FR-003**: The system MUST derive the displayed status: Disabled (inactive), Scheduled (before start), Active, Expired (after end), Exhausted (uses ≥ limit), Archived (deleted with history).
- **FR-004**: Coupons with redemptions MUST NOT be hard-deleted (archive instead) and MUST lock code and discount type.
- **FR-005**: Admins MUST generate batches of unique single-use codes from a template and export them.
- **FR-006**: Admins MUST see per-coupon reports: uses, unique customers, total discount, orders revenue, average order value, redemption list, uses over time; and export redemptions to CSV.
- **FR-007**: Every coupon change MUST be audit-logged.

**Application and calculation**
- **FR-008**: Shoppers MUST apply and remove one coupon in the bag and at checkout; the applied code MUST persist with the cart (guest and customer) and survive sign-in merge.
- **FR-009**: The server MUST validate in this order and return a specific reason code: exists & not archived → active → started → not expired → total limit → eligible items exist → minimum subtotal / item count → (signed-in only) customer eligibility → first order → per-customer limit.
- **FR-010**: Eligible subtotal MUST include only lines in scope, minus excluded products, minus sale items when "exclude sale items" is on.
- **FR-011**: Discount MUST be: Percentage → eligible subtotal × value% capped by maximum discount; FixedAmount → min(value, eligible subtotal); FreeShipping → shipping fee waived. Amounts rounded half-away-from-zero to 2 decimals.
- **FR-012**: The discount MUST be distributed across eligible order lines and stored per line.
- **FR-013**: At order placement the coupon MUST be re-validated and the redemption recorded in the same transaction as the order, with total and per-customer limits enforced under concurrency.
- **FR-014**: Cancelling an order MUST reverse its redemption; returning MUST NOT.
- **FR-015**: Orders MUST snapshot coupon code, type, value and discount amounts so later edits don't change them.
- **FR-016**: Apply attempts MUST be rate-limited per visitor and IP.
- **FR-017**: Discount and coupon code MUST appear on the order detail (customer and dashboard), invoice and WhatsApp confirmation.

### Key Entities
- **Coupon**: code, names, type, value, caps, minimums, dates, limits, flags, scope, eligibility, active, archived, used count, batch.
- **CouponBatch**: prefix, quantity, template coupon, created by/at.
- **CouponCategory / CouponProduct / CouponExcludedProduct / CouponCustomer**: scope and eligibility lists.
- **CouponRedemption**: coupon, order, customer, discount amount, shipping discount, redeemed at, reversed at.

## Success Criteria *(mandatory)*
- **SC-001**: An admin creates a typical coupon in under 2 minutes.
- **SC-002**: Applying a code returns in < 200 ms p95.
- **SC-003**: Zero over-redemptions under a 100-concurrent-checkout test on a 1-use coupon.
- **SC-004**: 100% of failure reasons map to a translated, specific message (ar/en).
- **SC-005**: Coupon report totals equal the sum of order discounts (reconciliation test).

## Assumptions
- One coupon per order; coupons don't stack. Automatic promotions (no code) are out of scope (possible later feature).
- Coupons apply on top of compare-at (sale) prices unless "exclude sale items" is set.
- Shipping discount only via FreeShipping type (no partial shipping discounts).
- Usage given back on cancel, not on return (configurable later if needed).
