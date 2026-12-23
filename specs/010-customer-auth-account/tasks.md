# Tasks: Customer accounts (WhatsApp OTP) and profile

**Input**: Design documents from `specs/010-customer-auth-account/`

**Prerequisites**: plan.md (revised 2026-12-22), spec.md (with Clarifications 2026-12-22). There is no separate research.md, data-model.md or contracts/; "plan.md, Data", "plan.md, Contracts" and so on mean the sections of plan.md.

**Tests**: Included. Constitution principle X requires them. Write each phase's tests first and see them fail before implementing.

**Organization**: One foundational phase for codes, customers and sessions, then one phase per user story. US3 is split in two phases (profile, addresses) to keep each reviewable.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story the task belongs to; US1a is "Lists follow her when she logs in"
- Paths are relative to the repository root. `STORE` means `frontend/apps/storefront`. `SHOP` means `frontend/apps/storefront/app/[locale]/(shop)`. `UI` means `frontend/packages/ui/src/components`. `D` means `backend/src/DarKhadija.Domain`. `APP` means `backend/src/DarKhadija.Application`. `INFRA` means `backend/src/DarKhadija.Infrastructure`. `API` means `backend/src/DarKhadija.Api`. `D_TESTS` means `backend/tests/DarKhadija.Domain.Tests`. `API_TESTS` means `backend/tests/DarKhadija.Api.IntegrationTests`.
- **Reuse the 002–009 building blocks**:
  - Sessions: `D/Admins/RefreshToken.cs`, `APP/Admins/SessionService.cs`, `APP/Admins/Auth/RefreshSession.cs`, `INFRA/Auth/AdminLocks.cs`, `API/Auth/AdminAuth.cs`, `API/Auth/AdminCookies.cs`. One-time tokens in Redis: `INFRA/Auth/ChallengeStore.cs`. Keys: `INFRA/Auth/AuthKeys.cs`.
  - Redis with a Lua script and the instance prefix: `INFRA/Shopping/RedisCartStore.cs`, `NewGuestLimit.cs`. Shopper address: `API/Middleware/ShopperAddress.cs`. HTTP client: the revalidation webhook in `INFRA/Revalidation/`.
  - Lists: `ICartStore`, `IFavoritesStore`, `IShopper`, `CartLimits.MostPieces`, `CartPricing`. Phones: `D/ValueObjects/PhoneNumber.cs`. Cairo dates: `CairoTime`.
  - Storefront: `createApi` with `SendRequest`, `ShopProvider`, `serverShopStore`, `FavoritesView`, `ShopFrame` (message groups). UI parts: `CodeInput`, `TextField`, `Select`, `Checkbox`, `Field`, `Alert`, `Modal`, `Toast`, `Skeleton`.
- Phones, codes, names, emails and dates of birth never appear in logs, problem details or Redis keys. `Customer` is never `IAudited`.
- Integration tests follow the existing pattern: `sealed class XTests(Backing backing) : IAsyncLifetime` with `AdminApi`, `FakeClock`, `Shopper` and `CatalogSetup` from `API_TESTS/Fixtures/`.
- Every screen task: Arabic and English messages in `frontend/packages/i18n/src/messages/ar.json` and `en.json` (under `storefront`), feminine "you", semantic tokens, logical CSS, phones and codes LTR, motion through `@dar-khadija/motion`, Arabic light checked first. The messages of login and account are passed only to those pages, not through `ShopFrame`.
- There is no design image (spec Assumptions): build from design-system parts; open no design image. A new part goes into `UI/`, `frontend/packages/ui/gallery/` and `docs/03-design-system.md` before a page uses it.
- Every task that adds or changes a route ends with `pnpm -C frontend gen:api` and no type errors. A new e2e spec that needs the API is added to `withApi` in `frontend/playwright.config.ts` and to a part in `.github/workflows/ci.yml`.

---

## Phase 1: Setup

- [X] T001 Align the canonical docs with spec.md and plan.md before code (constitution XII): `docs/02-product-spec.md` §2.7 (session length, limits, agreement, phone change alert, deletion, addresses), `docs/04-architecture.md` (customer cookies in place of a Bearer token, Redis keys, session tables, SQL stores, settings, no phone in keys), `docs/05-data-model.md` (tables of plan.md, Data; own refresh token table), `docs/06-api-contract.md` (routes and errors of plan.md, Contracts; remove `isNewCustomer`, `DELETE /me` and `/me/phone/confirm`)

---

## Phase 2: Foundational, codes, customers and sessions (blocks everything)

**Goal**: the server can send and check a code, keep a customer and hold her session. No route yet.

