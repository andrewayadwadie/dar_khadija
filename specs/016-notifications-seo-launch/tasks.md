# Tasks: Notifications, SEO, performance and launch readiness

**Input**: Design documents from `specs/016-notifications-seo-launch/`

**Prerequisites**: plan.md (revised 2026-12-27), spec.md (with Clarifications 2026-12-27). There is no separate research.md, data-model.md or contracts/; "plan.md, Data", "plan.md, Contracts" and so on mean the sections of plan.md.

**Tests**: Included. Constitution principle X requires them. Write each phase's tests first and see them fail before implementing.

**Organization**: A foundational phase for sending with WhatsApp, then the user stories. US1 and US2 are each split into server and screens. US4 is the largest and has four phases: protection, visits and problems, the server in a box, the real server. Only the last of them needs the rented server.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story of spec.md that the task belongs to
- Paths are relative to the repository root. `STORE` means `frontend/apps/storefront`. `PDP` means `frontend/apps/storefront/app/[locale]/(shop)/p/[slug]`. `DASH` means `frontend/apps/dashboard`. `ADMIN` means `frontend/apps/dashboard/app/[locale]/(admin)`. `UI` means `frontend/packages/ui/src/components`. `D` means `backend/src/DarKhadija.Domain`. `APP` means `backend/src/DarKhadija.Application`. `INFRA` means `backend/src/DarKhadija.Infrastructure`. `API` means `backend/src/DarKhadija.Api`. `D_TESTS`, `APP_TESTS` and `API_TESTS` mean `backend/tests/DarKhadija.Domain.Tests`, `.Application.Tests` and `.Api.IntegrationTests`. The files of the server are in `infra/`.
- **Reuse the 001–015 building blocks**:
  - Sending: `IOutbox`, `OutboxHandler<T>`, `OutboxRetries`, `OutboxProcessor`, `IEmailSender`; `SendContactEmail` as the model of a handler; `WithoutOutboxJob()`, `RunOutboxAsync()`, `PromiseAsync()`; `FakeWhatsApp` in `WhatsAppSenderTests`; Mailpit and `frontend/e2e/support/mailbox.ts`.
  - Codes: `CodeSending`, `IOtpStore`, `IOtpLimits`, `FakeOtpSender`; `PhoneField`, `CodeInput` and the steps of `/login`.
  - Stock: `StockQuantity` changes only through `AdjustStock`; `VisibleToShoppers`, `VariantsShoppersSee`, `BagLineQuantity.IsSellable`.
  - Admin: `SessionService.EndAsync`, `SessionCheck`, `MapAdminGroup`, `RequirePermission`, `AuditActions`.
  - Storefront: `lib/metadata.ts`, `lib/tags.ts`, `lib/api.ts`, `ProductJsonLd.tsx`, `ShopStore`.
- Phones, codes, names, message texts and the content of Meta's reports never appear in logs, problem reports, audit values, Redis keys or addresses (URLs).
- **The repository and the logs of its workflows are public.** The address of the server, names of accounts and every key are secrets of GitHub or files on the server, never text in a file, a log or an artifact.
- Every new admin route gets a row in `API_TESTS/Admins/EndpointPolicyTests.cs`, and every one that is not a GET also in `API_TESTS/Auditing/WriteRoutesTests.cs`, in the task that adds the route.
- Every screen task: Arabic and English messages in `frontend/packages/i18n/src/messages/ar.json` and `en.json` with the words of `docs/design/016/README.md`, feminine "you", no exclamation marks, semantic tokens, logical CSS, codes and phones in LTR, Arabic light checked first. Every task that adds scripts to a page weighs it (budget 265 KB; the product page has 1.2 KB left).
- The sessions list follows `docs/design/002/light/الملف الشخصي.png`; open it only for T044. The other screens have no design image. A new part goes into `UI/`, `frontend/packages/ui/gallery/` and `docs/03-design-system.md` before a page uses it.
- The API client is generated with `pnpm -C frontend gen:api` in the tasks that say "run `gen:api`". A new e2e spec is added to `withApi` in `frontend/playwright.config.ts` and to a part in `.github/workflows/ci.yml` (and left out of every other part that would match it).

---

## Phase 1: Setup

