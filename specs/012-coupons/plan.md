# Implementation Plan: Coupons (discount codes) managed from the dashboard

> Note from the 011 plan (revised 2026-12-23): there is no empty `IDiscountCalculator` port, no `couponCode` in the checkout calls and no `quoteHash`. The discount goes into `CheckoutQuote` and `SeenQuote`, and this feature adds its own columns to `Orders` and `OrderItems`. Revise this plan before generating tasks.

**Branch**: `012-coupons` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
A `Coupon` aggregate with a pure, fully unit-tested `CouponEvaluator` (Domain) that validates and calculates a discount against a priced cart. It plugs into the `IDiscountCalculator` port that 011 left empty, so cart (009), checkout preview and place-order all use the same rules. Redemption happens inside the place-order transaction with `UPDLOCK` on the coupon row. Dashboard gets coupons list, editor, batch generator and report.

## Technical Context
**Language/Version**: C# 15 / .NET 11; TypeScript / Next.js 16.5
**Primary Dependencies**: EF Core 11, FluentValidation, CsvHelper; dashboard: React Hook Form + Zod, TanStack Table, a lightweight chart (Recharts) for uses over time, date-time picker with Africa/Cairo display
**Storage**: SQL Server (tables below); Redis: guest cart field `_coupon`, rate-limit counters `cpn:fail:{gid|ip}`, cached coupon lookup `coupon:{CODE}` (tag `coupons`, 60 s)
**Performance Goals**: apply p95 < 200 ms; place-order overhead < 30 ms
**Constraints**: no over-redemption under concurrency; all money `decimal(18,2)`

## Constitution Check
| Gate | Status |
|---|---|
| I Rules in Domain (`CouponEvaluator`, `DiscountAllocator`) — Application only orchestrates | Pass |
| II Contracts in OpenAPI; error codes enumerated | Pass |
| IV Bilingual public title/description; codes LTR; Arabic messages | Pass |
| VII Server-only calculation; re-validated at placement; row lock | Pass |
| VIII Rate-limited apply; admin role policy `Coupons.Manage` (Owner, Manager) | Pass |
| X Table-driven unit tests for every rule + concurrency integration test | Pass |

## Project Structure
```text
backend/src/
├── Domain/Promotions/
│   ├── Coupon.cs                 # aggregate: Create, Update (locks after use), Activate, Deactivate, Archive, IncrementUsage, DecrementUsage
│   ├── CouponCode.cs             # value object: normalise (trim, upper, Arabic-Indic→Latin), validate charset/length
│   ├── DiscountType.cs, CouponScope.cs, CouponEligibility.cs, CouponStatus.cs (derived)
│   ├── CouponBatch.cs, CouponRedemption.cs
│   ├── CouponEvaluator.cs        # Evaluate(coupon, CartSnapshot, CustomerContext?, now) → CouponEvaluation (Ok/Fail(reason), eligibleSubtotal, discount, shippingDiscount, lineAllocations)
│   ├── DiscountAllocator.cs      # proportional split with remainder to largest line
│   ├── CouponCodeGenerator.cs    # Crockford-like alphabet without 0/O/1/I/L, 6 chars, prefix
│   └── CouponErrors.cs
├── Application/Promotions/
│   ├── Admin/ CreateCoupon, UpdateCoupon, SetCouponActive, DeleteCoupon (hard or archive), DuplicateCoupon, GetCoupon, ListCoupons, GenerateBatch, ExportBatchCsv, GetCouponReport, ExportRedemptionsCsv, CheckCodeAvailability
│   ├── Storefront/ ApplyCouponToCart, RemoveCouponFromCart
│   └── CouponDiscountCalculator.cs   # implements IDiscountCalculator (011) using repository + evaluator
├── Infrastructure/Promotions/ CouponRepository (incl. LockForRedemptionAsync with UPDLOCK), CouponConfigurations
└── Api/Endpoints/ Admin/CouponsEndpoints, Storefront/CartCouponEndpoints
frontend/apps/storefront/components/cart/ CouponField.client.tsx, AppliedCouponChip.tsx (used in CartDrawer, cart page, checkout review)
frontend/apps/dashboard/app/[locale]/(admin)/coupons/
├── page.tsx                      # list: status tabs, search, filters, toggle, row actions
├── new/page.tsx, [id]/edit/page.tsx   # CouponForm (sections: Basics, Discount, Conditions, Limits, Scope, Customers, Schedule)
├── [id]/report/page.tsx          # KPIs, uses-per-day chart, redemptions table, export
└── batches/new/page.tsx, batches/[id]/page.tsx
```

