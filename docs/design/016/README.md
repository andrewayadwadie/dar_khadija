# Designs for 016-notifications-seo-launch

The list of active sessions follows [`docs/design/002/light/الملف الشخصي.png`](../002/light/), with the IP address in the place of the city, which nobody knows. Open the image only for T044.

"Notify me" on the product page with its dialog, the messages in the order's history and the error pages of both apps have no design image. They use the exception of constitution principle V, as the [spec](../../../specs/016-notifications-seo-launch/spec.md#assumptions) says: they are built only from design-system parts, any part the system lacks goes into [`docs/03-design-system.md`](../../03-design-system.md) and the gallery first, and Andrew approves the screens from screenshots.

How each part behaves is in [plan.md](../../../specs/016-notifications-seo-launch/plan.md); this page says what it is built from and which words it uses. Arabic light first; dark follows the tokens.

**This page is also the list of WhatsApp texts that the Owner sends to Meta** ([below](#whatsapp-templates)). `WhatsAppTexts` in the code holds the same texts. A text that Meta has approved is changed only together with a new approval.

## New screens and parts

| Screen | Existing parts | New parts | Task |
|---|---|---|---|
| "Notify me" on the product page | the primary `Button`, `StickyActionBar`, the line under the button | none: a combination, described in docs/03 | T041 |
| Its dialog, for guests | `Modal`, on phones `Drawer`; `PhoneField` and `CodeInput` with the steps of `/login` (010) | none | T041 |
| Message in the order's history | the history list of the order page (011), `Badge`, outline `Button`, `Icon` | `OrderMessage`, on this page only | T021 |
| Error page, both apps | the layout of the 404 page (002), `Button`, `WhatsAppButton` | `ErrorScreen`, in the gallery | T057 |
| The dashboard from an unknown network | the layout of `NoAccess` (002), which became `Refused`, `Button` | none | T048 |
| Active sessions, on the profile | `SecurityCard` (002), `Badge`, ghost `Button`, `Modal`, `Skeleton` | `SessionsList`, on this page only | T044 |

## What changes on existing screens

| Screen | Before | After | Task |
|---|---|---|---|
| Colours and sizes on the product page | a sold-out one cannot be chosen | it can; it keeps its line and slash and is still read out as sold out | T040 |
| Product page with a sold-out choice | "أضيفي إلى الحقيبة" is switched off | "أبلغيني عند التوفر" stands in its place, also in the bar at the bottom; "اشتري الآن" goes away | T041 |
| Product page, when the size sells out while she adds it | "نفد هذا الخيار", her size is taken away and she is asked for another | the same words, but her size stays, and "أبلغيني عند التوفر" is there for it | T041 |
| Product cards, sold out | the link says "نبّهيني" | "أبلغيني", the same word as on the product page. In English both already say "Notify me" | T041 |
| Order page of the dashboard | the history shows steps only | under a step its message; an `Alert` on top when the newest message did not arrive | T021 |
| Audit log | — | a message sent again, a session ended | T021, T044 |

One primary button per view. On the product page "أبلغيني عند التوفر" is the one instead of "أضيفي إلى الحقيبة", never beside it. The order page keeps its next step as the primary button, so everything about messages is outline or ghost.

## States

| Part | Loading | Nothing there | Failed | Not allowed |
|---|---|---|---|---|
| "Notify me" | the button shows at once; the line "سنخبركِ…" takes its place when the answer says that she waits already | not asked for when everything of the product is in stock | the button stays, the reason below it as an `Alert` | — |
| Dialog | the button shows that it works, as on `/login` | — | the refusal under the field it belongs to, else above the button | — |
| Message in the history | comes with the order | no line at a step without a message, and none on orders from before 016 | — | order staff who may not change orders see the state without a button |
| Sessions | three rows of `Skeleton` in the final height | the current session is always there; below it "لا توجد جلسات على أجهزة أخرى." | "تعذّر تحميل البيانات" with "إعادة المحاولة" in the card | not drawn: every admin sees only her own |

The line "سنخبركِ…" has the height of the button, so nothing below it moves.

## Tones

Always with the word; colour is never the only sign.

| Message | Tone | Words |
|---|---|---|
| Waiting | `neutral` | في انتظار الإرسال / Waiting to be sent |
| Sending | `neutral` | جارٍ الإرسال / Sending |
| Sent: WhatsApp took it, no report yet | `neutral` | أُرسلت / Sent |
| Arrived | `success` | وصلت / Delivered to her phone |
| Failed | `danger` | لم تصل / Not delivered |
| Outdated | `neutral` | لم تعد مطلوبة / No longer needed |

| Session | Tone | Words |
|---|---|---|
| The one she is using | `success` | هذا الجهاز / This device |

## Words

**What it is called.** A "رسالة" on the order page is the WhatsApp message to the customer; the messages of the contact form are "الرسائل" in the menu, so on the order page it is always "رسالة واتساب". A "تنبيه" is what a shopper asks for with "أبلغيني". English: "WhatsApp message", "alert".

**Standard Arabic**, as everywhere since 010. The 404 pages of 002 keep their dialect, because their image has it.

### WhatsApp templates

Rules that Meta sets and these texts keep (read on 27 December 2026 in its [template documentation](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview)): a text neither begins nor ends with a value; a footer has at most 60 characters and no value; an order message is "utility" only without any advertising, offer or suggestion; an example is given for every value. Each template is entered twice under one name, in the languages `ar` and `en`.

`{{1}}`, `{{2}}` are the values in their order. No template has a header, a picture or an emoji, and none names her: the number may be somebody else's by now.

**Closing line** of all of them (Meta's "footer"):

| Arabic | English |
|---|---|
| لا نقرأ الردود هنا. تواصلي معنا من موقعنا. | We don’t read replies here. Contact us on our website. |

**Order messages.** Category: utility. Button: "افتحي الطلب" / "Open order", address `https://{shop}/ar/account/orders/{{1}}` and `https://{shop}/en/account/orders/{{1}}`, value: the order number. That page has the button "اسألي عنه على واتساب", which opens a chat with the shop.

| Template | Values | Arabic | English |
|---|---|---|---|
| `dk_order_placed` | order number · amount to pay | وصلنا طلبكِ رقم {{1}} في دار خديجة. المبلغ المطلوب نقداً عند الاستلام {{2}}. سنخبركِ هنا حين نؤكده. | We received your order {{1}} at Dar Khadija. Amount to pay in cash on delivery: {{2}}. We’ll message you here when we confirm it. |
| `dk_order_placed_coupon` | order number · amount to pay · discount | وصلنا طلبكِ رقم {{1}} في دار خديجة. المبلغ المطلوب نقداً عند الاستلام {{2}}، بعد خصم {{3}} بالكوبون. سنخبركِ هنا حين نؤكده. | We received your order {{1}} at Dar Khadija. Amount to pay in cash on delivery: {{2}}, after {{3}} off with your coupon. We’ll message you here when we confirm it. |
| `dk_order_confirmed` | order number | أكدنا طلبكِ رقم {{1}} من دار خديجة، وسنبدأ تجهيزه. سنخبركِ هنا حين يخرج للتوصيل. | Your order {{1}} from Dar Khadija is confirmed, and we’ll start preparing it. We’ll message you here when it is out for delivery. |
| `dk_order_shipped` | order number | خرج طلبكِ رقم {{1}} من دار خديجة للتوصيل. تجدين المبلغ المطلوب عند الاستلام في صفحة الطلب. | Your order {{1}} from Dar Khadija is out for delivery. You’ll find the amount to pay on the order page. |
| `dk_order_delivered` | order number | تم توصيل طلبكِ رقم {{1}} من دار خديجة. إن وجدتِ مشكلة في أي قطعة، فتواصلي معنا من صفحة الطلب. | Your order {{1}} from Dar Khadija was delivered. If anything is wrong with a piece, contact us from the order page. |
| `dk_order_cancelled` | order number | أُلغي طلبكِ رقم {{1}} من دار خديجة، ولا تدفعين شيئاً. إن لم تتوقعي ذلك، فتواصلي معنا من صفحة الطلب. | Your order {{1}} from Dar Khadija is cancelled, and you pay nothing. If you didn’t expect this, contact us from the order page. |

Examples for Meta: `DK-261227-4821` · `١٬٢٥٠ ج.م` / `1,250 EGP` · `١٥٠ ج.م` / `150 EGP`.

The amount and the discount are those of the order, written as the shop writes them in that language. "المبلغ المطلوب" is used and not "تدفعين", because it stays right when a coupon and free delivery leave nothing to pay. The discount is a fact about her order and no offer; if Meta still takes `dk_order_placed_coupon` for advertising, the sentence about the coupon goes, not the message.

**Back in stock.** Category: marketing, most likely. Button: "افتحي المنتج" / "View item", address `https://{shop}/ar/p/{{1}}` and `https://{shop}/en/p/{{1}}`, value: slug with colour and size.

| Template | Values | Arabic | English |
|---|---|---|---|
| `dk_back_in_stock` | product · colour and size | المنتج الذي انتظرتِه متوفر من جديد في دار خديجة: {{1}}. اللون والمقاس: {{2}}. قد تنفد الكمية مرة أخرى، ولا نحجز قطعة لكِ. هذا هو التنبيه الوحيد الذي طلبتِه. | The item you waited for is back at Dar Khadija: {{1}}. Colour and size: {{2}}. It may sell out again, and we don’t hold one for you. This is the only alert you asked for. |

Examples for Meta: `فستان سهرة ساتان` / `Satin evening dress` · `أسود، M` / `Black, M` · `satin-evening-dress?color=12&size=M`.

Of a product without a size or without a colour only the other one is named; of one with neither the second value says "مقاس واحد" / "One size", because WhatsApp refuses an empty value.

**The two of 010**, so that the list is complete:

| Template | Category | Arabic | English |
|---|---|---|---|
| the code (`WhatsApp:OtpTemplate`) | authentication, with the button that copies the code | Meta writes this text itself | the same |
| the number was changed (`WhatsApp:PhoneChangedTemplate`), sent to the old number | utility, no values, no button | تغيّر رقم الهاتف في حسابكِ على دار خديجة، ولم يعد هذا الرقم مرتبطاً به. إن لم يكن هذا بطلب منكِ، فتواصلي معنا من موقعنا في أقرب وقت. | The phone number of your Dar Khadija account was changed, and this number no longer belongs to it. If you didn’t ask for this, contact us on our website as soon as you can. |

**Still to be seen with the real account** (T011 reads the documentation again, the Owner's first approval settles it): Meta's pages say that the value of a button stands at the end of its address, but not whether it may hold `?` and `&`. If it may not, the button of `dk_back_in_stock` opens the product without the size chosen, and colour and size stand in the text anyway. The same holds for the mark that comes back in every report: Meta describes `biz_opaque_callback_data` in its reports, but its pages (read 27 December 2026) do not show where it stands in a request that sends a message. The shop puts it at the top level, next to `to` and `type`, where a published SDK for the same API has it. The first real message settles it: if Meta refuses the request, or its report comes back without the mark, only that place in `WhatsAppClient` has to change.

### Emails of the test mailbox

While the shop is closed and has no Meta account, everything above goes as an email to one address of the shop (`WhatsApp:Mode=Mailbox`). Arabic only, like the emails of 014; the English column says what it means.

| Where | Arabic | Meaning |
|---|---|---|
| Subject | بدلاً من واتساب: {what} | Instead of WhatsApp: {what} |
| {what} | رمز التحقق · تغيّر رقم الحساب · وصلنا الطلب · تأكيد الطلب · خرج للتوصيل · تم التوصيل · أُلغي الطلب · متوفر من جديد | Code · Account number changed · Order received · Order confirmed · Out for delivery · Delivered · Cancelled · Back in stock |
| Heading | هذه الرسالة لم تُرسل على واتساب | This message was not sent on WhatsApp |
| Under it | المتجر يعمل بصندوق التجربة، فتصل كل رسائله إلى هذا البريد. | The shop runs with the test mailbox, so all its messages come to this address. |
| Rows | إلى الرقم · القالب · اللغة · النص · الزر | To the number · Template · Language · Text · Button |
| Text of a code | رمز التحقق {code}. لا تشاركيه مع أحد. | {code} is the verification code. Do not share it. |

The number is in the email and not in its subject, because subjects show up in notifications.

### "Notify me" on the product page

| Where | Arabic | English |
|---|---|---|
| Button | أبلغيني عند التوفر | Notify me |
| Nothing chosen yet | اختاري المقاس (exists, 007) | Choose a size |
| Under the button, signed in | رسالة واحدة على واتساب، إلى رقم حسابكِ. | One message on WhatsApp, to the number of your account. |
| Under it, a guest who confirmed a number today | رسالة واحدة على واتساب، إلى الرقم الذي أكدتِه. | One message on WhatsApp, to the number you confirmed. |
| Under it, any other guest | رسالة واحدة على واتساب، بدون حساب. | One message on WhatsApp, no account needed. |
| She waits, in the place of the button | سنخبركِ على واتساب حين يتوفر | We’ll tell you on WhatsApp when it’s back |
| Beside it | إلغاء, spoken "إلغاء التنبيه" | Cancel, spoken "Cancel the alert" |
| Taken back, spoken | أُلغي التنبيه | Alert cancelled |

The dialog:

| Where | Arabic | English |
|---|---|---|
| Title, first step | أبلغيني عند التوفر | Notify me |
| Under it | {product}، {color}، {size} | {product}, {color}, {size} |
| Text | اكتبي رقم موبايلكِ وسنرسل لكِ رمزاً على واتساب لتأكيده. | Enter your mobile number and we’ll send you a code on WhatsApp to confirm it. |
| Under the field | نستخدم الرقم لهذا التنبيه فقط. | We use the number only for this alert. |
| Field, button | رقم الموبايل · أرسلي الرمز (exist, 010) | Mobile number · Send code |
| Second step | the words of `/login`: اكتبي رمز التحقق، غيّري الرقم، أرسلي رمزاً جديداً … (exist, 010) | the same |
| Done | the dialog closes, and the focus goes to "سنخبركِ على واتساب حين يتوفر" | the same |

Refusals:

| Code | Arabic | English |
|---|---|---|
| `VARIANT_IN_STOCK` | توفّر هذا الاختيار الآن. يمكنكِ إضافته إلى حقيبتكِ. | This option is in stock now. You can add it to your bag. |
| `VARIANT_NOT_FOUND` | لم يعد هذا المنتج متاحاً (exists, 007) | This product is no longer available |
| `ALERT_LIMIT` | تنتظرين ٢٠ اختياراً، وهو الحد الأقصى. ألغي تنبيهاً لتضيفي غيره. | You’re waiting for 20 options, which is the most we allow. Cancel an alert to add another. |
| `PHONE_NOT_PROVEN` | no text: the dialog opens again at its first step | the same |
| Those of the codes | the words of `/login` (010) | the same |
| Anything else | تعذّر حفظ التنبيه. تحققي من اتصالكِ وحاولي مرة أخرى. | We couldn’t save the alert. Check your connection and try again. |

A number with an account and one without read the same words everywhere here. That includes a blocked account: the alert is taken and never sent.

### Messages on the order page

| Where | Arabic | English |
|---|---|---|
| Line under a step | رسالة واتساب | WhatsApp message |
| Then | the badge from [Tones](#tones), with date and time when it was sent or arrived | the same |
| Why it did not arrive: `NoWhatsApp` | لا يوجد واتساب على رقم حسابها، أو لا يستقبل الرسائل. | Her account number has no WhatsApp, or can’t receive messages. |
| `Refused` | لم يوصّلها واتساب إلى رقمها. | WhatsApp did not deliver it to her number. |
| `GivenUp` | تعذّر إرسالها طوال ٢٤ ساعة. | It could not be sent for 24 hours. |
| Outdated, under the badge | انتقل الطلب إلى خطوة أخرى قبل إرسالها. | The order moved on before it was sent. |
| Button | إعادة الإرسال | Send again |
| Beside it, only for `NoWhatsApp` | اتصال (exists, 014) | Call |
| Sent again | ستُرسل الرسالة خلال لحظات | The message will be sent in a moment |
| On top, title | لم تصل إلى العميلة رسالة «{step}» | The customer did not get the message “{step}” |
| On top, text | قد لا تعرف حالة طلبها الآن. اتصلي بها أو أعيدي الإرسال. | She may not know where her order stands. Call her or send it again. |
| `NOTIFICATION_NOT_FOUND` | لا توجد رسالة لهذه الخطوة. | There is no message for this step. |
| `NOTIFICATION_NOT_FAILED` | هذه الرسالة وصلت أو ما زالت في طريقها. حالتها المعروضة الآن هي الأحدث. | This message arrived or is still on its way. Its state is up to date now. |
| `NOTIFICATION_OUTDATED` | تغيّرت حالة الطلب، فلم تعد هذه الرسالة مطلوبة. | The order has moved on, so this message is no longer needed. |

{step} is the name of the step as the history writes it: تم إرسال الطلب · تم التأكيد · خرج للتوصيل · تم التوصيل · ملغي.

"وصلت" says that the message reached her phone. Whether she read it is not kept and not shown.

### Active sessions

| Where | Arabic | English |
|---|---|---|
| Heading | الجلسات النشطة | Active sessions |
| Under it | إن ظهر جهاز غير معروف، ننصح بإنهاء جلسته ثم تغيير كلمة المرور. | If you see a device you don’t know, end its session, then change your password. |
| Name of a session | {browser} على {system} | {browser} on {system} |
| Browser not known · both not known | متصفح غير معروف على {system} · جهاز غير معروف | Unknown browser on {system} · Unknown device |
| Second line | {ip} · الدخول {date} · آخر نشاط {date} | {ip} · Signed in {date} · Last active {date} |
| The current one | هذا الجهاز, without a last activity and without a button | This device |
| Button | إنهاء, spoken "إنهاء جلسة {name}" | End, spoken "End the session {name}" |
| No others | لا توجد جلسات على أجهزة أخرى. | No sessions on other devices. |
| Question, title | إنهاء هذه الجلسة؟ | End this session? |
| Text | {name}، {ip}. سيُطلب تسجيل الدخول من جديد على هذا الجهاز، ويضيع ما لم يُحفظ عليه. | {name}, {ip}. That device has to sign in again, and anything not saved on it is lost. |
| Buttons | إنهاء الجلسة · إلغاء | End session · Cancel |
| Done, also when it had ended already | انتهت الجلسة | Session ended |
| `SESSION_NOT_FOUND` | هذه الجلسة غير موجودة. القائمة محدّثة الآن. | This session does not exist. The list is up to date now. |

A system has the name in the image of 002: "iPhone" and "iPad", not iOS. A browser whose system is not known stands alone. IP addresses, browsers and systems are shown LTR. The last activity can be up to 15 minutes old.

### Error pages

| Where | Arabic | English |
|---|---|---|
| Storefront, title | حدث خطأ غير متوقع | Something went wrong |
| Text | المشكلة من عندنا، وما في حقيبتكِ محفوظ. حاولي مرة أخرى، أو اكتبي لنا على واتساب. | The problem is on our side, and your bag is safe. Try again, or message us on WhatsApp. |
| Buttons | حاولي مرة أخرى · تحدّثي معنا على واتساب (exists, 014) · الرجوع للرئيسية (exists, 002) | Try again · Chat with us on WhatsApp · Back to home |
| Her first words in WhatsApp | مرحباً دار خديجة، ظهر لي خطأ في الموقع. | Hello Dar Khadija, I got an error on your website. |
| Dashboard, title | حدث خطأ غير متوقع | Something went wrong |
| Text | لم يُحفظ ما كُتب في هذه الصفحة، وما حُفظ من قبل لم يتغير. إذا تكرر الخطأ، أبلغي المسؤول عن الموقع بوقته: {time}. | What was typed on this page was not saved; what was saved before has not changed. If it happens again, tell whoever looks after the website the time: {time}. |
| Buttons | إعادة المحاولة · الرجوع للوحة التحكم (exist, 002) | Try again · Back to the dashboard |

"حاولي مرة أخرى" is the primary button. When even the frame of the page cannot be drawn, the same page appears without the menu and without WhatsApp, because the shop's number is not known there; its text ends after "حاولي مرة أخرى." An error page never shows what went wrong technically.

### The dashboard from an unknown network

Only when the server allows certain networks (`Admin:AllowedNetworks`), as a page of its own in the style of `NoAccess`:

| Code | Arabic | English |
|---|---|---|
| `ADDRESS_NOT_ALLOWED` | لا يمكن فتح لوحة التحكم من هذه الشبكة. استخدمي شبكة المتجر، أو اطلبي من المسؤول عن الموقع السماح بهذه الشبكة. | The dashboard can’t be opened from this network. Use the shop’s network, or ask whoever looks after the website to allow this one. |

The first sentence is the title and has no full stop there, the second the text. The one button is "إعادة المحاولة" · "Try again" (exists, 002), for when she has changed the network. The page stands in the place of every other, without the menu, as soon as the server refuses a call; on the sign-in page that is when she signs in.

### Audit log

| Where | Arabic | English |
|---|---|---|
| Actions | إعادة إرسال رسالة واتساب · إنهاء جلسة | WhatsApp message sent again · Session ended |
| Field | الرسالة: {step} | Message: {step} |

The entry names the order and the step, never her number or the text. The entry of a session names no device.

### Without words

While the shop is closed, the browser itself asks for the shared password, and whoever has none gets an empty page: nothing says whose shop it is. The alarms of the error tracker come in its own English and are explained in `docs/08-operations.md` (T069).

Numbers and dates take the forms of the language (٢٠ اختياراً; اليوم ٩:١٥ م); the tables show one of them.

## Approvals

Andrew approves from screenshots: Arabic, light, mobile and desktop where it applies, scale 0.5. 016 is not finished without this.

| What | Status |
|---|---|
| The words on this page | Approved by Andrew, 2026-12-27 |
| The WhatsApp templates, before the Owner sends them to Meta | Approved by Andrew, 2026-12-27 |
| Order page with messages: arrived, not delivered with the alert on top | with T021 |
| Product page: sold-out choice, waiting; the dialog, both steps | Approved by Andrew, 2026-12-27, from the phone screens and the dialog on desktop |
| Active sessions, with the question before ending | Approved by Andrew, 2026-12-27, from the profile on desktop and phone and the question on the phone |
| Error pages of both apps | Approved by Andrew, 2026-12-27, from desktop and phone |
| The dashboard from an unknown network | Approved by Andrew, 2026-12-27, from desktop and phone |
