# Implementation Plan: Coupons (discount codes) managed from the dashboard

**Branch**: `012-coupons` | **Date**: 2026-12-15, revised 2026-12-23 | **Spec**: [spec.md](./spec.md)

## Summary
A `Coupon` is a Domain aggregate with one code, or with many single-use codes (a batch). The bag keeps only the code. Every read of the bag and of the checkout judges it again with one set of rules (`CouponCheck`, Domain): it either gives a discount or waits and says why. `CheckoutQuote` (011) takes the result into the total, and placing an order judges it once more under a lock on the coupon's row. The order keeps the discount, also per line. An order that was not cancelled *is* the use of a coupon: limits and reports are counted from orders. The dashboard gets a list, a form and a report.

Revised after clarify and against the code of 009 to 011. What changed from the first version:

| Before | Now | Why |
|---|---|---|
| `CouponRedemption` table and a `UsedCount` on the coupon | uses are counted from `Orders` | one order is one use, and cancelling gives it back by itself. Nothing can drift apart, cancelling does not touch the coupon, and an order does not change the row an admin is editing |
| a batch is up to 1,000 coupon rows with a `CouponBatch` | a batch is one coupon with up to 1,000 rows in `CouponCodes` | one row in the list, one report for the campaign, and switching off, extending or deleting a batch is what every coupon can do |
| join tables for categories, products and excluded products | id lists on the coupon (`PrimitiveCollection`, as the recovery codes of 002) | judging reads one row, and the audit log records a changed list by itself. A join row leaves no entry |
| `IDiscountCalculator`, `/checkout/preview`, `quoteHash`, `couponCode` in the checkout calls | the code lives in the bag; `CheckoutQuote.For` takes a `CouponCheck`; `seen` gains `discount` and `couponCode` | that is what 011 built |
| a coupon that fails is removed, with `couponRemoved` once | it waits in the bag with its reason, worked out on every read | clarified; and reading the bag never writes (009) |
| the account's code wins when a guest signs in | the guest's code wins | it is the one she typed last (FR-008b) |
| rounding to piastres | a percentage is rounded up to a whole pound | clarified: orders are paid in cash |
| free-shipping threshold after the discount | before the discount, as the code already does | clarified: a coupon never makes an order dearer |
| coupon cached for 60 s | read from the database | switching off takes effect at once (US4), and `PlaceOrder` may not read through the cache |
| 422 answers, `Coupons.Manage`, CsvHelper, Recharts | 409 answers, `coupons.read` / `coupons.write`, `CsvWriter`, a small `BarChart` in `packages/ui` | the first three exist; one bar chart does not need a library |
| `duplicate`, `check-code` and `batches` routes | `/coupons/new?from={id}` fills the form (a batch keeps prefix and number, its codes are drawn when saving); the code is checked when saving; `POST /coupons` takes a prefix and a quantity | fewer routes for the same result |

## Technical Context
**Language/Version**: C# 15 / .NET 11; TypeScript / Next.js 16.5
**Dependencies**: no new ones
**Storage**: SQL Server (below). Redis: field `_coupon` of `guest:{id}:cart`, and the counters of failed tries
**Performance Goals**: applying p95 < 200 ms (SC-002) with a 30-line bag and a coupon with 50,000 uses; placing an order stays < 500 ms (011, SC-003)
**Constraints**: no over-use under concurrency (SC-003); product page has 1.3 KB of its 265 KB script budget left, and `serverShopStore.ts` is on every page

## Constitution Check
| Gate | Status |
|---|---|
| I Rules in Domain (`Coupon`, `CouponCheck`, `DiscountShares`); use cases only load, lock and save | Pass |
| II Contracts in OpenAPI, stable error codes, generated client | Pass |
| IV Bilingual public title and description; codes LTR; feminine Arabic, no exclamation marks | Pass |
| V No design image: exception named in the spec; the two new parts, `BarChart` and `SearchPicker`, go into docs/03 and the gallery first; approval from screenshots | Pass |
| VI Only the chip and the discount line appear with motion; prices never animate | Pass |
| VII Server-only calculation, judged again when the order is placed, row lock in one transaction | Pass |
| VIII Failed tries limited per visitor and address; `coupons.write`; audit entries | Pass |
| IX The coupon is not cached, so there is no tag to clear | Pass |
| X Table-driven unit tests for every rule, integration tests, a race test, Playwright for the whole way | Pass |

