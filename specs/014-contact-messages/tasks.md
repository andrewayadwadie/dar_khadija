# Tasks: Contact us, WhatsApp and messages inbox

**Input**: Design documents from `specs/014-contact-messages/`

**Prerequisites**: plan.md (revised 2026-12-26), spec.md (with Clarifications 2026-12-25). There is no separate research.md, data-model.md or contracts/; "plan.md, Data", "plan.md, Contracts" and so on mean the sections of plan.md.

**Tests**: Included. Constitution principle X requires them. Write each phase's tests first and see them fail before implementing.

**Organization**: One foundational phase for the message's rules, the tables, the outbox and the email sending, then the user stories. US1 and US2 are each split into server and screens, to keep each phase reviewable. The limits of US3 come with the route in Phase 3, because the constitution (VIII) allows no contact route without them.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story of spec.md that the task belongs to
- Paths are relative to the repository root. `STORE` means `frontend/apps/storefront`. `CONTACT` means `frontend/apps/storefront/app/[locale]/(shop)/contact`. `DASH` means `frontend/apps/dashboard`. `INBOX` means `frontend/apps/dashboard/app/[locale]/(admin)/messages`. `UI` means `frontend/packages/ui/src/components`. `D` means `backend/src/DarKhadija.Domain`. `APP` means `backend/src/DarKhadija.Application`. `INFRA` means `backend/src/DarKhadija.Infrastructure`. `API` means `backend/src/DarKhadija.Api`. `D_TESTS` means `backend/tests/DarKhadija.Domain.Tests`. `APP_TESTS` means `backend/tests/DarKhadija.Application.Tests`. `API_TESTS` means `backend/tests/DarKhadija.Api.IntegrationTests`.
- **Reuse the 002–013 building blocks**:
  - Shoppers: `ShopperId`, `IShopper.Keep`, `ICurrentCustomer` (`Id`, `Ip`), `.ForShopper().StartsGuests()`, `ICustomerLocks`; `SendReview` as the pattern of a write with limits outside its transaction.
  - Texts and phones: `PlainText`, `PhoneNumber.Create`, `ArabicTextNormalizer`, `OrderNumber`.
  - Limits: `ReviewLimits`, `ReviewSettings`, `CustomerKeys` (hashed keys), `ReviewErrors.TooManySent` for a refusal with a waiting time.
  - Background work: `StorefrontRevalidator`, `AuditCleanupService`, `DeleteOldSearchLogs`. Outside calls: `WhatsAppSender` with `WhatsAppSettings`, `ConsoleOtpSender` as the pattern of a stand-in for development.
  - Admin: `MapAdminGroup`, `RequirePermission`, `RowVersion()`, `ToPageAsync`, `ValidPage`; `SearchOrders` with `OrderSelection` as the pattern of a search in a body.
  - Dashboard: `orders/` (list, filters, columns), `orders/[id]/` (page, view, `WriteError.tsx`), `reviews/reviews.ts` with `SidebarLink.tsx` (counts), `DataTable`, `use-error-text`.
  - Storefront: `RatingForm.tsx` (counter, refusals, focus), `useReviewErrorText.ts` (waiting time), `useInTurn`, `useIsCustomer`, `useProfile`, `ReviewMessages.tsx`, `about/page.tsx`, `createMetadata`, `whatsAppLink`.
- Names, phones, texts, notes, internet addresses, emails and guest ids never appear in logs, problem details, cache keys, audit values, outbox payloads or addresses (URLs). The only exception is the phone in a `wa.me` or `tel:` link. The limits' keys are hashed.
- What is sent outside goes through `IOutbox.Add` in the transaction of the change, never straight from a handler.
- Integration tests follow the existing pattern: `sealed class XTests(Backing backing) : IAsyncLifetime` with `AdminApi`, `FakeClock`, `Shopper`, `Buyer` and `OrderSetup`. They call the outbox themselves, as `AuditCleanupTests` calls the cleaning. Every new admin route gets a row in `API_TESTS/Admins/EndpointPolicyTests.cs`, and every one that is not a GET also in `API_TESTS/Auditing/WriteRoutesTests.cs` (the search among those that leave no entry), in the task that adds the route.
- Every screen task: Arabic and English messages in `frontend/packages/i18n/src/messages/ar.json` and `en.json`, feminine "you", no exclamation marks, semantic tokens, logical CSS, `<bdi>` around names, `dir="auto"` on her text, phones and order numbers in LTR, motion through `@dar-khadija/motion`, Arabic light checked first.
- There is no design image (spec Assumptions): build from design-system parts; open no design image. A new part goes into `UI/`, `frontend/packages/ui/gallery/` and `docs/03-design-system.md` before a page uses it.
- The API client is generated with `pnpm -C frontend gen:api` in the tasks that say "run `gen:api`". A new e2e spec that needs the API is added to `withApi` in `frontend/playwright.config.ts` and to a part in `.github/workflows/ci.yml` (and left out of every other part that would match it).

