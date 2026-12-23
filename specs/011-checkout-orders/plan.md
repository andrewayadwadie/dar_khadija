# Implementation Plan: Checkout (cash on delivery) and order management

**Branch**: `011-checkout-orders` | **Date**: 2026-12-15, revised 2026-12-23 | **Spec**: [spec.md](./spec.md)

## Summary
Checkout is one page over the customer's bag. The server prices the bag (`CartPricing`, 009), adds the governorate's fee (`Governorate.ShippingFor`, 003) and answers with a quote. Placing an order locks the customer and then the variants, prices everything again, compares it with what she saw, and in one transaction creates the order, takes the stock, and takes the ordered lines out of her bag. `Order` is a Domain aggregate that owns its statuses, returns and amounts. Customers follow and cancel their orders in the account area (010). The dashboard gets an orders list, an order page and two printouts.

Revised after clarify and against the code of 002 to 010. What changed from the first version:

| Before | Now | Why |
|---|---|---|
| idempotency key in Redis plus a unique index | only SQL: the customer's row is locked first, then the key is looked up | `ICustomerLocks` (010) already makes one customer's calls take turns, and the open-order limit needs the same lock |
| `quoteHash` | the browser sends back what she saw: lines, fee and total | the server can then say whether the stock, a price or the bag changed; it only compares these numbers |
| order number from a daily counter in Redis | four random digits, checked in SQL | a counter tells every shopper how many orders the shop gets, and it starts again if Redis is emptied |
| outbox table and processor | not in 011; 014 builds it with its first e-mail | nothing here would use it: caches are cleared by `IPublicChange`, and the dashboard asks for new orders itself |
| Server-Sent Events | the open orders page asks for the counts every 20 s | the spec needs a hint without a reload; a held connection needs its own sign-in renewal, proxy settings and a channel between API servers |
| PDF files (QuestPDF) | print pages in the dashboard, A4 and A6 | the browser already shapes Arabic and has the fonts, the logo and the tokens; no new package |
| CsvHelper | a small writer in Application | one flat table; the part that matters, unsafe cells, has to be ours anyway |
| `IDiscountCalculator` port, empty until 012 | 012 adds the discount to `CheckoutQuote` and its own columns | no code without a use (constitution XI) |
| `SoldCount` raised by each order | left alone | nothing reads it, and writing it changes the product's row version under an admin who is editing; 015 counts from `OrderItems` |
| `ReturnedQuantity`, status Returned chosen by hand | whole lines with `ReturnedAt` and `Restocked`; the order becomes Returned by itself | clarified 2026-12-23 |

## Technical Context
**Primary Dependencies**: no new package. Backend: EF Core, `QRCoder` (002). Frontend: TanStack Query and Table, React Hook Form.
**Storage**: three new SQL tables, two columns on `SiteSettings`, one migration. Nothing in Redis.
**Performance Goals**: place-order p95 < 500 ms (SC-003); 100 buyers of a 5-piece variant give exactly 5 orders (SC-002); finding an order < 5 s (SC-004)
**Constraints**: page scripts stay under 265 KB gz. The product page has only 1.0 KB left, so "Buy now" reuses the add of `AddToBag`. Names, phones, addresses and notes never reach the logs, a cache key, the audit log or an address (URL).

## Constitution Check
I (statuses, returns, amounts and limits are Domain code) ✓ · II (OpenAPI, generated client, stable codes; one read by POST, see Complexity Tracking) ✓ · IV (bilingual snapshot, order numbers and phones LTR) ✓ · V (exception for the screens named in the spec; new parts go to the design system first) ✓ · VI (motion with reduced-motion support) ✓ · VII (one transaction, row locks, nothing trusted from the browser) ✓ · VIII (`orders.read` / `orders.write`, every admin write audited without personal data) ✓ · IX (cache tags cleared after the commit) ✓ · X (tests in every phase, concurrency included) ✓ · XI (no port, table or column without a use) ✓ · XII (docs 02, 05 and 06 change with this plan) ✓