## Project Structure
```text
backend/src/
├── DarKhadija.Domain/Promotions/ Coupon, CouponCode, CouponTerms, CouponType, CouponScope, CouponStatus, CouponProblem,
│                                 CouponCheck (with CouponUsage, CouponResult), DiscountShares, CouponErrors
├── DarKhadija.Domain/Shopping/   PricedCart (+ LineProduct), CheckoutQuote, SeenQuote, Cart (+ CouponCode)
├── DarKhadija.Domain/Orders/     Order (+ coupon, discount), OrderItem (+ Discount)
├── DarKhadija.Application/Abstractions/ ICouponLocks, ICouponTryLimits, ICartStore (StoredCart, SaveCouponAsync)
├── DarKhadija.Application/Promotions/ CouponChecks (loads a CouponCheck), CouponUses (the queries over orders), CouponSelection (status in SQL)
│   ├── Storefront/ ApplyCoupon, RemoveCoupon
│   └── Admin/ ListCoupons, GetCoupon, CreateCoupon, UpdateCoupon, SetCouponActive, DeleteCoupon, NewCouponCode,
│              GetCouponReport, ListCouponUses, ExportCouponUses, ListCouponCodes, ExportCouponCodes
├── DarKhadija.Application/Customers/Admin/ FindCustomers
├── DarKhadija.Infrastructure/Promotions/ CouponLocks, CouponTryLimits; Persistence/Configurations/CouponConfigurations
└── DarKhadija.Api/Endpoints/ Storefront/CartEndpoints (+2 routes), Admin/CouponsEndpoints, Admin/CustomersEndpoints
frontend/packages/ui/src/components/ BarChart, SearchPicker (new, both in the gallery and docs/03); OrderSummary (label may be a node)
frontend/packages/i18n/ coupon status and type names
frontend/apps/storefront/
├── components/coupon/ CouponField, useCouponText (reason → text, exhaustive)
├── lib/shop/ shopStore, serverShopStore (applyCoupon, removeCoupon)
└── components/{cart,checkout,account}: totals
frontend/apps/dashboard/app/[locale]/(admin)/
├── coupons/ page, CouponList, filters.ts, columns; CouponForm, coupon-form.ts, CouponSummary; new/page; [id]/page; [id]/report/page, CouponReport, UsesTable, CodesTable
└── orders/, print/: discount
frontend/apps/dashboard/components/pickers/ CategoryPicker (existing `Checkbox`es), ProductPicker and CustomerPicker (each a `SearchPicker` with its own search)
frontend/apps/dashboard/lib/download-csv.ts (taken out of ExportButton)
```

## Data

| Table | Columns |
|---|---|
| Coupons | Id, Name, Code?, CodePrefix?, CodesCount, TitleAr?, TitleEn?, DescriptionAr?, DescriptionEn?, Type (Percentage, FixedAmount, FreeShipping), Value?, MaxDiscount?, MinSubtotal?, MinItems?, StartsAt, EndsAt?, UsageLimit?, PerCustomerLimit?, FirstOrderOnly, ExcludeSaleItems, Scope (All, Categories, Products), CategoryIds, ProductIds, ExcludedProductIds (JSON lists), OnlyChosenCustomers, CustomersChangedAt?, IsActive, ArchivedAt?, CreatedAt, UpdatedAt, RowVersion |
| CouponCodes | Id, CouponId, Code nvarchar(30) |
| CouponCustomers | CouponId, CustomerId (key of both) |
| Carts + | CouponCode? |
| Orders + | CouponId?, CouponCode?, CouponType?, CouponValue?, Discount (0), ShippingDiscount (0) |
| OrderItems + | Discount (0) |
| Customers + | SearchName? (her name, normalised as in the product search; an own migration, `AddCustomerSearchName`, because databases that already have the coupon tables exist) |

Unique: `CouponCodes.Code`. Indexes: CouponCodes (CouponId) · CouponCustomers (CustomerId) · Orders (CouponId, CustomerId) including Status, CouponCode, PlacedAt, Discount, ShippingDiscount, where CouponId is not null.

Check constraints: `CK_Coupons_Value` (percentage 1 to 100, fixed amount over 0, free shipping none; a maximum discount only for a percentage) · `CK_Coupons_Dates` (end after start) · `CK_Coupons_Codes` (either Code with CodesCount 1, or CodePrefix with 1 to 1,000 and no UsageLimit) · `CK_Orders_Discount` (Discount from 0 to Subtotal; no coupon means no code, type, value or discounts) · `CK_OrderItems_Discount` (0 to LineTotal).

