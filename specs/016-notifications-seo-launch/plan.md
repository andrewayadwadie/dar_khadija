# Implementation Plan: Notifications, SEO, performance and launch readiness

**Branch**: `016-notifications-seo-launch` | **Date**: 2026-12-15, revised 2026-12-27 | **Spec**: [spec.md](./spec.md)

## Summary
Placing an order and four of its status changes put a message into the outbox of 014, in the same transaction. A handler sends it as a WhatsApp template, and Meta's reports say whether it arrived; staff see both in the order's timeline. A job looks every minute which sold-out sizes can be bought again and tells those who asked. The shop gets what search engines need, security headers, a counter of visits and an error tracker on its own server. Everything runs in Docker on one Linux server behind Caddy, is released without a gap by switching between two copies, is backed up every hour, and stands behind a password until it is opened.

Revised after clarify and against the code of 010 to 015. What changed from the first version:

| Before | Now | Why |
|---|---|---|
| `NotificationLog` with recipient and attempts | `OrderNotifications` without either | the phone is read from her account when it is sent; attempts are in the outbox, as with the emails of 014 |
| a `VariantRestocked` event | a job that looks every minute | a size also comes back by publishing a product, showing a category or switching a size on, not only by stock. One query (`SellableNow`) covers every way |
| `BackInStockSubscription` with a customer, no code needed | `BackInStockAlerts`: a proven number and a size, nothing else | clarify. A number belongs to one account at most, so the account can be found by it |
| her name in the messages | no name | Meta does not need to know it, and the number may have changed hands |
| only "sent" | sent, arrived, failed, through Meta's webhook | clarify; Meta answers "accepted" also for numbers without WhatsApp |
| the API needs the WhatsApp keys to start | `WhatsApp:Mode`: `Meta` or `Mailbox` | the closed shop runs before the Meta account exists. In `Mailbox` every code and message goes as an email to one address of the shop, so all of it can be tried on the real server. The shop cannot be opened in this mode |
| CSP with nonces for both apps | nonces in the dashboard, a fixed list of sources in the storefront | nonces make every page dynamic (Next.js documentation) and would end the cached pages of 005 |
| Turnstile allowed on `/contact` only | on all pages of the storefront | going from page to page keeps the policy of the first page |
| Sentry or GlitchTip SDKs in the browser | GlitchTip on our server; the API reports with Sentry's .NET SDK, through a client and a log sink of our own, the browser with a few lines of our own | the browser SDK alone is far more than the 1.2 KB of scripts the product page has left |
| Plausible or Umami with its script | Umami on our server, without its script: `lib/visits.ts` sends to its public endpoint | smaller, and only our code decides what leaves the page |
| `ImageResponse` with text for shared pictures | the product's photo as a JPEG of 1200 × 630, no text | `ImageResponse` does not join Arabic letters reliably; our pictures are WebP, which not every app shows in a preview |
| OpenTelemetry, a log sink | neither; Docker keeps the logs for 14 days | one server and one API; the speed tests watch the queries |
| Azure SQL or log backups | a full backup every night, a differential one every hour, encrypted by restic | clarify. SQL Server Express has no encrypted or compressed backups and no Agent (Microsoft's edition table) |
| `dotnet ef migrations bundle` | `admin migrate` in the API's image | one image, no SDK on the server |

## Technical Context
**Language/Version**: C# 15 / .NET 11; TypeScript / Next.js 16.5; Bash for the server
**Dependencies**: `Sentry` (API; not its packages for ASP.NET Core and Serilog, which attach the request and the log lines before an error by themselves), `sharp` named in the storefront (Next.js brings it already). On the server: Caddy 2, PostgreSQL 18 (only for the two tools), Umami 3, GlitchTip, restic. In CI: Lighthouse 13, gitleaks. Exact versions are pinned when each is added. GlitchTip's pages do not name .NET; the first task that uses it checks a report from each side
**Storage**: SQL Server (below). Redis: counters of asked codes (010), a guest's proven number for 24 hours. PostgreSQL: Umami and GlitchTip, a database each
**Performance Goals**: 99% of order messages handed to Meta within 1 minute (SC-001), usually within 10 seconds; alerts within 2 minutes; `/sitemap.xml` under 1 second
**Constraints**: 265 KB of scripts per page; no layout shift; no page becomes dynamic that is cached today; SQL Server Express uses at most 4 cores and 1,410 MB for its pages
**Scale**: one server with 4 or more x86 cores and 16 GB (SQL Server has no ARM image; during a release both copies of the apps run)
**External services**: WhatsApp Cloud API, an SMTP account, Turnstile, R2, a second bucket for the backups, a free check from outside that the shop answers. The Owner opens the accounts
**The repository is public**, and so are the logs of its workflows: no address, name or key of the server appears in a file, a log or an artifact

## Constitution Check
| Gate | Status |
|---|---|
| I Which message belongs to which change, what is outdated and which report counts are in Domain; Meta, the mailbox and GlitchTip behind ports; endpoints only map | Pass |
| II Contracts in OpenAPI, stable error codes, generated client. Only the webhook, which none of our frontends calls, is left out of the document | Pass |
| IV Every message in Arabic and English, feminine, no exclamation marks; hreflang with x-default ar | Pass |
| V The sessions list follows `docs/design/002`; the other screens use the exception named in the spec, with approval from screenshots | Pass |
| VI New parts use the existing `Modal` and `Drawer` with their motion; CLS 0 | Pass |
| VII What can be bought again, limits and codes are decided on the server | Pass |
| VIII Webhook signature, CSP, HSTS, scanning, allowlist, own database login for the API, secrets only on the server | Pass |
| IX The sitemap is read with the existing cache tags. A release clears all tags of the new copy | Pass |
| X Unit tests for every rule, integration tests with a fake Meta, Playwright, budgets in CI, a rehearsal of release and restore in CI | Pass |
| Technology Baseline | Amended to 1.1.1 in T001: hosting and the tools named above. To 1.1.2 in T056: only the `Sentry` package |

## Project Structure
```text
backend/src/
├── DarKhadija.Domain/Notifications/   OrderNotification, OrderNotificationType, NotificationState, NotificationErrors
├── DarKhadija.Domain/Catalog/         BackInStockAlert, BackInStockErrors
├── DarKhadija.Domain/Auth/            OtpPurpose (+ BackInStock), RevokeReason (+ EndedFromList)
├── DarKhadija.Application/Abstractions/ INotificationSender, IProvenPhones, IProblemReports; IOutboxEvent (+ Lane)
├── DarKhadija.Application/Notifications/ OrderNotices, SendOrderNotification (outbox handler), TakeDeliveryReports, WhatsAppTexts (every template with its text)
├── DarKhadija.Application/Orders/Admin/ ResendOrderNotification, GetOrder (+ notifications)
├── DarKhadija.Application/BackInStock/ AskCode, ConfirmAlert, AskAlert, CancelAlert, GetAlerts, FindReturnedSizes, SendBackInStock (outbox handler), DeleteOldAlerts, SellableNow
├── DarKhadija.Application/Admins/Auth/ ListSessions, EndSession, UserAgentName
├── DarKhadija.Application/Seo/        GetSitemap, GetSitemapProducts
├── DarKhadija.Application/Problems/   ReportProblem, ProblemText (takes out what may be personal)
├── DarKhadija.Infrastructure/WhatsApp/ WhatsAppClient, WhatsAppSettings, WhatsAppSender (moved), MetaNotificationSender, MailboxSender
├── DarKhadija.Infrastructure/BackInStock/ BackInStockWatcher (every minute), ProvenPhones
├── DarKhadija.Infrastructure/Problems/ SentryProblemReports, SentryCleaning
└── DarKhadija.Api/ Commands/AdminCommands (+ migrate, can-open), Middleware/{SecurityHeaders, AdminNetworks}, Endpoints/{Storefront/BackInStock, Storefront/Seo, Storefront/Problems, Webhooks/WhatsApp}
frontend/apps/storefront/
├── app/ health/route.ts, sitemap.xml/route.ts, sitemap/[part]/route.ts, robots.ts, api/share-image/[kind]/[slug]/route.ts, [locale]/(shop)/error.tsx (inside the menu), global-error.tsx, instrumentation.ts
├── app/[locale]/(shop)/p/[slug]/_components/ NotifyMe (button), NotifyMeDialog (loaded when opened)
└── lib/ seo/{jsonld, share-image}, visits.ts, problems.ts, security.ts
frontend/apps/dashboard/ proxy.ts (+ nonce), profile/SessionsList.tsx, orders/[id]/OrderMessage.tsx, app/[locale]/(admin)/error.tsx (inside the menu), app/[locale]/error.tsx, global-error.tsx, instrumentation.ts
frontend/packages/ui/ SizePicker, ColorSwatches (sold out can be chosen), ErrorScreen
frontend/scripts/ page-weight.ts (+ .json), lighthouse.ts, demo-pages.ts, warm.ts; frontend/e2e/demo-shop.ts with playwright.demo.config.ts, rehearsal.ts with playwright.rehearsal.config.ts
backend/Dockerfile · frontend/Dockerfile (targets storefront, dashboard) · .dockerignore
infra/ data.compose.yml, app.compose.yml, Caddyfile, env.example/, scripts/{setup, settings, data, release, shop, backup, restore, drill, remote}.sh with {lib, restic}.sh that they share (not `bin/`, which `.gitignore` leaves out), sql/, tools/{glitchtip.py, umami.mjs}, health/, systemd/, test/{rehearsal.sh, traffic.mjs, visitor.mjs}
.github/ dependabot.yml, workflows/{ci (+ parts), deploy, shop}.yml, actions/on-server
docs/08-operations.md   the Owner's handbook: accounts, server, release, opening, restoring
```

## Data

| Table | Columns |
|---|---|
| OrderNotifications | Id, OrderId, Type (Placed, Confirmed, Shipped, Delivered, Cancelled), Try tinyint (1, and one more each time staff send it again), State (Waiting, Sending, Sent, Arrived, Failed, Outdated), StateAt, SentAt?, ProviderId varchar(128)?, Failure (NoWhatsApp, Refused, GivenUp)?, FailureCode int?, CreatedAt |
| BackInStockAlerts | Id, VariantId, Phone varchar(16), Locale, State (Open, Due, Sending, Sent, Failed), AskedAt, StateAt, ProviderId varchar(128)? |
| OutboxMessages | + Lane tinyint, default 1 (Prompt); 2 is Bulk |

Unique: OrderNotifications (OrderId, Type) · BackInStockAlerts (VariantId, Phone) where State is Open or Due or Sending. Indexes: OrderNotifications (ProviderId) where not null · BackInStockAlerts (Phone) · (VariantId) where Open · (ProviderId) where not null · OutboxMessages (Lane, NextTryAt) where not ended, in the place of today's. Foreign keys `Restrict`.

Check constraints: `CK_OrderNotifications_Failure` (Failure exactly when Failed) · `CK_OrderNotifications_Sent` (SentAt when Sent or Arrived).

- One migration, `Notifications`, holds all of it. The column has a default, so the copy that still runs during the release can go on writing.
- `OrderNotification` is not audited by itself (no admin writes it); sending again leaves the entry `OrderMessageResent` with type and order. `BackInStockAlert` is a shopper's and leaves none.
- No table here holds a text or a name. `OrderNotifications` stays when an account is deleted; `BackInStockAlerts` with her number are deleted.

## Rules (Domain)

**Which message**: `OrderNotification.TypeFor(change)` answers Placed for a placed order, and Confirmed, Shipped, Delivered or Cancelled for a status set by an admin or cancelled by her. Preparing, Returned and everything `ReturnLines` does answer nothing, also when a return at the door makes the order Delivered.

**States of a message**
| From | To | When |
|---|---|---|
| Waiting | Sending | right before Meta is asked, saved on its own |
| Waiting, Sending | Sent | Meta took it, or a report says so, also after an answer that seemed to refuse it |
| Waiting, Sending, Sent, Failed | Arrived | report `delivered` or `read`. That she read it is not kept. Also from Waiting and Failed: were it ignored, she would get the message twice |
| Waiting, Sending, Sent | Failed | report `failed`, a refusal that will not change (below), or 24 hours of trying |
| Sending | Waiting | Meta refused it for now or was not reached, so it has surely not been sent |
| Waiting, Failed | Outdated | a newer message of the same order exists |
| Sending | Outdated | the same, after 10 minutes without a report |
| Failed | Waiting | staff send it again |

Nothing leads backwards: Meta's reports come late, twice and in any order, and may be faster than Meta's own answer. A late `sent` does not end Failed or Arrived, and the handler does not turn Arrived back into Sent. Every change is therefore one update that names the state and the try it expects. The table is `NotificationRules.Next` (Domain). A message whose fate nobody knows tells the outbox with `Error.RetryAfter` when its 10 minutes are over, so it is not tried earlier or later than that. When she deleted her account, a message that still waits becomes Outdated.

**An alert** is Open from asking, Due when the job found its size, then Sending and Sent. It goes back to Open if the size is sold out again before it was sent. Deleted: Open after 6 months, Sent and Failed after 30 days.

**Sellable now**: active, not retired, stock above 0, and a product shoppers see. `SellableNow` is the query, `BagLineQuantity.IsSellable` with `VisibleToShoppers` the rule; a test compares them.

## Sending with WhatsApp

**INotificationSender.SendAsync(phone, template, language, parameters, mark)** answers Taken (with Meta's id), Refused (with Meta's number), NotReached or Unsure. `WhatsAppClient` is taken out of `WhatsAppSender` and shared by both. Codes keep their one repeat; order messages and alerts have none, because Meta knows no key against doubles.

**Exactly once**: `mark` goes along as `biz_opaque_callback_data` (`order:{id}:{try}`, `alert:{id}`) and comes back in every report. A report about an earlier try is ignored, or a late failure would end the message that staff have just sent again. When no answer came in time (Unsure), or the server died in between, the message stays Sending. A next try finds that and waits for a report: only after 10 minutes without one it is sent again. So a double needs both, a lost answer and 10 minutes without a report; Meta allows nothing better. Where the mark stands in the request, and the numbers of the refusals below, are checked in Meta's documentation when this is built.

| Meta's answer | Effect |
|---|---|
| accepted | Sent, with its id |
| number cannot be reached (131026), not on the test list (131030) | Failed, `NoWhatsApp`, no further try |
| any other refusal, too many at once, token ended, 5xx, no connection | back to Waiting, tried again by the outbox; after 24 hours Failed, `GivenUp`, and an error in the log |

**SendOrderNotification** reads message, order and customer. Nothing to do: gone, already Sent, or the account deleted. Outdated: a newer message of this order exists. Otherwise it goes to the number of her account **now**, not to the recipient of the parcel, who may know nothing of the order.

**Lanes**: the outbox runs one loop per lane. Order messages and emails are Prompt, back-in-stock alerts Bulk, so 500 alerts never hold up an order. Bulk sends four side by side: one after another, 500 would take about as long as SC-005 allows.

**Reports**: `GET /webhooks/whatsapp` answers Meta's check with `hub.challenge` when `hub.verify_token` fits. `POST` reads up to 3 MB, compares `X-Hub-Signature-256` with the HMAC of the raw body in constant time (else 401) and answers 200, also for marks it does not know, or Meta repeats them for 7 days. Codes are marked `code:{time}`: a report writes the seconds until arrival into the log, without a number, which gives 010 its missing measure. Numbers in a report are never logged. What she answers in WhatsApp is not read; every template says so and names the way to reach the shop.

**Mailbox** (`WhatsApp:Mode=Mailbox`, `WhatsApp:Mailbox=address`): `MailboxSender` takes the place of Meta for codes, order messages and alerts and sends an email with number, template name, full text from `WhatsAppTexts` and the link of the button. For the link there is a new setting, `Storefront:PublicAddress` (https, checked at start outside development); `Storefront:Address` stays the inner address for clearing tags. Order messages count as Sent. It is the default in development for messages (Mailpit); codes stay on the console there. The log warns at every start. `admin can-open` refuses it.

**Templates**: `WhatsAppTexts` holds name, category, both texts, button and parameters, and is the one source for the mailbox, a test (as many parameters as places) and the list the Owner sends to Meta (`docs/design/016/README.md`).

| Template | Category | Parameters | Button |
|---|---|---|---|
| `dk_order_placed` | utility | order number, amount to pay | her order |
| `dk_order_placed_coupon` | utility | order number, amount to pay, discount | her order |
| `dk_order_confirmed`, `dk_order_shipped`, `dk_order_delivered`, `dk_order_cancelled` | utility | order number | her order |
| `dk_back_in_stock` | marketing, most likely | product, colour and size | the product with colour and size chosen |

The button is an address with a changing end (`/ar/account/orders/{number}`, `/ar/p/{slug}?color=&size=`). Amounts are written as the shop writes them in that language.

## Back in stock

- **Asking**: a signed-in customer needs no code; the alert gets the number of her account. A guest sends her number, gets a code with the purpose `BackInStock` under the limits all codes share (010), and confirms. `ProvenPhones` then remembers the number for her guest id for 24 hours (key: hash of the id), so a second size needs no second code. The answers are the same for numbers with and without an account.
- **Refusals**: `VARIANT_IN_STOCK` (409, with the page brought up to date), `VARIANT_NOT_FOUND` (404), `ALERT_LIMIT` (409, 20 open ones), `PHONE_NOT_PROVEN` (403), and those of the codes. Asking twice is answered as the first time.
- **Finding**: `BackInStockWatcher` runs `FindReturnedSizes` every minute: up to 500 Open alerts whose size is sellable now become Due and get an outbox entry in the lane Bulk, in one statement with `UPDLOCK, READPAST`, so two servers never take the same one. Everybody who asked is told, also when there are fewer pieces; the text does not promise one.
- **Sending**: sold out again → Open. The number belongs to a blocked account → deleted unsent. Otherwise as above, with the same rule for Sending.
- **Her number**: `ConfirmPhone` moves her alerts to the new number (one that is already there wins), `DeleteAccount` deletes them.

## Contracts
Paths are under `/api/v1`.

| Method | Path | Body → answer |
|---|---|---|
| GET | /back-in-stock?productId= | variants of this product she waits for: `{ variantIds, hasProvenPhone }`. For customers and guests with a proven number, else empty. `no-store` |
| POST | /back-in-stock | `{ variantId, locale }` → 204. Starts no guest |
| POST | /back-in-stock/code | `{ phone, locale }` → the answer of `/auth/otp/send`. Starts a guest |
| POST | /back-in-stock/confirm | `{ variantId, challengeId, code, locale }` → 204 |
| DELETE | /back-in-stock/{variantId} | 204, also when there is none |
| GET | /seo/sitemap | `{ categories: [{ slug, updatedAt }], pages: [{ key, updatedAt }], productPages }` |
| GET | /seo/sitemap/products?page= | `[{ slug, updatedAt }]`, 10,000 a page, by id |
| POST | /problems | `{ app, kind, message, stack?, page, release }`, 16 KB → 204; 20 an hour per address. In the document and the client like every route; the page takes path and type from there and sends with `sendBeacon` |
| GET · POST | /webhooks/whatsapp | see Reports. Called by Meta only, not in the document |

Admin:

| Method | Path | Body → answer |
|---|---|---|
| GET | /admin/orders/{id} | + `notifications: [{ type, state, at, failure?, canResend }]` |
| POST | /admin/orders/{id}/notifications/{type}/resend | `orders.write` → the order. 404 `NOTIFICATION_NOT_FOUND`, 409 `NOTIFICATION_NOT_FAILED` or `NOTIFICATION_OUTDATED` |
| GET | /admin/auth/sessions | `[{ id, browser, system, ip, signedInAt, lastActiveAt, isCurrent }]`, the current one first, then the newest. Any signed-in admin, only her own |
| DELETE | /admin/auth/sessions/{id} | 204, also when it had ended; 404 `SESSION_NOT_FOUND` for an unknown id and for another admin's alike |

A session is a `FamilyId`: its first token says when she signed in, its newest when she was last active (exact to 15 minutes, the life of an access token). `SessionService.EndAsync` ends it with the new reason `EndedFromList` and the audit entry `SessionEnded`; the session check then refuses its next request.

## Search engines
- **Addresses**: home, about and policies get canonical and hreflang like the other pages (`lib/metadata.ts`). Check first what Next.js writes for `twitter:` by itself from Open Graph, and add only the large picture card.
- **`/sitemap.xml`** is an index of `/sitemap/pages.xml`, `/sitemap/categories.xml` and `/sitemap/products-{n}.xml`, each address in both languages with its alternates and date. The fixed pages (home, `/new`, `/best-sellers`, `/reviews`, `/contact`) come from the storefront, everything else from `GET /seo/sitemap`. 10,000 products make 20,000 addresses a file. `proxy.ts` leaves `/sitemap`, `/robots.txt` and `/health` alone; today it would answer 404.
- **`/robots.txt`**: everything allowed but `/api/`, with `/api/share-image/` allowed again, and the sitemap's address. The bag, account, search and the like are not named there: they carry `noindex`, and a search engine that may not read a page never sees that.
- **Structured data**: `Organization` (name, logo, address, phones, social links) and `WebSite` with `SearchAction` on the home page; `BreadcrumbList` also on categories and pages; `Product` gets its brand. All through one `JsonLd` that escapes `<`.
- **Shared picture**: `/api/share-image/{product|category}/{slug}?v=` draws a JPEG of 1200 × 630 with `sharp`: the first picture, whole, on the shop's surface colour. Without one, the picture of the settings, else a brand picture that comes with the site.

## Notify me, on the page
- A sold-out colour or size can be chosen now. It keeps its line and slash and is read out as sold out; the address keeps it as before. `aria-disabled` is not used, since it does something. `chooseColor` in `lib/variants.ts` clears a size today that is sold out in the new colour; on the product page it stays. Quick add on the cards keeps refusing sold-out choices, so the rule gets an option instead of changing for both.
- With such a choice the one primary button is "أبلغيني عند التوفر" in the place of "أضيفي إلى الحقيبة", also in the sticky bar; "Buy now" goes away. When everything is sold out and nothing is chosen yet, it asks for a size first, as adding does.
- Signed in or with a proven number: one tap, then "سنخبركِ على واتساب حين يتوفر" with "إلغاء" in its place. A guest gets `NotifyMeDialog` (Modal, on phones Drawer): number, then code with `PhoneField` and `CodeInput` as on `/login`. It is loaded when she taps.
- A size that sells out while she adds it stays chosen (007 took it away and asked for another), so she can ask for it at once.
- A colour's size that is not made at all stays disabled, "غير متوفر بهذا اللون"; what is sold out reads "نفدت الكمية".
- A code on its way is kept for this browser tab as on `/login`, since her phone may drop the page while she reads WhatsApp.
- `GET /back-in-stock` is asked only when something of the product is sold out. The card's "Notify me" stays a link to the product.

## Visits and problems
- **`lib/visits.ts`** sends `{ type: "event", payload: { website, hostname, language, screen, url, referrer?, name? } }` with `sendBeacon` to `/visits`, which Caddy hands to Umami's `/api/send`. `url` is the pattern of the page for `/account/orders/[number]` and `/checkout/success/[number]` and the path without its query for every other; `referrer` only on the first page and only the other site's host, as `https://host`, because Umami takes nothing else; no title. Events: `add_to_bag` (`serverShopStore`), `begin_checkout`, `order_placed` (before the page is loaded afresh), `coupon_applied`, `search`, all without data. Without `ANALYTICS_WEBSITE_ID` nothing is sent, and nothing waits for an answer.
- **Umami** sets no cookie. It must not keep network addresses: a test looks through its database after a visit. If it does, Caddy hands it a shortened address.
- **`lib/problems.ts`** (its work is in `packages/api-client/src/problems.ts`): `error`, `unhandledrejection` and the new error pages send kind, message, stack and page pattern to `POST /problems`, the same one once and at most 5 a visit. `instrumentation.ts` does the same for errors on the servers of both apps, with the shared secret; from them 600 an hour are taken. `ErrorScreen` needs neither the image nor the link of Next.js, because every page downloads it beforehand.
- **Settings**: `Problems__Dsn` and `Problems__Release` (API), `RELEASE` when building the apps, `ANALYTICS_WEBSITE_ID` when building and running the storefront. The dashboard needs `API_URL` and `REVALIDATION_SECRET` while running, for the errors of its own server.
- **ProblemText** takes out email addresses, runs of 5 or more digits (Latin and Arabic), everything after a `?` in an address, and text in double quotes or in Arabic letters, which may be a name. Of a `SqlException` only number, procedure and stack are kept, because its text can hold a value. `SentryCleaning` runs every report of the API through it; no request bodies, headers, users or breadcrumbs.
- **Alerts**: every new kind of error, a message or email that was given up, a failed backup or restore test: GlitchTip sends an email. Every 5 minutes a check from outside asks the shop's `/health`, since nothing on the server can report that the server is gone. The storefront answers it after asking the API's own (database and Redis), so it fails when any of them does.

## Security
- **Storefront** (`lib/security.ts`, `headers()`): `default-src 'self'`; `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com`; `style-src 'self' 'unsafe-inline'`; `img-src 'self' data: blob:` and the picture host; `media-src 'self' https:` (the Owner enters video addresses); `connect-src 'self'`; `frame-src https://challenges.cloudflare.com`; `object-src 'none'`; `base-uri`, `form-action 'self'`; `frame-ancestors 'none'`. Inline scripts stay possible, because Next.js writes some of its own into every cached page; what guards against foreign ones is that only `IHtmlSanitizer` output and escaped JSON-LD reach a page.
- **Dashboard** (`proxy.ts`): the same without Turnstile, with a nonce and `'strict-dynamic'` in the place of `'unsafe-inline'` for scripts. It gets `IMAGES_ADDRESS` like the storefront (read when it starts), or the policy would block every picture of a product. Its pages hold no data and may be drawn for each request. Their title comes along with the page and not after it (`htmlLimitedBots: /.*/`), or a search or a filter would leave the page without one for 0.3 seconds. Its forms use Zod without `eval` (`lib/zod.ts`, held by a lint rule), and it calls only its own address, so `NEXT_PUBLIC_API_URL` is gone from both apps.
- **Both and the API**: `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` without camera, microphone and location; the API `default-src 'none'; frame-ancestors 'none'` (not on Scalar, which exists only in development). HSTS for a year comes from Caddy.
- **Admin allowlist**: `Admin:AllowedNetworks` (CIDR list, empty: everybody). Everything under `/api/v1/admin` answers 403 `ADDRESS_NOT_ALLOWED` to others. It is a setting of the server, so that nobody locks the shop's own people out from the dashboard. A wrong entry stops the start, also a loosely written one that .NET would read as another network (`41.5/16`, `41.0.0.1/24`). The dashboard shows the page of docs/design/016 instead of its own to a network that is refused.
- **Scanning in CI**: `dotnet list package --vulnerable --include-transitive`, `pnpm audit --prod --audit-level high`, gitleaks over the whole history (`scripts/check-nuget.sh`, `scripts/check-secrets.sh`). A High or Critical hole fails the job, a lesser one is only listed; so does a check that could not run, because gitleaks reports "no leaks" when it cannot read the history. Dependabot weekly for NuGet, npm, Actions and Docker (today `docker-compose.yml`; the Dockerfiles once Phase 11 brings them). GitHub's own secret scanning is switched on by the Owner (free for a public repository).

## The server

```text
Internet ── Cloudflare (optional) ── Caddy :80 :443 ─┬─ shop:   /api/v1/admin, /api/revalidate → 404 · /api/v1 → api · /visits → umami · else, with /health → storefront
                                                    ├─ admin:  /api/v1 → api · else → dashboard
                                                    └─ tools:  umami, glitchtip, each with a password of Caddy before its own sign-in
network dk:  api, storefront, dashboard (blue or green) · sqlserver · redis · postgres · umami · glitchtip      only Caddy has ports to the outside
```

- **Two projects of Docker Compose**: `data.compose.yml` (Caddy, databases, tools) stays; `app.compose.yml` runs as `dk-blue` or `dk-green`. The names `api-blue`, `storefront-green` and so on keep the two apart, and each storefront talks to the API of its colour.
- **Who is she**: Caddy believes `CF-Connecting-IP` only from Cloudflare's networks (a list in the settings, empty without Cloudflare), throws away what came as `X-Forwarded-For` and sets it anew. `ForwardedHeaders:TrustedNetworks` is the fixed network of `dk`, `SHOPPER_ADDRESS_HEADER` a header only Caddy sets.
- **Database logins**: `dk_owner` for `admin migrate`, `dk_app` for the API (read, write, sequences; no changes of tables). `sa` is used for setting up and backups only.
- **Redis** writes its data to disk every minute, or a restart would empty the bags of guests. No eviction: what is full answers with an error instead of losing codes and counters.
- **Resized pictures** (`.next/cache/images`) are in a volume that both colours use. Without it every release would resize them again, and the first visitors would wait (86 instead of 100 in 006).
- **Limits**: every container has a memory limit; SQL Server 3 GB (Express takes 4 cores, but of one processor only: a rented machine that shows each core as a processor of its own would leave it with one, so `setup.sh` checks this); logs 10 MB × 14 per container; security updates of the system install themselves, restarts happen at 5 in the morning in Cairo.

**Release** (`infra/scripts/release.sh <commit>`):
1. Pull the three images, start `admin migrate` once. It fails: stop, nothing has changed for shoppers.
2. Start the idle colour and wait up to 2 minutes until all three are healthy (the API and the storefront by their `/health`, the dashboard by its sign-in page).
3. Warm the storefront: clear all its cache tags with a signed call, then read every fixed page twice in both languages. The image was built without a shop behind it, so its first pages would be empty.
4. Copy the new script and style files of both websites beside those of the releases before (volume `static`, which Caddy serves under `/_next/static`), write the colour into Caddy's file and reload it; running requests end undisturbed.
5. After 30 seconds stop the old colour. Its image stays, and `release.sh` with the older commit goes back.

**Pages that are still open** ask for script files of their own release when she opens the bag, the search or the filters. They find them for 14 days in `static`. `deploymentId` is the commit, so Next.js loads a page afresh as soon as its release and the server's differ.

Any failure before step 4 stops the new colour and exits with an error; the old one never stopped. Because the old copy still runs while the tables are new, **a migration may only add**: what is no longer used is dropped one release later. This becomes a rule in `CLAUDE.md`.

**Pipeline** (`deploy.yml`, started by hand, only `main`, only a commit whose CI is green): build the images, push them to GitHub's registry, call the server over SSH. The key may run `remote.sh` and nothing else, which knows `release`, `open` and `close`. Address and keys are secrets of the environment `production`.

**Closed and open** (`shop.sh`, also as the workflow `shop.yml`): closed, Caddy asks for the shared password on every address of the shop, answers 401 with `X-Robots-Tag: noindex` and an empty page, and marks what it serves `private, no-store`, so that no cache in between keeps it. Without a password pass `/health` and `/api/v1/webhooks/whatsapp`. `open` first runs `admin can-open`, which refuses while messages go to the mailbox, pictures are stored on the server's disk, or the privacy page or the terms are not published. No release and no restart is needed.

**Backups** (systemd timers, scripts on the host): at 03:30 Cairo time a full backup of the shop's database, every hour a differential one, both checked (`RESTORE VERIFYONLY`); with them the databases of the tools (daily), Redis's file and the settings. restic encrypts and compresses all of it into a bucket in another place and keeps 24 hours and 14 days. At worst one hour of orders is lost. Every Sunday `drill.sh` restores the newest one into a database server of its own, runs `DBCC CHECKDB`, compares row counts and writes down how long it took (SC-003). Each script calls a heartbeat of GlitchTip; one that stays away sends an email. Pictures are not part of it: they are on R2 (named in the handbook).

**Decided while building it** (Phase 11):
- Both tools are set up by script (`data.sh`): the Umami password that everybody knows is replaced, the shop's website and project, the alarm by email and the two heartbeats exist from the start. Their registration is closed. Caddy's password in front of them is asked for once, then a cookie stands for it, because Umami uses the same header for itself.
- The settings are three files on the server: `shop.env` (the Owner fills it in), `secrets.env` (made up there) and `api.env` (rare settings of the API). `settings.sh` adds what a new version needs, with its sentence, and names what is still empty.
- `drill.sh` runs once a week, and GlitchTip counts at most one day. So the hourly backup keeps the alarm of the restore test quiet, as long as the last good one is not older than 8 days.
- A release changes neither Caddy nor a database. When their part of `infra/` has changed, it says that `setup.sh` has to run at a quiet hour.
- The database has the recovery model SIMPLE: the full and the differential backups are all that is kept, and no log can fill the disk.
- Caddy keeps no log of visits. What it writes about failures is without address, headers and the part behind the "?".
- `www.` leads to the shop, and `http` to `https`.

## Budgets in CI
- **`page-weight.ts`** adds up the gzipped scripts named in the HTML of every kind of page, as was done by hand since 009, and fails above 265 KB or when a page grows by more than 10% against `page-weight.json`. The storefront compiles its texts when building (`precompile` of next-intl), so the 8 KB that read plurals and placeholders no longer go to the browser; that paid for the visits, the reports and the error pages. `t.raw()` does not work with it.
- **`lighthouse.ts`**: `/ar`, `/ar/c/{demo}` and `/ar/p/{demo}`, mobile, three runs each after one that warms the pictures; the median must reach 90 for performance and 95 for accessibility, SEO 100 and CLS 0. A part of CI of its own, with the demo shop: `pnpm demo-shop` fills an empty shop with 18 pieces whose pictures weigh as much as photos.
- **`rehearsal`** (`infra/test/rehearsal.sh`): a job of CI starts `infra/` with random secrets, releases twice while requests run without a pause (none may fail) and a browser holds two pages open, then copies that cannot start and an older commit, closes and opens, backs up to a bucket in a container, loses everything and restores it, and runs the restore test.

## Testing
- **Unit**: `OrderNotificationTests` (every change, every state and report), `BackInStockAlertTests`, `WhatsAppTextsTests`, `ProblemTextTests`, `UserAgentNameTests`.
- **Integration**: `Notifications/` with a fake Meta: exactly one Sent per change, no answer in time, a server that dies, reports late, twice and in the wrong order, a wrong signature, outdated, sending again, 500 alerts do not delay an order; `BackInStock/`; `SessionListTests`; `Seo/`; no numbers, codes or texts in logs, audit entries and problem reports; the search over every text column in `DeleteAccountTests`; the speed tests of 008 to 015 against Express.
- **Playwright**: `dashboard-order-messages`, `storefront-back-in-stock`, `storefront-seo`, `security-headers` (every page of both apps without a violation of the policy, with Turnstile's replacement), `dashboard-profile` (+ sessions), `storefront-visits`.

## Release notes
- Phases 1 to 10 can go to `main` one after the other. Until the server exists nothing is released.
- Order of the opening: Meta's account and templates → `WhatsApp:Mode=Meta` with its five new settings → a code and an order to a real phone → test orders cancelled, test accounts deleted, the visits of the tests reset → `open` → Rich Results, Search Console, a link shared in WhatsApp.
- Meta allows a number either in the WhatsApp app or in the Cloud API, unless it is connected to both; the Owner decides whether the shop's number or a second one sends.

## Known and accepted
- One server: while it restarts, about a minute without a shop, once a month at most.
- Guests' bags are written to disk once a minute.
- Limits kept in the API's memory (sign-in, search) count twice for the half minute of a release.

## Complexity Tracking

| Deviation | Why | Simpler alternative rejected |
|---|---|---|
| PostgreSQL beside SQL Server | both tools know nothing else | hosted tools: data about shoppers and errors would leave the server (clarify) |
| `IEmailSender` is called by `MailboxSender` outside the outbox | she waits for her code; the mode exists only until the opening | codes through the outbox: up to 5 seconds late, and a second way of sending codes |
| `'unsafe-inline'` for scripts in the storefront | nonces would make every cached page dynamic | hashes: Next.js writes different inline scripts into every page |