## Project Structure
```text
backend/src/
├── Domain/Orders/ Order, OrderItem, OrderHistoryEntry, OrderStatus, OrderTransitions, OrderNumber, OrderPolicy, CancelReason, DeliveryDetails, OrderErrors
├── Domain/Shopping/ CheckoutQuote (bag + fee → total, limits), SeenQuote (comparison)
├── Domain/Auditing/ IAuditedForAdmins, AuditedWithoutValueAttribute
├── Application/Abstractions/ IOrderLocks, IQrCodes; IVariantLock (gains many variants at once)
├── Application/Checkout/ GetCheckout, PlaceOrder
├── Application/Orders/Customer/ ListMyOrders, GetMyOrder, CancelMyOrder
├── Application/Orders/Admin/ SearchOrders, CountOrders, GetOrder, ChangeOrderStatus, ReturnOrderLines, QuoteDelivery, CorrectDelivery, UpdateOrderNote, GetOrderPrint, ExportOrders, CsvWriter
├── Infrastructure/ Orders/OrderLocks, QrCodes (taken out of TotpService), Persistence/Configurations/OrderConfigurations
└── Api/Endpoints/ Storefront/CheckoutEndpoints, Storefront/MyOrdersEndpoints, Admin/OrdersEndpoints
frontend/packages/ui/src/components/ ChoiceCard, Timeline, SuccessMark (new)
frontend/packages/i18n/ order status names, used by both apps
frontend/apps/storefront/
├── components/account/CustomerApi.tsx (the signed-in API provider, taken out of AccountFrame)
├── components/checkout/ CheckoutView, AddressStep, RecipientFields, CheckoutLines, CheckoutTotals, PlaceOrder, OrderPlaced
├── components/account/ OrderList, OrderCard, OrderDetail, CancelOrder
├── lib/checkout/ useCheckout.ts, seenQuote.ts
├── app/[locale]/(shop)/checkout/ page, layout, success/[number]/page
└── app/[locale]/(shop)/account/orders/ page, [number]/page
frontend/apps/dashboard/
├── app/[locale]/(admin)/orders/ page, OrderList, filters.ts, columns, NewOrders; [id]/ page, OrderView, StatusDialog, ReturnDialog, DeliveryDrawer
├── app/[locale]/print/orders/[id]/[kind]/page.tsx (outside the dashboard frame)
└── app/[locale]/(admin)/settings/store/shipping/OrderLimitsCard.tsx
```

## Data

| Table | Columns |
|---|---|
| Orders | Id, Number (unique), CustomerId, Status, PaymentMethod (CashOnDelivery), Subtotal, ShippingFee, Total, AmountToCollect, RecipientName?, RecipientPhoneE164?, HasOtherRecipient, GovernorateId, GovernorateNameAr, GovernorateNameEn, City?, Area?, Street?, Building?, Floor?, Apartment?, Landmark?, ExtraPhoneE164?, SearchName?, CustomerNote?, AdminNote?, CancelReason?, Locale, IdempotencyKey, PlacedAt, ConfirmedAt?, ShippedAt?, DeliveredAt?, CancelledAt?, ReturnedAt?, ErasedAt?, CreatedAt, UpdatedAt, RowVersion |
| OrderItems | Id, OrderId, ProductId, VariantId, Sku, ProductNameAr, ProductNameEn, ColorNameAr?, ColorNameEn?, SizeCode?, ImageUrl?, UnitPrice, CompareAtPrice?, Quantity, LineTotal, ReturnedAt?, Restocked |
| OrderHistory | Id, OrderId, Kind (Placed, StatusChanged, LinesReturned, DeliveryCorrected), FromStatus?, ToStatus, ActorType (Customer, Admin), AdminUserId?, ChangedFields?, Note?, CreatedAt |
| SiteSettings + | MaxOrderTotal? (20,000 to begin with; null = no maximum), MaxOpenOrders (3; 1 to 20) |

Unique: Number · (CustomerId, IdempotencyKey). Indexes: (CustomerId, PlacedAt) · (CustomerId, Status) · (Status, PlacedAt) · PlacedAt · RecipientPhoneE164 · OrderItems (ProductId) · OrderHistory (OrderId, Id). `StockMovements.OrderId` (004) gets its foreign key.