### Tests

- [X] T002 [P] Write failing unit tests in `D_TESTS/ValueObjectTests.cs` for `PhoneNumber.CreateEgyptianMobile`: the formats of the spec, `10…`, `20…`, Arabic-Indic and Persian digits, separators, a landline and a foreign number are `PHONE_NOT_EGYPTIAN`
- [X] T003 [P] Write failing unit tests in `D_TESTS/Auth/OtpPolicyTests.cs` (lifetime, tries, cooldown, limits) and `D_TESTS/Auth/SessionTokenTests.cs` (admin 7/30 days as before, customer 30 days/1 year, grace, reuse)
- [X] T004 [P] Write failing unit tests in `D_TESTS/Customers/CustomerTests.cs`: age 13 on the birthday in Cairo, future and over 120 years refused, name and email rules, agreement required, deletion clears every personal column
- [X] T005 [P] Write failing integration tests in `API_TESTS/Customers/OtpStoreTests.cs`: right code once, two checks at once let one through, 5th wrong try locks, expiry, a code of another purpose or customer is refused, no phone or code readable in Redis keys or values except the phone inside the challenge, each of the four limits, the last third of the shop-wide cap kept for customers, one error logged at each of its two points, and the refund after a provider failure
- [X] T006 [P] Write failing integration tests in `API_TESTS/Customers/WhatsAppSenderTests.cs` with a fake HTTP handler: template, language and code in the request, one retry on timeout and 5xx, none on 4xx, `OTP_PROVIDER_FAILED`, nothing personal in the logs; and that the API refuses to start outside Development without its settings or with `Otp:FixedCode`

### Implementation

- [X] T007 [P] Add `CreateEgyptianMobile` to `D/ValueObjects/PhoneNumber.cs` (T002)
- [X] T008 Take the rotation rule out of `D/Admins/RefreshToken.cs` into `D/Auth/SessionToken.cs` without changing the admins' table or behaviour; add `D/Auth/OtpPolicy.cs`, `OtpPurpose.cs` and `D/Customers/CustomerRefreshToken.cs` (T003)
- [X] T009 Implement `D/Customers/Customer.cs`, `Gender.cs` and `CustomerErrors.cs` (plan.md, Data) (T004)
- [X] T010 Add the EF configurations and the `DbSet`s for Customers and CustomerRefreshTokens in `INFRA/Persistence/`, with the filtered unique phone index and the check constraint, and the migration `Customers` (after T008, T009)
- [X] T011 Add `Auth:OtpKey` to `INFRA/Auth/AuthKeys.cs`; define `IOtpStore`, `IOtpLimits`, `IRegistrationStore` in `APP/Abstractions/Auth/` and implement them in `INFRA/Customers/` (plan.md, Data and Limits) (T005)
- [X] T012 Define `APP/Abstractions/Auth/IOtpSender.cs` (code and phone-changed alert); implement `INFRA/Customers/WhatsAppSender.cs`, after checking Meta's current documentation, and `ConsoleOtpSender.cs` with the start-up checks; document the settings in `appsettings.json` (T006)
- [X] T013 Implement `CustomerSessions`, `CustomerSessionCheck` and `ICustomerLocks` in `APP/Customers/Auth/` and `INFRA/Customers/`, customer tokens with the audience `dk-storefront` in `INFRA/Auth/JwtTokenService.cs`, `API/Auth/CustomerAuth.cs` (the token is read from the cookie) and `API/Auth/CustomerCookies.cs` (after T010)

**Checkpoint**: all backend tests pass, the admin sign-in tests unchanged.

---

## Phase 3: User Story 1 - New shopper registers with WhatsApp OTP (Priority: P1) 🎯 MVP

**Goal**: phone → code → profile → signed in, back where she started.

**Independent Test**: with the fixed development code, register a new number on `/ar/login?returnTo=…` and land on that page signed in. Her bag is still the guest bag until Phase 4.

### Tests

