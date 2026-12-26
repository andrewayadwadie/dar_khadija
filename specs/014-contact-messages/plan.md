# Implementation Plan: Contact us, WhatsApp and messages inbox

**Branch**: `014-contact-messages` | **Date**: 2026-12-15, revised 2026-12-26 | **Spec**: [spec.md](./spec.md)

## Summary
A shopper sends a `ContactMessage` from `/contact`. It is saved together with an entry in the outbox, in one transaction, and she gets her answer at once. A background job takes the entry and sends the brand an Arabic email over SMTP, again and again for a day if it has to. The staff work through the messages in a new inbox: pressing "Reply on WhatsApp" takes a message, so two people do not answer the same shopper. Cloudflare Turnstile, a hidden field and counters in Redis keep bots out, and a message whose check could not run is accepted and marked. Old messages and spam are deleted by the daily cleaning job, and deleting an account deletes her messages.

Revised after clarify and against the code of 010 to 013. What changed from the first version:

| Before | Now | Why |
|---|---|---|
| the outbox comes from 011 | built here: `OutboxMessage`, `IOutbox`, `OutboxProcessor` | 011 needed none. 016 uses it for order messages |
| `EmailSentAt`, `EmailAttempts` on the message | a table of their own, `ContactMessageEmails`; attempts are in the outbox | the job would change the message's `RowVersion` and make a colleague's save fail for no reason, as with `ProductRatings` in 013 |
| `Ip`, `UserAgent` stored | neither | the address is only needed for the limit (Redis), as in 013 |
| statuses New, In progress, Replied, Closed; `IsRead` | + Spam; `ReadAt`; who took it and when; `IsChecked` | clarify |
| `GET /admin/messages?q=` | `POST /admin/messages/search` | names and phones must not be in an address (011) |
| `PATCH /admin/messages/{id}`; `GET` marks read | `PUT .../status`, `PUT .../note`, `POST .../take`, `POST .../read` | one thing per route, with a version where something can be overwritten; a `GET` changes nothing |
| `POST /contact` → 202 `{ reference }`; honeypot `website` | 204; honeypot `subject`; a `sendKey` | the staff find her by phone, so a reference helps nobody. Password managers fill in "website" by themselves, and a real message would vanish. The key makes a repeated sending one message |
| 3 an hour per address and phone | 3 per visitor and per phone, 30 per address; unchecked 1 and 5 | mobile networks share addresses (013) |
| `CONTACT_RATE_LIMITED` | `RATE_LIMITED` with `Retry-After` | exists |
| the admin's name in the WhatsApp greeting | the shop's name only | a name does not go into an address |
| a Fluid template | a small C# builder that encodes everything | one email needs no template engine |

## Technical Context
**Language/Version**: C# 15 / .NET 11; TypeScript / Next.js 16.5
**Dependencies**: MailKit 5.2 (new, named in the constitution). Mailpit 1.35 as a local mailbox in Docker, for development and the browser tests only. Turnstile is a script and one HTTP call, no package. No phone library: `PhoneNumber` (003) already takes foreign numbers
**Storage**: SQL Server (below). Redis: only the counters of sent messages
**Performance Goals**: sending is answered without waiting for the email; emailed within 2 minutes (SC-001), usually within 10 seconds
**Constraints**: `/contact` stays under the 265 KB script budget; the check's script loads only there, and only once she touches the form; no layout shift when it asks her something
**External services**: SMTP and Turnstile accounts are opened with the hosting. Until then Mailpit and Cloudflare's test key are used