- [X] T001 Write `docs/design/016/README.md` after the model of `docs/design/015/README.md`: the screens, their existing parts, states and tones (notify me with its dialog, message lines in the order's timeline, error pages, sessions list after the image of 002 with the IP address in the place of the city); every WhatsApp template of plan.md, Templates in Arabic and English with category, parameters, button and the closing line that nobody reads answers, as the list the Owner sends to Meta; the emails of `Mailbox`; words for every state and failure of a message, refusals, sessions and audit entries. Amend `.specify/memory/constitution.md` to 1.1.1 (hosting is decided; the tools of plan.md, Dependencies in the Technology Baseline)
- [X] T002 [P] Let `API_TESTS/Fixtures/Backing.cs` start SQL Server as the edition named in `SQL_EDITION` and run every speed test of 008 to 015 alone against `Express` with 3 GB; write the times beside the old ones into `specs/016-notifications-seo-launch/quickstart.md`. What misses its limit gets a better query or index in this task, or is brought to Andrew, because it questions the choice of Express

**Checkpoint**: Andrew approves the words, the templates and the amendment, and knows whether Express is fast enough.

---

## Phase 2: Foundational, sending with WhatsApp (blocks US1 and US2)

**Goal**: the API can send any template through Meta or to the mailbox, knows Meta's id of it, takes in Meta's reports, and works off two lanes. Nothing looks different.

### Tests

- [X] T003 [P] Write failing unit tests in `D_TESTS/Notifications/OrderNotificationTests.cs` (each order change and its message or none, also a return at the door; every row of the table of states in plan.md, Rules; reports late, twice, in the wrong order, before Meta's own answer and about an earlier try) and `D_TESTS/Catalog/BackInStockAlertTests.cs` (states, back to Open, when it is deleted)
- [X] T004 [P] Write failing unit tests in `APP_TESTS/Notifications/WhatsAppTextsTests.cs`: both languages for each template, as many parameters as places, no exclamation marks, amounts and digits as the shop writes them in each language, the closing line, the same words as `docs/design/016/README.md`
- [X] T005 [P] Write failing integration tests in `API_TESTS/Notifications/WhatsAppClientTests.cs` (Taken with id, each refusal of plan.md, NotReached, Unsure after 5 seconds, no repeat for messages and one for codes, mark in the request, nothing personal in the log), `MailboxSenderTests.cs` (codes and messages against Mailpit) and extend `API_TESTS/Customers/WhatsAppSenderTests.cs`: the settings needed in each `WhatsApp:Mode`, `Storefront:PublicAddress` only with https outside development, the link of the button in the email, a warning at every start with `Mailbox`
- [X] T006 [P] Write failing integration tests in `API_TESTS/Notifications/WhatsAppReportsTests.cs`: Meta's check with a right and a wrong token; signature missing, wrong, over a changed body; over 3 MB; an unknown mark and 1,000 reports at once answered 200; seconds until arrival of a code in the log, without its number; and extend `API_TESTS/Outbox/OutboxTests.cs`: 500 slow Bulk rows do not delay a Prompt one, Bulk works on four at once, a row written without a lane is Prompt

### Implementation

- [X] T007 Implement `OrderNotification`, its enums and `NotificationErrors` in `D/Notifications/` and `BackInStockAlert` with `BackInStockErrors` in `D/Catalog/`; add `BackInStock` to `D/Auth/OtpPurpose.cs` and `EndedFromList` to `RevokeReason` in `D/Auth/SessionToken.cs` (T003)
- [X] T008 Map both tables and the lane as in plan.md, Data in `INFRA/Persistence/Configurations/NotificationConfigurations.cs` and `OutboxConfiguration.cs`, create the migration `Notifications`, and add constraint tests to `API_TESTS/Notifications/NotificationTablesTests.cs` (T007)
- [X] T009 Add `Lane` to `APP/Abstractions/IOutbox.cs` (Prompt unless an event says otherwise) and one loop for Prompt and four for Bulk to `INFRA/Outbox/OutboxProcessor.cs` (T006, T008)
- [X] T010 [P] Implement `INotificationSender` in `APP/Abstractions/` and `WhatsAppTexts` in `APP/Notifications/` (T004)
- [X] T011 Take `WhatsAppClient` out of `INFRA/Customers/WhatsAppSender.cs`, move both with `WhatsAppSettings` (+ `Mode`, `Mailbox`, `AppSecret`, `VerifyToken`) to `INFRA/WhatsApp/`, add the setting `Storefront:PublicAddress`, and add `MetaNotificationSender` and `MailboxSender`; register them in `INFRA/DependencyInjection.cs` (development: messages to Mailpit, codes on the console) and give the tests their settings in `API_TESTS/Fixtures/ApiFactory.cs`. Check the request, the place of the mark, the numbers of refusals and whether the end of a button's address may hold `?` and `&` in Meta's documentation (T005, T010)
- [X] T012 Implement `TakeDeliveryReports` in `APP/Notifications/` with a set-based update that names the state and the try it expects and never leads backwards, and map `API/Endpoints/Webhooks/WhatsAppEndpoints.cs`, left out of the OpenAPI document (T006, T008, T011)

**Checkpoint**: `dotnet test backend` is green; signing in works as before in every mode.

---

## Phase 3: User Story 1, server - Messages about an order (Priority: P1) MVP

**Goal**: five changes of an order each send exactly one message, and staff can see and repeat it through the API.

**Independent Test**: with the fake Meta, place an order with a coupon and move it to Delivered: four messages, each once, in her language; a report makes the last one Arrived.

### Tests

- [X] T013 [P] [US1] Write failing integration tests in `API_TESTS/Notifications/OrderNotificationTests.cs`: one message for each of the five changes and none for Preparing, returns, a corrected delivery or a repeated placing; rolled back with its order; amount and discount as on her order page; the order's language; the number of her account after a change of it, not the recipient's; a blocked customer still gets it, a deleted one does not (FR-001)
- [X] T014 [P] [US1] Write failing integration tests in `API_TESTS/Notifications/OrderNotificationTroubleTests.cs`: no answer in time and a report afterwards sends no second one; without a report again after 10 minutes; a server that dies while sending; two servers; refused for good; given up after 24 hours with an error in the log; refused for now and tried again; outdated when the order moved on, also while Sending; a late failure of the first try after staff sent it again; no phone in log, audit entry or outbox
- [X] T015 [P] [US1] Write failing integration tests in `API_TESTS/Orders/OrderMessagesTests.cs`: states and failures in the order's answer, `canResend` only for the newest failed one, sending again with its audit entry, its three refusals, order staff may do it

### Implementation

- [X] T016 [US1] Implement `OrderNotices` in `APP/Notifications/` (row and outbox entry in the transaction of the change) and call it in `APP/Checkout/PlaceOrder.cs`, `APP/Orders/Admin/ChangeOrderStatus.cs` and `APP/Orders/Customer/CancelMyOrder.cs` (T007, T008, T013)
- [X] T017 [US1] Implement `SendOrderNotification` in `APP/Notifications/` as in plan.md, Sending and register it in `APP/DependencyInjection.cs` (T011, T012, T013, T014, T016)
- [X] T018 [US1] Add `notifications` to `APP/Orders/Admin/GetOrder.cs`, implement `ResendOrderNotification` beside it, map the route in `API/Endpoints/Admin/OrdersEndpoints.cs` with its rows in both route tests and `OrderMessageResent` in `D/Auditing/AuditActions.cs`; run `gen:api` (T015, T017)
- [X] T019 [US1] Give the namespace `Notifications` to the backend part `contact-shopping` in `.github/workflows/ci.yml` and leave it out of `rest`; run `CheckoutSpeedTests` alone with `CHECKOUT_SPEED=1`, because placing an order writes two rows more (T016)

**Checkpoint**: an order placed in development shows its message in the test mailbox.

---

## Phase 4: User Story 1, screens - The messages in the timeline (Priority: P1)

**Goal**: staff see at each step whether she was told.

**Independent Test**: stop the test mailbox, confirm an order: the timeline says "waiting"; let it be given up: it says "failed" with "send again"; start the mailbox and press it: sent.

- [X] T020 [P] [US1] Write failing component tests in `ADMIN/orders/[id]/OrderMessage.test.tsx`: each state with its words and time, the failure "number has no WhatsApp" with a call button, sending again and its refusals, no line at steps without a message, asked again while one is waiting
- [X] T021 [US1] Build `ADMIN/orders/[id]/OrderMessage.tsx` and place it in `OrderHistory` of `ADMIN/orders/[id]/OrderView.tsx`, with an `Alert` above the page when the newest message failed; add the audit action to `ADMIN/settings/audit-log/` (T018, T020)
- [X] T022 [US1] Write `frontend/e2e/dashboard-order-messages.spec.ts` with the test mailbox: placed with a coupon, confirmed, shipped, delivered and cancelled in both languages, the link in the message opens her order after signing in; add it to the part `orders-coupons` (T021)

**Checkpoint**: US1 works end to end with the mailbox in the place of WhatsApp.

---

## Phase 5: User Story 3 - Found on Google, looks good when shared (Priority: P1)

**Goal**: search engines and previews get everything they need from every public page.

**Independent Test**: `/sitemap.xml` names every visible category, product and page in both languages; each of them has canonical, hreflang, a shared picture and valid structured data.

### Tests

- [X] T023 [P] [US3] Write failing integration tests in `API_TESTS/Seo/SitemapTests.cs`: only what shoppers see, dates, pages of 10,000, an empty shop, 20,000 products under 1 second
- [X] T024 [P] [US3] Write failing tests in `STORE/lib/metadata.test.ts` (canonical and hreflang of home, about and policies, large picture card), `STORE/lib/seo/jsonld.test.tsx` (each kind, `<` in a name, what is not set is left out) and `STORE/lib/seo/share-image.test.ts` (JPEG of 1200 × 630 from WebP, without a picture, an unknown slug, a picture from nowhere else than the shop's own store)
- [X] T025 [P] [US3] Write failing `frontend/e2e/storefront-seo.spec.ts`: sitemap and its parts are valid XML and every address in them answers 200 with itself as canonical and its partner in the other language; robots; `noindex` on bag, favourites, account, sign-in, checkout and search; a hidden product leaves the sitemap; structured data checked against the fields Google requires (FR-003, SC-002)

### Implementation

- [X] T026 [US3] Implement `GetSitemap` and `GetSitemapProducts` in `APP/Seo/` and map `API/Endpoints/Storefront/SeoEndpoints.cs`; run `gen:api` (T023)
- [X] T027 [US3] Build `STORE/app/sitemap.xml/route.ts`, `STORE/app/sitemap/[part]/route.ts` and `STORE/app/robots.ts` with the existing cache tags and `STORE/app/health/route.ts` (asks the API's `/health`, answers 200 or 503 and nothing else), and let `STORE/proxy.ts` leave their addresses alone, with tests in its test file (T025, T026)
- [X] T028 [P] [US3] Complete `STORE/lib/metadata.ts` and its callers on home, about and policies (T024)
- [X] T029 [P] [US3] Build `STORE/lib/seo/jsonld.tsx`, move `PDP/_components/ProductJsonLd.tsx` onto it, and use it on home, categories, about, policies and contact (T024)
- [X] T030 [US3] Build `STORE/lib/seo/share-image.ts` and `STORE/app/api/share-image/[kind]/[slug]/route.ts` with a brand picture made from `docs/brand/`, and name it in the metadata of products and categories (T024, T028)
- [X] T031 [US3] Add a CI part `launch` for `storefront-seo` in `.github/workflows/ci.yml` and leave it out of `rest`; give the namespace `Seo` to the backend part `catalog` and leave it out of `rest` (T027, T029, T030)

**Checkpoint**: Lighthouse SEO is 100 on home, category, product and a policy, by hand.

---

## Phase 6: User Story 2, server - Tell her when a size is back (Priority: P2)

**Goal**: anyone with a proven number can wait for a size, and is told once.

**Independent Test**: 12 numbers wait for a sold-out size; set its stock to 5: 12 messages, each once, and nobody waits any more.

### Tests

- [X] T032 [P] [US2] Write failing integration tests in `API_TESTS/BackInStock/AskTests.cs`: a customer without a code; a guest with one; a wrong, old or foreign code asks for nothing; the same answers for numbers with and without an account; a second size within 24 hours without a code; asked twice; the 21st; a size in stock, hidden or unknown; taking it back; what she waits for; shared limits of the codes; one code for signing in does not work here (FR-002)
- [X] T033 [P] [US2] Write failing integration tests in `API_TESTS/BackInStock/TellTests.cs`: each way a size comes back (stock by an admin, a cancelled order, a return, the matrix, publishing, a category shown) and each way it is still not for sale; all 12 for 5 pieces; two servers; sold out again before sending; no answer in time; a blocked account; 500 alerts in 5 minutes (SC-005); `SellableNow` agrees with `BagLineQuantity.IsSellable`; the number in no log and no key
- [X] T034 [P] [US2] Extend `API_TESTS/Customers/ProfileTests.cs` (a new number takes her alerts along), `DeleteAccountTests` (they are gone, also those she asked for as a guest) and add `API_TESTS/BackInStock/DeleteOldAlertsTests.cs`

### Implementation

- [X] T035 [US2] Implement `AskAlert`, `AskCode`, `ConfirmAlert`, `CancelAlert` and `GetAlerts` in `APP/BackInStock/`, `IProvenPhones` with `INFRA/BackInStock/ProvenPhones.cs`, and map `API/Endpoints/Storefront/BackInStockEndpoints.cs`; run `gen:api` (T008, T032)
- [X] T036 [US2] Implement `SellableNow`, `FindReturnedSizes` and `SendBackInStock` in `APP/BackInStock/` and `INFRA/BackInStock/BackInStockWatcher.cs` (every minute; tests can switch it off as `WithoutOutboxJob()` does) (T009, T011, T012, T033)
- [X] T037 [US2] Move her alerts in `APP/Customers/Profile/ConfirmPhone.cs`, delete them in `DeleteAccount.cs`, and add `DeleteOldAlerts` to `INFRA/Auth/AuditCleanupService.cs`; give the namespace `BackInStock` to the backend part `customers-reports` in `.github/workflows/ci.yml` and leave it out of `rest` (T034, T035)

---

## Phase 7: User Story 2, screens - Notify me (Priority: P2)

**Goal**: a sold-out size is no dead end.

**Independent Test**: at 390 px in Arabic, as a guest, choose a sold-out size, tap "أبلغيني عند التوفر", confirm the number: the page says she will be told, also after a reload; restock it: the message with the link to this size is in the test mailbox.

### Tests

- [X] T038 [P] [US2] Extend `UI/pickers.test.tsx` (SizePicker and ColorSwatches): a sold-out choice can be chosen with mouse and keyboard and is read out as sold out; and `STORE/lib/variants.test.ts`: on the product page another colour keeps a size that is sold out in it, quick add clears and refuses it as before
- [X] T039 [P] [US2] Write failing component tests in `PDP/_components/NotifyMe.test.tsx`: customer, guest with and without a proven number, both steps with their refusals, waiting, taking back, back in stock while the page was open, one primary button, nothing asked for a product that has everything

### Implementation

- [X] T040 [US2] Let `UI/SizePicker.tsx` and `UI/ColorSwatches.tsx` offer sold-out choices where a page allows it, show it in the gallery and `docs/03-design-system.md`, add the option to `chooseColor` in `STORE/lib/variants.ts`, and use both in `PDP/_components/VariantSelector.tsx`; `STORE/components/variant-picker/` stays as it is (T038)
- [X] T041 [US2] Build `NotifyMe.tsx` and `NotifyMeDialog.tsx` (loaded when opened, with the steps of `/login`) in `PDP/_components/` and place them in `AddToBag.tsx` and `StickyAddBar.tsx`; the Arabic word of the link on a sold-out card (`quickAdd.notify`) becomes "أبلغيني" like the button; weigh the product page (T035, T039, T040)
- [X] T042 [US2] Write `frontend/e2e/storefront-back-in-stock.spec.ts`: guest, customer, second size, reload, restock and message, the link chooses the size, keyboard, axe, nothing shifts; add it to the part `launch`; correct what the tests of 006 and 007 expect of sold-out sizes (T036, T041)

**Checkpoint**: US2 works end to end.

---

## Phase 8: User Story 5 - Her active sessions (Priority: P3)

**Goal**: an admin sees where she is signed in and ends one of them.

**Independent Test**: sign in with two browsers, end one from the other: its next request leads to sign-in, this one goes on.

- [X] T043 [P] [US5] Write failing tests: `APP_TESTS/Admins/UserAgentNameTests.cs` (the usual browsers and systems, an unknown one, an empty one) and `API_TESTS/Admins/SessionListTests.cs` (only her own, only running ones, the current one marked and first, sign-in time over many renewals, no token or hash in the answer; ending one refuses its next request at once and leaves the others; ended already → 204; another admin's and an unknown id → the same 404; audit entry) (FR-010)
- [X] T044 [US5] Implement `ListSessions`, `EndSession` and `UserAgentName` in `APP/Admins/Auth/`, map both routes in `API/Endpoints/Admin/AdminAuthEndpoints.cs` with their rows in both route tests and `SessionEnded` in `AuditActions.cs`; run `gen:api`; build `ADMIN/profile/SessionsList.tsx` in `SecurityCard.tsx` with component tests, a confirmation before ending and the audit words (T007, T043)
- [X] T045 [US5] Extend `frontend/e2e/dashboard-profile.spec.ts` with two browsers, a session that ended while the list was open, keyboard and axe (T044)

---

## Phase 9: User Story 4a - Protection (Priority: P1)

**Goal**: the browser refuses what does not belong to the shop, and known holes are found by themselves.

**Independent Test**: every page of both apps works without one violation of its policy; a page of another site cannot show the shop in a frame.

### Tests

- [X] T046 [P] [US4] Write failing `frontend/e2e/security-headers.spec.ts`: the headers of plan.md, Security on every kind of page of both apps, no violation while walking through shop, bag, checkout, contact (reached from the home page, with Turnstile's replacement), video, the page editor, picture upload and stored pictures of the dashboard; a script written into a page is refused in the dashboard
- [X] T047 [P] [US4] Write failing integration tests in `API_TESTS/SecurityHeadersTests.cs` and `API_TESTS/Admins/AdminNetworksTests.cs`: headers of the API; allowlist empty, inside, outside, IPv6, behind the trusted proxy, a wrong entry stops the start, shoppers not touched

### Implementation

- [X] T048 [US4] Implement `SecurityHeaders` and `AdminNetworks` in `API/Middleware/` and use them in `API/Program.cs` (T047)
- [X] T049 [P] [US4] Build `STORE/lib/security.ts` and use it in `STORE/next.config.ts`; let the newsletter form in `STORE/components/` call the shop's own address like everything else, and take `NEXT_PUBLIC_API_URL` out of the storefront (T046)
- [X] T050 [US4] Add the nonce to `DASH/proxy.ts`, `ThemeScript` in `frontend/packages/ui/src/theme/` and the dashboard's document, give the dashboard `IMAGES_ADDRESS` (in `scripts/dev.sh` too; CI sets it for both apps already), and draw its pages for each request (T046)
- [X] T051 [P] [US4] Add the CI job `scan` (vulnerable NuGet and npm packages, gitleaks over the history) to `.github/workflows/ci.yml` and `.github/dependabot.yml`; mend or explain what they find (FR-008)
- [X] T052 [US4] Add `security-headers` to the CI part `launch`, and give `API_URL` to the build in `frontend/turbo.json`, which hides it today (T049, T050)

---

## Phase 10: User Story 4b - Visits, problems and budgets (Priority: P1)

**Goal**: the shop counts visits without knowing anyone, reports its own errors, and CI keeps it fast.

**Independent Test**: walk from the home page to a placed order: page views and the events are counted, no request holds an order number, a word or a code; an error thrown on a page arrives cleaned.

### Tests

- [X] T053 [P] [US4] Write failing tests in `STORE/lib/visits.test.ts` (pattern instead of order numbers, no query, only the host of a referrer, no title, nothing without an id, a blocked or failing address changes nothing) and `frontend/e2e/storefront-visits.spec.ts` (every event once, everything sent is searched for what she typed) (FR-005)
- [X] T054 [P] [US4] Write failing tests in `APP_TESTS/Problems/ProblemTextTests.cs` (emails, digits in both scripts, addresses with a query, a refused duplicate of the database), `API_TESTS/Problems/ProblemTests.cs` (limit, size, given-up messages and emails reported, no personal data, GlitchTip away) and `STORE/lib/problems.test.ts` (FR-006)

### Implementation

- [X] T055 [P] [US4] Build `STORE/lib/visits.ts` and call it for page views and at the five places named in plan.md, Visits and problems (T053)
- [X] T056 [US4] Implement `ReportProblem` and `ProblemText` in `APP/Problems/`, `INFRA/Problems/` with Sentry's SDK and its cleaning, and `API/Endpoints/Storefront/ProblemsEndpoints.cs` with its OpenAPI description; run `gen:api`; without an address of GlitchTip reports only go to the log. Check once against a real GlitchTip that a report of the API and one of a page arrive (T009, T054)
- [X] T057 [US4] Build `ErrorScreen` in `UI/` with gallery entry, `error.tsx`, `global-error.tsx`, `instrumentation.ts` and `lib/problems.ts` in both apps (path and type from the generated client), with "try again" and a way to the shop's WhatsApp in the storefront (T054, T056)
- [X] T058 [P] [US4] Write `frontend/scripts/page-weight.ts` with `page-weight.json` for every kind of page, and run it in the CI part `launch`; if a page is above the budget, make it lighter in this task (T041, T055, T057)
- [X] T059 [US4] Write `frontend/scripts/lighthouse.ts` and a CI part `lighthouse` with the demo shop, and set the limits of plan.md, Budgets; run it five times to see that it does not fail by chance (T031, T058) (FR-004)

**Checkpoint**: everything of 016 that runs without the server is built; CI is green and its parts stay under 15 minutes.

---

## Phase 11: User Story 4c - The server in a box (Priority: P1)

**Goal**: one command releases, opens, closes, saves and restores the whole shop, on any Linux machine.

**Independent Test**: the rehearsal in CI: two releases while requests run and none fails, a copy that cannot start changes nothing, the closed shop shows nothing, a backup is restored.

### Tests

- [X] T060 [P] [US4] Write failing integration tests in `API_TESTS/Admins/ServerCommandsTests.cs`: `admin migrate` from an empty and from an older database with `dk_owner`, twice; the API runs with `dk_app`, which cannot change a table; every reason for which `admin can-open` refuses (FR-009, FR-012)
- [X] T061 [P] [US4] Write the rehearsal `infra/test/rehearsal.sh`: random secrets, first release, release while requests run without a pause, a page opened before the release that opens its bag, search and filters after it, resized pictures still there after it, a copy that cannot start, an older commit, closed (every address of the shop, a cached script, webhook and health let through), open, refused opening, backup to a bucket in a container, restore on an empty machine, drill with its time; a foreign `X-Forwarded-For` is thrown away and two visitors have two addresses (FR-011, SC-003, SC-004)

### Implementation

- [X] T062 [US4] Add `migrate` and `can-open` to `API/Commands/AdminCommands.cs` (T060)
- [X] T063 [P] [US4] Write `backend/Dockerfile`, `frontend/Dockerfile` (both apps, `output: "standalone"` only there; add the `docker` ecosystem to `.github/dependabot.yml`), `.dockerignore` and the warming script of the storefront; `deploymentId` is the commit in both apps; run as a user without rights, with a health check each
- [X] T064 [US4] Write `infra/data.compose.yml`, `infra/app.compose.yml`, `infra/Caddyfile` and `infra/env.example/` (every setting with a sentence, no value) as in plan.md, The server, with the volumes for script files (`static`) and resized pictures that both colours share (T062, T063)
- [X] T065 [US4] Write `infra/scripts/release.sh` (it also takes script files older than 14 days out of `static`), `shop.sh` and `remote.sh` (T061, T064)
- [X] T066 [US4] Write `infra/scripts/backup.sh`, `restore.sh`, `drill.sh` and their timers in `infra/systemd/` (T061, T064) (FR-007)
- [X] T067 [US4] Write `infra/scripts/setup.sh`: a fresh Ubuntu LTS machine gets Docker, users, a firewall that also holds for Docker's ports, SSH with keys only, updates by themselves, databases with their logins, both tools with closed registration, the timers; it stops with a clear message when SQL Server uses fewer than 4 cores, which Express does when the machine shows each core as a processor of its own (T064)
- [X] T068 [US4] Add the CI job `rehearsal` to `.github/workflows/ci.yml` (on `main`, and on a pull request that touches `infra/`, a Dockerfile or a migration), and write `.github/workflows/deploy.yml` and `shop.yml` with the environment `production`; nothing of the server is written into their logs (T065, T066, T067) (FR-009)
- [X] T069 [US4] Write `docs/08-operations.md`, the Owner's handbook, in plain words: what to rent and open (server, domain, Cloudflare, email, Turnstile, R2, bucket for backups, check from outside, GitHub's environment and secret scanning), what a lawyer has to say before the country is chosen, every setting, release and going back, closing and opening, restoring, what to do when an alarm comes, the list for the opening day (plan.md, Release notes) (T065, T066, T067, T068)

**Checkpoint**: the rehearsal is green. Andrew gets the handbook and orders what it names.

---

## Phase 12: User Story 4d - The real server (Priority: P1, needs the server and the domain)

**Goal**: the shop is live and closed.

**Independent Test**: a stranger sees nothing under the shop's address; with the password Andrew signs in, orders and reads the messages in the shop's mailbox.

- [ ] T070 [US4] With Andrew, who enters every password and key in person: run `infra/scripts/setup.sh`, fill the settings, add the secrets of the environment `production`, release, create the Owner's account, bring in the catalogue; note what differed from `docs/08-operations.md` and correct it
- [ ] T071 [US4] Check on the live shop and write the results into `specs/016-notifications-seo-launch/quickstart.md`: closed to strangers and search engines; two connections have two addresses in the limits (requirement of 009); sign-in, order and all five messages in the mailbox; contact form with the real Turnstile and a real email; pictures from R2; headers and certificate; Lighthouse from Egypt on a phone; an error and a missed heartbeat reach Andrew's mailbox; the check from outside notices a stopped shop; no address in Umami's database
- [ ] T072 [US4] Release a second time while the shop is in use, switch off and on the server, and restore the newest backup on another machine in under 1 hour (SC-003, SC-004)

**Checkpoint**: the shop is live but closed. The opening itself waits for Meta and follows the list in `docs/08-operations.md`.

---

## Phase 13: Polish & Cross-Cutting

- [ ] T073 [P] Check notify me with its dialog, the timeline, the sessions list and the error pages with axe and the keyboard (320 to 1440 px, both languages and colours); nothing shifts; with reduced motion only fades
- [ ] T074 Complete `specs/016-notifications-seo-launch/quickstart.md` (set up, try each story, automated checks, times, page weights, what is measured on the opening day: SC-001 and the arrival of codes from 010); run all backend, unit, browser and gallery tests, then every speed test of 008 to 015 alone with `SQL_EDITION=Express` and the laptop on mains power (the filter counts missed their limit in low-power mode, see T002); add the rules to `CLAUDE.md`: order messages only through `OrderNotices`, templates only in `WhatsAppTexts`, `SellableNow`, alerts belong to a number, `Lane`, a migration may only add, what may reach `visits.ts` and `ProblemText`, the content security policy when a new source is needed, nothing of the server in the public repository, the commands of `infra/`
- [ ] T075 Take screenshots of every screen named in the spec's Assumptions (Arabic, light, mobile and desktop) for Andrew's approval, correct what comes up, and note the approval in `docs/design/016/README.md`

---

## Dependencies & Execution Order

```text
Setup → Foundational ─┬→ US1 server → US1 screens (MVP)
                      └→ US2 server → US2 screens
Setup ────────────────┬→ US3
                      ├→ US5
                      └→ US4a → US4b → US4c → US4d (needs the server) → Polish
```

- **US1** needs the foundation. **US2** needs it too, and nothing of US1. **US3** needs neither. **US5** needs only the new reason of T007.
- **US4 comes after US2 and US5 although its priority is higher**: its policy, budgets, visits and error pages have to cover every screen, and its server needs every setting to exist. If time is short, US5 and then US2 are what can be left for after the opening.
- **US4a and US4b** come after the screens for that reason. **US4c** needs all settings to exist. **Phase 12** can wait for the server: if it is late, Phase 13 is done first, and T070 to T072 stay open.
- Serialize `gen:api` in T018, T026, T035, T044 and T056. There is one migration (T008); a later change of the tables goes into it while the branch is not merged.
- Shared files: `ci.yml` (T019, T022, T031, T037, T042, T051, T052, T058, T059, T068), `playwright.config.ts` (T022, T025, T042, T046, T053), `EndpointPolicyTests.cs` and `WriteRoutesTests.cs` (T018, T044), `AuditActions.cs` (T018, T044), `INFRA/DependencyInjection.cs` (T011, T035, T036, T056), `STORE/proxy.ts` (T027), `UI` pickers and `STORE/lib/variants.ts` (T040), `next.config.ts` (T049, T063), `ar.json` and `en.json` (every screen task).
- Within a phase: failing tests, then rules, then use cases, then routes, then screens, then the browser test.

### Parallel examples

- Phase 2: T003, T004, T005 and T006 together; then T010 beside T007.
- Phase 5: T023, T024 and T025 together; then T028 beside T029.
- Phase 9: T048, T049 and T051 together.
- US3 and US5 can be built beside US1 and US2 by somebody else, apart from `gen:api`.

## Implementation Strategy

1. **MVP**: Phases 1 to 4. She is told about her order; everything works with the test mailbox.
2. Search engines (Phase 5), then back in stock (6, 7) and sessions (8), each of use alone.
3. Protection, visits, budgets (9, 10), then the server in a box (11). Each phase can be merged; nothing is released before Phase 12.
4. Phase 12 as soon as the server and the domain are there.

After each phase: stop, tell Andrew, and wait.