- [X] T014 [P] [US1] Write failing integration tests in `API_TESTS/Customers/SignInTests.cs`: send, verify and register with every error code of plan.md, Contracts; same send answer for known and unknown phones, except `OTP_BUSY` in the reserved third of the shop-wide cap; cookie flags; an existing number signs in directly; blocked only after a correct code; the registration token works once; two registrations of one phone at once; agreement required only while a page is published; per-address limits with `Retry-After`; no phone, code or name in the logs
- [X] T015 [P] [US1] Write failing tests in `frontend/packages/ui/src/components/fields.test.tsx` for `PhoneField` (fixed +20, LTR, Arabic digits), `DateOfBirthField` (three labelled selects, days of the month, localised months) and `SegmentedControl` (radio semantics, arrow keys in RTL)
- [X] T016 [P] [US1] Write failing tests in `STORE/components/login/LoginSteps.test.tsx`: step changes and focus, sends on the sixth digit, countdown and resend, tries left, locked and expired codes, steps survive a reload, the checkbox message; and move the cases of the dashboard's `safeReturnPath` to `frontend/packages/i18n/src/returnPath.test.ts`
- [X] T017 [P] [US1] Write a failing `frontend/e2e/storefront-login.spec.ts` (Arabic, mobile): register a new number from a product page and return to it; a wrong code; a reload at the code step

### Implementation

- [X] T018 [US1] Implement `SendCode`, `VerifyCode` and `Register` in `APP/Customers/Auth/` with validators, `API/Auth/CustomerRateLimits.cs`, and map them in `API/Endpoints/Storefront/CustomerAuthEndpoints.cs`; run `gen:api` (after T013, T014)
- [X] T019 [P] [US1] Add `UI/PhoneField.tsx`, `UI/DateOfBirthField.tsx` and `UI/SegmentedControl.tsx` with gallery samples and entries in `docs/03-design-system.md` (T015)
- [X] T020 [P] [US1] Move the safe return path rule to `frontend/packages/i18n/src/returnPath.ts` and use it in the dashboard's `lib/auth/return-path.ts` and in `STORE/lib/auth/returnPath.ts` (T016)
- [X] T021 [US1] Build `SHOP/login/page.tsx`, `STORE/components/login/*` and `STORE/lib/auth/signInSteps.ts` (plan.md, Frontend design); add `react-hook-form` to the storefront; raise the limits and set the fixed code for browser tests in `.github/workflows/ci.yml` and `frontend/playwright.config.ts` (after T018 to T020)

**Checkpoint**: registration works from start to end.

---

## Phase 4: User Story 1a - Lists follow her when she logs in (Priority: P1)

**Goal**: the bag and favourites belong to the account, on every device.

**Independent Test**: fill a guest bag, sign in to an account that has a bag, and compare with the scenarios of the spec; open the account in a second browser and see the same lists.

### Tests

- [X] T022 [P] [US1a] Write failing unit tests in `D_TESTS/Shopping/ListMergeTests.cs`: the spec's scenarios, stock and 10-piece caps, never below either line, sold-out lines, `PriceSeen`, 30 lines and 200 favourites with the order of plan.md, `listsFull`
- [X] T023 [P] [US1a] Write failing integration tests in `API_TESTS/Customers/CustomerListsTests.cs`: the 009 add, change, remove, seen, import and favourites behaviour for a customer, two adds at once, the 31st line, two devices, no guest cookie for a customer, the new-guest limit does not count her, 401 `SESSION_ENDED` and no guest when only `dk_session` is left
- [X] T024 [P] [US1a] Write failing integration tests in `API_TESTS/Customers/GuestMergeTests.cs`: merge at sign-in and at registration, guest keys and cookie gone, a second sign-in adds nothing, a failed transaction leaves the guest lists untouched

### Implementation

- [X] T025 [US1a] Give `D/Shopping/ShopperId.cs` the customer kind and implement `D/Shopping/ListMerge.cs`, `Cart.cs`, `CartItem.cs` and `Favorite.cs`; add their configurations and the migration `CustomerLists` (after T022)
- [X] T026 [US1a] Implement `INFRA/Shopping/SqlCartStore.cs`, `SqlFavoritesStore.cs`, `ShopperCartStore.cs` and `ShopperFavoritesStore.cs`, and `API/Shopping/RequestShopper.cs` in place of the `IShopper` part of `GuestCookie` (T023, after T025)
- [X] T027 [US1a] Implement `APP/Storefront/Shopping/GuestMerge.cs` and call it from `VerifyCode` and `Register`; say `listsFull` once after sign-in in `STORE/components/login/LoginSteps.tsx` (T024, after T026)
- [X] T028 [US1a] Add the merge and the second browser to `frontend/e2e/storefront-login.spec.ts` (after T027)

**Checkpoint**: MVP. A shopper registers and keeps her bag.

---

## Phase 5: User Story 2 - Returning customer signs in (Priority: P1)

**Goal**: she stays signed in while she keeps visiting, and can log out.

**Independent Test**: sign in, move the clock 10 days: still signed in. Log out: the bag is empty and `/account` asks her to sign in.

### Tests