## Constitution Check
| Gate | Status |
|---|---|
| I Rules in Domain (`ContactMessage`, `ContactText`); MailKit and Turnstile behind `IEmailSender` and `IHumanVerifier`; endpoints only map | Pass |
| II Contracts in OpenAPI, stable error codes, generated client | Pass |
| IV Both languages on the site; the email in Arabic, RTL, with phone and order number LTR; feminine Arabic, no exclamation marks | Pass |
| V No design image: exception named in the spec; existing parts only, `SocialLinks` made reusable; approval from screenshots | Pass |
| VI `/contact` animates in like every section (`SectionTransition`, `RevealWords`, `Stagger`); fades only with reduced motion; CLS 0 | Pass |
| VII Limits, check and statuses are decided on the server | Pass |
| VIII Turnstile, honeypot, limits, plain text; `messages.read` / `messages.write`; audit entries without personal data; secrets only in settings | Pass |
| IX No public read changes, so no cache tag. `/contact` reads the settings (tag `settings`) | Pass |
| X Unit tests for every rule, integration tests with a fake sender and a real SMTP mailbox, Playwright from the form to the inbox | Pass |

## Project Structure
```text
backend/src/
├── DarKhadija.Domain/Contact/    ContactMessage, ContactMessageEmail, ContactMessageStatus, ContactMessageType, ContactEmailState, ContactText, ContactErrors
├── DarKhadija.Domain/Orders/     OrderNumber (+ Beginning, Read: taken out of OrderSelection)
├── DarKhadija.Application/Abstractions/ IOutbox, IOutboxHandler, IEmailSender, IHumanVerifier, IContactLimits
├── DarKhadija.Application/Contact/ SendContactMessage, ContactEmail (builds the email), SendContactEmail (outbox handler), DeleteOldMessages
│   └── Admin/ SearchMessages, CountMessages, GetMessage, MarkMessageRead, TakeMessage, SetMessageStatus, SaveMessageNote, MessageSelection
├── DarKhadija.Application/Outbox/ OutboxRetries (when to try again; public, like ContactEmail, for the unit tests)
├── DarKhadija.Application/Customers/Profile/ DeleteAccount (+ her messages)
├── DarKhadija.Infrastructure/Outbox/ OutboxMessage, Outbox, OutboxProcessor
├── DarKhadija.Infrastructure/Email/  EmailSettings, SmtpEmailSender
├── DarKhadija.Infrastructure/Contact/ ContactSettings, ContactLimits, TurnstileSettings, TurnstileVerifier, LocalHumanVerifier
├── DarKhadija.Infrastructure/Shopping/ WindowCounters (the script of ReviewLimits, for any number of counters)
├── DarKhadija.Infrastructure/Persistence/Configurations/ ContactConfigurations, OutboxConfiguration
└── DarKhadija.Api/Endpoints/ Storefront/ContactEndpoints, Admin/MessagesEndpoints
frontend/packages/ui/src/components/ SocialLinks (taken out of Footer), WhatsAppButton (+ text)
frontend/apps/storefront/
├── app/[locale]/(shop)/contact/ page.tsx, _components/ ContactDetails (server), ContactForm (client), useHumanCheck.ts
└── components/ Shell, OrderOnWhatsApp (+ greeting)
frontend/apps/dashboard/
├── app/[locale]/(admin)/messages/ page, MessageList, filters.ts, columns, messages.ts, [id]/{page, MessageView}
├── components/ SidebarLink (+ count)
└── settings/audit-log: texts
docker-compose.yml (+ mailpit)
```

## Data

| Table | Columns |
|---|---|
| ContactMessages | Id, SendKey uniqueidentifier, CustomerId?, Name nvarchar(100), SearchName nvarchar(150), Phone varchar(16), Type (Inquiry, Complaint, OrderIssue, Other), OrderNumber nvarchar(30)?, Message nvarchar(2000), Locale, IsChecked, SentAt, Status (New, InProgress, Replied, Closed, Spam), StatusSetAt, ChangedAt, ReadAt?, HandledByAdminId?, HandledAt?, InternalNote nvarchar(500)?, CreatedAt, UpdatedAt, RowVersion |
| ContactMessageEmails | MessageId (key), State (Waiting, Sent, Failed, NoAddress), SentAt? |
| OutboxMessages | Id bigint, Type varchar(100), Payload nvarchar(1000), CreatedAt, NextTryAt, Attempts, ProcessedAt?, FailedAt? |

