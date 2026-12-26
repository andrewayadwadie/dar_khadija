# Designs for 014-contact-messages

014 has no Claude Design image. Its screens use the exception of constitution principle V (1.1.0), as the [spec](../../../specs/014-contact-messages/spec.md#assumptions) says: they are built only from design-system parts, any part the system lacks goes into [`docs/03-design-system.md`](../../03-design-system.md) and the gallery first, and Andrew approves the screens from screenshots (T047).

Do not open a design image for this feature. How each screen behaves is in [plan.md](../../../specs/014-contact-messages/plan.md#frontend-design), Frontend design; this page says what it is built from and which words it uses. Arabic light first; dark follows the tokens.

## New screens

| Screen | Existing parts | New parts | Task |
|---|---|---|---|
| `/contact`, the details | heading-1 and one line as on `/about` (005), outline `Button` with the WhatsApp icon, links for phones and map as in `Footer`, `SocialIcon` | `SocialLinks` for light surfaces | T024, T025 |
| `/contact`, the form | a card on `surface-raised`, `TextField`, `Select`, `TextArea` with the counter of the rating form (013), `Alert`, primary `Button` | none; Cloudflare draws the box itself | T026, T044 |
| `/contact`, sent | `success` `Alert` that takes the focus, as after a rating (013), outline `Button` | none | T026 |
| Messages inbox in the dashboard, `/messages` | `PageHeader`, `Chip`s with counts, `Select`, search field and `DataTable` as in the orders list (011), `Badge`, `Alert` | none | T036 |
| One message, `/messages/{id}` | the frame, cards and conflict message of the order page (011), `Badge`, `Alert`, `Select`, `TextArea`, `Button`s as links | none | T037 |
| The email to the brand | none of ours: tables and inline styles with the light colours of the tokens written out, because mail programs know no variables | its own layout, one column up to 600px | T018 |

## What changes on existing screens

| Screen | Before | After | Task |
|---|---|---|---|
| Floating WhatsApp button, "اطلبي على واتساب" | opens an empty chat | opens with the greeting in the language of the page; its label stays | T024 |
| Footer | its social links are part of it | the same look, drawn by `SocialLinks` | T024 |
| Dashboard menu, "الرسائل" | the name only | the number of new messages at the end of the entry, as a `warning` `Badge` like the pending reviews; nothing at 0 | T038 |
| Deleting the account | the warning names details, addresses, bag, favourites and comments | it also names messages | T021 |
| Audit log | no messages | the entity "رسالة" and its fields | T038 |

One primary button per view: "إرسال الرسالة" on the contact page, so its WhatsApp button is outline; "الرد على واتساب" on a message, so saving the note is secondary and calling is outline.

## The form

| State | What she sees |
|---|---|
| Empty | the fields, for a customer with her name and phone filled in; "إرسال الرسالة" and 65px kept free under it, or 140px on screens under 348px, where Cloudflare's box is narrow and higher |
| Sending | the button turns its wheel and does not react again; the fields keep their text |
| Waiting for a tick | Cloudflare's box in the free room under the button, and one line above the button that asks for the tick |
| Refused, one field | the reason under the field in `danger` with its icon, focus on the first |
| Refused, anything else | an `Alert` above the button, with an outline WhatsApp button when a number is set. Everything she typed stays |
| Sent | the form makes way for the confirmation, which takes the focus, and "إرسال رسالة أخرى". Name and phone are kept for the next one |

Heading, details and form appear like every section. The refusals and the confirmation fade in. Nothing moves when the box appears.

The page without some settings: a detail that is not set is left out with its heading. Without a WhatsApp number the line under the heading does not name WhatsApp. With nothing set the form stands alone in one column.

## Status colours

The tones of `Badge`, always with the word.

| What | Tone | Words |
|---|---|---|
| New | `warning` | جديدة / New |
| In progress | `brand` | قيد المتابعة / In progress |
| Replied | `success` | تم الرد / Replied |
| Closed | `neutral` | مغلقة / Closed |
| Spam | `neutral` | مزعجة / Spam |
| Its check could not run | `warning` | لم يتم التحقق / Not checked |
| Its email was given up | `danger` | لم تُرسل بالبريد / Not emailed |

Unread is not a badge: the name is bold, with a dot in `accent-text` before it and the hidden word "غير مقروءة". In the list the email shows only when it was given up; the page of the message shows each state in words.

## Words

**What it is called.** "رسالة" is what she sends, a complaint too. "الموضوع" is what it is about, the same four words on the form, in the inbox and in the email. "المسؤول" is the member of staff who has it. English: "message", "topic", "handled by".

### On the contact page

| Where | Arabic | English |
|---|---|---|
| Title | تواصلي معنا | Contact us |
| Under it | كلّمينا على واتساب أو اكتبي لنا هنا، وهنرد عليكِ في أسرع وقت. | Message us on WhatsApp or write to us here, and we’ll reply as soon as we can. |
| Under it, no WhatsApp number | اكتبي لنا هنا، وهنرد عليكِ في أسرع وقت. | Write to us here, and we’ll reply as soon as we can. |
| Description for search engines | تواصلي مع دار خديجة على واتساب أو بالهاتف، أو أرسلي لنا استفساركِ أو شكواكِ من هنا. | Reach Dar Khadija on WhatsApp or by phone, or send us your question or complaint here. |
| WhatsApp button | تحدّثي معنا على واتساب | Chat with us on WhatsApp |
| Details, headings | الهاتف · العنوان · مواعيد العمل · تابعينا | Phone · Address · Working hours · Follow us |
| Map link | افتحي الخريطة | Open the map |
| Title of the form | أرسلي لنا رسالة | Send us a message |
| Name | الاسم | Name |
| Phone | رقم الهاتف | Phone number |
| Under it | للأرضي أو لرقم من خارج مصر، ابدئي بعلامة + ثم كود الدولة. | For a landline or a number outside Egypt, start with + and the country code. |
| Topic, nothing chosen yet | موضوع الرسالة · اختاري الموضوع | Topic · Choose a topic |
| Topics | استفسار · شكوى · مشكلة في طلب · موضوع آخر | Question · Complaint · Problem with an order · Something else |
| Order number | رقم الطلب (اختياري) | Order number (optional) |
| Under it | يبدأ بـ DK، وتجدينه في «طلباتي». | It starts with DK. You’ll find it in “My orders”. |
| Text, with its counter | رسالتكِ · {used} من ٢٬٠٠٠ حرف | Your message · {used} of 2,000 characters |
| Button | إرسال الرسالة | Send message |
| Sending, spoken | جارٍ إرسال رسالتكِ | Sending your message |
| Waiting for a tick | ضعي علامة في المربع أسفل الزر لإكمال الإرسال. | Tick the box under the button to finish sending. |
| Confirmation | وصلتنا رسالتكِ، هنرد عليكِ قريباً | We received your message |
| Under it | يصلكِ الرد على واتساب أو بمكالمة على الرقم الذي كتبتِه. | We’ll reply soon, on WhatsApp or by calling the number you gave us. |
| After it | إرسال رسالة أخرى | Send another message |

| Refusal | Arabic | English |
|---|---|---|
| No name | اكتبي اسمكِ. | Enter your name. |
| Name too long | الاسم أطول من ١٠٠ حرف. اختصريه قليلاً. | Your name is longer than 100 characters. Shorten it a little. |
| `PHONE_INVALID` | تحققي من الرقم: موبايل مصري، أو أي رقم آخر مع كود الدولة. | Check the number: an Egyptian mobile, or any other number with its country code. |
| No topic | اختاري موضوع الرسالة. | Choose a topic. |
| Order number too long | رقم الطلب أطول من ٣٠ حرفاً. | The order number is longer than 30 characters. |
| Text too short | اكتبي ١٠ أحرف على الأقل. | Write at least 10 characters. |
| Text too long | الرسالة أطول من ٢٬٠٠٠ حرف. اختصريها قليلاً. | Your message is longer than 2,000 characters. Shorten it a little. |
| `RATE_LIMITED` | وصلتنا رسائل كثيرة في وقت قصير. حاولي مرة أخرى بعد {n} دقيقة. | We got too many messages in a short time. Try again in {n} minutes. |
| `CAPTCHA_FAILED` | لم يكتمل التحقق، فلم تُرسل رسالتكِ. حاولي مرة أخرى. | The check did not go through, so your message was not sent. Try again. |
| She did not tick the box | لم تُرسل رسالتكِ بعد. اضغطي «إرسال الرسالة» ثم ضعي علامة في المربع. | Your message has not been sent yet. Press “Send message”, then tick the box. |
| Anything else | تعذّر إرسال رسالتكِ. تحققي من اتصالكِ وحاولي مرة أخرى. | We couldn’t send your message. Check your connection and try again. |
| Added to the last four when a number is set, with the WhatsApp button | أو كلّمينا على واتساب الآن. | Or message us on WhatsApp now. |

`RATE_LIMITED` speaks of the messages, not of her: the limit may have been reached by others on the same mobile network. The longest wait is an hour, so it is always said in minutes. A filled hidden field shows the confirmation. An order number that does not exist is accepted without a word. A session that ended needs no text, because the message is then sent as a guest's.

### In WhatsApp

| Where | Arabic | English |
|---|---|---|
| She writes to the shop, from both buttons | مرحباً دار خديجة، لديّ استفسار. | Hello Dar Khadija, I have a question. |
| The staff answer her, from the dashboard and the email | مرحباً، معكِ دار خديجة بخصوص رسالتكِ إلينا. | Hello, this is Dar Khadija about the message you sent us. |

The second one is in the language of the page she wrote from, not of the dashboard. Neither names a person.

### In her account

| Where | Arabic | English |
|---|---|---|
| Warning before deleting the account | نمحو بياناتكِ وعناوينكِ وحقيبتكِ ومفضلتكِ وتعليقاتكِ ورسائلكِ إلينا فوراً، ولا يمكن استرجاعها. تبقى نجوم تقييماتكِ بدون اسمكِ. وتخرج كل أجهزتكِ من الحساب. | We erase your details, addresses, bag, favourites, comments and messages to us at once, and they can’t be brought back. The stars you gave stay, without your name. All your devices are signed out. |

### In the dashboard, the inbox

| Where | Arabic | English |
|---|---|---|
| Title | الرسائل | Messages |
| Under it | رسائل صفحة «تواصلي معنا». كلها محفوظة هنا، حتى التي لم تصل بالبريد. | Messages from the contact page. All of them are kept here, also those that did not arrive by email. |
| Status chips, with their label | حالة الرسالة: الكل · جديدة · قيد المتابعة · تم الرد · مغلقة · مزعجة | Message status: All · New · In progress · Replied · Closed · Spam |
| Under the chips, in Spam only | الرسائل المزعجة لا تظهر في «الكل»، وتُحذف تلقائياً بعد ٣٠ يوماً. | Spam is not part of “All” and is deleted by itself after 30 days. |
| Filters | تصفية الرسائل · كل المواضيع | Filter messages · All topics |
| Search | ابحثي برقم الطلب أو الهاتف أو الاسم | Search by order number, phone or name |
| Columns | الاسم · الرسالة · الموضوع · الحالة · المسؤول · التاريخ | Name · Message · Topic · Status · Handled by · Date |
| A row, spoken | رسالة من {name}، {topic} | Message from {name}, {topic} |
| Unread, spoken | غير مقروءة | Unread |
| No new messages | لا توجد رسائل جديدة | No new messages |
| Nothing yet | لا توجد رسائل بعد | No messages yet |
| Nothing found | لا توجد رسائل مطابقة | No matching messages |
| Warning while emails fail | الرسائل لا تصل إلى البريد حالياً | Messages are not getting through to your email |
| Under it | كل رسالة محفوظة هنا. تابعي الرسائل من هذه الصفحة حتى يعود البريد. | Every message is kept here. Follow them on this page until email works again. |
| Menu entry, spoken | {n} رسائل جديدة | {n} new messages |

### In the dashboard, one message

| Where | Arabic | English |
|---|---|---|
| Title | رسالة من {name} | Message from {name} |
| Cards | الرسالة · بيانات التواصل · الطلب · المتابعة | Message · Contact details · Order · Follow-up |
| In the contact details | الاسم · الهاتف · الموضوع · لغة الصفحة: العربية أو الإنجليزية · وقت الإرسال | Name · Phone · Topic · Page language: Arabic or English · Sent |
| Who she is | لديها حساب · زائرة | Has an account · Guest |
| Reply, call | الرد على واتساب · اتصال | Reply on WhatsApp · Call |
| Who has it | المسؤول: {admin}، {date} | Handled by {admin}, {date} |
| Nobody has it | لم يتابعها أحد بعد | Nobody has taken it yet |
| Taken | الرسالة معكِ الآن | You have this message now |
| A colleague has it, before she replies and after a race | هذه الرسالة مع {admin}. اتفقا على الرد أولاً، حتى لا يصلها ردّان. | {admin} has this message. Agree on the answer first, so she doesn’t get two. |
| WhatsApp opened but taking it failed | فُتح واتساب، لكن الرسالة لم تُسجّل باسمكِ. غيّري حالتها إلى «قيد المتابعة». | WhatsApp opened, but the message was not taken. Set its status to “In progress”. |
| Order found | {number} | {number} |
| Order not found | لا يوجد طلب بهذا الرقم. مكتوب هنا كما أرسلته. | There is no order with this number. It is shown as she typed it. |
| Order of another phone | هاتف الرسالة ليس على هذا الطلب ولا على حساب صاحبته. تأكدي ممن تراسلكِ قبل ذكر أي تفاصيل. | The phone on this message is neither on this order nor on its customer’s account. Make sure who is writing before you give any details. |
| Not checked, under the badge | لم يكتمل التحقق من المرسِلة، فقد تكون رسالة آلية. | The check on the sender could not run, so this may come from a bot. |
| Email | بانتظار الإرسال بالبريد · أُرسلت بالبريد في {date} · تعذّر إرسالها بالبريد · لم تُرسل بالبريد، لأن بريد البراند لم يكن مضبوطاً | Waiting to be emailed · Emailed on {date} · Could not be emailed · Not emailed, because no brand email was set |
| Status, changed | الحالة · تم تغيير الحالة | Status · Status changed |
| Marked as spam | نُقلت إلى الرسائل المزعجة، وتُحذف بعد ٣٠ يوماً. | Moved to Spam. It is deleted after 30 days. |
| On a message in Spam, instead of status and reply | ليست رسالة مزعجة | Not spam |
| After it | عادت الرسالة إلى الجديدة | The message is New again |
| Note | ملاحظة الإدارة · تظهر هذه الملاحظة في لوحة الإدارة فقط · حفظ الملاحظة · تم حفظ الملاحظة | Admin note · This note is visible only in the dashboard · Save note · Note saved |
| Over her note, when a colleague saved another one while she typed (added in Phase 6) | الملاحظة المحفوظة الآن: | The note saved now: |
| Changed meanwhile | تغيّرت هذه الرسالة. أعيدي تحميلها للاطلاع على حالتها الحالية قبل المحاولة مجدداً. · إعادة تحميل الرسالة | This message changed. Reload it to see its current state before trying again. · Reload message |
| `MESSAGE_NOT_FOUND` | هذه الرسالة لم تعد موجودة. | This message no longer exists. |
| `MESSAGE_IS_SPAM` | هذه رسالة مزعجة. اضغطي «ليست رسالة مزعجة» أولاً. | This message is in Spam. Press “Not spam” first. |
| Audit log | رسالة · الحالة · قُرئت في · المسؤول عنها · ملاحظة الإدارة | Message · Status · First read · Handled by · Admin note |

The audit log says that a note changed, never what it said, and names no shopper.

### The email to the brand

In Arabic only (FR-012); the English column says what it means.

| Where | Arabic | Meaning |
|---|---|---|
| Subject | رسالة جديدة من الموقع: {topic}، {name} | New message from the site: {topic}, {name} |
| Heading | رسالة جديدة من الموقع | New message from the site |
| Rows | الاسم · الهاتف · الموضوع · رقم الطلب · لغة الصفحة · وقت الإرسال (بتوقيت القاهرة) | Name · Phone · Topic · Order number · Page language · Sent (Cairo time) |
| Not checked | لم يكتمل التحقق من المرسِلة، فقد تكون رسالة آلية. | The check on the sender could not run, so this may come from a bot. |
| Before her text | الرسالة | Message |
| Links | الرد على واتساب · افتحي الرسالة في لوحة التحكم | Reply on WhatsApp · Open the message in the dashboard |
| Last line | الرد على هذا البريد لا يصل إليها. وإذا رددتِ من هنا على واتساب، فغيّري حالة الرسالة في لوحة التحكم ليعرف الفريق أنها قيد المتابعة. | Answering this email does not reach her. If you reply on WhatsApp from here, change the status in the dashboard, so the team knows it is being handled. |

A row without a value is left out.

Numbers take the plural forms of the language (رسالة جديدة، رسالتان جديدتان، ٣ رسائل جديدة، ١١ رسالة جديدة؛ دقيقة واحدة، دقيقتين، ٣ دقائق، ٢٠ دقيقة); the tables show one of them.

## Approvals

Andrew approves from screenshots in T047: Arabic, light, mobile and desktop where it applies, scale 0.5. 014 is not finished without this.

| What | Status |
|---|---|
| The words on this page | Approved by Andrew, 2026-12-26 |
| "الملاحظة المحفوظة الآن:" / "The note saved now:", added in Phase 6 | Approved by Andrew, 2026-12-26 |
| Contact page: empty, refused, waiting for a tick, sent | Approved by Andrew, 2026-12-26 |
| Messages inbox, its Spam list, the count in the menu | Approved by Andrew, 2026-12-26 |
| Messages inbox with the warning while emails fail | Approved by Andrew, 2026-12-26 |
| One message: new, taken, from a phone that is not on the order | Approved by Andrew, 2026-12-26 |
| One message: with a colleague, in Spam | Approved by Andrew, 2026-12-26 |
| The email to the brand | Approved by Andrew, 2026-12-26 |