## Phase 0 — Research decisions
| Topic | Decision | Rationale |
|---|---|---|
| Where coupon lives for guests | Redis cart hash field `_coupon` = normalised code; customer: `Cart.CouponCode` | Survives reloads and merge (guest code wins if customer cart has none) |
| Concurrency on limits | `SELECT ... FROM Coupon WITH (UPDLOCK, ROWLOCK) WHERE Id=@id` inside place-order transaction, then count customer redemptions, then `UsedCount += 1` | Serialises only same-coupon checkouts; simple and correct. Alternative `UPDATE ... WHERE UsedCount < Limit` used as extra guard |
| Per-customer count | Count non-reversed `CouponRedemption` rows for (CouponId, CustomerId) under the same lock | Source of truth is redemptions, not a counter |
| First order | Customer has no non-cancelled orders | Cancelled orders don't count |
| Status | Derived at read time from flags/dates/counts (not stored) except Archived/IsActive | No scheduled jobs needed to flip states |
| Batch codes | Separate `Coupon` rows sharing `BatchId`, template copied | Each code has its own limits/report; simple validation path |
| Money rounding | `Math.Round(x, 2, MidpointRounding.AwayFromZero)` | Matches cash expectations in EGP |

## Phase 1 — Data model
| Table | Columns |
|---|---|
| Coupon | Id, Code nvarchar(30) (stored normalised UPPER; unique across all rows, archived included, so a code is never reused), InternalName, TitleAr?, TitleEn?, DescriptionAr?, DescriptionEn?, DiscountType tinyint, Value decimal(18,2), MaxDiscountAmount decimal(18,2)?, MinOrderSubtotal decimal(18,2)?, MinItemsCount int?, StartsAt datetime2, EndsAt datetime2?, TotalUsageLimit int?, PerCustomerLimit int? (default 1), UsedCount int (default 0), FirstOrderOnly bit, ExcludeSaleItems bit, Scope tinyint (AllProducts/Categories/Products), Eligibility tinyint (AllCustomers/SpecificCustomers), IsActive bit, IsArchived bit, BatchId?, CreatedByAdminId, CreatedAt, UpdatedAt, RowVersion |
| CouponCategory | CouponId, CategoryId (PK both) — includes children of chosen categories at evaluation time |
| CouponProduct | CouponId, ProductId (PK) |
| CouponExcludedProduct | CouponId, ProductId (PK) |
| CouponCustomer | CouponId, CustomerId (PK) |
| CouponBatch | Id, Prefix, Quantity, TemplateCouponId?, CreatedByAdminId, CreatedAt |
| CouponRedemption | Id, CouponId, OrderId unique, CustomerId, CouponCode (snapshot), DiscountAmount, ShippingDiscount, RedeemedAt, ReversedAt?, ReversalReason? · index (CouponId, CustomerId, ReversedAt), (CouponId, RedeemedAt) |
| Order (011) + | CouponId?, CouponCode?, CouponType?, CouponValue?, DiscountTotal, ShippingDiscount |
| OrderItem (011) + | LineDiscount |
| Cart (009) + | CouponCode? |

Check constraints: `Value > 0`; `DiscountType = Percentage ⇒ Value <= 100`; `EndsAt IS NULL OR EndsAt > StartsAt`; `UsedCount >= 0`; `TotalUsageLimit IS NULL OR UsedCount <= TotalUsageLimit`.