Unique: ContactMessages (SendKey). Indexes: ContactMessages (Status, SentAt desc, Id desc) including Type · (Phone) · (CustomerId) where not null; OutboxMessages (NextTryAt) where ProcessedAt and FailedAt are null. `ContactMessageEmails` goes with its message (`Cascade`); the other foreign keys are `Restrict`.

Check constraints: `CK_ContactMessages_Handled` (HandledByAdminId and HandledAt both or neither, and neither while New) · `CK_ContactMessageEmails_Sent` (SentAt exactly when Sent) · `CK_OutboxMessages_Ended` (never both ProcessedAt and FailedAt).

- One migration, `ContactMessages`, holds all of it.
- `ContactMessage` is `IAuditedForAdmins`: what a shopper sends leaves no entry. `Name`, `Phone`, `Message`, `OrderNumber` and `InternalNote` carry `[AuditedWithoutValue]`; `SendKey`, `SearchName`, `StatusSetAt`, `ChangedAt` and `HandledAt` are `[NotAudited]`. `ReadAt` is audited, so the log says who opened a message first.
- An outbox payload holds only ids, never a name, a phone or a text.

## Rules (Domain)

**ContactText**: the name on one line, 1 to 100 characters without control characters; the text with `PlainText` (013), 10 to 2,000 characters; the order number trimmed, at most 30 characters. `OrderNumber.Read` turns "dk 261223 4821" and Arabic digits into `DK-261223-4821`; anything else stays as she typed it and is never refused. The phone is `PhoneNumber.Create`: an Egyptian mobile as she writes it, any other with its country code (`PHONE_INVALID`).

**ContactMessage**
| Event | Effect |
|---|---|
| Sent | New, unread; `StatusSetAt` and `ChangedAt` = now |
| Read | `ReadAt` the first time, with an audit entry; nothing else |
| Taken | only when New: InProgress, `HandledBy` = this admin, now. Otherwise nothing changes |
| Status set | New, InProgress, Replied, Closed and Spam can follow each other, but Spam leads only back to New (`MESSAGE_IS_SPAM`). Leaving New records who and when if nobody has it yet; going back to New clears it |
| Note written | `ChangedAt` = now |

`ChangedAt` moves with every change by the staff, not with reading or the email. **Deleted by age**: Spam 30 days after `StatusSetAt`; Replied and Closed 12 months after `ChangedAt`. `ContactMessage` answers this itself, `MessageSelection` has the same rule for queries, and a test compares them.

## Sending a message
`SendContactMessage` is `IWithoutTransaction`, because a repeated transaction would count a try twice and ask Cloudflare twice.

1. The hidden field `subject` is filled: 204, nothing else happens.
2. `ContactText` and `PhoneNumber`; a refused text costs no try.
3. A message with this `sendKey` exists: 204. She repeats a sending whose answer was lost.
4. `IContactLimits.CountAsync(shopper, phone, address)`: 3 an hour per visitor, 3 per phone, 30 per address (section `Contact`). Over it: 429 `RATE_LIMITED` with `Retry-After`. It stands before the check, so nobody can make us ask Cloudflare without end; a failed check costs a try.
5. `IHumanVerifier.CheckAsync(token)`: Failed → 400 `CAPTCHA_FAILED`. Unavailable → `CountUncheckedAsync`: 1 an hour per visitor, 5 per address, else 429.
6. In one transaction: lock the customer if there is one (`ICustomerLocks`; without `MaySignIn` the answer is `SESSION_ENDED`), add the message and its email row, and with a brand email set the outbox entry `contact.message-received`. Without one the state is NoAddress and nothing is ever sent for it. Two sendings of one key at once: the unique index refuses the second, which answers 204.
7. A new guest gets her cookie (`IShopper.Keep`) as soon as she was counted in step 4, also when the check then refuses her, or the limits per visitor would count nothing.