- The personal columns are null only for an erased order; a check constraint ties them to `ErasedAt`. The governorate stays, for the figures.
- The customer's own name and phone are not copied: the dashboard reads them from `Customers`. The recipient is a copy, also when it is herself, because the parcel goes to that name.
- `SearchName` is the recipient's and the customer's name through `ArabicTextNormalizer`, so أ/ا and ة/ه find each other. It is built when the order is placed and when its delivery is corrected. A customer who changes her name later is still found by the old one; the number and her phone always find the order.
- Lengths: RecipientName 2 to 100 (as FullName), CustomerNote 300, AdminNote 1000, history Note 300; the address as in 010. Control characters are refused, and notes may have line breaks.
- `ImageUrl` is the address of the product's picture, not a copy of the file. So `DeleteProductImage` (004) takes the picture off the product as before, but keeps the stored files while an order item of that product has the address.
- 012 adds its discount and coupon columns itself.

## Contracts
Paths are under `/api/v1`. Customer answers are `no-store` and need a session (`MapCustomerGroup`); `lang` as elsewhere.

| Method | Path | Body → answer |
|---|---|---|
| GET | /checkout?governorateId= | `{ lines[], leftOut[], itemsCount, subtotal, shipping?: { fee, isFree, deliveryDaysMin, deliveryDaysMax }, total?, freeShipping?, blockedBy?: "TOO_MANY_OPEN_ORDERS" \| "COD_LIMIT_EXCEEDED", maxTotal? }`. Lines as in `/cart`. Without a governorate there is no shipping and no total |
| POST | /checkout/place-order | `{ addressId? or address?, recipient?: { name, phone }, note?, seen: { lines: [{ variantId, quantity, unitPrice }], shippingFee, total }, idempotencyKey }` → 201 `{ orderNumber, total }`; the same key again answers 200 with the same order |
| GET | /me/orders?page | `{ orderNumber, status, placedAt, total, itemsCount, images[] }`, newest first, 10 a page |
| GET | /me/orders/{number} | items, delivery, totals, `amountToCollect`, `timeline[{ status, at }]`, `canCancel` |
| POST | /me/orders/{number}/cancel | `{ reason }` → the order |

Admin: every read needs `orders.read`, also the search and the export, which are POST; every change needs `orders.write`. `version` is the row version that was read.

| Method | Path | Body → answer |
|---|---|---|
| POST | /admin/orders/search | `{ status?, late?, from?, to?, governorateId?, q?, page, pageSize }` → paged list. A read: names and phones must not be in an address |
| GET | /admin/orders/counts | `{ byStatus, late, newestId }` |
| GET | /admin/orders/{id} | everything, with the customer, the history with admins' names, the allowed next statuses and `version` |
| PATCH | /admin/orders/{id}/status | `{ status, cancelReason?, note?, version }` → the order. Confirmed, Preparing, Shipped, Delivered or Cancelled |
| POST | /admin/orders/{id}/returns | `{ lines: [{ itemId, restock }], note?, version }` → the order |
| GET | /admin/orders/{id}/delivery-quote?governorateId= | `{ shippingFee, total }` |
| PUT | /admin/orders/{id}/delivery | `{ recipientName, recipientPhone, address, seenTotal, version }` → the order |
| PUT | /admin/orders/{id}/note | `{ note?, version }` → the order |
| GET | /admin/orders/{id}/print | the order with its number as a QR code (PNG) |
| POST | /admin/orders/export | the search body without page → CSV |

`PUT /admin/settings/shipping` gains `maxOrderTotal` and `maxOpenOrders`.

