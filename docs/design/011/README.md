# Designs for 011-checkout-orders

011 has no Claude Design image. Its screens use the exception of constitution principle V (1.1.0), as the [spec](../../../specs/011-checkout-orders/spec.md#assumptions) says: they are built only from design-system parts, any part the system lacks goes into [`docs/03-design-system.md`](../../03-design-system.md) and the storefront gallery first, and Andrew approves the screens from screenshots (T062).

Do not open a design image for this feature. How each screen behaves is in [plan.md](../../../specs/011-checkout-orders/plan.md#frontend-design), Frontend design; this page says what it is built from. Arabic light first; dark follows the tokens.

## New screens in the shop

| Screen | Existing parts | New parts | Task |
|---|---|---|---|
| Checkout, `/checkout` | the Checkout recipe of docs/03, section 9 (`container-narrow`, one column); `AddressForm` and the address lines of `AddressCard` (010); `Checkbox`, `TextField`, `PhoneField`, `TextArea`; the look of `CartLineRow` without its controls; `CartTotals` with `OrderSummary`; `Alert`, `AlertPanel`, `EmptyState`, `Skeleton` | `ChoiceCard` | T029, T030 |
| Confirmation, `/checkout/success/{number}` | `Button`, `OrderSummary`, the page frame of the checkout | `SuccessMark` | T031 |
| Her orders, `/account/orders` | `AccountFrame`, the cards of the account area, `Badge`, "Load more" of the listings, `OrdersEmpty` | status colours | T040 |
| Her order, `/account/orders/{number}` | `AccountCard`, `Badge`, `OrderSummary`, `Modal` with `Select` and `TextArea` for cancelling, `whatsAppLink` | `Timeline`, status colours | T040 |

## New screens in the dashboard

| Screen | Existing parts | New parts | Task |
|---|---|---|---|
| Orders list | `PageHeader`, `DataTable`, and `Chip`, `TextField` and `Select` as in `ProductList` (004); `Alert` with a button for "طلبات جديدة" | status colours | T051 |
| Order page | `PageHeader`, `Card`, `Badge`, `CopyButton`, `Menu` for cancelling and returning, `TextArea` with `SaveBar` as its model for the staff note | status colours | T052, T053 |
| Status and return dialogs | `Modal`, `TextArea`, `Select`, `Checkbox` | | T052 |
| Delivery drawer | `Drawer` as in `AdminDrawer` (002), the address fields' rules of 010, `Alert` for the new fee and total | | T053 |
| Invoice (A4) and packing slip (A6) | the logo, the type scale, `line` borders; no shadows and no tinted surfaces, so they print well in black and white | the two printouts | T057 |

## What changes on existing screens

| Screen | Before | After | Task |
|---|---|---|---|
| Bag drawer | "View bag" is the primary button | "إتمام الطلب / Checkout" is the primary button (`lg`, full width); "View bag" becomes secondary under it | T032 |
| Bag page | no button beside the totals | "إتمام الطلب / Checkout" under the totals, the page's one primary button | T032 |
| Product page | "Add to bag" alone | "اشتري الآن / Buy now" as a secondary button under it, same width. The sticky bar keeps only "Add to bag" | T032 |
| Shipping settings (dashboard) | the limits, returns and governorates cards | `OrderLimitsCard`: a `Card` with two `TextField`s, the maximum order total and the open orders per customer | T010 |

## New design-system parts

Each goes into docs/03 before a page uses it. The first three also go into the storefront gallery, in light, dark, Arabic and English.

- **`ChoiceCard`** (T027): one of several choices that need more than a word, such as an address. It is a radio button drawn as a card, and the whole card is the target. It is chosen the way `SegmentedControl` is: `surface-brand` with a `secondary` border; the others are `surface-raised` with a `line-strong` border. A card that cannot be chosen stays in place and says why in a `warning` panel. The arrow keys move the way they point, also from right to left.
- **`SuccessMark`** (T027): the check icon in a round `surface-brand` mark, drawn once when the page opens and still with reduced motion. It is decoration, hidden from screen readers; the heading says what happened.
- **`Timeline`** (T039): an ordered list of steps, each with its time. Steps that are done have a filled mark, the current one stands out in weight as well as in colour, the ones to come are `ink-muted`. A cancelled or returned order ends with that step and shows none to come.
- **Status colours** (T039): the tones of `Badge`, always with the word, the same in both apps.

  | Status | Tone | Words (proposed) |
  |---|---|---|
  | Pending | `warning` | بانتظار التأكيد / Pending |
  | Confirmed | `brand` | تم التأكيد / Confirmed |
  | Preparing | `brand` | قيد التجهيز / Preparing |
  | Shipped | `brand` | خرج للتوصيل / Out for delivery |
  | Delivered | `success` | تم التوصيل / Delivered |
  | Cancelled | `neutral` | ملغي / Cancelled |
  | Returned | `danger` | مرتجع / Returned |

- **The two printouts** (T057): always Arabic, right to left and light. The invoice has the logo, the order number with its QR code, the customer, the items with prices, returned lines and the totals. The slip has the recipient, the phones, the address, the pieces, the amount to collect in the largest type, and the QR code.

## Approvals

Andrew approves from screenshots in T062: Arabic, light, mobile and desktop where it applies, scale 0.5. 011 is not finished without this.

| What | Status |
|---|---|
| Checkout: saved address, new address, a changed price, both limits | Waiting (T062) |
| Confirmation | Waiting (T062) |
| Bag drawer and bag page with the checkout button | Waiting (T062) |
| Product page with "Buy now" | Waiting (T062) |
| Her orders list and order page | Waiting (T062) |
| Dashboard orders list, order page and its dialogs | Waiting (T062) |
| Order limits card | Waiting (T062) |
| Invoice and packing slip | Waiting (T062) |
| The words of the seven statuses | Waiting (T062) |