- Every code is in `CouponCodes`, also the only one of a normal coupon, so one unique index covers them all. `Coupons.Code` repeats it for the list and the audit log; the aggregate sets both.
- A coupon with any order, also a cancelled one, is archived instead of deleted. Its codes stay, so they are never used again. The foreign key from `Orders` is `Restrict`.
- `Coupon` is `IAudited`. Orders never change it, so its `RowVersion` changes only through admins. The id lists are recorded as JSON. `CustomersChangedAt` is `[AuditedWithoutValue]`, so a changed customer list leaves an entry without naming anyone.
- Id lists have no foreign keys: products and categories are deleted softly, and a deleted one is ignored when judging and named in a warning on the coupon. At most 100 categories, 200 products, 200 excluded products and 200 customers.
- The new columns of `Orders` and `OrderItems` have defaults, so orders placed before 012 have no discount. `CouponCode` and the amounts are not personal and stay after `Erase`.

## Contracts
Paths are under `/api/v1`. The storefront routes serve guests and customers like the rest of `/cart`, are `no-store`, and take `lang`.

| Method | Path | Body → answer |
|---|---|---|
| POST | /cart/coupon | `{ code }` → the cart. Saves the code only when it gives something now; otherwise 409 with the reason, and the bag stays as it was |
| DELETE | /cart/coupon | → the cart; without a code it is fine too |
| GET | /cart, and every answer with a cart | + `discount`, `discountedSubtotal`, `coupon?` |
| GET | /checkout | + `discount`, `coupon?`; `total` is after the discount |
| POST | /checkout/place-order | `seen` + `discount`, `couponCode?` (only when the coupon was applied) |
| GET | /me/orders/{number} | + `discount`, `couponCode?`, `freeShippingByCoupon`; items + `discount` |

`coupon` = `{ code, title?, description?, type?, value?, status: "APPLIED" | "WAITING", problem?, remaining?, checkedAtCheckout }`. `problem` is one of the reasons below, `remaining` the missing pounds or pieces, and `checkedAtCheckout` is true for a guest when the coupon has rules about the customer. With `COUPON_INVALID` there is only the code, so nobody learns whether it was switched off or never existed.

Admin, reads need `coupons.read` and writes `coupons.write`. `version` is the row version that was read.

