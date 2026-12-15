# Implementation Plan: Checkout (cash on delivery) and order management

**Branch**: `011-checkout-orders` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
`Order` aggregate with an explicit state machine; `CheckoutService` builds a `CheckoutQuote` (lines from `CartPricingService`, shipping from governorate, discount hook `IDiscountCalculator` filled by 012). `PlaceOrder` runs in a serializable-scope transaction with `UPDLOCK, ROWLOCK` on the variants, idempotency key in Redis + unique index, and an outbox event `OrderPlaced`. Storefront checkout is a 3-step single page; dashboard orders use a data table with live updates via Server-Sent Events.

## Technical Context
**Primary Dependencies**: EF Core 11 (raw SQL for locked reads), Redis (idempotency, order sequence per day), QuestPDF (invoice/packing slip PDFs, RTL + Arabic fonts), CsvHelper, SSE (`TypedResults.ServerSentEvents` in ASP.NET Core); frontend React Hook Form + Zod, TanStack Table
**Performance Goals**: place-order p95 < 500 ms; no oversell under concurrency

## Constitution Check
VII (server authority, transaction + row locks) ✓ · I (state machine in Domain) ✓ · VIII (role checks: OrdersStaff allowed) ✓ · X (concurrency integration test) ✓

## Project Structure
```text
backend/src/
├── Domain/Orders/ Order.cs (ChangeStatus, Cancel, Return; raises events), OrderItem.cs, OrderStatus.cs, OrderStatusTransitions.cs, OrderNumber.cs, ShippingAddressSnapshot.cs, OrderErrors.cs
├── Domain/Checkout/ CheckoutQuote.cs, ShippingCalculator.cs, IDiscountCalculator (port; NoDiscount until 012)
├── Application/Checkout/ PreviewCheckout, PlaceOrder
├── Application/Orders/Customer/ ListMyOrders, GetMyOrder, CancelMyOrder
├── Application/Orders/Admin/ ListOrders, GetOrder, ChangeOrderStatus, UpdateAdminNote, ExportOrdersCsv, GetInvoicePdf, GetPackingSlipPdf, StreamOrderEvents
├── Infrastructure/Orders/ OrderNumberGenerator (Redis INCR dk:ordseq:{yymmdd}), StockReservationRepository (UPDLOCK SQL), OrderPdfRenderer
├── Infrastructure/Outbox/ OutboxMessage, OutboxProcessor (BackgroundService) → INotificationSender (016), cache invalidation, SSE broadcast
└── Api/Endpoints/ Storefront/CheckoutEndpoints, Storefront/MyOrdersEndpoints, Admin/OrdersEndpoints
frontend/apps/storefront/app/[locale]/(shop)/checkout/ page.tsx (steps: address → review → confirm), success/[number]/page.tsx
frontend/apps/storefront/app/[locale]/(shop)/account/orders/ page.tsx, [number]/page.tsx (timeline)
frontend/apps/dashboard/app/[locale]/(admin)/orders/ page.tsx (table, tabs, filters), [id]/page.tsx (detail, status dialog, print)
```

## Data model
| Table | Columns |
|---|---|
| Order | Id, OrderNumber unique, CustomerId, Status, PaymentMethod (CashOnDelivery), Subtotal, DiscountTotal, ShippingFee, ShippingDiscount, Total, CouponId?, CouponCode? (012), ShipTo* snapshot (RecipientName, Phone, GovernorateId, GovernorateNameAr/En, City, Area, Street, Building, Floor, Apartment, Landmark, ExtraPhone), CustomerNote?, AdminNote?, CancelReason?, Locale, IdempotencyKey unique, PlacedAt, ConfirmedAt?, ShippedAt?, DeliveredAt?, CancelledAt?, ReturnedAt?, RowVersion |
| OrderItem | Id, OrderId, ProductId, VariantId, Sku, ProductNameAr/En, ColorNameAr/En?, SizeCode?, ImageUrl, UnitPrice, CompareAtPrice?, Quantity, LineSubtotal, LineDiscount (012), LineTotal, ReturnedQuantity |
| OrderStatusHistory | Id, OrderId, FromStatus?, ToStatus, ActorType (Customer/Admin/System), AdminUserId?, Note?, CreatedAt |
| OutboxMessage | Id, Type, PayloadJson, OccurredAt, ProcessedAt?, Attempts, Error? |
| SiteSettings + | MaxCodOrderTotal? |