## Phase 1 — Evaluation algorithm (`CouponEvaluator`)
```
Evaluate(coupon, cart, customer?, now):
  if coupon is null or archived           → Fail(COUPON_INVALID)
  if !IsActive                            → Fail(COUPON_INVALID)
  if now < StartsAt                       → Fail(COUPON_NOT_STARTED, startsAt)
  if EndsAt != null && now >= EndsAt      → Fail(COUPON_EXPIRED)
  if limit != null && UsedCount >= limit  → Fail(COUPON_USAGE_LIMIT_REACHED)
  eligibleLines = cart.Lines where InScope && !Excluded && !(ExcludeSaleItems && line.IsOnSale) && line.Available
  if eligibleLines empty                  → Fail(COUPON_NOT_APPLICABLE)
  eligibleSubtotal = Σ eligibleLines.LineTotal
  if MinOrderSubtotal && cart.Subtotal < MinOrderSubtotal → Fail(COUPON_MIN_SUBTOTAL, remaining)
  if MinItemsCount && cart.ItemsCount < MinItemsCount     → Fail(COUPON_MIN_ITEMS, remaining)
  if customer == null → pendingCustomerChecks = (Eligibility != All || FirstOrderOnly || PerCustomerLimit != null)
  else:
    if Eligibility == Specific && customer ∉ list → Fail(COUPON_NOT_ELIGIBLE)
    if FirstOrderOnly && customer.HasPlacedOrders → Fail(COUPON_FIRST_ORDER_ONLY)
    if PerCustomerLimit && customer.RedemptionsOf(coupon) >= PerCustomerLimit → Fail(COUPON_CUSTOMER_LIMIT_REACHED)
  discount = type switch
    Percentage  → min(round(eligibleSubtotal × Value / 100), MaxDiscountAmount ?? ∞)
    FixedAmount → min(Value, eligibleSubtotal)
    FreeShipping→ 0 (shippingDiscount = cart.ShippingFee, known at checkout; in bag shown as "Free shipping")
  allocations = DiscountAllocator.Split(discount, eligibleLines)
  return Ok(eligibleSubtotal, discount, shippingDiscount, allocations, pendingCustomerChecks)
```
`Subtotal` used for minimum = all available lines before discount (documented in UI: "قيمة المنتجات قبل الخصم"). Free-shipping threshold (003) compares `Subtotal − discount`.

## Phase 1 — Contracts
Storefront (guest or customer, rate-limited `coupon-apply`: 10 failures / 10 min per guest id and per IP):
| Method | Path | Body → Response |
|---|---|---|
| POST | /cart/coupon | `{ code }` → Cart (009 shape) with `coupon: { code, title?, type, value, discount, shippingDiscount, isFreeShipping, pendingCustomerChecks }` · 422 with `code` ∈ errors below |
| DELETE | /cart/coupon | → Cart |
| POST | /checkout/preview · /checkout/place-order | (011) `couponCode` optional; default = cart coupon; response includes `discount` block; placement errors return the reason + a fresh quote without coupon |

Admin (`/api/v1/admin`, permission `Coupons.Manage`):
| Method | Path | Notes |
|---|---|---|
| GET | /coupons | `?q&status=active|scheduled|expired|exhausted|disabled|archived&type&batchId&sort=createdAt|endsAt|usedCount&page` → items `{ id, code, internalName, type, value, status, startsAt, endsAt, usedCount, totalUsageLimit, discountTotal, revenue }` |
| POST | /coupons | create (body = CouponUpsertDto) |
| GET | /coupons/{id} | full detail incl. scope lists (with names) and `isLocked` |
| PUT | /coupons/{id} | update with `rowVersion`; locked fields rejected with `COUPON_FIELD_LOCKED` |
| PATCH | /coupons/{id}/active | `{ isActive }` |
| DELETE | /coupons/{id} | hard delete if unused, else archive → `{ result: "deleted" | "archived" }` |
| POST | /coupons/{id}/duplicate | → new draft id |
| GET | /coupons/check-code?code= | `{ available }` |
| POST | /coupons/generate-code | `{ prefix? }` → `{ code }` |
| POST | /coupons/batches | `{ prefix, quantity (1–1000), template: CouponUpsertDto }` → `{ batchId, count }` |
| GET | /coupons/batches/{id} · /coupons/batches/{id}/export.csv | |
| GET | /coupons/{id}/report | `{ usedCount, uniqueCustomers, discountTotal, shippingDiscountTotal, ordersRevenue, averageOrderValue, cancelledCount, returnedCount, usesPerDay:[{date,count}] }` |
| GET | /coupons/{id}/redemptions | paged `{ orderNumber, customerName, phone, redeemedAt, discount, orderStatus, reversedAt }` · `/export.csv` |

`CouponUpsertDto` = `{ code, internalName, titleAr?, titleEn?, descriptionAr?, descriptionEn?, discountType, value, maxDiscountAmount?, minOrderSubtotal?, minItemsCount?, startsAt, endsAt?, totalUsageLimit?, perCustomerLimit?, firstOrderOnly, excludeSaleItems, scope, categoryIds[], productIds[], excludedProductIds[], eligibility, customerIds[], isActive, rowVersion? }`