**TurnstileVerifier**: `POST https://challenges.cloudflare.com/turnstile/v0/siteverify` with the secret and the token, 5 seconds, no repeat, and without her network address, which is optional.
| Answer | Result |
|---|---|
| `success` and `action` is `contact` | Passed |
| `success` with another `action`, `invalid-input-response`, `timeout-or-duplicate`, a token over 2,048 characters | Failed |
| no token, no answer in time, a server error, `internal-error` | Unavailable |
| `missing-input-secret`, `invalid-input-secret`, `bad-request` | Unavailable, and an error in the log: our setting is wrong, not she |

Whoever wants to can leave the token out and be "not checked". That is why these have a limit of their own.

In development without `Turnstile:SecretKey`, `LocalHumanVerifier` takes its place, as `ConsoleOtpSender` does for codes: Cloudflare's test token passes, no token is Unavailable, anything else fails. Elsewhere the API refuses to start without the key. One of Cloudflare's test keys is refused everywhere: its answers name no `action`, so nobody would pass.

## Outbox and email

**IOutbox.Add(event)** puts a row into the caller's context, so it is saved with the change or not at all. **OutboxProcessor** (a `BackgroundService`) looks every 5 seconds for due rows and takes them one by one: it moves `NextTryAt` two minutes on and counts the attempt in one `UPDATE … OUTPUT` with `READPAST`, so two servers never have the same row, and a row whose server died comes back by itself. Then `IOutboxHandler` for its type does the work outside that statement.

| Result | Row |
|---|---|
| done | `ProcessedAt` |
| failed, younger than 24 hours | next try after 1, 2, 5, 15, 30 minutes, then every hour |
| failed, 24 hours old | `FailedAt`, and the handler's `GiveUpAsync` |