| Method | Path | Body → answer |
|---|---|---|
| GET | /admin/coupons | `?q&status=(Active\|Scheduled\|Expired\|Exhausted\|Disabled\|Archived)&type&sort=(Newest\|EndsSoon\|MostUsed)&page&pageSize` → `{ id, name, code?, codePrefix?, codesCount, type, value, maxDiscount, status, isActive, startsAt, endsAt, uses, usageLimit, discountTotal, revenue, version }`. `q` finds a name or any code, also one of a batch. Without `status` archived ones are left out |
| POST | /admin/coupons | the terms with `code`, or with `codePrefix` and `codesCount` → 201 the coupon |
| GET | /admin/coupons/{id} | everything, the chosen categories, products and customers with names, those that were deleted, `isUsed`, `version` |
| PUT | /admin/coupons/{id} | the terms with `version` → the coupon |
| PATCH | /admin/coupons/{id}/active | `{ isActive, version }` → the coupon |
| DELETE | /admin/coupons/{id} | → `{ result: "Deleted" \| "Archived" }` |
| GET | /admin/coupons/new-code | → `{ code }`, one that is free |
| GET | /admin/coupons/{id}/report | `?from&to` → `{ uses, customers, discountTotal, shippingDiscountTotal, revenue, averageOrder, cancelledOrders, returnedOrders, usesPerDay: [{ date, uses }] }`. The period (both days or neither, 92 days at most; by default the last 30, or the last 30 of the coupon's own life when it is over) is only that of `usesPerDay`. `discountTotal` includes `shippingDiscountTotal`. `averageOrder` is the revenue of one order that did not come back whole, null without any |
| GET | /admin/coupons/{id}/uses | `?page` → `{ orderId, orderNumber, customerName?, placedAt, code, discount, shippingDiscount, orderStatus }`, also cancelled ones |
| GET | /admin/coupons/{id}/codes | `?page` → `{ code, orderId?, orderNumber? }` |
| POST | /admin/coupons/{id}/uses/export · /codes/export | → CSV. POST, because each leaves an audit entry |
| POST | /admin/customers/search | `{ q }` → at most 10 `{ id, name, phone }`, needs `customers.read`. A read: names and phones must not be in an address. 015 builds its list on it |

`GET /admin/orders/{id}` and the print data gain `discount`, `shippingDiscount`, `coupon? { id, code, type, value }`, and items `discount`. The orders CSV gains the columns "الخصم" after the subtotal and "كود الخصم" at the end.

Errors, storefront: `COUPON_INVALID`, `COUPON_NOT_STARTED`, `COUPON_EXPIRED`, `COUPON_USED_UP`, `COUPON_NOT_APPLICABLE`, `COUPON_MIN_SUBTOTAL` (+`remaining`), `COUPON_MIN_ITEMS` (+`remaining`), `COUPON_DELIVERY_FREE`, `COUPON_NOT_FOR_YOU`, `COUPON_FIRST_ORDER_ONLY`, `COUPON_CUSTOMER_LIMIT`, `COUPON_CHANGED` (placing only: another discount than she saw), all 409 · `CART_EMPTY` 409 · `RATE_LIMITED` 429.
Errors, admin: `COUPON_NOT_FOUND` 404, `COUPON_CODE_TAKEN` 409, `COUPON_LOCKED` 409 (code or type of a used coupon), `COUPON_LIMIT_BELOW_USES` 409, `COUPON_ARCHIVED` 409, `EXPORT_TOO_LARGE` 409, `CONCURRENCY_CONFLICT` 409, `VALIDATION_FAILED` 400 with fields.

`remaining` is a new optional value of `Error`, `Problem` and the client's `ApiError`.

## Design details

### Codes (`CouponCode`)
Typed text is cleaned first: spaces, direction marks and line breaks go, Arabic-Indic and Persian digits become Latin, long dashes become `-`, letters become capitals. A code is 3 to 30 of `A–Z`, `0–9` and `-`. Generated ones are a prefix, `-` and six characters without 0, O, 1, I and L from `RandomNumberGenerator`; `DK` is the prefix when she taps Generate, and a batch has one of 2 to 15 characters. A batch draws until it has enough that are free; the unique index has the last word (`COUPON_CODE_TAKEN`, added to `ExceptionTranslator`).

### Judging a coupon (`CouponCheck`)
`CouponCheck` holds the coupon (or none), its `CouponUsage` and the time. `Judge(PricedCart, isDeliveryFree)` answers a `CouponResult`: the discount with its shares per line, or a `CouponProblem` with `remaining`. The first of these decides:

1. unknown, archived or switched off → `COUPON_INVALID`
2. before the start → `COUPON_NOT_STARTED` · from the end on → `COUPON_EXPIRED`
3. as many uses as its limit (for a batch, as its number of codes), or this code of a batch already used → `COUPON_USED_UP`
4. no available line in the scope → `COUPON_NOT_APPLICABLE`. A line is in the scope when its category, its category's parent or its product is chosen, it is not excluded, and it is not on sale (`CompareAtPrice > Price`) when sale items are left out
5. subtotal of the whole bag below the minimum → `COUPON_MIN_SUBTOTAL`; fewer pieces → `COUPON_MIN_ITEMS`. Only lines that can be bought count, so not `PricedCart.ItemsCount`
6. a free-shipping coupon and delivery is free anyway → `COUPON_DELIVERY_FREE`
7. only for a signed-in customer: not on the list → `COUPON_NOT_FOR_YOU` · she has an order that was not cancelled → `COUPON_FIRST_ORDER_ONLY` · her uses reach the limit → `COUPON_CUSTOMER_LIMIT`. For a guest the result says `checkedAtCheckout` instead

- **Discount**: percentage → `ceil(eligible × value / 100)`, at most `MaxDiscount` and the eligible subtotal; fixed → the value, at most the eligible subtotal; free shipping → 0, and the fee is waived.
- **Shares** (`DiscountShares`): each eligible line gets its proportional part rounded down to a pound; what is left goes pound by pound to the largest lines that have room. When a line total or the discount has piastres the unit is one piastre. The shares always add up to the discount and none is more than its line.
- `PricedLine` gains `Product` (`LineProduct`: product, category, parent category, on sale), filled from `CartOffer`, so that the rules need nothing but the priced bag. It is null for a line that cannot be bought.
- The per-customer limit counts over all codes of a batch: 1 (the default) means one code per customer, empty means as many as she has.
- `CouponChecks` is the only loader: `ReadAsync(code, customerId?)` for the bag and the checkout, `HoldAsync` for placing an order, which locks the coupon first and then looks whether it still has this code, since an admin can change that until an order names it. Both skip the queries a coupon has no rule for.

### The bag
- `ICartStore.ReadAsync` answers `StoredCart(Lines, CouponCode?)`: Redis has the field in the same `HGETALL`, SQL in the cart's row. `SaveCouponAsync(shopper, code?)` writes only the code. An empty bag shows no coupon, although its code is still kept.
- `CartView.ReadAsync` judges the code after pricing, with `ShippingEstimate.IsFree`. It never writes. A waiting coupon has discount 0. An applied free-shipping coupon makes `shipping.isFree` true; the progress towards free shipping stays as it is without it.
- `ApplyCoupon`: empty bag → `CART_EMPTY` before the code is looked at, so nobody can try codes without a bag; then the try limits, judge, save, answer with the cart. A refusal changes nothing, also not an older code.
- **Signing in** (`GuestMerge`): the guest's code replaces the account's, also when the guest's bag brought no lines. `GuestSnapshot` and `IGuestLists` carry it in a `StoredCart`.
- **Failed tries** (`ICouponTryLimits`): only `COUPON_INVALID` counts. Two counters of 10 minutes in Redis, 10 per guest or customer and 100 per network address, both hashed in the keys. A try is counted before the code is looked up, so many at once are no way around it, and given back when the code exists. The end comes from `IClock`, as in `OtpLimits`. `ApplyCoupon` is `IWithoutTransaction`, so a repeated transaction cannot count twice.

### Checkout and placing an order
- `CheckoutQuote.For(cart, governorate, threshold, CouponCheck? = null)` works out the fee, judges the coupon with it (without a governorate delivery counts as free only from the threshold, as in the bag), and then `Total = Subtotal − Discount + fee`. With a free-shipping coupon the fee she pays is 0 and `ShippingDiscount` is what it would have been. The threshold and the free-shipping progress look at the subtotal before the discount. `CheckMaximum` uses the total after it. A total of 0 is a normal order.
- `PlaceOrder` keeps its steps. The bag it reads has the code. After the variants are locked it locks the coupon's row (`ICouponLocks`, `UPDLOCK, ROWLOCK`) and only then counts uses, so the order of locks becomes **customer, order, variants, coupon**. After the order is saved the code is taken out of the bag if it was applied; a waiting one stays.
- `SeenQuote.Compare` keeps its order and gets one step between the unit prices and the fee: she saw a coupon that now gives nothing → that coupon's reason; another discount, or a coupon she did not see → `COUPON_CHANGED`. As in 011 a refusal carries no quote; the page reads `/checkout` again with the same key, where the coupon now waits, and she confirms the new total.
- The count of uses is right without a counter: every order with a coupon is inserted while the coupon's row is held. Cancelling only lowers the count, so it needs no lock on the coupon.

### Orders
- `Order.Place` copies code, type, value, discount, waived fee and the share of each line. Nothing about the coupon is read again later.
- `ReturnLines` lowers `AmountToCollect` by `LineTotal − Discount` of each line (FR-012a).
- `QuoteDelivery` for another governorate: `Subtotal − Discount + fee`; with a free-shipping coupon she pays 0 and `ShippingDiscount` becomes the new fee. The same governorate changes nothing.
- `ReturnDialog.tsx` works the new amount out in the browser for its preview; it takes each line's discount off too.
- `DeleteAccount` also deletes her rows in `CouponCustomers`. A new account has a new id, so her limits start again by themselves.

### The report
Everything comes from orders with the coupon (`CouponUses`, one place for list, report and export). Uses: not cancelled. Discount: the shares of lines that were not returned in orders that were not cancelled, plus waived fees of orders neither cancelled nor returned whole. Revenue: `LineTotal − Discount` of the same lines, without shipping. `usesPerDay` groups by the day in Cairo (`CairoTime`) in memory. The uses list and its CSV show the customer's name, or "عميلة محذوفة", and never a phone. At most 10,000 rows, else `EXPORT_TOO_LARGE`.

### Status
Worked out, never stored: Archived, Disabled, Expired, Exhausted, Scheduled, Active, the first that is true. Exhausted means as many uses as the limit, or, for a batch, as its codes. `CodesCount` never changes after creating. `Coupon.StatusAt(now, uses)` decides the status, and `CouponSelection` has the same rules as queries for the filter. One test compares both for every status.

## Frontend design
- **Coupon field** (`CouponField`) in the `promo` slot of `OrderSummary`, for the drawer, the bag page and the checkout. Closed it is a text button "عندكِ كود خصم؟ / Have a discount code?". Open: `TextField` with `dir="ltr"` and a secondary "تطبيق / Apply". The typed text stays in local state, because the bag is read again on every focus. A refusal is shown under the field and announced, and the text stays. Apply waits while a quantity is being saved (`settling`).
- **Applied**: a removable `Chip` with the code, the public title if there is one, and the line "الخصم / Discount −٣٠٠ ج.م" (`tone: "discount"`). In the bag the line "المجموع بعد الخصم / After the discount" follows, since the bag has no grand total (009). A free-shipping coupon shows "شحن مجاني / Free shipping" on the shipping line and hides the free-shipping progress, which would ask her for pounds she no longer needs. A guest reads "سيتم التأكد عند إتمام الطلب / Checked at checkout" when it applies.
- **Waiting**: the same chip with the reason under it and no discount line. It is part of the bag, not a notice, so it does not end when she has seen it.
- **Small screens**: with a code, or while the field is open, the summary of the drawer is sticky only from 720px screen height on (without one from 480px), or it would cover the lines.
- **Texts**: `useCouponText` is one list with a text for every value of the generated enum, used for refusals and for waiting, so a new reason without a text does not compile (SC-004).
- **Checkout**: applying or removing reads the quote again, and so does closing the bag drawer over the checkout page, whose bag has another query cache. New cases in `explain()` for the coupon codes, which today would end in "We're not sure your order reached us"; the note "changed from … to …" also covers the discount. The drawer says that it is closed through `lib/shop/bagClosed.ts`, once her last change has its answer.
- **Orders**: `useOrderLines` (confirmation and her order page) and `useOrderAmounts` (dashboard order page and invoice) put the lines together once each. A free-shipping coupon takes nothing off the pieces, so its code stands on the shipping line (FR-017).
- `ShopStore.cart` gains `applyCoupon` and `removeCoupon` on top of `changeLine`; nothing else about coupons is loaded with every page.
- **Dashboard list**: `ProductList` is the model: chips per status, search, type, sort; columns code (LTR, `CopyButton`), name, discount in words, status badge, validity, uses "12 / 500", discount given, revenue, switch; row menu Edit, Duplicate, Report, Delete. A batch shows its prefix and number of codes.
- **Form**: React Hook Form with Zod and `StickyBar`, sections Code, Discount, Conditions, Products, Customers, Dates and limits, and beside it `CouponSummary`, which reads the rules back in one sentence. "One code / many single-use codes" is a `SegmentedControl` on a new coupon only. Dates are `datetime-local` through `cairo-time`, as for the announcement bar. A used coupon shows code and type as text with "مستخدم في طلبات / Used in orders". Pickers: `CategoryPicker` (checkboxes with "Parent › Child"); `ProductPicker` (over `GET /admin/products`) and `CustomerPicker` (POST search; the query key leaves the text out) are both a `SearchPicker`, a new part of `packages/ui`: a search field, its results, and the chosen ones as removable chips. It knows nothing about products or customers.
- **Report**: figures, `BarChart` of uses per day with its numbers as a table for screen readers, the uses table and, for a batch, the codes table, each with its CSV button.
- **Audit log**: texts and field formats for `Coupon` and the two exports.

## Testing
- **Unit**: cleaning and generating codes; the terms and their locks; every branch and the order of `CouponCheck`, with both sides of each boundary; rounding, shares and their remainders; status; the quote with each type; `SeenQuote` with each coupon difference; order placing, returning and correcting with a discount.
- **Integration**: every route with its permission and audit entry; apply, wait and come back for guest and customer; merge; try limits; placing with each type; cancelling gives the use back; deleting or switching off between checkout and placing; 20 buyers for the last use, and one customer with two orders at once; report totals against the orders (SC-005); account deletion.
- **Opt-in** (`COUPON_SPEED=1`): applying with 50,000 uses, and 100 buyers for a coupon with one use (SC-003).
- **Playwright, Arabic, mobile and desktop**: an admin creates a coupon, a shopper applies it in the bag, orders, returns nothing, and the report shows one use; a waiting coupon comes back; the whole order cannot be placed with a discount that ended meanwhile.

## Notes for later features
- **015** counts top coupons and coupon reports through `CouponUses`, and extends `/admin/customers/search`.
- **016** puts the discount into the WhatsApp confirmation.

## Complexity Tracking
None.