- [X] T029 [P] [US2] Write failing integration tests in `API_TESTS/Customers/CustomerSessionTests.cs`: 10, 31 and 40 days with visits, 1 year, two renewals at once, reuse ends the session, logout ends it at once and works without a session, a blocked customer's session is refused, a dashboard token never opens customer routes nor the reverse, clean-up of ended tokens
- [X] T030 [P] [US2] Write failing tests in `STORE/lib/auth/renewSession.test.ts` (one renewal for many waiting calls, the body is sent again, renewal refused → repeated as a guest, network failure signs nobody out) and in `STORE/proxy.test.ts` (account pages without `dk_session` go to login with `returnTo`)

### Implementation

- [X] T031 [US2] Implement `RefreshCustomerSession` and `LogoutCustomer` in `APP/Customers/Auth/`, map both in `CustomerAuthEndpoints.cs`, and add customer tokens to `INFRA/Auth/AuditCleanupService.cs`; run `gen:api` (T029)
- [X] T032 [US2] Implement `STORE/lib/auth/renewSession.ts`, use it in `STORE/lib/shop/serverShopStore.ts` and in the API client of the account pages (`STORE/components/account/AccountFrame.tsx`; `Providers.tsx` has no API client), and protect `/account` in `STORE/proxy.ts` (T030, after T031)
- [X] T033 [US2] Add `UI/AccountNav.tsx` with a gallery sample and an entry in `docs/03-design-system.md`; build `SHOP/account/layout.tsx` with it and `STORE/components/account/LogoutButton.tsx`, which also clears recently viewed products (after T032)
- [X] T034 [US2] Add to `frontend/e2e/storefront-login.spec.ts`: a returning customer, an add with an expired access token, logout and the empty bag (after T033)

**Checkpoint**: sessions last and end as the spec says.

---

## Phase 6: User Story 3 - Customer manages her profile (Priority: P1)

**Goal**: she edits her details, changes her phone and can delete the account.

**Independent Test**: change the name and the phone, see another browser signed out, then delete the account and register again with the same phone.

### Tests

- [X] T035 [P] [US3] Write failing integration tests in `API_TESTS/Customers/ProfileTests.cs`: read and change with validation, the phone cannot be changed by PUT; phone change with `PHONE_TAKEN` only after the code, a challenge of another customer, other sessions ended and this one kept, alert to the old number, a failed alert changes nothing
- [X] T036 [P] [US3] Write failing integration tests in `API_TESTS/Customers/DeleteAccountTests.cs`: needs the code, clears personal data, bag, favourites and every session (addresses follow in T041), the phone registers again as a new customer, nothing personal is left in any table
- [X] T037 [P] [US3] Write failing tests in `STORE/components/account/ProfileForm.test.tsx`, `PhoneChange.test.tsx` and `DeleteAccount.test.tsx`: server errors at their field, saved message, code step, final warning

### Implementation

- [X] T038 [US3] Implement the use cases of `APP/Customers/Profile/` and map them in `API/Endpoints/Storefront/ProfileEndpoints.cs`; run `gen:api` (T035, T036)
- [X] T039 [US3] Build `SHOP/account/page.tsx`, `STORE/lib/auth/useProfile.ts` and `ProfileForm.tsx`, `PhoneChange.tsx`, `DeleteAccount.tsx` in `STORE/components/account/`, sharing the code step with login (T037, after T038)
- [X] T040 [US3] Write `frontend/e2e/storefront-account.spec.ts` (Arabic, mobile): edit, phone change with a second browser signed out, deletion and new registration (after T039)

**Checkpoint**: the profile part of US3 is complete.

---

## Phase 7: User Story 3 - Customer manages her addresses (Priority: P1)

**Goal**: addresses that checkout (011) can use.

**Independent Test**: add two addresses, make the second the default, delete it, and see the first become the default again.

### Tests