- A database that is away is logged once, and the job then looks every minute until it is back. Rows that ended are deleted after 30 days.
- **At least once**: if the server dies in the moment between sending and noting it, the email goes out again. It carries the same `Message-ID` (made from the message's id), so mail programs can show it once. SMTP allows nothing better.
- **SendContactEmail** reads the message (gone: done), reads the brand email of now (none: NoAddress, done), sends, and sets Sent. `GiveUpAsync` sets Failed.

**The email** (`ContactEmail`, a pure function): Arabic, `dir="rtl"`, tables and inline styles, a plain-text part beside the HTML part. Subject "رسالة جديدة من الموقع: {type}، {name}". Rows for name, phone, type, order number, her language, the time in Cairo; her text with its line breaks; "لم يكتمل التحقق من المرسِلة" when not checked; two links: reply on WhatsApp (`https://wa.me/{digits}?text=…` with the greeting in her language) and `{Dashboard:Address}/ar/messages/{id}`. Everything typed goes through the HTML encoder. No `Reply-To`; `Auto-Submitted: auto-generated`.

**SmtpEmailSender** (MailKit): section `Email` with `Host`, `Port`, `Security` (StartTls, Tls or None), `UserName`, `Password`, `From`, 30 seconds. Checked at start; None is refused outside development. A failure is logged with the kind of error and the SMTP status only, because the text of a MailKit exception can hold an address.

**Development and tests**: `docker-compose.yml` gets `mailpit` (SMTP 1025, web page 8025, both on 127.0.0.1), and `appsettings.Development.json` points to it. If it is not running, messages wait in the outbox.

## Contracts
Paths are under `/api/v1`.

| Method | Path | Body → answer |
|---|---|---|
| POST | /contact | shopper, starts guests, 32 KB. `{ sendKey, name, phone, type, orderNumber?, message, token?, subject? }`, `lang` → 204. 400 `VALIDATION_FAILED`, `PHONE_INVALID`, `CAPTCHA_FAILED`; 401 `SESSION_ENDED`; 429 `RATE_LIMITED` |

Admin, reads need `messages.read` and writes `messages.write` (all three roles have both).

| Method | Path | Body → answer |
|---|---|---|
| POST | /admin/messages/search | `{ status?, type?, q?, page, pageSize: 24 }` → a page of `{ id, name, phone, type, orderNumber?, excerpt, status, isRead, isChecked, email, handledBy?, sentAt }`, newest first. Without `status`: all but Spam. `q` is a whole phone, an order number or its beginning, or words of the name |
| GET | /admin/messages/counts | `{ new, inProgress, replied, closed, spam, emailsFail }`. `emailsFail`: of the messages that should have been emailed (not NoAddress) and are more than an hour old, the newest is not Sent. One that was emailed counts at once, so the warning ends by itself as soon as emails go out again |
| GET | /admin/messages/{id} | the message: `{ id, version, name, phone, type, orderNumber?, order?: { id, number, isOfAnotherPhone }, message, locale, isChecked, hasAccount, status, isRead, handledBy?, handledAt?, internalNote?, email: { state, sentAt? }, sentAt }` |
| POST | /admin/messages/{id}/read | → the message. Needs only `messages.read`. The first time leaves an audit entry; a second time changes nothing |
| POST | /admin/messages/{id}/take | → the message, with whoever has it now. No version: it changes only a New one |
| PUT | /admin/messages/{id}/status | `{ status, version }` → the message |
| PUT | /admin/messages/{id}/note | `{ note?, version }` → the message |

- Error codes: `CAPTCHA_FAILED` (400), `MESSAGE_NOT_FOUND` (404), `MESSAGE_IS_SPAM` (409), and the existing `RATE_LIMITED`, `PHONE_INVALID`, `SESSION_ENDED`, `CONCURRENCY_CONFLICT` (409), `VALIDATION_FAILED`.
- `isOfAnotherPhone`: the message's phone is not the recipient's, the extra or the customer's phone of the order, and the message is not from that customer's account.
- Two admins taking one message at the same moment: the second gets 409 and reads the message again, which now names the first.

## Deleting
- **By age**: `DeleteOldMessages` and `DeleteEndedOutboxMessages` join the daily `AuditCleanupService`.
- **Account** (010): `DeleteAccount` deletes the messages with her `CustomerId` or her phone, after her orders and before her reviews. An email not yet sent finds no message and is not sent. Guest messages do not move at sign-in, and need not: her phone finds them.

## Frontend design
**`/contact`**: heading and one line, then two columns (one on phones, the details first). `ContactDetails`, drawn on the server from the settings: "تحدّثي معنا على واتساب" as an outline button with its icon, phones as `tel:` links in LTR, address with "افتحي الخريطة", hours, `SocialLinks`. What is not set is left out; with nothing set the form stands alone. `ContactForm` is a card with the page's one primary button "إرسال الرسالة". The texts the browser needs are passed only here.
- Fields: name, phone (a plain `tel` field in LTR with a hint about the country code, because `PhoneField` takes only Egyptian mobiles), type as `Select`, order number (LTR), message with a counter as in the rating form. For a customer (`useIsCustomer`) name and phone come from `useProfile`, and never overwrite what she typed.
- The hidden field is off-screen, out of the tab order, `aria-hidden` and `autocomplete="off"`.
- Refusals: under the field she can mend, the first one gets the focus; everything else as an `Alert` above the button, with the waiting time and a WhatsApp button if a number is set. What she typed stays. Sending needs no cookies: without them the limit per visitor counts nothing, and the ones per phone and address still hold.
- After sending the form makes way for "وصلتنا رسالتكِ…", which takes the focus, with "إرسال رسالة أخرى".
- `sendKey` is made for a text and kept while she repeats it. Changing anything makes a new one, or a corrected text would be taken for the old one.
- Calls go through the shop's queue (`useInTurn`), because the first one may start a guest.

**`useHumanCheck`**: the first focus in the form loads `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` and renders one managed widget with `appearance: "interaction-only"`, `size: "flexible"` (`"compact"` where 300 px do not fit, on screens under 348 px), `action: "contact"`, `response-field: false` and the page's language and theme. Nearly everyone sees nothing; a few are asked to tick a box, for which 65 px (140 px for the compact one) are kept free under the button from the start. On sending it waits up to 8 seconds for a token, longer only while a box waits to be ticked (`before-interactive-callback`), and says so. If she does not tick it, `timeout-callback` or the error 110620 ends the waiting: she is told, her text stays, and she can send again. A script that does not load, `error-callback`, `unsupported-callback` or no answer: she sends without a token, which the server counts as "could not run" (FR-007). Only the server says that a check failed. After every sending the widget is reset, because a token works once. `CAPTCHA_FAILED` asks her to try again, with a fresh token.
- The site key comes from `TURNSTILE_SITE_KEY` when the page is drawn. The first copy is drawn during the build, so the key is needed at build and at start, like `IMAGES_ADDRESS`. In development it is Cloudflare's test key; elsewhere without it the form still works, unchecked, and the server says so in its log once.

**WhatsApp**: `WhatsAppButton` gets `text`; the floating button and the one on the page open with "مرحباً دار خديجة، لديّ استفسار." / "Hello Dar Khadija, I have a question."

**Dashboard**: `/messages` after the pattern of the orders: chips All (default) / New / In progress / Replied / Closed / Spam with counts, type, search (kept out of the address), state of the filters in the address. A row: unread in bold with a dot and a hidden word, name, phone, type, the start of the text, status, "لم يتم التحقق" as a `warning` badge, "لم تُرسل بالبريد" when its email was given up, who has it, date. A row opens `/messages/{id}`, a page of its own, because the email links to it.
- `MessageView`: her text (`dir="auto"`, line breaks kept, web addresses not links), contact, type, language, order with its link and the warning, email state, who has it. "الرد على واتساب" is the primary button, a real link (`target="_blank"`) that also takes the message; "اتصال" beside it. Spam has neither until it is New again. Status as `Select` (for Spam only "ليست رسالة مزعجة"), note as `TextArea` with its own button, a conflict as on the order page.
- While `emailsFail`, an `Alert` in `warning` above the list says that emails are not getting through and that every message is here.
- Opening marks as read. The menu shows the number of New messages, asked every 60 seconds and after each change, only with `messages.read`.

## Testing
- **Unit**: `ContactMessageTests` (every event from every status, deletion by age), `ContactTextTests`, `OrderNumberTests`, `ContactEmailTests` (encoding, line breaks, no order, both languages of the greeting, not checked), `OutboxRetriesTests`.
- **Integration**: `Contact/` with a fake sender, verifier and clock: sending, repeated and doubled keys, limits, honeypot, unchecked, brand email missing, account deletion (with the search over every text column in `DeleteAccountTests`), inbox, take, race, conflicts, cleaning, no personal data in logs and audit. `Outbox/`: retry times, giving up, a row whose server died, two processors, rollback. `TurnstileVerifierTests` with an HTTP stub for every row of the table above. `SmtpEmailSenderTests` against Mailpit in Testcontainers.
- **Playwright** (`storefront-contact`, `dashboard-messages`, both in `withApi` and a CI part of their own): the script of Turnstile is replaced by `page.route`, so no test needs Cloudflare; form → inbox and Mailpit → take → replied; a check that fails, one that cannot load; keyboard and axe. CI raises the limits.

## Release notes
- Not before Phase 7 of tasks.md: until then only the limits stand between the form and bots.
- The API goes out first, then the storefront. It does not start without `Email:*`, `Turnstile:SecretKey` and `Dashboard:Address`; the storefront needs `TURNSTILE_SITE_KEY`, both when it is built and when it starts.
- Andrew needs an email account with a sending address of the shop's domain (SPF, DKIM), a Turnstile widget in mode "Managed" for the shop's domain, and one sentence in the privacy page: messages are kept for up to 12 months after they are closed, and Cloudflare checks the form.

## Handed to later features
- **015**: the figure "new messages" (`GET /admin/messages/counts` has it; the counts of new messages and pending reviews in the menu exist already, so only pending orders are missing there), a customer's messages on her page.
- **016**: order messages through `IOutbox`; the content security policy must allow `https://challenges.cloudflare.com` for scripts and frames on `/contact`; a warning when `FailedAt` rows appear.

## Complexity Tracking
None.