Error codes (storefront messages in ar/en): `COUPON_INVALID`, `COUPON_NOT_STARTED`, `COUPON_EXPIRED`, `COUPON_USAGE_LIMIT_REACHED`, `COUPON_NOT_APPLICABLE`, `COUPON_MIN_SUBTOTAL` (+`remaining`), `COUPON_MIN_ITEMS` (+`remaining`), `COUPON_NOT_ELIGIBLE`, `COUPON_FIRST_ORDER_ONLY`, `COUPON_CUSTOMER_LIMIT_REACHED`, `COUPON_RATE_LIMITED`. Admin: `COUPON_CODE_TAKEN`, `COUPON_FIELD_LOCKED`, `COUPON_INVALID_VALUE`, `COUPON_INVALID_DATES`, `COUPON_SCOPE_EMPTY`, `CONCURRENCY_CONFLICT`.

## Integration with 009 and 011
- **Cart read (009)**: after `CartPricing`, if cart has a coupon → `CouponDiscountCalculator.Evaluate` (customer context if signed in). If it fails for a reason other than pending checks, the coupon is removed from the cart and the response carries `couponRemoved: { code, reason }` once.
- **Merge (009/010)**: if customer cart has no coupon, take guest coupon; re-evaluated on next read.
- **Preview (011)**: evaluator with customer context + shipping fee → `discount`, `shippingDiscount`; included in `quoteHash`.
- **Place order (011)**, inside the transaction after stock locks:
  1. `coupon = LockForRedemptionAsync(code)` (`UPDLOCK, ROWLOCK`)
  2. re-evaluate with fresh customer redemption count and order history
  3. fail ⇒ rollback ⇒ return reason + quote without coupon
  4. `coupon.IncrementUsage()`; insert `CouponRedemption`; write `Order.Coupon*` snapshot and `OrderItem.LineDiscount`
- **Cancel (011)**: `redemption.Reverse(reason)`, `coupon.DecrementUsage()` in the same transaction as the status change.
- Admin coupon writes → invalidate tag `coupons` (lookup cache).

## Dashboard UX
- List: status tabs with counts; columns Code (LTR, copy button), Name, Discount ("٢٠٪ حتى ٣٠٠ ج.م" / "150 EGP" / "شحن مجاني"), Status badge (success Active, neutral Scheduled, warning Exhausted, danger Expired, neutral Disabled), Validity, Uses `12 / 500` with mini progress bar, Discount given; inline active toggle; row menu: Edit, Duplicate, Report, Delete.
- Form sections with live "summary card" on the side that reads the rules in plain language ("خصم ٢٠٪ بحد أقصى ٣٠٠ ج.م على الفساتين، للطلبات من ١٠٠٠ ج.م، من ١ إلى ٥ أبريل، مرة واحدة لكل عميلة").
- Scope pickers: category tree multi-select; product search multi-select with thumbnails; customer search by name/phone.
- Locked fields show a lock icon with tooltip "مستخدم في طلبات — لا يمكن تعديله".
- Delete confirmation states whether it will be deleted or archived.

## Storefront UX
- Coupon field collapsed as link "عندك كود خصم؟ / Have a discount code?" → input (LTR, uppercase display) + "تطبيق" secondary button.
- Applied: chip with code + × ; summary line "خصم (EID20) −٣٠٠ ج.م" in `accent-text`; free shipping line.
- Errors inline under the input with `danger` text + icon; `remaining` formatted as money.
- Motion: discount line slides in, total count-up is NOT used (no animation on prices — design rule); only the chip pops in.

## Testing
- **Unit (table-driven, ~60 cases)**: every validation branch and order; percentage cap; fixed > eligible subtotal; exclude sale items; category scope including child categories; excluded products; minimums; guest pending checks; rounding and allocation remainder; code normalisation (Arabic-Indic digits, spaces, lower case); status derivation at boundaries (StartsAt exactly now, EndsAt exactly now).
- **Integration**: CRUD + locking rules; delete vs archive; batch generation uniqueness (1,000 codes); apply/remove for guest and customer; merge keeps coupon; **concurrency**: 100 parallel place-orders on a coupon with limit 1 ⇒ exactly 1 redemption; per-customer limit with 2 parallel orders by same customer ⇒ 1; cancel reverses; report totals reconcile with orders.
- **E2E (Arabic)**: admin creates coupon → shopper applies in bag → checkout → order shows discount → admin report shows 1 use.

## Complexity Tracking
None.