Indexes: Order (CustomerId, PlacedAt desc) · (Status, PlacedAt desc) · (OrderNumber) · ShipToPhone.

## Contracts
Storefront (customer auth):
- `POST /checkout/preview` `{ addressId? , address?, couponCode? }` → `{ lines, subtotal, discount:{ code?, amount, shippingDiscount }, shippingFee, total, warnings[], deliveryEstimate, quoteHash }`
- `POST /checkout/place-order` `{ addressId? , address?, saveAddress, customerNote?, couponCode?, quoteHash, idempotencyKey }` → `{ orderNumber, total }`; errors `PRICE_CHANGED` (with new quote), `OUT_OF_STOCK` (lines), `CART_EMPTY`, `GOVERNORATE_INACTIVE`, `COD_LIMIT_EXCEEDED`, `CUSTOMER_BLOCKED`, coupon errors (012)
- `GET /me/orders?page` · `GET /me/orders/{number}` · `POST /me/orders/{number}/cancel` `{ reason }`

Admin (`/admin`, OrdersStaff+):
- `GET /orders?status&from&to&governorateId&q&page&sort` → paged + `countsByStatus`
- `GET /orders/{id}` · `PATCH /orders/{id}/status` `{ status, note, restockLines?: [{ orderItemId, quantity }] }` · `PATCH /orders/{id}/admin-note`
- `GET /orders/{id}/invoice.pdf` · `GET /orders/{id}/packing-slip.pdf` · `GET /orders/export.csv?filters`
- `GET /orders/events` (SSE: `order.placed`, `order.statusChanged`)

## PlaceOrder algorithm
1. Idempotency: `SET dk:idem:{customerId}:{key} NX EX 600`; if exists return the stored result (or 409 while processing).
2. Build quote from current cart (same code as preview); compare `quoteHash` (hash of line prices, qtys, shipping, discount) → mismatch ⇒ `PRICE_CHANGED` with new quote.
3. `BEGIN TRAN` (ReadCommitted + explicit locks): `SELECT Id, StockQuantity FROM ProductVariant WITH (UPDLOCK, ROWLOCK) WHERE Id IN (...) ORDER BY Id` (ordered to avoid deadlocks) → verify quantities → decrement + StockMovement rows.
4. Coupon redemption (012) inside the same transaction.
5. Insert Order, Items, StatusHistory(Pending), Outbox(`OrderPlaced`); update Product.SoldCount; clear cart; `COMMIT`.
6. Store idempotent result; outbox processor sends notifications and invalidates caches (`product:{id}` for stock badges).

## State machine (`OrderStatusTransitions`)
Pending → Confirmed | Cancelled · Confirmed → Preparing | Cancelled · Preparing → Shipped | Cancelled · Shipped → Delivered | Returned · Delivered → Returned. Customer may only Pending → Cancelled. Side effects: Cancelled ⇒ restock all + reverse coupon redemption (012); Returned ⇒ restock chosen lines; Delivered ⇒ DeliveredAt, eligible for "verified purchase" (013).

## Frontend design
- Checkout (`container-narrow`): step 1 address (saved cards radio / new address form with governorate select showing fee), step 2 review (lines, coupon field from 012, note), compact sticky OrderSummary, one primary "تأكيد الطلب". `idempotencyKey` = `crypto.randomUUID()` per checkout session.
- Success page: animated check (reduced-motion: static), order number LTR with copy button, "Track order" link.
- Timeline component: vertical steps with dates in Cairo time, current step highlighted with `primary` dot, cancelled/returned in `danger`.
- Dashboard orders: status tabs with counts, data table (number, date, customer, phone LTR, governorate, items, total, status badge), row click → detail; status change dialog lists only allowed next statuses; SSE updates counts and shows a toast "طلب جديد".

## Testing
- Unit: transitions table; ShippingCalculator (threshold after discount); OrderNumber format; quote hash.
- Integration: concurrent place-order (50 tasks, 5 stock) ⇒ exactly 5 orders; idempotency; cancel restocks; status permissions by role.
- E2E (Arabic mobile): bag → checkout → success → account timeline; admin confirms → customer sees Confirmed.

## Complexity Tracking
| Violation | Why | Simpler alternative rejected |
|---|---|---|
| Outbox table + processor | Notifications/cache must not be lost or roll back orders | Sending inside the request risks duplicate or lost messages |
