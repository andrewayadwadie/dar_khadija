# Designs for 012-coupons

012 has no Claude Design image. Its screens use the exception of constitution principle V (1.1.0), as the [spec](../../../specs/012-coupons/spec.md#assumptions) says: they are built only from design-system parts, any part the system lacks goes into [`docs/03-design-system.md`](../../03-design-system.md) and the gallery first, and Andrew approves the screens from screenshots (T060).

Do not open a design image for this feature. How each screen behaves is in [plan.md](../../../specs/012-coupons/plan.md#frontend-design), Frontend design; this page says what it is built from and which words it uses. Arabic light first; dark follows the tokens.

## New screens in the dashboard

| Screen | Existing parts | New parts | Task |
|---|---|---|---|
| Coupons list, `/coupons` | `PageHeader`, `DataTable`, and `Chip`, `TextField` and `Select` as in `ProductList` (004); `Badge`, `CopyButton`, `Menu`, the switch in a row of `Categories` (004), `Modal` for deleting | status colours | T017, T048 |
| Coupon form, `/coupons/new` and `/coupons/{id}` | `Card` per section, `TextField` (also `datetime-local`, as the announcement bar), `BilingualFields`, `Select`, `Checkbox`, `SegmentedControl`, `StickyBar`, the conflict message of the settings; `CouponSummary` is a `Card` with one sentence | `SearchPicker` | T016, T048, T052, T055 |
| Report, `/coupons/{id}/report` | `PageHeader`, `Card` for each figure, `DataTable` for the uses and the codes, the CSV button of the orders list | `BarChart` | T049, T052 |

## What changes on existing screens

| Screen | Before | After | Task |
|---|---|---|---|
| Bag drawer and bag page | subtotal, shipping, free-shipping progress | `CouponField` between the lines and the buttons; with a coupon also the discount and "المجموع بعد الخصم" | T030 |
| Checkout | subtotal, shipping, total | the same `CouponField`, and the discount above the shipping line. The total is after the discount | T040 |
| Confirmation and her order page | subtotal, shipping, total | the discount with its code. A waived fee stays "مجاني", with the code that waived it on the same line | T040 |
| Dashboard order page | the totals | the discount with its code, and each line's share under its price. A code that waived the fee is on the fee's line, here and on the invoice | T041 |
| Return dialog | the new amount to collect | the same, with each line's discount taken off too | T041 |
| Delivery drawer | the new fee and total | the same, after the discount | T041 |
| Invoice and packing slip | the totals; the amount to collect | the invoice has a discount line with the code; the slip only its lower amount | T041 |

The primary button of each view stays the one it is now. "تطبيق / Apply" is secondary.

## Coupon field

`CouponField` is no new part: it is a link `Button`, a `TextField` with `dir="ltr"`, a secondary `Button` and a removable `Chip`, in the `promo` slot of `OrderSummary`. The gallery's mock-up of that slot is replaced by its four states (T028).

| State | What she sees |
|---|---|
| Closed | the text button "عندكِ كود خصم؟" |
| Open | the field and "تطبيق". A refusal stands under the field in `danger` with its icon, and what she typed stays |
| Applied | the chip with the code, the public title if there is one, and the discount line in `accent-text` |
| Waiting | the same chip, no discount line, and the reason under it in `warning` with its icon. Nothing is wrong, so it is not `danger` |

Only the chip and the discount line appear with motion. Prices never animate.

## New design-system parts

Both go into `packages/ui`, docs/03 and the gallery, in light, dark, Arabic and English, before a page uses them.

- **`SearchPicker`** (T015): choosing several things out of many. A `TextField` with a search icon, up to ten results under it as a list, and the chosen ones as removable `Chip`s above it with their number. A result can have a picture and a second line. Typing searches after a short pause; the arrow keys move in the list and Enter chooses. It has a loading, an empty and an error state, and says how many can still be chosen when the end is near.
- **`BarChart`** (T047): one row of bars over days, in `secondary` on a `line` base, with the highest value and the first and last day as labels. Time runs in the reading direction, so from right to left in Arabic. The numbers are also a table for screen readers. Without uses it shows one line of text that the page gives it, instead of empty axes.

`CategoryPicker` is a list of existing `Checkbox`es named "القسم › القسم الفرعي", and needs no new part.

## Status colours

The tones of `Badge`, always with the word.

| Status | Tone | Words |
|---|---|---|
| Active | `success` | سارٍ / Active |
| Scheduled | `brand` | مجدول / Scheduled |
| Exhausted | `warning` | نفد / Used up |
| Expired | `neutral` | منتهٍ / Expired |
| Disabled | `neutral` | موقوف / Off |
| Archived | `neutral` | مؤرشف / Archived |

"سارٍ" and not "مفعّل", which is the dashboard's word for a switch: a scheduled coupon is switched on too, but does not work yet.

## Words

**What it is called.** Shoppers read "كود الخصم" or "الكود", never "كوبون", and never "الرمز": that is the sign-in code on WhatsApp. Staff read "كوبون" for the whole thing, as in the menu, and "الكود" for what is typed.

### In the shop

| Where | Arabic | English |
|---|---|---|
| Closed field | عندكِ كود خصم؟ | Have a discount code? |
| Field label | كود الخصم | Discount code |
| Button | تطبيق | Apply |
| Remove | إزالة الكود {code} | Remove code {code} |
| Discount line | الخصم ({code}) | Discount ({code}) |
| Bag, after it | المجموع بعد الخصم | After the discount |
| Shipping line with a free-shipping coupon | شحن مجاني | Free shipping |
| The same line of a placed order | الشحن ({code}) · مجاني | Shipping ({code}) · Free |
| Checkout, after a refusal | تغيّر الخصم: {to} بدلًا من {from} | Discount changed: {to}, it was {from} |
| Guest's note | سيتم التأكد عند إتمام الطلب | Checked at checkout |

| Reason | Arabic | English |
|---|---|---|
| `COUPON_INVALID` | الكود غير صالح | This code isn't valid |
| `COUPON_NOT_STARTED` | الكود لم يبدأ بعد | This code hasn't started yet |
| `COUPON_EXPIRED` | انتهت صلاحية الكود | This code has expired |
| `COUPON_USED_UP` | انتهى عدد مرات استخدام الكود | This code has been fully used |
| `COUPON_NOT_APPLICABLE` | الكود لا ينطبق على المنتجات في حقيبتكِ | This code doesn't apply to items in your bag |
| `COUPON_MIN_SUBTOTAL` | أضيفي {amount} لاستخدام الكود | Add {amount} to use this code |
| `COUPON_MIN_ITEMS` | أضيفي قطعة واحدة / قطعتين / {n} قطع لاستخدام الكود | Add {n} more pieces to use this code |
| `COUPON_DELIVERY_FREE` | الشحن مجاني بالفعل | Shipping is already free |
| `COUPON_NOT_FOR_YOU` | الكود غير متاح لحسابكِ | This code isn't available for your account |
| `COUPON_FIRST_ORDER_ONLY` | الكود لأول طلب فقط | This code is for first orders only |
| `COUPON_CUSTOMER_LIMIT` | استخدمتِ هذا العرض بالعدد المسموح | You've used this offer as often as allowed |
| `COUPON_CHANGED` | تغيّرت قيمة الخصم. راجعي الإجمالي ثم أكّدي مرة أخرى. | The discount changed. Check the total, then place the order again. |
| `RATE_LIMITED` | محاولات كثيرة. انتظري قليلًا ثم حاولي مرة أخرى. | Too many tries. Wait a little, then try again. |

`COUPON_CUSTOMER_LIMIT` speaks of the offer, because with a batch she may have used another code of it. When an order is refused for one of these reasons, the text at checkout adds "راجعي الإجمالي ثم أكّدي مرة أخرى."

### In the dashboard

| Where | Arabic | English |
|---|---|---|
| Types | نسبة مئوية · مبلغ ثابت · شحن مجاني | Percentage · Fixed amount · Free shipping |
| Discount in the list | ٢٠٪ حتى ٣٠٠ ج.م · ١٥٠ ج.م · شحن مجاني | 20% up to 300 EGP · 150 EGP · Free shipping |
| Codes | كود واحد · أكواد كثيرة، كل كود لمرة واحدة | One code · Many single-use codes |
| Applies to | كل المنتجات · أقسام محددة · منتجات محددة | All products · Chosen categories · Chosen products |
| Customers | كل العميلات · عميلات محددات | All customers · Chosen customers |
| Used coupon | مستخدم في طلبات، لذلك لا يتغيّر الكود ولا نوع الخصم | Used in orders, so the code and the type can't change |
| Deleting, never used | سيُحذف الكوبون نهائيًا | The coupon will be deleted for good |
| Deleting, used | سيُؤرشف الكوبون ويبقى في الطلبات والتقارير. لا يمكن استخدام الكود مرة أخرى | The coupon will be archived and stays in orders and reports. Its code can't be used again |
| List: type, order | كل الأنواع · الأحدث · الأقرب انتهاءً · الأكثر استخداماً | All types · Newest · Ending soon · Most used |
| List: columns | الكوبون · الخصم الممنوح · المبيعات · مفعّل | Coupon · Discount given · Revenue · On |
| Row menu | تعديل (عرض) · عمل نسخة · التقرير · حذف | Edit (View) · Duplicate · Report · Delete |
| Delete dialog, buttons | حذف الكوبون · أرشفة الكوبون | Delete coupon · Archive coupon |
| Copy | نسخة من {name}. اكتبي كوداً جديداً، ثم فعّلي الكوبون عندما يكون جاهزاً. | A copy of {name}. Give it a new code, and switch it on when it is ready. |
| Copy of a batch | نسخة من {name}. تُنشأ أكواد جديدة عند الحفظ، ثم فعّلي الكوبون عندما يكون جاهزاً. | A copy of {name}. It gets new codes when you save it. Switch it on when it is ready. |
| Archived coupon | هذا الكوبون مؤرشف. لا يمكن تعديله ولا استخدام الكود مرة أخرى. يمكنك عمل نسخة منه. | This coupon is archived. It can't be changed and its code can't be used again. You can duplicate it. |
| Deleted category or product | بعض ما ينطبق عليه الكوبون حُذف. لم يعد الكوبون ينطبق على: {names}. | Some of what the coupon applies to was deleted. The coupon no longer applies to: {names}. |
| Limit below the uses | استُخدم الكوبون أكثر من هذا العدد بالفعل. | The coupon was already used more often than this. |
| Batch | بداية الأكواد · عدد الأكواد · لا تتغيّر الأكواد بعد إنشائها. · تم إنشاء ٥٠ كوداً. | Code prefix · Number of codes · The codes can't change once they are made. · 50 codes were made. |
| Customers | لمن الكوبون · العميلات المختارات · ابحثي بالاسم أو برقم الموبايل كاملاً | Who can use it · Chosen customers · Search by name or the whole mobile number |
| Report: figures | مرات الاستخدام · عدد العميلات · الخصم الممنوح · المبيعات (بعد الخصم، بدون الشحن والمرتجعات) · متوسط الطلب | Uses · Customers · Discount given · Revenue (after the discount, without shipping and returns) · Average order |
| Report: under the figures | طلبات ملغية غير محسوبة: {n} · طلبات مرتجعة: {n} · منه شحن مجاني: {amount} | Cancelled orders, not counted: {n} · Returned orders: {n} · Free shipping in it: {amount} |
| Report: sections | الاستخدام كل يوم · الطلبات بالكوبون · الأكواد (كل كود لمرة واحدة) · لم يُستخدم · تصدير CSV | Uses per day · Orders with the coupon · Codes (each code works once) · Not used · Export CSV |
| Audit log | تم تصدير استخدامات كوبون · تم تصدير أكواد كوبون | Coupon uses exported · Coupon codes exported |

`CouponSummary` reads the rules back, for example: "خصم ٢٠٪ بحد أقصى ٣٠٠ ج.م على كل المنتجات، للطلبات من ١٬٠٠٠ ج.م، من ١ أبريل إلى ٥ أبريل، مرة واحدة لكل عميلة، وأول ٥٠٠ طلب فقط." / "20% off, up to 300 EGP, on all products, for orders from 1,000 EGP, from 1 April to 5 April, once per customer, first 500 orders only."

### A text that is wrong today

The hint of the free-shipping threshold in the shipping settings says that the bag counts after discounts. Since 012 it counts before them (T007): "عندما يصل مجموع السلة قبل الخصم إلى هذا المبلغ يصبح الشحن مجانيًا. اتركيه فارغًا لإيقاف الشحن المجاني." / "When the cart subtotal before discounts reaches this amount, shipping is free. Leave it empty to turn free shipping off."

## Approvals

Andrew approves from screenshots in T060: Arabic, light, mobile and desktop where it applies, scale 0.5. 012 is not finished without this.

| What | Status |
|---|---|
| The words on this page | Approved by Andrew, 2026-12-24 |
| Words added in Phase 7, "الخصم −{amount}" under a line | Approved by Andrew, 2026-12-25 |
| Words added in Phase 7 that the screenshots did not show: "الشحن ({code}) · مجاني" on a placed order, "تغيّر الخصم: {to} بدلًا من {from}", and in the dashboard "رسوم التوصيل ({code})" | Approved by Andrew from the text, 2026-12-25 |
| Words added in Phases 8 to 10, the rows of the dashboard table from "List: type, order" to "Report: sections", as far as the screenshots showed them | Approved by Andrew, 2026-12-25 |
| Of these, not in the screenshots: the order "الأقرب انتهاءً · الأكثر استخداماً", the row menu, the copy of one code, "Archived coupon", "Deleted category or product", "Limit below the uses", "تم إنشاء ٥٠ كوداً", "Report: under the figures" and "Audit log" | Approved by Andrew from the text, 2026-12-25 |
| Coupon field in the drawer, on the bag page and at checkout: applied, waiting, refused, free shipping | Approved by Andrew, 2026-12-25 |
| Confirmation and her order page | Approved by Andrew, 2026-12-25 |
| Dashboard order page with the return dialog | Approved by Andrew, 2026-12-25 |
| Invoice and packing slip | Approved by Andrew, 2026-12-25 |
| Coupons list and delete dialog | Approved by Andrew, 2026-12-25 |
| Coupon form: one code, batch, chosen customers, locked | Approved by Andrew, 2026-12-25 |
| Report | Approved by Andrew, 2026-12-25 |
