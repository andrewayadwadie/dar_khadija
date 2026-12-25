# Designs for 013-reviews-moderation

013 has no Claude Design image. Its screens use the exception of constitution principle V (1.1.0), as the [spec](../../../specs/013-reviews-moderation/spec.md#assumptions) says: they are built only from design-system parts, any part the system lacks goes into [`docs/03-design-system.md`](../../03-design-system.md) and the gallery first, and Andrew approves the screens from screenshots (T055).

Do not open a design image for this feature. How each screen behaves is in [plan.md](../../../specs/013-reviews-moderation/plan.md#frontend-design), Frontend design; this page says what it is built from and which words it uses. Arabic light first; dark follows the tokens.

## New screens and sections

| Screen | Existing parts | New parts | Task |
|---|---|---|---|
| Rating block on the product page, `#rate` | heading-2 as in `SimilarProducts` (007), `Rating`, outline and secondary `Button`, `TextArea`, `Alert`, skeleton, `Modal` for deleting | `StarInput`, `RatingBars` | T021, T023 |
| Home section "آراء عملائنا" | `ReviewsCarousel` and `HomeSection` (005) with `ReviewCard`: the carousel's card (`Rating`, the comment, the name) with a `success` `Badge`, the date and the product's name as a link | none | T048 |
| `/reviews` | `Breadcrumbs`, heading-1, `Rating`, `Chip`s as links as the quick filters (006), `ReviewCard` in one, two and three columns, outline `Button` for Load more, `EmptyState` | none | T049 |
| My reviews, `/account/reviews` | the account frame, cards and empty panel of the orders list (011), `Rating`, `Badge`, `Modal` | none | T052 |
| Reviews inbox in the dashboard, `/reviews` | `PageHeader`, `Chip`s with counts as in the orders list, `Select`, `SearchPicker` (012) for one product, `Checkbox`, `DataTable` with selection, the dark bulk bar and its result as in the products list (004), `Rating`, `Badge` | none | T041 |
| Review drawer in the dashboard | `Drawer`, `Rating`, `Badge`, `Button`s, the switch in a row of `Categories` (004), `TextArea`, the conflict message with a reload button of the orders | none | T042 |

## What changes on existing screens

| Screen | Before | After | Task |
|---|---|---|---|
| Her delivered order | lines and totals | a card "قيّمي مشترياتكِ" under the lines: picture, name, and the link or her stars | T032 |
| Account links | profile, orders, favourites, addresses | "تقييماتي" after the orders | T052 |
| Deleting the account | the warning names details, addresses, bag and favourites | it also names comments, and says that the stars stay | T030 |
| Footer, "تسوّقي" | new in, best sellers, favourites | "آراء عملائنا" after the best sellers | T049 |
| Dashboard menu, "التقييمات" | the name only | the number of pending reviews at the end of the entry, as a `warning` `Badge`; nothing at 0 | T043 |
| Home sections in the settings | "التعليقات المعتمدة فقط" | which reviews come first | T043 |
| Audit log | no reviews | the entity "تقييم" and its fields | T043 |

No screen gets a second primary button. On the product page "أضيفي إلى الحقيبة" keeps it, so "إرسال التقييم" is secondary. In the review drawer "اعتماد" is the primary one.

## Rating block

| State | What she sees |
|---|---|
| Closed | the title, from 3 ratings on the average with `RatingBars`, below 3 one line of text, and the button "قيّمي المنتج" |
| Loading | a skeleton with the form's height in the place of the button |
| Form | `StarInput`, the comment with its counter, the line that says how it is signed, "إرسال التقييم" and "إلغاء" |
| Refused | the text under its field, or above the buttons when it belongs to no field, in `danger` with its icon. The stars and the comment stay |
| Thanks | a `success` `Alert` that takes the focus, her stars, and what happens to her comment |
| Already rated | her stars, her comment, its state, "تعديل" and "حذف" |

The title and the figures appear like every section. The form and the thanks fade in. The figures above never animate.

## New design-system parts

Both go into `packages/ui`, docs/03 and the gallery, in light, dark, Arabic and English, before a page uses them (T021).

- **`StarInput`**: choosing 1 to 5 stars. Five radio buttons drawn as 32px stars in 44px targets. The first star stands at the reading start, so on the right in Arabic, as in `Rating`; every star up to the chosen one is filled in `warning`, the others are `line-strong`. Under the pointer the stars fill up to it. The arrow keys move the way they point, as in `SegmentedControl`. The chosen number is also written beside the stars, so colour is never the only sign. An error stands under it like under a field.
- **`RatingBars`**: how many gave 5, 4, 3, 2 and 1 stars. Five rows, the 5 first: the number with one star, a 6px bar in `warning` on a `line` base that grows from the reading start, and how many. Screen readers hear one sentence for each row.

## Status colours

The tones of `Badge`, always with the word.

| Status | Tone | Staff read | She reads in My reviews |
|---|---|---|---|
| Pending | `warning` | بانتظار المراجعة / Pending | قيد المراجعة / Under review |
| Approved | `success` | معتمد / Approved | منشور / Published |
| Declined | `neutral` | مرفوض / Declined | غير منشور / Not published |
| Without a comment, counted | none | بدون تعليق / No comment | no badge, only her stars |
| Featured | `brand` | مميّز / Featured | not shown |

"غير منشور" and not "مرفوض": she learns that it is not on the site, not a judgement. Declined is `neutral` for the staff too, because it is a normal decision and not an error.

## Words

**What it is called.** "تقييم" is the whole thing, stars with or without a text; "تعليق" is only the text. "آراء" is used for the approved ones that shoppers read. English: "review" for all three, "rating" where only the stars are meant, "comment" for the text.

### On the product page

| Where | Arabic | English |
|---|---|---|
| Title of the block | تقييم المنتج | Ratings |
| Under the title, from 3 ratings on | {average} من ٥ · {n} تقييماً | {average} out of 5 · {n} ratings |
| Under the title, below 3 | كوني من أوائل من يقيّم هذا المنتج. | Be among the first to rate this product. |
| A row of the bars, spoken | ٥ نجوم: ١٢ تقييماً | 5 stars: 12 ratings |
| Button | قيّمي المنتج | Rate this product |
| The buttons "تعديل" and "حذف" of her own rating, spoken | تعديل تقييمكِ · حذف التقييم | Change your rating · Delete review |
| Loading | جارٍ فتح التقييم | Opening the rating form |
| Loading failed | تعذّر فتح التقييم. تحققي من اتصالكِ وحاولي مرة أخرى. | We couldn’t open the rating form. Check your connection and try again. |
| Stars, label | تقييمكِ | Your rating |
| Stars, names | نجمة واحدة · نجمتان · ٣ نجوم · ٤ نجوم · ٥ نجوم | 1 star · 2 stars · 3 stars · 4 stars · 5 stars |
| Comment, label | تعليقكِ (اختياري) | Your comment (optional) |
| Counter | {used} من ١٬٠٠٠ حرف | {used} of 1,000 characters |
| Signature | يظهر تعليقكِ باسم {name} في «آراء عملائنا» بعد مراجعته. | Your comment appears as {name} in “What our customers say” once we have checked it. |
| Signature, a guest's first review | يظهر تعليقكِ باسم مثل «عميلة ٠٠٤٢» في «آراء عملائنا» بعد مراجعته. | Your comment appears under a name like “Customer 0042” in “What our customers say” once we have checked it. |
| Buttons | إرسال التقييم · إلغاء | Send rating · Cancel |
| Buttons, changing | حفظ التغيير · إلغاء | Save change · Cancel |
| Thanks | شكراً لتقييمكِ | Thanks for your rating |
| After it, with a comment | نجومكِ محسوبة الآن، ويظهر تعليقكِ بعد مراجعته. | Your stars count now. Your comment appears once we have checked it. |
| After it, stars only | نجومكِ محسوبة الآن. | Your stars count now. |
| Added while the product has fewer than 3 | تظهر نجوم المنتج بعد ٣ تقييمات. | The product’s stars show from 3 ratings on. |
| Deleting, button | حذف | Delete |
| Deleting, dialog title | حذف التقييم | Delete review |
| Deleting, question | هل تريدين حذف تقييمكِ؟ تُزال نجومكِ وتعليقكِ من الموقع، ولا يمكن استرجاعهما. | Do you want to delete your review? Your stars and comment leave the site, and you can’t bring them back. |
| Deleting, confirm | احذفي التقييم | Delete review |
| Deleted | تم حذف تقييمكِ | Your review was deleted |

| Refusal | Arabic | English |
|---|---|---|
| No stars chosen | اختاري عدد النجوم أولاً. | Choose a number of stars first. |
| `REVIEW_COMMENT_HAS_LINK` | لا يمكن نشر روابط أو عناوين بريد إلكتروني. احذفيها من التعليق ثم أرسليه مرة أخرى. | Links and email addresses can’t be published. Take them out of your comment, then send it again. |
| Comment too long | التعليق أطول من ١٬٠٠٠ حرف. اختصريه قليلاً. | Your comment is longer than 1,000 characters. Shorten it a little. |
| `RATE_LIMITED`, minutes | تقييمات كثيرة في وقت قصير. حاولي مرة أخرى بعد {n} دقيقة. | Too many ratings in a short time. Try again in {n} minutes. |
| `RATE_LIMITED`, from an hour on | تقييمات كثيرة في وقت قصير. حاولي مرة أخرى بعد {n} ساعة. | Too many ratings in a short time. Try again in {n} hours. |
| `PRODUCT_NOT_FOUND` | هذا المنتج لم يعد معروضاً، لذلك لا يمكن تقييمه. | This product is no longer in the shop, so it can’t be rated. |
| Cookies are off | التقييم يحتاج إلى ملفات تعريف الارتباط. فعّليها في متصفحكِ ثم حاولي مرة أخرى. | Rating needs cookies. Turn them on in your browser, then try again. |
| Anything else | تعذّر إرسال تقييمكِ. تحققي من اتصالكِ وحاولي مرة أخرى. | We couldn’t send your rating. Check your connection and try again. |

`RATE_LIMITED` speaks of the ratings, not of her: the limit may have been reached by others on the same mobile network.

### Home and `/reviews`

| Where | Arabic | English |
|---|---|---|
| Title, both, and the footer link | آراء عملائنا | What our customers say |
| Badge on a card | شراء موثّق | Verified purchase |
| Product link on a card, spoken | المنتج: {name} | Product: {name} |
| Overall figure, from 3 ratings on | {average} من ٥ · من {n} تقييماً لكل المنتجات | {average} out of 5 · from {n} ratings of all products |
| Star filter, label | تصفية بعدد النجوم | Filter by stars |
| Star filter | الكل · ٥ نجوم · ٤ نجوم · ٣ نجوم · نجمتان · نجمة واحدة | All · 5 stars · 4 stars · 3 stars · 2 stars · 1 star |
| Load more | اعرضي آراء أكثر | Load more reviews |
| Loading more, spoken | جارٍ تحميل آراء أكثر | Loading more reviews |
| Load more failed | تعذّر تحميل آراء أكثر. تحققي من اتصالكِ وحاولي مرة أخرى. | We couldn’t load more reviews. Check your connection and try again. |
| Page failed | تعذّر تحميل الآراء. تحققي من اتصالكِ وحاولي مرة أخرى. | We couldn’t load the reviews. Check your connection and try again. |
| Nothing yet | لا توجد آراء منشورة بعد | No reviews yet |
| Under it, with the button | تصفّحي القطع، وقيّمي ما يعجبكِ من صفحة المنتج. · تصفّحي الجديد | Have a look around, and rate what you like on its page. · See what’s new |
| Nothing with these stars | لا توجد آراء بهذا العدد من النجوم · عرض كل الآراء | No reviews with this many stars · Show all reviews |
| Description for search engines | آراء عميلات دار خديجة في قطعنا، بالنجوم وبكلماتهن. | Dar Khadija customers on our pieces, in stars and in their own words. |

### In her account

| Where | Arabic | English |
|---|---|---|
| Card on a delivered order | قيّمي مشترياتكِ | Rate what you bought |
| Link in it, spoken with the name | قيّمي المنتج · قيّمي {name} | Rate this product · Rate {name} |
| Already rated, spoken with the name | تعديل · تعديل تقييم {name} | Change · Change your rating of {name} |
| Tab and title | تقييماتي | My reviews |
| Day | أُرسل في {date} | Sent on {date} |
| Product no longer in the shop | هذا المنتج لم يعد معروضاً. | This product is no longer in the shop. |
| Row buttons | تعديل · حذف | Change · Delete |
| Empty | لا توجد تقييمات بعد | No reviews yet |
| Under it, with the button | قيّمي قطعة من صفحتها، وستجدين تقييمكِ هنا. · تصفّحي الجديد | Rate a piece on its page, and you’ll find your review here. · See what’s new |
| Loading | جارٍ تحميل تقييماتكِ | Loading your reviews |
| Loading failed | تعذّر تحميل تقييماتكِ. تحققي من اتصالكِ وحاولي مرة أخرى. | We couldn’t load your reviews. Check your connection and try again. |
| Row button Delete, spoken | حذف تقييم {name} | Delete your review of {name} |
| Load more | اعرضي تقييمات أكثر | Load more reviews |
| Load more failed | تعذّر تحميل تقييمات أكثر. تحققي من اتصالكِ وحاولي مرة أخرى. | We couldn’t load more reviews. Check your connection and try again. |
| Deleting failed | تعذّر حذف التقييم. تحققي من اتصالكِ وحاولي مرة أخرى. | We couldn’t delete the review. Check your connection and try again. |
| Warning before deleting the account | نمحو بياناتكِ وعناوينكِ وحقيبتكِ ومفضلتكِ وتعليقاتكِ فوراً، ولا يمكن استرجاعها. تبقى نجوم تقييماتكِ بدون اسمكِ. وتخرج كل أجهزتكِ من الحساب. | We erase your details, addresses, bag, favourites and comments at once, and they can’t be brought back. The stars you gave stay, without your name. All your devices are signed out. |

### In the dashboard

| Where | Arabic | English |
|---|---|---|
| Title | التقييمات | Reviews |
| Under it | التعليق لا يظهر في الموقع قبل اعتماده. النجوم محسوبة من لحظة الإرسال. | A comment is not on the site until it is approved. Stars count as soon as they are sent. |
| Status chips | بانتظار المراجعة · معتمد · مرفوض · الكل | Pending · Approved · Declined · All |
| Filters | كل النجوم · المنتج · بتعليق فقط | All stars · Product · With a comment only |
| Columns | المنتج · التقييم · الاسم · التاريخ · الحالة | Product · Review · Name · Date · Status |
| Row without a comment | بدون تعليق | No comment |
| Name after a deleted account | حساب محذوف | Deleted account |
| Product, hidden or deleted | غير معروض · منتج محذوف | Not in the shop · Deleted product |
| Decisions, in the bar and the drawer | اعتماد · رفض · إعادة للمراجعة | Approve · Decline · Back to pending |
| Selected | تقييم واحد محدد · تقييمان محددان · {n} تقييمات محددة | 1 review selected · {n} reviews selected |
| Result | تم اعتماد {n} تقييمات. · تم رفض {n} تقييمات. · عاد {n} تقييمات للمراجعة. | {n} reviews approved. · {n} reviews declined. · {n} reviews are pending again. |
| Left out | {n} تقييمات لم تتغيّر: | {n} reviews were not changed: |
| `REVIEW_CHANGED` | غيّرته صاحبته بعد فتح القائمة. اقرئيه مرة أخرى قبل القرار. | she changed it after you opened the list. Read it again before you decide |
| `REVIEW_NOT_FOUND` | حذفته صاحبته. | she deleted it |
| `REVIEW_HAS_NO_COMMENT` | بدون تعليق، فلا يوجد ما يُراجع. | it has no comment, so there is nothing to check |
| Nothing pending | لا توجد تعليقات بانتظار المراجعة | No comments are waiting |
| Nothing found | لا توجد تقييمات مطابقة | No matching reviews |
| Read-only | يمكنكِ عرض التقييمات فقط. | You have view-only access to reviews. |
| Drawer, title | تقييم {name} | Review by {name} |
| Drawer, last decision | القرار: {status}، {admin}، {date} | Decision: {status}, {admin}, {date} |
| Drawer, featuring | تمييز في الصفحة الرئيسية | Feature on the home page |
| Under it | تظهر التقييمات المميّزة أولاً في «آراء عملائنا». | Featured reviews come first in “What our customers say”. |
| Under it, not approved yet, and `REVIEW_NOT_APPROVED` | اعتمدي التقييم أولاً. | Approve the review first. |
| Drawer, note | ملاحظة الإدارة · تظهر هذه الملاحظة في لوحة الإدارة فقط · حفظ الملاحظة · تم حفظ الملاحظة | Admin note · This note is visible only in the dashboard · Save note · Note saved |
| Drawer, changed meanwhile | تغيّر هذا التقييم. أعيدي تحميله للاطلاع على النص الحالي قبل القرار. · إعادة تحميل التقييم | This review changed. Reload it to read the current text before you decide. · Reload review |
| Menu entry, spoken | {n} بانتظار المراجعة | {n} pending |
| Home sections in the settings | المميّزة أولاً، ثم أحدث التعليقات المعتمدة بأربع أو خمس نجوم • {count} | Featured first, then the newest approved with 4 or 5 stars • {count} |
| Audit log | تقييم · الحالة · النجوم · التعليق · الاسم · مميّز منذ · ملاحظة الإدارة | Review · Status · Stars · Comment · Name · Featured since · Admin note |

The audit log says that a comment, a name or a note changed, never what it said.

Numbers take the plural forms of the language (تقييم واحد، تقييمان، ٣ تقييمات، ١١ تقييماً); the tables show one of them.

## Approvals

Andrew approves from screenshots in T055: Arabic, light, mobile and desktop where it applies, scale 0.5. 013 is not finished without this.

| What | Status |
|---|---|
| The words on this page | Approved by Andrew, 2026-12-25 |
| Words added in Phases 6 to 9: "تم حفظ الملاحظة", "جارٍ تحميل آراء أكثر", "حذف تقييم {name}", "تعذّر تحميل تقييمات أكثر. تحققي من اتصالكِ وحاولي مرة أخرى." | Approved by Andrew from the text, 2026-12-25 |
| Rating block: closed, form, refused, thanks, already rated | Approved by Andrew, 2026-12-25 |
| Home section and `/reviews`, also empty | Approved by Andrew, 2026-12-25 |
| Delivered order with its rating card, My reviews | Approved by Andrew, 2026-12-25 |
| Reviews inbox with the bulk bar and its result, review drawer, count in the menu | Approved by Andrew, 2026-12-25 |