- [X] T041 [P] [US3] Write failing unit tests in `D_TESTS/Customers/CustomerAddressTests.cs` (required fields, lengths, extra phone, default rules, limit of 10) and integration tests in `API_TESTS/Customers/AddressTests.cs` (every route and error, another customer's address is 404, a governorate switched off later, two defaults at once, the public governorate list has active ones only, deleting the account deletes its addresses)
- [X] T042 [P] [US3] Write failing tests in `STORE/components/account/AddressList.test.tsx` and `AddressForm.test.tsx`: order, default badge, not-deliverable note, errors at their field, delete confirmation, empty state

### Implementation

- [X] T043 [US3] Implement `D/Customers/CustomerAddress.cs`, its configuration and the migration `CustomerAddresses`; the use cases in `APP/Customers/Addresses/`; `AddressEndpoints.cs` in `API/Endpoints/Storefront/` (the public governorate list exists since 003); clear addresses in `DeleteAccount`; run `gen:api` (T041)
- [X] T044 [US3] Build `SHOP/account/addresses/page.tsx`, `AddressList.tsx` and `AddressForm.tsx` in `STORE/components/account/`, and add the addresses to `frontend/e2e/storefront-account.spec.ts` (T042, after T043)

**Checkpoint**: US3 is complete.

---

## Phase 8: User Story 4 - Customer sees her orders and favourites (Priority: P2)

**Goal**: one account area for everything of hers; 011 and 013 fill in orders and reviews.

**Independent Test**: open each entry of the account area in both languages; the header menu's and footer's order links lead to a page.

- [X] T045 [P] [US4] Write failing tests in `STORE/components/account/OrdersEmpty.test.tsx` and add the four account entries, without reviews, to `frontend/e2e/storefront-account.spec.ts`
- [X] T046 [US4] Build `SHOP/account/orders/page.tsx` with `OrdersEmpty.tsx`, and `SHOP/account/favorites/page.tsx` with 009's `FavoritesView` (after T045)

---

## Phase 9: Polish & Cross-Cutting

- [X] T047 [P] Measure SC-002a and the SQL add with an opt-in test in `API_TESTS/Customers/CustomerSpeedTests.cs` (skipped unless `CUSTOMER_SPEED=1`): merge of 30 lines under 300 ms, add p95 under 150 ms
- [X] T048 [P] Add `/login` (each step) and every account page to `frontend/e2e/storefront-a11y.spec.ts`: Arabic and English, light and dark, keyboard only; check steps, dialogs, reduced motion and layout shift in `frontend/e2e/storefront-motion.spec.ts`
- [X] T049 Weigh the pages against 265 KB gz and write `specs/010-customer-auth-account/quickstart.md`: how to try each story, the settings, the launch requirements of plan.md, how to measure SC-001 and SC-002 by hand, the results of T047 and the weights
- [X] T050 [P] Add the 010 rules to `CLAUDE.md` (who is shopping, no guest fallback, personal data in logs and keys, sessions, the merge) and re-check that `docs/02`, `docs/04`, `docs/05` and `docs/06` match what was built
- [X] T051 Run a security review of the branch, then every check once: `dotnet build backend`, `dotnet test backend`, `pnpm -C frontend lint`, `typecheck`, `test`, `build`, `e2e`; fix what fails
- [X] T052 Show Andrew screenshots of the three login steps, profile, phone change, addresses, orders and favourites (Arabic, light, mobile and desktop, scale 0.5) and apply the changes Andrew asks for (constitution V). 010 is not finished without this approval. *All approved by Andrew on 2026-12-23*

---

## Dependencies & Execution Order

```text
Setup → Foundational → US1 → US1a (MVP) → US2 ─┬─ US3 profile → US3 addresses ─┬─ Polish → T052 (Andrew)
                                               └─ US4 ─────────────────────────┘
```

- **US1a** needs a signed-in customer (US1). **US2** needs the lists, because an expired session must not fall back to a guest. **US3** and **US4** need the account layout of T033.
- Until Phase 5 an access token ends after 15 minutes without renewal; do not release before it.
- Serialize `gen:api` in T018, T031, T038 and T043, and the migrations in T010, T025 and T043.
- Shared files: `CustomerAuthEndpoints.cs` (T018, T031), `LoginSteps.tsx` (T021, T027), `serverShopStore.ts` (T032), `DeleteAccount` (T038, T043), `storefront-login.spec.ts` (T017, T028, T034), `storefront-account.spec.ts` (T040, T044, T045), `docs/03-design-system.md` (T019, T033), `ar.json` and `en.json` (every screen task).
- Within a phase: failing tests first, then implementation in ID order, except tasks marked [P].

## Parallel Examples

```text
Foundational: T002 to T006, then T007 beside T008
US1:          T014 to T017, then T019 and T020 beside T018
US1a:         T022 to T024
US2:          T029, T030
US3:          T035 to T037; T041, T042
Polish:       T047, T048, T050
```

## Implementation Strategy

1. **MVP**: Phases 1 to 4. She registers and keeps her bag; stop and check it on its own.
2. **Next**: US2, then US3, which complete the P1 scope that checkout (011) needs.
3. **Then**: US4.
4. **Finish**: Polish, then Andrew's screenshot review (T052) and the pull request.

Commit after each task or small group, using Conventional Commits. Stop after each phase so the context can be cleared.
