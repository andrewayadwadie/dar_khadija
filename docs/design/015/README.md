# Designs for 015-dashboard-overview-customers

The overview follows [`docs/design/001/dashboard-desktop.png`](../001/dashboard-desktop.png). Open it only for T025 and T026. These parts are not in it and are added in its style: the period, expected revenue, late orders, top coupons, the time of the last update, and the two email warnings.

The customers, the reports and the search page have no design image. They use the exception of constitution principle V (1.1.0), as the [spec](../../../specs/015-dashboard-overview-customers/spec.md#assumptions) says: they are built only from design-system parts, any part the system lacks goes into [`docs/03-design-system.md`](../../03-design-system.md) and the gallery first, and Andrew approves the screens from screenshots (T071).

How each screen behaves is in [plan.md](../../../specs/015-dashboard-overview-customers/plan.md#frontend-design), Frontend design; this page says what it is built from and which words it uses. Arabic light first; dark follows the tokens.

## New screens

| Screen | Existing parts | New parts | Task |
|---|---|---|---|
| Overview, `/` | `PageHeader`, `Card`, `Badge`, `Skeleton`, `LoadError`, `BrandEmailWarning` (003) | `StatTile`, a second series in `BarChart` | T023, T025, T026, T063 |
| Period, on the overview and the reports | `Chip`s, and for chosen days the two date fields and the button of the search report (008) | none: a combination, described in docs/03 and not in the gallery | T024 |
| Customers, `/customers`, Owner and Managers | search, filters, `DataTable` and CSV button as in the orders list (011), `Badge`, `Modal` for the note before the file | none | T040 |
| Customers, `/customers`, order staff | `PageHeader`, search field, `DataTable` | none | T040 |
| One customer, `/customers/{id}` | the frame and cards of the order page (011), `Badge`, `Alert`, `DataTable` (on phones one card per row, as in the reports) | none | T041 |
| Blocking and unblocking | `Modal`, `TextArea` with its counter (013), danger `Button` | none | T042 |
| Reports, `/reports/…` | tabs as links as in the search section (008), `DataTable`, `StatTile` for figures, CSV button, `BarChart` | none | T055, T056 |
| Search, `/search` | `PageHeader`, `Card`, `DataTable` with its pages, `Badge` | none | T066 |

## What changes on existing screens

| Screen | Before | After | Task |
|---|---|---|---|
| Dashboard menu, "الطلبات" | the name only | the number of pending orders at the end of the entry, as a `warning` `Badge` like reviews and messages; nothing at 0 | T064 |
| Dashboard menu | no reports | "التقارير" after "الكوبونات", for the Owner and Managers | T055 |
| Search box in the top bar | leads to a missing page, with the text in the address | leads to `/search`; the text is in no address | T066 |
| Orders list and order page | the customer's name | the badge "محظورة" beside it when she is blocked; on the order page the name links to her page | T043 |
| Report of one coupon (012) | figures only | one sentence that says what it counts | T056 |
| Audit log | no customers, no reports | blocking, unblocking and the two exports | T043, T057 |

One primary button per view. The overview, a customer's page and the reports have none: they are for reading, and their buttons are outline or links. The two dialogs have one button each that acts.

## States

| Part | Loading | Empty | Failed | Not allowed |
|---|---|---|---|---|
| Each card of the overview | its own `Skeleton` in the final height | a line of text, never empty axes | "تعذّر تحميل البيانات" with "إعادة المحاولة" in this card; the others stay | not drawn and not asked for |
| Customers list, reports | skeleton rows of `DataTable` | a line that says what is missing | `LoadError` | `NoAccess`; order staff get their own search instead of the list |
| Cards of a customer | the page opens with her figures and why she is blocked; her lists come together, with one `Skeleton` until then | a line of text | the same as on the overview | not drawn and not asked for |
| Groups of the search page | they come together, with one `Skeleton` until then | a line in the group; one text for the page when no group found anything | the same as on the overview | — |
| Cancellations report | the figures keep their place; the note about open orders and the table come together | a line that says what is missing | `LoadError` | `NoAccess` |

Cards that stand below one another come together where the length of the first depends on its answer. Otherwise each answer would push away what she is reading (T068).

## Tones

Always with the word; colour is never the only sign.

| What | Tone | Words |
|---|---|---|
| Blocked customer | `danger` | محظورة / Blocked |
| Late order | `danger` | متأخر / Late (exists, 011) |
| Search without results | `warning` | بدون نتائج / No results |
| Sold out · running out, on the overview | `danger` · `warning` | نفد / Sold out · باقي {n} / {n} left |
| Deleted product or category in a report | `neutral` | محذوف / Deleted |
| Rise · fall · no change, in a `StatTile` | `success` · `danger` · `ink-muted`, each with its own sign | +١٢٪ · −٣٪ · بدون تغيير |
| Delivered · expected, in the chart | `secondary` · `accent-soft` with an outline in `accent-text` | تم توصيلها / Delivered · متوقعة / Expected |

## Words

**What it is called.** "المبيعات" is revenue, as in the coupons (012): what customers paid for the pieces they kept, after discounts and without delivery. It is never the number of pieces, which is "القطع". "تم توصيلها" and "متوقعة" say which of the two revenues is meant. "العميلة" is one customer, "العملاء" the section, as in the menu. "محظورة" is blocked; "موقوفة" is not used, because the admins' own accounts have it. English: "revenue", "pieces", "customer", "blocked".

**Where the design says something else.** The image has Egyptian dialect and sample names. The dashboard has used simple standard Arabic since 011, and some words were decided later, so these replace the ones in the image:

| In the image | Here | Why |
|---|---|---|
| قيد المراجعة, جاري التجهيز, تم الشحن | بانتظار التأكيد, قيد التجهيز, خرج للتوصيل | the statuses of 011 |
| مبيعات اليوم | مبيعات تم توصيلها | there are two revenues, and the period can change |
| الأكثر مبيعاً | أعلى المنتجات مبيعاً | "الأكثر مبيعاً" in the menu is the list that the staff arrange themselves (004) |
| المبيعات · الإيراد, above the products | القطع · المبيعات | "المبيعات" is money since 012 |
| عن امبارح · عن الأسبوع اللي فات | عن أمس في نفس الوقت · عن الأيام السبعة السابقة | standard Arabic, and today is compared only up to now |

### Overview

| Where | Arabic | English |
|---|---|---|
| Greeting, until 12 noon and after it, in Cairo, with the first word of the admin's name | صباح الخير، {name} · مساء الخير، {name} | Good morning, {name} · Hello, {name} |
| Under it | the date of today, in words | the same |
| Last update | آخر تحديث {time} | Last updated {time} |
| Periods, with their label | الفترة: اليوم · آخر ٧ أيام · آخر ٣٠ يوماً · هذا الشهر · أيام محددة | Period: Today · Last 7 days · Last 30 days · This month · Chosen dates |
| Chosen dates | من · إلى · عرض الفترة (exist, 008) | From · To · Show dates |
| One of the days is missing | اختاري اليوم الأول واليوم الأخير. | Choose the first and the last day. |
| Backwards | اليوم الأخير قبل اليوم الأول. (exists, 008) | The last day is before the first. |
| After today | اختاري أياماً حتى اليوم فقط. | Choose dates up to today. |
| Too long | اختاري ٣٦٦ يوماً على الأكثر. | Choose at most 366 days. |

**Figures**

| Where | Arabic | English |
|---|---|---|
| Heading, spoken | أرقام الفترة | Figures of the period |
| Delivered revenue | مبيعات تم توصيلها | Delivered revenue |
| Under it | بعد الخصم، بدون الشحن والمرتجعات. (exists, 012) | After the discount, without shipping and returns. |
| Expected revenue | مبيعات متوقعة | Expected revenue |
| Under it, instead of a comparison | طلبات مؤكدة لم تصل بعد | Confirmed orders, not delivered yet |
| Orders placed | الطلبات الجديدة | Orders placed |
| Average order | متوسط الطلب (exists, 012) | Average order |
| Under it | للطلبات التي تم توصيلها | Of delivered orders |
| New customers | عميلات جديدات | New customers |
| Difference of an amount · of a number | ‎+١٢٪ عن {before} · ‎+٥ عن {before} | +12% vs {before} · +5 vs {before} |
| The same, spoken | زيادة ١٢٪ عن {before} · انخفاض ٣٪ عن {before} | Up 12% from {before} · Down 3% from {before} |
| No difference | بدون تغيير عن {before} | No change from {before} |
| Nothing in the period before, for an amount | لا توجد مبيعات سابقة للمقارنة | No earlier revenue to compare with |
| {before}: today | أمس في نفس الوقت | yesterday at this time |
| {before}: last 7 · last 30 | الأيام السبعة السابقة · الأيام الثلاثين السابقة | the 7 days before · the 30 days before |
| {before}: this month | نفس الأيام من الشهر الماضي | the same days last month |
| {before}: chosen dates | الفترة السابقة | the period before |
| Under the figures, when the comparison stops at this time of day and the period is not "today" | اليوم لم ينتهِ بعد، لذلك تتوقف المقارنة عند نفس الوقت. | Today is not over, so the comparison stops at the same time of day. |

An amount differs in percent, a number of orders or customers in numbers, as in the design.

**Cards**

| Where | Arabic | English |
|---|---|---|
| Orders by status | الطلبات حسب الحالة · كل الطلبات | Orders by status · All orders |
| Under it | الآن، مهما كانت الفترة | Right now, whatever the period |
| A tile, spoken | {status}: {n}، عرض الطلبات | {status}: {n}, show the orders |
| Chart, in days · in months | المبيعات كل يوم · المبيعات كل شهر | Revenue per day · Revenue per month |
| Under it | من {from} إلى {to} | {from} to {to} |
| Under it, for a period under 14 days | ١٤ يوماً حتى {to} | The 14 days up to {to} |
| Legend, and columns of the hidden table | تم توصيلها · متوقعة | Delivered · Expected |
| Pointing at a bar | {day}: تم توصيل {delivered}، متوقع {expected} | {day}: {delivered} delivered, {expected} expected |
| No revenue | لا توجد مبيعات في هذه الأيام. | No revenue in these days. |
| Heading over what waits | يحتاج انتباهكِ | Needs your attention |
| Late orders | طلبات متأخرة ({n}) | Late orders ({n}) |
| Under it | بانتظار التأكيد منذ أكثر من ٢٤ ساعة | Waiting to be confirmed for more than 24 hours |
| Its link | كل الطلبات المتأخرة | All late orders |
| Low stock | المخزون القليل ({n}) | Low stock ({n}) |
| Its link | كل المخزون القليل | All low stock |
| Nothing low | كل المتغيرات المعروضة فيها مخزون كافٍ. (exists, 004) | Every variant on sale has enough stock. |
| Reviews | تقييمات بانتظار المراجعة ({n}) · مراجعة التقييمات | Reviews waiting ({n}) · Review them |
| No reviews waiting | لا توجد تعليقات بانتظار المراجعة (exists, 013) | No comments are waiting |
| Messages | رسائل جديدة ({n}) · كل الرسائل | New messages ({n}) · All messages |
| No new messages | لا توجد رسائل جديدة (exists, 014) | No new messages |
| Emails fail | the two texts of the inbox (014), with the link "فتح الرسائل" | the same, with "Open messages" |
| Top products | أعلى المنتجات مبيعاً · تقرير المنتجات | Top products · Products report |
| Its columns | المنتج · القطع · المبيعات | Product · Pieces · Revenue |
| Top searches | الأكثر بحثاً (exists, 008) · تقرير البحث | Top searches · Search report |
| A search | {n} عملية بحث | {n} searches |
| Top coupons | أعلى الكوبونات مبيعاً · تقرير الكوبونات | Top coupons · Coupons report |
| Its columns | الكوبون · الطلبات · الخصم الممنوح · المبيعات | Coupon · Orders · Discount given · Revenue |
| A batch of codes | {code} وأكواد أخرى | {code} and other codes |
| No products, no coupons | لا توجد طلبات تم توصيلها في هذه الفترة. · لا توجد طلبات بكوبون تم توصيلها في هذه الفترة. | No orders were delivered in this period. · No orders with a coupon were delivered in this period. |
| No searches | لا توجد عمليات بحث في هذه الفترة. (exists, 008) | No searches in these dates. |

The text for a brand email that is not set stays as it is since 003. Order staff see the greeting, the period, "الطلبات الجديدة", the orders by status and the late orders.

### Customers

| Where | Arabic | English |
|---|---|---|
| Title | العملاء | Customers |
| Under it | كل من لديها حساب في المتجر. من حذفت حسابها لا تظهر هنا. | Everyone with an account in the shop. Whoever deleted her account is not here. |
| Search | ابحثي بالاسم، أو بالموبايل أو البريد كاملاً | Search by name, or by the whole mobile number or email |
| Filters, with their label | تصفية العملاء | Filter customers |
| Gender | النوع: الكل · أنثى · ذكر | Gender: All · Female · Male |
| Age | العمر من · إلى | Age from · to |
| Age backwards | العمر الأكبر أقل من العمر الأصغر. | The highest age is below the lowest. |
| Orders | الطلبات: الكل · لديها طلبات · بدون طلبات | Orders: All · Has orders · No orders |
| Account | الحساب: الكل · محظورة · غير محظورة | Account: All · Blocked · Not blocked |
| Registration | تاريخ التسجيل من · إلى | Registered from · to |
| Clear | مسح الفلاتر (exists) | Clear filters |
| Order of the list | الترتيب: الأحدث تسجيلاً · الاسم · الأكثر طلبات · الأعلى مشتريات · أحدث طلب | Sort by: Newest · Name · Most orders · Most spent · Latest order |
| Columns | الاسم · الهاتف · الطلبات · إجمالي المشتريات · آخر طلب · تاريخ التسجيل | Name · Phone · Orders · Total spent · Last order · Registered |
| Under the list | الطلبات تشمل الملغية والمرتجعة. إجمالي المشتريات لما تم توصيله فقط، بعد الخصم وبدون الشحن والمرتجعات. | Orders include cancelled and returned ones. Total spent is only what was delivered, after discounts, without shipping and returns. |
| Nobody yet · nobody found | لا توجد عميلات مسجّلات بعد · لا توجد عميلات مطابقات | No customers yet · No matching customers |

**The file of customers (Owner)**

| Where | Arabic | English |
|---|---|---|
| Button | تصدير CSV (exists) | Export CSV |
| Title of the note | قبل تنزيل بيانات العميلات | Before you download customer data |
| Text | العميلات لم يوافقن على رسائل تسويقية عند التسجيل. استخدمي الملف لخدمتهن فقط، واحفظيه في مكان آمن. | Customers did not agree to marketing messages when they registered. Use the file only to serve them, and keep it somewhere safe. |
| Under it | في الملف {n} عميلة، حسب البحث والفلاتر الحالية. | The file has {n} customers, by the current search and filters. |
| Buttons | تنزيل الملف · إلغاء | Download file · Cancel |
| `EXPORT_TOO_LARGE` | يتسع الملف لـ١٠٬٠٠٠ عميلة، والنتائج أكثر. ضيّقي البحث أو الفلاتر. | A file has room for 10,000 customers, and there are more. Narrow the search or the filters. |

**The search of order staff**

| Where | Arabic | English |
|---|---|---|
| Under the title | ابحثي عن عميلة لعرض بيانات التواصل والطلبات والرسائل. | Find a customer to see her contact details, orders and messages. |
| Search | ابحثي بالاسم أو برقم الموبايل كاملاً (exists, 012) | Search by name or the whole mobile number |
| Before she types | اكتبي الاسم أو رقم الموبايل كاملاً. | Type a name or the whole mobile number. |
| Nobody found | لا توجد عميلة بهذا الاسم أو الرقم. | There is no customer with this name or number. |
| 10 found | تظهر ١٠ نتائج على الأكثر. لنتائج أدق اكتبي الاسم كاملاً أو رقم الموبايل. | At most 10 are shown. Type the full name or the mobile number to find her sooner. |

### One customer

| Where | Arabic | English |
|---|---|---|
| Title | {name} | {name} |
| Buttons | واتساب العميلة (exists, 011) · اتصال (exists, 014) · حظر العميلة | Customer WhatsApp · Call · Block customer |
| Cards | الأرقام · البيانات · العناوين · الطلبات · الرسائل · التقييمات · الكوبونات | Figures · Details · Addresses · Orders · Messages · Reviews · Coupons |
| Figures | كل الطلبات · تم توصيلها · ملغية · مرتجعة · إجمالي المشتريات | All orders · Delivered · Cancelled · Returned · Total spent |
| Details | الهاتف · البريد الإلكتروني · النوع · تاريخ الميلاد · لغة الموقع · تاريخ التسجيل · آخر دخول | Phone · Email · Gender · Date of birth · Site language · Registered · Last sign-in |
| No email | لم تضف بريداً | She gave none |
| Default address | العنوان الأساسي (exists, 010) | Default address |
| Nothing in a card | لا توجد عناوين محفوظة · لم تطلب بعد · لا توجد رسائل منها · لا توجد تقييمات منها · لم تستخدم أي كوبون | No saved addresses · No orders yet · No messages from her · No reviews from her · No coupons used |
| Under the messages | رسائل حسابها والرسائل التي أُرسلت برقم هاتفها. | Messages of her account and those sent with her phone number. |
| Coupons, columns | الكود · الطلب · التاريخ · حالة الطلب · الخصم | Code · Order · Date · Order status · Discount |
| More of a card | عرض المزيد | Show more |
| `CUSTOMER_NOT_FOUND` | هذه العميلة غير موجودة، أو حذفت حسابها. | This customer does not exist, or she deleted her account. |

### Blocking

| Where | Arabic | English |
|---|---|---|
| Title of the dialog | حظر {name}؟ | Block {name}? |
| What it does | تخرج من حسابها فوراً على كل أجهزتها، ولا يمكنها الدخول أو الطلب. | She is signed out on all her devices at once, and can’t sign in or order. |
| | طلباتها وتقييماتها تبقى كما هي. | Her orders and reviews stay as they are. |
| | لا يصلها سبب الحظر. نطلب منها فقط أن تتواصل معنا. | She is not told the reason, only asked to contact us. |
| She has open orders | لديها {n} طلبات مفتوحة، وتستمر كما هي. لإلغاء طلب، افتحي صفحته. | She has {n} open orders, and they go on. To cancel one, open its page. |
| Reason | سبب الحظر · {used} من ٣٠٠ حرف | Reason for the block · {used} of 300 characters |
| Under it | يظهر للمالك والمديرين فقط. | Only the Owner and Managers see it. |
| Too short · too long | اكتبي ٣ أحرف على الأقل. · السبب أطول من ٣٠٠ حرف. اختصريه قليلاً. | Write at least 3 characters. · The reason is longer than 300 characters. Shorten it a little. |
| Buttons | حظر العميلة · إلغاء | Block customer · Cancel |
| Done | تم حظر العميلة | Customer blocked |
| On her page | هذه العميلة محظورة | This customer is blocked |
| Under it, Owner and Managers | السبب: {reason} · بواسطة {admin}، {date} | Reason: {reason} · By {admin}, {date} |
| Under it, order staff | لا يمكنها الدخول أو الطلب. طلباتها المفتوحة تستمر كما هي. | She can’t sign in or order. Her open orders go on as they are. |
| Unblock, button and title | إلغاء الحظر · إلغاء حظر {name}؟ | Unblock · Unblock {name}? |
| What it does | يمكنها الدخول والطلب من جديد، برمز جديد على واتساب. يُمحى سبب الحظر. | She can sign in and order again, with a new code on WhatsApp. The reason is erased. |
| Buttons | إلغاء الحظر · رجوع | Unblock · Go back |
| Done | تم إلغاء الحظر | Customer unblocked |
| `CUSTOMER_BLOCK_CHANGED` | غيّر أحد المسؤولين حالة هذه العميلة قبلكِ. هذه حالتها الآن. | Another admin changed this customer before you. This is her state now. |

The second button of the unblock dialog is "رجوع", because "إلغاء" beside "إلغاء الحظر" could mean either. What she reads herself stays as in 010 and 011: "لا يمكن الدخول بهذا الحساب. تواصلي معنا لنساعدكِ."

### Reports

| Where | Arabic | English |
|---|---|---|
| Menu and title | التقارير | Reports |
| Tabs | المبيعات · الأقسام · المنتجات · المحافظات · الكوبونات · الإلغاء والإرجاع | Sales · Categories · Products · Governorates · Coupons · Cancellations and returns |
| Last row | الإجمالي | Total |
| No delivered orders | لا توجد طلبات تم توصيلها في هذه الفترة. | No orders were delivered in this period. |
| Button | تصدير CSV (exists) | Export CSV |
| `EXPORT_TOO_LARGE` | يتسع الملف لـ١٠٬٠٠٠ صف، وهذا التقرير أطول. اختاري فترة أقصر. | A file has room for 10,000 rows, and this report has more. Choose a shorter period. |

| Report | The sentence that says what it counts | In English |
|---|---|---|
| Sales | المبيعات بيوم التوصيل، بعد الخصم وبدون الشحن والمرتجعات. وبإضافة رسوم التوصيل تساوي المبلغ المحصّل. الطلبات الجديدة بيوم الطلب. | Revenue counts on the day of delivery, after discounts, without shipping and returns. With the delivery fees it is the cash collected. Orders placed count on the day of the order. |
| Categories | القطع التي وصلت ولم تُرجع، في القسم الذي يوجد فيه المنتج الآن. القسم الرئيسي يشمل أقسامه الفرعية. | Pieces delivered and not returned, in the category each product is in now. A main category includes its sub-categories. |
| Products | القطع التي وصلت ولم تُرجع، الأعلى مبيعاً أولاً. المنتج المحذوف يبقى هنا باسمه الأخير. | Pieces delivered and not returned, highest revenue first. A deleted product stays here with its last name. |
| Governorates | الطلبات التي تم توصيلها، حسب محافظة التوصيل. | Delivered orders, by the governorate they went to. |
| Coupons | الطلبات التي تم توصيلها في هذه الفترة. تقرير كل كوبون يحسب أيضاً الطلبات التي لم تصل بعد، بيوم الطلب. | Orders delivered in this period. A coupon’s own report also counts orders still on their way, on the day of the order. |
| Cancellations and returns | الطلبات الجديدة في هذه الفترة، وما حدث لها حتى الآن. | The orders placed in this period, and what became of them so far. |
| The report of one coupon (012), new | يحسب الطلبات بيوم الطلب، حتى التي لم تصل بعد. «التقارير» تحسب ما تم توصيله فقط. | Counts orders on the day they were placed, also those still on their way. “Reports” counts only what was delivered. |

| Columns | Arabic | English |
|---|---|---|
| Sales, rows by | عرض حسب: اليوم · الأسبوع · الشهر | Show by: Day · Week · Month |
| Under it, for weeks | يبدأ الأسبوع يوم السبت. | A week starts on Saturday. |
| Sales | اليوم (الأسبوع، الشهر) · الطلبات الجديدة · تم توصيلها · المبيعات · الخصم · رسوم التوصيل · المبلغ المحصّل | Day (Week, Month) · Orders placed · Delivered · Revenue · Discounts · Delivery fees · Cash collected |
| Categories · products | القسم · القطع · المبيعات — المنتج · القطع · المبيعات | Category · Pieces · Revenue — Product · Pieces · Revenue |
| Governorates | المحافظة · الطلبات · المبيعات · رسوم التوصيل | Governorate · Orders · Revenue · Delivery fees |
| Coupons | الكوبون · الطلبات · الخصم · شحن مجاني · المبيعات | Coupon · Orders · Discount · Free shipping · Revenue |
| The row without a coupon | بدون كوبون | No coupon |

| Cancellations and returns | Arabic | English |
|---|---|---|
| Figures | الطلبات الجديدة · ما زالت مفتوحة · تم توصيلها · ملغية · مرتجعة بالكامل · قيمة القطع المرتجعة | Orders placed · Still open · Delivered · Cancelled · Returned as a whole · Value of returned pieces |
| Cancellation rate, and what it is of | نسبة الإلغاء، من كل الطلبات الجديدة | Cancellation rate, of all orders placed |
| Return rate, and what it is of | نسبة الإرجاع، من الطلبات التي وصلت أو رجعت بالكامل | Return rate, of orders that were delivered or came back as a whole |
| Nothing to divide by | — | — |
| Under the value | بعد الخصم، وتشمل ما رُفض عند الباب ولم يُدفع ثمنه. | After discounts, including pieces refused at the door and never paid for. |
| Some are open | {n} طلبات ما زالت مفتوحة، فقد تتغير النسب. | {n} orders are still open, so the rates can change. |
| Table | سبب الإلغاء · من ألغى · العدد | Cancellation reason · Cancelled by · Number |
| Who | العميلة · المتجر | Customer · Shop |
| Nothing cancelled | لا توجد طلبات ملغية في هذه الفترة. | No cancelled orders in this period. |

The reasons have the words of 011.

### Files

CSV headings are Arabic in both languages of the dashboard, as in the existing files (EGP after an amount). A file has no total row, or a sum in the spreadsheet would count everything twice.

| File | Columns |
|---|---|
| Customers | الاسم · الهاتف · البريد الإلكتروني · عدد الطلبات · إجمالي المشتريات (EGP) · آخر طلب · تاريخ التسجيل · محظورة (نعم أو لا) |
| Sales | من · إلى · الطلبات الجديدة · تم توصيلها · المبيعات (EGP) · الخصم (EGP) · رسوم التوصيل (EGP) · المبلغ المحصّل (EGP) |
| Categories | القسم الرئيسي · القسم الفرعي · القطع · المبيعات (EGP). A main category has a row only for products that are directly in it |
| Products | المنتج · القطع · المبيعات (EGP) |
| Governorates | المحافظة · الطلبات · المبيعات (EGP) · رسوم التوصيل (EGP) |
| Coupons | الكوبون · الطلبات · الخصم (EGP) · شحن مجاني (EGP) · المبيعات (EGP) |
| Cancellations and returns | البيان · العدد · القيمة (EGP), one row per figure and per reason, such as «سبب الإلغاء: عدم الرد (المتجر)». The rates are not in it |

### Search from the top bar

| Where | Arabic | English |
|---|---|---|
| The box | بحث عن طلب أو منتج أو عميلة (exists) | Search orders, products or customers |
| Title | نتائج البحث | Search results |
| Under it | نتائج «{text}» | Results for “{text}” |
| Groups | الطلبات ({n}) · العملاء · المنتجات ({n}) | Orders ({n}) · Customers · Products ({n}) |
| All of a group, and back | كل الطلبات المطابقة · كل المنتجات المطابقة · العودة إلى كل النتائج | All matching orders · All matching products · Back to all results |
| More than 5 customers | تظهر أول ٥ عميلات. لنتائج أدق اكتبي الاسم كاملاً أو رقم الموبايل. | The first 5 customers are shown. Type the full name or the mobile number to find her sooner. |
| Nothing in one group | لا توجد طلبات مطابقة (exists) · لا توجد عميلات مطابقات · لا توجد منتجات مطابقة | No matching orders · No matching customers · No matching products |
| Nothing at all | لا توجد نتائج لـ«{text}». ابحثي برقم الطلب، أو رقم الموبايل كاملاً، أو الاسم، أو اسم المنتج أو كوده. | Nothing found for “{text}”. Search by order number, whole mobile number, name, or a product’s name or code. |
| Empty box, and after a reload | اكتبي في مربع البحث رقم طلب، أو رقم موبايل، أو اسماً، أو منتجاً. | Type an order number, a mobile number, a name or a product in the search box. |

### Menu and audit log

| Where | Arabic | English |
|---|---|---|
| Orders in the menu, spoken | {n} طلبات بانتظار التأكيد | {n} pending orders |
| Actions | حظر عميلة · إلغاء حظر عميلة · تم تصدير العملاء · تم تصدير تقرير | Customer blocked · Customer unblocked · Customers exported · Report exported |
| Items | عميلة · تقرير | Customer · Report |
| Fields | عدد الصفوف · التقرير · من تاريخ · إلى تاريخ · عرض حسب | Rows · Report · From · To · Show by |

The audit log names no customer, only her number in the database, and never says why she was blocked or what was searched before a file.

Numbers take the plural forms of the language (طلب واحد، طلبان، ٣ طلبات، ١١ طلباً، ١٠٠ طلب; عملية بحث واحدة، عمليتا بحث، ٣ عمليات بحث، ١١ عملية بحث; عميلة واحدة، عميلتان، ٣ عميلات، ١١ عميلة); the tables show one of them.

## Approvals

Andrew approves from screenshots in T071: Arabic, light, mobile and desktop where it applies, scale 0.5. 015 is not finished without this.

| What | Status |
|---|---|
| The words on this page | Approved by Andrew, 2026-12-26 |
| Overview as Owner, and as order staff | Approved by Andrew, 2026-12-27 |
| Customers list, the note before the file, the search of order staff | Approved by Andrew, 2026-12-27 |
| One customer, blocked and not blocked; the block dialog | Approved by Andrew, 2026-12-27 |
| Orders list and order page with a blocked customer | Approved by Andrew, 2026-12-27 |
| Six reports, and the new sentence on a coupon's own report | Approved by Andrew, 2026-12-27 |
| Search page | Approved by Andrew, 2026-12-27 |