---

## Phase 1: Setup

- [X] T001 Write `docs/design/014/README.md` after the model of `docs/design/013/README.md`: no design image exists (spec Assumptions, constitution V exception); for the contact page, the messages inbox, one message, the count in the menu and the email: the existing parts each reuses, the states of the form (empty, sending, refused, waiting for a tick in the box, sent), status tones, and the proposed Arabic and English words (page, form, types, refusals, confirmation, both greetings, inbox, statuses, email states, warnings, the email itself), and the screenshot approval in T047. Docs 02, 03, 04, 05 and 06 already match plan.md
- [X] T002 [P] Add the service `mailpit` (image `axllent/mailpit:v1.35`, ports 1025 and 8025 on 127.0.0.1, `MAILPIT_SMTP_PORT` and `MAILPIT_WEB_PORT` in `.env.example`, health check) to `docker-compose.yml`, name its web page in the text that `scripts/dev.sh` prints, and in `specs/001-foundation/quickstart.md`

---

## Phase 2: Foundational, the message's rules, the tables, the outbox and the email (blocks everything)

**Goal**: the server knows what a message is, can keep a promise to send something, and can send an email. No route yet; the shop looks the same.

### Tests

- [X] T003 [P] Write failing unit tests in `D_TESTS/Contact/ContactMessageTests.cs`: every event of plan.md, Rules (sent, read, taken, status set, note written) from every status, who has it after each, Spam only back to New, `ChangedAt` untouched by reading, and deletion by age one second before and after 30 days and 12 months for each status
- [X] T004 [P] Write failing unit tests in `D_TESTS/Contact/ContactTextTests.cs` (1, 100 and 101 characters of name, a line break in it, 9, 10, 2,000 and 2,001 of text, spaces only, HTML and web addresses kept as text, an order number of 30 and 31) and `D_TESTS/Orders/OrderNumberTests.cs` (reading "dk 261223 4821", "٢٦١٢٢٣٤٨٢١", lower case, a beginning, and something else)
- [X] T005 [P] Write failing unit tests in `APP_TESTS/Contact/ContactEmailTests.cs`: subject and rows, HTML and quotes in every typed field encoded, line breaks, no order number, not checked, greeting in her language in the WhatsApp link, no name in that link, Cairo time, text part, and in `APP_TESTS/OutboxRetriesTests.cs` the waiting times of plan.md up to 24 hours
- [X] T006 [P] Write failing integration tests in `API_TESTS/Outbox/OutboxTests.cs`: an event is saved only when its transaction is; handled once; retried at the right times with `FakeClock`; given up after 24 hours; a row whose server died comes back after two minutes; two processors at once handle ten rows ten times; one failing type does not hold up the next row; a database that is away is logged once; ended rows gone after 30 days; the check constraints
- [X] T007 [P] Write failing integration tests in `API_TESTS/Contact/SmtpEmailSenderTests.cs` against Mailpit in Testcontainers: Arabic subject, both parts, `Message-ID`, `Auto-Submitted`, no `Reply-To`; a refused and an unreachable server fail without the address in the log; the API does not start in production with a missing setting or `Security` None

### Implementation