Errors, storefront: `CART_EMPTY` 409 (nothing in the bag can be bought), `OUT_OF_STOCK` 409, `PRICE_CHANGED` 409 (a price, the fee or the total), `BAG_CHANGED` 409 (other lines than she saw), `TOO_MANY_OPEN_ORDERS` 409, `COD_LIMIT_EXCEEDED` 409, `GOVERNORATE_NOT_SERVED` 409, `ADDRESS_NOT_FOUND` 404, `CUSTOMER_BLOCKED` 403, `ORDER_NOT_FOUND` 404 (also another customer's), `ORDER_NOT_CANCELLABLE` 409, `CONCURRENCY_CONFLICT` 409 (another order took the same number at that moment; try again), `RATE_LIMITED` 429. Account deletion (010) gains `ORDER_OPEN` 409.
Errors, admin: `ORDER_NOT_FOUND` 404, `ORDER_STATUS_INVALID` 409, `ORDER_DELIVERY_LOCKED` 409, `ORDER_LINE_NOT_RETURNABLE` 409, `PRICE_CHANGED` 409, `GOVERNORATE_NOT_SERVED` 409, `EXPORT_TOO_LARGE` 409, `CONCURRENCY_CONFLICT` 409.

## Design details

### Placing an order
`PlaceOrder` runs in the usual transaction, which starts again by itself after a deadlock. Locks are always taken in this order: customer, order, variants.
1. Lock the customer. Blocked or deleted: `CUSTOMER_BLOCKED` / `SESSION_ENDED`.
2. An order of hers with this idempotency key: answer with it.
3. Count her open orders (Pending, Confirmed, Preparing, Shipped) against `MaxOpenOrders`.
4. Read the address (hers, or the typed one through `AddressDetails`) and the bag.
5. Lock the bag's variants with one `UPDLOCK, ROWLOCK` query by ascending id. Everything slow comes before this step, because buyers of the same piece wait here for each other.
6. Build the `CheckoutQuote` from the database and compare it with `seen`. A line she saw that now has fewer pieces: `OUT_OF_STOCK`. Other lines: `BAG_CHANGED`. Another unit price, fee or total: `PRICE_CHANGED`. Unit prices are compared one by one, since two changes can add up to the same total (SC-000).
7. Check `MaxOrderTotal` against the total with shipping.
8. Save the order, then `AdjustStock(-quantity, Order, orderId)` on each variant, then delete the ordered lines from the bag. Lines that were left out stay.
9. After the commit the pipeline clears the caches, see below.

- The browser makes one key per visit of the checkout page and keeps it for every try, so a double tap, a retry after a lost answer and a second try after a refusal are all safe. A refusal saves nothing, so its key stays free.
- Refusals carry no new quote: the browser reads `/checkout` again and shows what changed.
- `CheckoutQuote` is the only place that adds up an order. `GET /checkout` and `PlaceOrder` both use it; 012 adds the discount there.
- 100 calls of place-order per network address in 10 minutes (`ShopperAddress`, as for the codes of 010; setting `Checkout:AttemptsPer10Minutes`), then `RATE_LIMITED`. The limiter runs before the sign-in is read, so it cannot count per customer. What one customer can do is bounded by `MaxOpenOrders`.

### Order number
`DK-` + the day in Cairo (`CairoTime`) + four random digits. `PlaceOrder` draws ten, reads which of them are taken, and `OrderNumber` picks the first that is free. The unique index has the last word: if another order takes the number at the same moment, or all ten are taken, nothing is saved and the answer is `CONCURRENCY_CONFLICT`. The checkout then tries once more by itself, with the same key. Order numbers are no secret; every read checks the owner.

### Statuses and returns (`OrderTransitions`)
Pending → Confirmed or Cancelled · Confirmed → Preparing or Cancelled · Preparing → Shipped or Cancelled · Shipped → Delivered. The customer may only cancel, and only while Pending. Nothing leads back.

`Order.ReturnLines` works on a Shipped or Delivered order and is the only way to Returned:

| Before | Lines returned | After |
|---|---|---|
| Shipped | some | Delivered |
| Shipped | all | Returned |
| Delivered | some | Delivered |
| Delivered | the last ones | Returned |

- `AmountToCollect` is kept by the aggregate: the total, less each returned line; 0 when Cancelled or Returned. The shipping fee does not change when a return takes the order below the free-shipping threshold.
- Cancelling puts everything back in stock (`OrderCancel`). A return does so per line, as the admin chose (`Return`). Both work for a product that was archived or deleted since.
- `CancelReason` is a fixed list, with separate choices for her (changed my mind, wrong items, wrong address, takes too long, other) and for staff (no answer, she asked, out of stock, suspicious, other), so 015 can count them.
- She sees the status and its time. The admin's name, note and reason stay in the dashboard, and the note field says so.
- Every admin change locks the order and compares `version`. Her cancelling and an admin confirming at the same moment take turns, and the second is refused.
- Late: Pending for more than 24 hours (`OrderPolicy.LateAfter`), worked out when read.

### Correcting the delivery
Allowed until Shipped. The same governorate keeps the fee of the order, also when it was switched off since. Another one must be active and gets today's fee and threshold through `ShippingFor`. The dashboard shows the new fee and total first and sends `seenTotal`; if it no longer fits, `PRICE_CHANGED`. The maximum total is not applied again. History records which fields changed, never their values. `SearchName` is built again from the new recipient and the customer's name.

### Caches
An order lowers stock all day long, and `ProductTags` clears every list. So `PlaceOrder`, cancelling and restocking report a product's tags only when shoppers see a difference: the variant sold out, came back, or its low-stock count changed (`ProductVariant.LowStockCount` before and after). From 40 pieces to 39 nothing is cleared.

### Audit log
`AuditLogInterceptor` records every saved `IAudited` row. `ProductVariant` is one, so each customer's order would leave stock entries that name no admin. `ProductVariant` and `Order` therefore become `IAuditedForAdmins`: recorded only when an admin made the change. For her orders, `StockMovements` and `OrderHistory` are the record. Audit entries can never be erased, so the personal columns and notes of `Order` carry a new attribute, `[AuditedWithoutValue]`: the entry names the field that changed and leaves out what it said. A corrected street or a new note still leaves an entry that way, as `WriteRoutesTests` (002) asks of every admin write. `/orders/search` changes nothing and joins that test's exceptions. The export writes its own entry: the filters without the search text, and the number of orders.

### Deleting an account (010)
`DeleteAccount`, which holds her row, refuses with `ORDER_OPEN` while an order is open. The check also runs before a code is sent. Afterwards it clears the personal columns of her orders and all notes, also those of the staff and in the history, since names and numbers end up there, and sets `ErasedAt`. The screens show "عميلة محذوفة / Deleted customer". A later return on such an order still works.

### Export
At most 10,000 orders, else `EXPORT_TOO_LARGE` with the advice to choose a shorter period. One row per order, UTF-8 with a byte-order mark so that Excel shows Arabic. A cell that begins with `=`, `+`, `-` or `@` gets an apostrophe in front, because names are typed by strangers and Excel would run them. Semicolons, tabs and line breaks in a cell become spaces: Excel in Arabic (Egypt) splits at semicolons, whatever is quoted. Phones are written as `0101 234 5678`, which Excel keeps as text.

### Bag and product page
- The bag drawer and page get "إتمام الطلب / Checkout" as their one primary button, disabled while no line can be bought. "View bag" becomes secondary.
- "Buy now" is a secondary button under "Add to bag", not in the sticky bar. It adds with `atLeast: true`, a new field of `AddToCart`: the line gets at least that many pieces, so going back and tapping again does not buy two. Then it opens the checkout. A refusal shows the same messages as the add.
- `proxy.ts` sends a visitor without `dk_session` from `/checkout` to `/login?returnTo=`, as for the account pages. Signing in merges her guest bag (010).

## Frontend design
- **Checkout**: one page in `container-narrow`, no steps to click through, so a returning customer with a default address needs one tap (SC-001). Sections: 1 delivery, 2 her pieces, 3 payment and note, then the totals with the one primary button "تأكيد الطلب".
  - Delivery: her addresses as `ChoiceCard` radio cards, the default chosen, with fee and delivery days once chosen. An address with `deliverable: false` cannot be chosen and says why. "Another address" opens `AddressForm` (010) with a "save this address" checkbox, on by default and missing when she has ten. Saving goes through `POST /me/addresses` first; otherwise the address goes with the order only.
  - "Deliver to someone else" is a checkbox that opens name and `PhoneField`.
  - Her pieces are read-only, with a link to the bag. Lines that were left out stand apart with the reason. After a refusal the page reads the quote again, marks the changed lines and the totals, moves the focus to one message above the button, and she confirms again.
  - Blocked by the open-order limit: said at the top in place of the form, with links to her orders and to WhatsApp. Above the maximum (known once an address is chosen): the form stays, the button is off, and the message above it names the maximum and links to her bag and to WhatsApp. An empty bag shows the shared `EmptyState`.
  - Without a WhatsApp number in the settings, every WhatsApp link is left out, here and on her order's page, and the rest of the message stays.
  - The frame is prebuilt; content is read in the browser with skeletons of the same height, not indexed. The WhatsApp button already stays away from `/checkout`.
- **Success**: opened with `location.replace`, as after signing in (010). The page loads afresh, so the bag's count in the header is right, and "back" does not lead to the form again. `SuccessMark` (still with reduced motion), the order number LTR with a copy button, what happens next, and "Track order". The page reads the order again, so a reload works.
- **Her orders**: cards with number, date, status `Badge`, pictures and total, "Load more" as in the listings. The order page has the `Timeline` (Cairo time, `<bdi>` around names and addresses), items, totals, returned lines and the amount to collect. Cancel asks for a reason in a `Modal`; once Confirmed there is the WhatsApp link with the order number instead. It is read again when she comes back to the tab.
- **Status colours**, in both apps: Pending `warning`, Confirmed, Preparing and Shipped `brand`, Delivered `success`, Cancelled `neutral`, Returned `danger`. Always with the word.
- **Dashboard list**: tabs with counts, a "late" chip, search, period and governorate; table as `ProductList`. Filters are in the address, the search text is not. `NewOrders` asks for the counts every 20 s while the page is visible, and when `newestId` is higher shows "طلبات جديدة" with a button that loads them; nothing moves by itself.
- **Dashboard order page**: items, customer with a WhatsApp link, delivery with "Correct", totals, history, admin note. The primary button is the next status; cancelling and returning are in the menu. `StatusDialog` has the note, `ReturnDialog` a checkbox per line and "back in stock" per chosen line, with the new amount to collect.
- **Print**: `/print/orders/{id}/invoice` (A4) and `/slip` (A6), always Arabic, RTL and light: the links open the `/ar` address, whatever language the dashboard is in. The pages stand outside the dashboard frame and its `PageGuard`, so they check `orders.read` themselves and show the dashboard's no-access message without it. They are light also when the dashboard is dark. `@page` sets the paper. The print window opens once the fonts, logo and QR code are there. The slip has the recipient, phones, address, pieces and the amount to collect.
- **Settings**: `OrderLimitsCard` in the shipping tab.
- **Design system first** (constitution V): `ChoiceCard`, `Timeline`, `SuccessMark`, the status colours and the two printouts are added to `docs/03-design-system.md`, and the components to the storefront gallery, before the screens use them.

## Testing
- Unit: every pair of statuses for both actors; returns table and amounts; `CheckoutQuote` with the threshold and the maximum; comparison with `seen`, including two price changes with the same total; the first free order number; late; CSV cells; which stock changes shoppers see.
- Integration (Testcontainers): every error code; two orders at once against the limit; the same key twice, also at once; last piece for two buyers; deadlock order with bags in opposite order; a cancel against a confirm; stock equals its movements after every path; permissions per role; no audit entry for a customer's order, and none with personal data for an admin's change; deletion refused, then erasing; nothing personal in the logs; the export's entry.
- Speed: `CheckoutSpeedTests`, alone with `CHECKOUT_SPEED=1`: place-order p95, 100 buyers of 5 pieces, search in 50,000 orders. `CartSpeedTests` again, because the add changes.
- E2E (Arabic, mobile, then desktop): bag → checkout → success → order page; a new address and another recipient; a price change on the way; sign-in on the way with a guest bag; "Buy now" twice; cancel; an admin confirms and she sees it; partial return; print pages; axe on every new page; reduced motion; CLS 0.

## What later features get from here
- **012**: the discount goes into `CheckoutQuote`, `SeenQuote` and the order in step 6 to 8, after the variant locks. Its plan speaks of an empty `IDiscountCalculator` and `quoteHash`; neither exists.
- **013**: `DeliveredAt` and lines without `ReturnedAt` for "verified purchase".
- **014**: builds the outbox, as the first feature that sends something.
- **015**: `AmountToCollect`, `CancelReason`, `OrderItems` for best sellers; blocked customers cannot order.
- **016**: `OrderHistory` says what happened when, and `Locale` in which language to write.

## Launch requirements
At least one active governorate with fee and days (003), a WhatsApp phone, and the Owner's check of both limits.

## Complexity Tracking

| Deviation | Why | Simpler alternative rejected |
|---|---|---|
| `POST /admin/orders/search` reads by POST | staff search by name and phone, and an address ends up in proxy logs and in the browser's history; where the shop will be hosted is still open | `GET` with `?q=`, as for products: it would write customers' phones into logs that the application does not control |