- [X] T008 Take `Beginning` out of `APP/Orders/Admin/OrderSelection.cs` (`NumberIn`) into `D/Orders/OrderNumber.cs` and add `Read`; the order search uses it and its tests stay as they are (T004)
- [X] T009 Implement `ContactMessage`, `ContactMessageEmail`, their enums, `ContactText` and `ContactErrors` in `D/Contact/`, with `IAuditedForAdmins`, `[AuditedWithoutValue]` and `[NotAudited]` as in plan.md, Data (T003, T004, T008)
- [X] T010 Write `OutboxMessage` in `INFRA/Outbox/`, map the three tables with indexes and check constraints in `INFRA/Persistence/Configurations/ContactConfigurations.cs` and `OutboxConfiguration.cs`, add the sets to `IAppDbContext` (not the outbox, which is only `INFRA`'s), and create the migration `ContactMessages` (T009)
- [X] T011 Implement `IOutbox` and `IOutboxHandler` in `APP/Abstractions/`, `OutboxRetries` in `APP/Outbox/` (public, because `APP_TESTS` sees no internals), and `Outbox` and `OutboxProcessor` in `INFRA/Outbox/` as in plan.md, Outbox and email; delete ended rows in `INFRA/Auth/AuditCleanupService.cs` (T005, T006, T010)
- [X] T012 Implement `IEmailSender` in `APP/Abstractions/`, `EmailSettings` and `SmtpEmailSender` in `INFRA/Email/` with MailKit 5.2 in `backend/Directory.Packages.props`; check the settings in `CheckSettings`; add the section `Email` and `Dashboard:Address` to `API/appsettings.json`, Mailpit and `http://localhost:3001` to `appsettings.Development.json`, and values that are enough to start to `API_TESTS/Fixtures/ApiFactory.cs` (T002, T007)

**Checkpoint**: `dotnet test backend` is green, the API starts with and without Mailpit, and nothing can be sent yet.

---

## Phase 3: User Story 1, server - Shopper sends a message (Priority: P1)

**Goal**: `POST /contact` saves a message and the brand gets its email.

**Independent Test**: send a message in English as a guest; Mailpit shows one Arabic email with her text, and the database one New message. Stop Mailpit, send another, start it again: the second email comes by itself.

### Tests

- [X] T013 [P] [US1] Write failing integration tests in `API_TESTS/Contact/SendContactMessageTests.cs`: guest and customer (tied to her account also with another name and phone); a new guest gets one cookie; local, foreign and wrong phones; every field refused at its limits; an order number that does not exist; the same `sendKey` twice and at the same moment; `dk_session` without a session 401; a blocked customer refused; a guest whose browser keeps no cookies; a body over 32 KB; no name, phone, text or address in the logs, also when saving fails
- [X] T014 [P] [US1] Write failing integration tests in `API_TESTS/Contact/ContactEmailTests.cs` with a fake sender: one email to the brand address of the moment of sending, within 10 seconds by the running job (SC-001); sender down, then back; given up after 24 hours; no brand email, and one set later; a message deleted before its email; a changed email state leaves the message's `RowVersion` alone; the payload holds only an id
- [X] T015 [P] [US1] Extend `API_TESTS/Customers/DeleteAccountTests.cs`: messages of her account, with her phone sent as a guest, in every status, and a waiting email; another shopper's stay; her words in the search over every text column
- [X] T016 [P] [US1] Write failing integration tests in `API_TESTS/Contact/ContactLimitTests.cs`: 3 an hour per visitor, 3 per phone over many guests, 30 per address over many guests and phones, IPv6 by /64; `Retry-After`; each window ending with `FakeClock`; a refused text and a repeated `sendKey` cost no try; hashed keys; the existing `ReviewLimitTests` unchanged

### Implementation

- [X] T017 [US1] Take the script of `INFRA/Reviews/ReviewLimits.cs` into `INFRA/Shopping/WindowCounters.cs` for any number of counters; implement `IContactLimits` (`CountAsync`), `ContactLimits` and `ContactSettings` (section `Contact`, checked at start, defaults in `API/appsettings.json`) in `INFRA/Contact/`, with their keys in `CustomerKeys` (T016)
- [X] T018 [P] [US1] Implement `ContactEmail` (subject, HTML and text part, encoding, links; public, because `APP_TESTS` sees no internals) in `APP/Contact/` (T005)
- [X] T019 [US1] Implement `SendContactMessage` with its validator (steps 2, 3, 4, 6 and 7 of plan.md, Sending a message; `IsChecked` stays false until T043) in `APP/Contact/` and its route in `API/Endpoints/Storefront/ContactEndpoints.cs`; run `gen:api` (T011, T013, T017)
- [X] T020 [US1] Implement the outbox handler `SendContactEmail` with `GiveUpAsync` in `APP/Contact/` (T012, T014, T018, T019)
- [X] T021 [US1] Delete her messages in `APP/Customers/Profile/DeleteAccount.cs` between her orders and her reviews, and name messages in `account.deletion.warning` under `storefront` in `ar.json` and `en.json` (T015, T019)

**Checkpoint**: the API takes messages. Not for release: until Phase 7 only the limits stand between it and bots.

---

## Phase 4: User Story 1, screens - The contact page (Priority: P1)

**Goal**: on `/contact` she finds every way to reach the shop and sends a message.

**Independent Test**: at 390 px in Arabic, fill in and send the form with the keyboard only; the confirmation is read out. With no WhatsApp number, map or hours in the settings, nothing empty is left on the page.

### Tests

- [ ] T022 [P] [US1] Write failing component tests in `UI/SocialLinks.test.tsx`, `UI/WhatsAppButton.test.tsx` (`text` in the link) and `STORE/components/OrderOnWhatsApp.test.tsx` (greeting per language)
- [ ] T023 [P] [US1] Write failing component tests in `CONTACT/_components/ContactForm.test.tsx`: each refusal at its field with the focus on the first; the others above the button with the waiting time and WhatsApp, or without it; what she typed stays; counter; prefilled for a customer without overwriting; `sendKey` kept while she repeats and new after a change; the shop's queue; sending also without cookies; confirmation takes the focus; another message starts empty except name and phone; and in `ContactDetails.test.tsx` every part missing, one after the other

### Implementation

- [ ] T024 [P] [US1] Take `SocialLinks` out of `UI/Footer.tsx` with a look for light surfaces, add `text` to `WhatsAppButton`, show both in the gallery and in `docs/03-design-system.md`; the greeting in `STORE/components/Shell.tsx` and `OrderOnWhatsApp.tsx` (T022)
- [ ] T025 [US1] Build `CONTACT/page.tsx` (metadata, `revalidate` as in `about/page.tsx`) with `ContactDetails` and its motion (T023, T024)
- [ ] T026 [US1] Build `ContactForm` and `useContactErrorText` in `CONTACT/_components/`, with its texts passed only on this page (T019, T023, T025)
- [ ] T027 [US1] Write `frontend/e2e/storefront-contact.spec.ts`: a guest sends in Arabic with the keyboard, a customer finds her name and phone, the email is in Mailpit (`frontend/e2e/support/mailbox.ts`), a repeated sending after a lost answer gives one email, the links of the page and of the floating button; add it to `withApi`, and the limits of `Contact` raised in the e2e job of `.github/workflows/ci.yml`; weigh the page (265 KB) and measure that nothing shifts (T020, T026)

**Checkpoint**: US1 is complete. Stop and look at the page and at the email in Mailpit (http://localhost:8025).

---

## Phase 5: User Story 2, server - Admin handles messages (Priority: P1)

**Goal**: search, read, take, decide and note through the API, and old messages leave by themselves.

**Independent Test**: two admins take one New message at the same moment: it is In progress, belongs to one of them, and the other's next read says to whom.

### Tests

- [ ] T028 [P] [US2] Write failing integration tests in `API_TESTS/Contact/MessageInboxTests.cs`: each filter and their combination; all without Spam; `q` by whole phone (local, foreign), number and its beginning, words of the name in another order and spelling, and nothing found; counts; pages; the order's link, `isOfAnotherPhone` for the recipient's, extra and customer's phone, her account, a stranger, and an order whose customer deleted her account; every email state; `emailsFail` with the newest due message sent, waiting for 59 and 61 minutes, failed, without a brand email, and after emails go out again
- [ ] T029 [P] [US2] Write failing integration tests in `API_TESTS/Contact/HandleMessageTests.cs`: read twice; take a New, a taken and a Spam one; the race of two; status and note with an old version; back to New clears who has it; Spam and back, and Spam to Closed refused; one audit entry per change without name, phone, text or note, also for the first reading, none for a second one or for searching; all three roles may, a shopper may not
- [ ] T030 [P] [US2] Write failing integration tests in `API_TESTS/Contact/OldMessagesTests.cs`: Spam after 30 days, Replied and Closed 12 months after the last change (a note moves it), New and In progress never; more than one batch; `ContactMessage` and `MessageSelection` agree

### Implementation

- [ ] T031 [US2] Implement `MessageSelection`, `SearchMessages`, `CountMessages` and `GetMessage` with their validators in `APP/Contact/Admin/` (T028)
- [ ] T032 [US2] Implement `MarkMessageRead`, `TakeMessage`, `SetMessageStatus` and `SaveMessageNote` with their validators in `APP/Contact/Admin/` (T029, T031)
- [ ] T033 [US2] Map the seven routes in `API/Endpoints/Admin/MessagesEndpoints.cs` with their rows in `EndpointPolicyTests.cs` and `WriteRoutesTests.cs`; run `gen:api` (T031, T032)
- [ ] T034 [US2] Implement `DeleteOldMessages` in `APP/Contact/` and call it in `INFRA/Auth/AuditCleanupService.cs` (T030, T031)

---

## Phase 6: User Story 2, screens - The inbox (Priority: P1)

**Goal**: the staff answer shoppers from the dashboard.

**Independent Test**: find a message by its phone number, press "الرد على واتساب", and see in a second admin's dashboard that it is In progress and who has it; under 20 seconds for the first two (SC-003).

- [ ] T035 [P] [US2] Write failing component tests in `INBOX/filters.test.ts`, `INBOX/MessageList.test.tsx`, `INBOX/[id]/MessageView.test.tsx` and `DASH/components/Sidebar.test.tsx`: the search never in the address; unread in words; Spam only in its own list; the reply is a link in her language that also takes the message; a colleague's name before the reply; the 409 of a race; a conflict keeps the typed note; the order's link and warning; her text never a link or HTML; each email state; the warning while emails fail; no reply for Spam; marks as read once; the count only with `messages.read`
- [ ] T036 [US2] Build `page.tsx`, `MessageList.tsx`, `filters.ts`, `columns.tsx` and `messages.ts` in `INBOX/`, with the warning while emails fail (T033, T035)
- [ ] T037 [US2] Build `INBOX/[id]/page.tsx` and `MessageView.tsx` with the reply, the call link, status, note, order and email state (T036)
- [ ] T038 [US2] Show the number of New messages in `DASH/components/SidebarLink.tsx`; add the entity `ContactMessage` with its texts to `DASH/app/[locale]/(admin)/settings/audit-log/` (T036)
- [ ] T039 [US2] Write `frontend/e2e/dashboard-messages.spec.ts`: a message from the form → New in the list and the menu → found by phone → opened from the link in its email → taken (finding it by phone and opening WhatsApp timed against the 20 seconds of SC-003) → a second admin sees who has it → Replied, note, Spam and back; add it to `withApi`; give it and `storefront-contact` a CI part `contact` in `.github/workflows/ci.yml` and leave them out of `dashboard` and `rest` (T027, T037, T038)

**Checkpoint**: both P1 stories work together. Stop and check them on their own.

---

## Phase 7: User Story 3 - Spam is blocked (Priority: P2, needed before release) 🎯 MVP

**Goal**: bots are kept out, and a shopper whose check cannot run still reaches the shop.

**Independent Test**: send with the hidden field filled, with a failed check, without a check, and a fourth time within the hour: nothing, a refusal, a marked message, a refusal with the time to wait.

### Tests

- [ ] T040 [P] [US3] Write failing integration tests in `API_TESTS/Contact/ContactSpamTests.cs` with a fake verifier: the four cases above; unchecked 1 per visitor and 5 per address, with `Retry-After` and hashed keys; a failed check costs a try; a filled hidden field costs none and asks Cloudflare nothing
- [ ] T041 [P] [US3] Write failing integration tests in `API_TESTS/Contact/TurnstileVerifierTests.cs` with an HTTP stub: every row of the table in plan.md, no network address and no token in the request's log, 5 seconds, a wrong secret logged as an error; the API does not start in production without the key or with a test key; `LocalHumanVerifier` only in development
- [ ] T042 [P] [US3] Write failing component tests in `CONTACT/_components/useHumanCheck.test.tsx` and extend `ContactForm.test.tsx`: the script loads at the first focus and once; token, none after 8 seconds, script blocked, `error-callback`, `unsupported-callback`; waiting while a box is to be ticked, said in words, and `timeout-callback` when she does not tick it: told, text kept, sending again possible; reset after every sending; `CAPTCHA_FAILED` keeps the text; the hidden field out of the tab order and the accessibility tree

### Implementation

- [ ] T043 [US3] Implement `IHumanVerifier`, `TurnstileSettings`, `TurnstileVerifier` and `LocalHumanVerifier` in `APP/Abstractions/` and `INFRA/Contact/`, add `CountUncheckedAsync` to `IContactLimits`, and add steps 1 and 5 to `SendContactMessage`, which now sets `IsChecked`; run `gen:api` (T040, T041)
- [ ] T044 [US3] Build `useHumanCheck` with `TURNSTILE_SITE_KEY` from `CONTACT/page.tsx`, the room for the box and the hidden field in `ContactForm`; check in Cloudflare's list how the widget is told Arabic (T042, T043)
- [ ] T045 [US3] Show "لم يتم التحقق" in `INBOX/`, and extend both e2e specs with a replaced Turnstile script (`frontend/e2e/support/turnstile.ts`): passes, fails, cannot load; set the test site key in the environment of the e2e job of `.github/workflows/ci.yml`, before "Build both apps", because the first copy of the page is drawn during the build, and hand it on in `frontend/playwright.config.ts` (T044)

**Checkpoint**: all stories work together. From here the feature may be released.

---

## Phase 8: Polish & Cross-Cutting

- [ ] T046 [P] Add `/contact` with every state of the form, the inbox and one message to the axe and keyboard specs (320 to 1440 px, both languages and colours) in `frontend/e2e/storefront-a11y.spec.ts` and `dashboard-messages.spec.ts`; with reduced motion only fades; Lighthouse on `/contact`
- [ ] T047 Write `specs/014-contact-messages/quickstart.md` with the checks, times and page weight, how to read the test mailbox, and what Andrew sets up before launch (plan.md, Release notes); run all backend, unit, browser and gallery tests; check the time of every part in `.github/workflows/ci.yml`; add the rules of contact, outbox and email to `CLAUDE.md` (outbox only with ids, `ContactMessageEmails`, limits, deletion by age and with the account, `IHumanVerifier`, the stack line with MailKit and Mailpit); take screenshots of every screen named in the spec's Assumptions and of the email (Arabic, light, mobile and desktop) for Andrew's approval

---

## Dependencies & Execution Order

```text
Setup → Foundational → US1 server ─┬→ US1 screens ─┬→ US2 screens → US3 (MVP) → Polish → T047 (Andrew)
                                   └→ US2 server ──┘
```

- **US2** needs messages to show, so its tests send them through the route of US1 (T019). Its e2e spec uses the form (T026) and the mailbox helper (T027).
- **US3** changes `SendContactMessage` and `ContactForm`, so it comes after both. Its server part (T043) could be built right after Phase 3. Until it is done every message is "not checked".
- Do not release before Phase 7 is finished. The API goes out before the storefront (plan.md, Release notes).
- Serialize `gen:api` in T019, T033 and T043. There is one migration (T010); a later change of the tables goes into it while the branch is not merged.
- Shared files: `AuditCleanupService.cs` (T011, T034), `SendContactMessage.cs` (T019, T043), `ContactLimits.cs` (T017, T043), `ContactForm.tsx` with its test (T023, T026, T042, T044), `ci.yml` and `playwright.config.ts` (T027, T039, T045), `docs/03-design-system.md` (T024), `ar.json` and `en.json` (every screen task).
- Within a phase: failing tests first, then implementation in ID order, except tasks marked [P].

## Parallel Examples

```text
Setup:        T001 beside T002
Foundational: T003 to T007; then T008 to T010 in order, and T012 beside T011
US1 server:   T013 to T016; then T018 beside T017
US1 screens:  T022, T023
US2 server:   T028 to T030; then T032 beside T034
US3:          T040 to T042
```

## Implementation Strategy

1. **MVP**: Phases 1 to 7. Look at the page and the email after Phase 4, at both P1 stories after Phase 6, and at the whole after Phase 7.
2. **Finish**: Polish, then Andrew's screenshot review (T047) and the pull request.

Commit after each task or small group, using Conventional Commits. Stop after each phase so the context can be cleared.
