# Tasks: Admin authentication, roles and audit log

**Input**: Design documents from `specs/002-admin-auth-rbac/`

**Prerequisites**: plan.md, spec.md. This feature has no separate research.md, data-model.md or contracts/; "plan.md, Data model", "plan.md, Contracts" and so on mean the sections of plan.md.

**Tests**: Included. Constitution principle X requires them. Write each story's tests first and see them fail before implementing.

**Organization**: Tasks are grouped by user story so each story can be built and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story the task belongs to
- Paths are relative to the repository root. `Domain`, `Application`, `Infrastructure` and `Api` in a path are always the full `backend/src/DarKhadija.*` folders.
- Every screen task: Arabic and English messages in `frontend/packages/i18n/src/messages/`, semantic tokens, logical CSS, one primary button, entrance and hover motion through `@dar-khadija/motion`, API error codes translated, Arabic light checked first.

---

## Phase 1: Setup

**Purpose**: inputs checked, packages and local cookies ready.

- [X] T001 Confirm approved Claude Design exports exist in `docs/design/002/` for sign-in, 2FA code, 2FA setup with recovery codes, forced password change, admins (list, create and edit, reset password, turn off 2FA, "require 2FA for all"), audit log, profile and "no access", in Arabic light at minimum; if any is missing, ask Andrew and block only the screen tasks listed under Dependencies
- [X] T002 [P] Add JwtBearer, Otp.NET and QRCoder to `backend/Directory.Packages.props` and reference them from `backend/src/DarKhadija.Infrastructure/DarKhadija.Infrastructure.csproj` and `backend/src/DarKhadija.Api/DarKhadija.Api.csproj`
- [X] T003 [P] Add React Hook Form, Zod 4 and its resolver to `frontend/pnpm-workspace.yaml` and `frontend/apps/dashboard/package.json`
- [X] T004 Forward `/api` to `API_PROXY_TARGET` in `frontend/apps/dashboard/next.config.ts`, keep `/api` out of the `frontend/apps/dashboard/proxy.ts` matcher, point the dashboard's ApiProvider at its own address, and set the variable in `scripts/dev.sh`, `frontend/playwright.config.ts` and `.github/workflows/ci.yml` (plan.md, Research: Cookies on localhost)

**Checkpoint**: the gallery's API version still loads through the dashboard's own address.

---

## Phase 2: Foundational (blocks all user stories)

**Purpose**: accounts, sessions, permissions and the audit trail every story writes to.

- [X] T005 [P] Write failing unit tests for AdminUser in `backend/tests/DarKhadija.Domain.Tests/Admins/AdminUserTests.cs`: 5 failures within 15 minutes lock for 15, older failures do not count, wrong passwords and wrong codes share one count, only a completed sign-in or an Owner's reset clears it, password policy (10 characters, not common)
- [X] T006 [P] Write failing unit tests for RefreshToken in `backend/tests/DarKhadija.Domain.Tests/Admins/RefreshTokenTests.cs`: rotation, reuse detection, a token replaced less than 30 seconds ago still accepted, 7 days sliding, never beyond 30 days from sign-in
- [X] T007 [P] Implement AdminUser, AdminRole, AdminErrors and the password policy with an embedded common-password list in `backend/src/DarKhadija.Domain/Admins/` (plan.md, Data model: AdminUser) (depends on T005)
- [X] T008 [P] Implement RefreshToken in `backend/src/DarKhadija.Domain/Admins/RefreshToken.cs` (plan.md, Data model: RefreshToken) (depends on T006)
- [X] T009 [P] Implement AuditLog, AuditCategory, IAudited and NotAudited in `backend/src/DarKhadija.Domain/Auditing/`, and SecuritySettings in `backend/src/DarKhadija.Domain/Settings/SecuritySettings.cs` (plan.md, Data model)
- [X] T010 Define ITokenService, IPasswordHasher, ITotpService, IChallengeStore, ICurrentAdmin, ISecurityJournal and Permissions (role to permission set, exactly the spec.md matrix) in `backend/src/DarKhadija.Application/Abstractions/Auth/`, and add the tables to `backend/src/DarKhadija.Application/Abstractions/IAppDbContext.cs` (depends on T007, T008, T009)
- [X] T011 [P] Write unit tests that compare Permissions with every cell of the spec.md matrix in `backend/tests/DarKhadija.Application.Tests/Admins/PermissionsTests.cs` (depends on T010)
- [X] T012 Add EF configurations, and indexes in `backend/src/DarKhadija.Infrastructure/Persistence/`, then create the `AdminAuth` migration (depends on T010)
- [X] T013 Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Auditing/AuditCaptureTests.cs`: an audited create, update and delete each leave one entry with before and after values in the same transaction, a new row's entry has its Id, a rolled-back change leaves none, an update of sign-in fields only leaves none, and no `[NotAudited]` value or its hash appears (depends on T012)
- [X] T014 Implement AuditLogInterceptor in `backend/src/DarKhadija.Infrastructure/Auth/AuditLogInterceptor.cs`, registered after the 001 interceptors, taking the admin and IP from ICurrentAdmin (plan.md, Research: Audit capture) (depends on T013)
- [X] T015 [P] Implement SecurityJournal in `backend/src/DarKhadija.Infrastructure/Auth/SecurityJournal.cs`, writing in its own scope and transaction so the writes survive a failed command (plan.md, Research: Writes on a failed sign-in) (depends on T012)
- [X] T016 [P] Implement AdminPasswordHasher (with the dummy check for unknown emails) and JwtTokenService (audience `dk-dashboard`, 15 minutes, `sid` claim, hashed refresh tokens) in `backend/src/DarKhadija.Infrastructure/Auth/` (depends on T010)
- [X] T017 [P] Implement IChallengeStore on Redis (5 minutes, single use, bound to one purpose and admin) in `backend/src/DarKhadija.Infrastructure/Auth/ChallengeStore.cs`; while Redis is down it returns an `Unavailable` error (depends on T010)
- [X] T018 Write failing integration tests with test-only endpoints in `backend/tests/DarKhadija.Api.IntegrationTests/Admins/AccessTests.cs`: no token 401; wrong audience 401 (a customer token); missing permission 403 `FORBIDDEN`; a revoked session or deactivated admin is refused at once with an unexpired token, also with Redis stopped (depends on T012, T016)
- [X] T019 Implement JWT validation, the per-request session check in SQL Server, ICurrentAdmin and `RequirePermission` in `backend/src/DarKhadija.Api/Auth/`, and wire them in `backend/src/DarKhadija.Api/Program.cs`; the `/admin` group refuses requests by default, with sign-in routes opted out by name (depends on T018)
- [X] T020 Write the endpoint sweep in `backend/tests/DarKhadija.Api.IntegrationTests/Admins/EndpointPolicyTests.cs`: list every `/api/v1/admin/**` route from the running API, call each as every role and as nobody, and compare with an expected table; a route missing from the table fails the test (SC-002) (depends on T019)

**Checkpoint**: unit, architecture and integration tests pass; later admin endpoints cannot ship without a permission.

---

## Phase 3: User Story 1 - Admin signs in to the dashboard (Priority: P1) 🎯 MVP

**Goal**: an admin signs in, stays signed in while she works, and signs out for real.

**Independent Test**: with a seeded Owner, sign in, work past the 15-minute token, sign out, and see protected pages redirect to sign-in.

### Tests for User Story 1

- [X] T021 [P] [US1] Write failing integration tests for sign-in in `backend/tests/DarKhadija.Api.IntegrationTests/Admins/LoginTests.cs`: success sets both cookies with the attributes in plan.md; wrong password, unknown email and inactive admin get the same answer; the sixth try is `AUTH_LOCKED` for known and unknown emails alike; the failed count and lockout survive the failed request; more than 10 tries a minute from one IP are limited; each outcome leaves the right audit entry, with no typed text for an unknown email (FR-012)
- [X] T022 [P] [US1] Write failing integration tests for sessions in `backend/tests/DarKhadija.Api.IntegrationTests/Admins/SessionTests.cs`: refresh rotates; a reused token revokes the family and that survives the failed request; two renewals at the same moment both work (plan.md, Research: Two tabs at once); no renewal after 30 days, after sign-out or with an expired token; sign-out ends one session, sign-out everywhere ends all
- [X] T023 [P] [US1] Write failing integration tests for `admin create-owner` in `backend/tests/DarKhadija.Api.IntegrationTests/Admins/AdminCommandTests.cs`: creates the Owner once, refuses when an Owner exists, never prints the password, does not start the web server
- [X] T024 [P] [US1] Write failing Vitest tests in `frontend/apps/dashboard/lib/auth/auth.test.tsx` and `frontend/apps/dashboard/proxy.test.ts`: one refresh shared by simultaneous 401s, tabs take turns renewing, one retry only, failed refresh goes to sign-in, missing marker cookie redirects and keeps the language and the page to return to, only same-app return addresses accepted

### Implementation for User Story 1

- [X] T025 [US1] Implement Login, Refresh, Logout and LogoutAll in `backend/src/DarKhadija.Application/Admins/Auth/` (plan.md, Key flows 1 and 2); Login returns the next required step through one extensible result so US2 and US3 only add steps
- [X] T026 [US1] Implement GetMe in `backend/src/DarKhadija.Application/Admins/Profile/GetMe.cs`
- [X] T027 [US1] Map login, refresh, logout, logout-all and me, the two cookies and the `admin-login` rate limit in `backend/src/DarKhadija.Api/Endpoints/Admin/AdminAuthEndpoints.cs` and `backend/src/DarKhadija.Api/Program.cs` (depends on T025, T026)
- [X] T028 [US1] Implement CreateFirstOwner in `backend/src/DarKhadija.Application/Admins/Recovery/CreateFirstOwner.cs`, the command in `backend/src/DarKhadija.Api/Commands/AdminCommands.cs`, and a Development seeder that uses it in `backend/src/DarKhadija.Infrastructure/Persistence/Seeding/OwnerSeeder.cs`; email and password come from user secrets `Seed:OwnerEmail` and `Seed:OwnerPassword`
- [X] T029 [US1] Check the new secrets in `scripts/dev.sh`, add them to the one-time setup in `specs/001-foundation/quickstart.md`, and generate them per run in `.github/workflows/ci.yml` (depends on T028)
- [X] T030 [US1] Run `gen:api` and fix type errors in `frontend/packages/api-client/` (depends on T027)
- [X] T031 [US1] Implement the in-memory token, shared refresh and session provider in `frontend/apps/dashboard/lib/auth/` with a request hook in `frontend/packages/api-client/src/client.ts`, so the token never reaches browser storage (depends on T030)
- [X] T032 [US1] Redirect to sign-in without the marker cookie in `frontend/apps/dashboard/proxy.ts`, before the existing locale handling (plan.md, Key flows 3)
- [X] T033 [US1] Build the sign-in page in `frontend/apps/dashboard/app/[locale]/login/page.tsx` from `docs/design/002/` (depends on T031)
- [X] T034 [US1] Add the admin's name, sign out and sign out everywhere to `frontend/apps/dashboard/components/TopBar.tsx` (depends on T031)
- [X] T035 [US1] Add a sign-in fixture and `frontend/e2e/dashboard-auth.spec.ts` (Arabic sign-in, silent renewal, sign-out, redirect), and make `frontend/e2e/dashboard-shell.spec.ts` and `frontend/e2e/smoke.spec.ts` sign in first (depends on T033, T034)

### Added 2026-12-16: live lockout countdown

- [X] T072 [US1] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Admins/LoginTests.cs` and `TwoFactorTests.cs`: every `AUTH_LOCKED` answer has `lockoutEndsAt`, from sign-in, the 2FA step and the signed-in 2FA endpoints; it is 15 minutes after the lockout started and stays the same on later tries; known and unknown emails answer in the same form, in whole seconds; no other error has it (FR-002)
- [X] T073 [US1] Return the lockout end (plan.md, Research: Lockout end): from `backend/src/DarKhadija.Domain/Admins/AdminErrors.cs` and `backend/src/DarKhadija.Infrastructure/Auth/SecurityJournal.cs` through the problem body in `backend/src/DarKhadija.Api/`, for unknown emails from the end stored in Redis; run `gen:api` and keep the value on `ApiError` in `frontend/packages/api-client/src/errors.ts` (depends on T072)
- [X] T074 [US1] Show the live countdown on the locked state of `frontend/apps/dashboard/app/[locale]/login/SignInForm.tsx` from `docs/design/002/light/`, and allow a new try when it ends. Announce the lockout and its end to screen readers, not every second; no layout shift. Cover it in Vitest with fake timers and in `frontend/e2e/dashboard-auth.spec.ts` with an unknown email (depends on T073)

**Checkpoint**: the Owner can sign in, work and sign out in both languages, and a locked-out admin sees when she can try again.

---

## Phase 4: User Story 2 - Owner manages admins and roles (Priority: P1)

**Goal**: the Owner creates admins, sets roles, deactivates and resets passwords; each admin sees only what her role allows.

**Independent Test**: create a Manager and an OrdersStaff; each must change the temporary password, then sees only her menu items and is refused elsewhere.

### Tests for User Story 2

- [X] T036 [P] [US2] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Admins/AdminUsersTests.cs`: create, edit, deactivate, reactivate, reset password; taken email; deactivation and reset end her sessions at once; reset clears a lockout; the Owner cannot reset her own password here; the last active Owner cannot be demoted or deactivated, also with two requests at once; every write is audited without passwords. Add failing tests for `admin reset-password --email` to `backend/tests/DarKhadija.Api.IntegrationTests/Admins/AdminCommandTests.cs`: works for the only Owner, refuses a weak password or unknown email, ends her sessions, clears a lockout, leaves 2FA on, forces a password change, is audited without an admin, never prints the password (FR-014)
- [X] T037 [P] [US2] Write failing integration tests for the forced password change in `backend/tests/DarKhadija.Api.IntegrationTests/Admins/FirstPasswordTests.cs`: no session before the change, weak or unchanged password refused, challenge expires, works once, and is refused after a deactivation or another reset (FR-010)

### Implementation for User Story 2

- [X] T038 [US2] Implement CreateAdmin, UpdateAdmin, SetAdminActive, ResetAdminPassword, ListAdmins and GetAdmin in `backend/src/DarKhadija.Application/Admins/Users/`, with the last-Owner rule in `backend/src/DarKhadija.Domain/Admins/` (plan.md, Research: Last Owner); implement ResetPasswordFromServer in `backend/src/DarKhadija.Application/Admins/Recovery/` with its command in `backend/src/DarKhadija.Api/Commands/AdminCommands.cs`, sharing the reset rules with ResetAdminPassword (FR-014)
- [X] T039 [US2] Implement ChangeFirstPassword and the `mustChangePassword` step in `backend/src/DarKhadija.Application/Admins/Auth/`
- [X] T040 [US2] Map `/users` and `/auth/password/first` in `backend/src/DarKhadija.Api/Endpoints/Admin/`, add their rows to the endpoint sweep, and run `gen:api` (depends on T038, T039)
- [X] T041 [P] [US2] Build the forced password change page in `frontend/apps/dashboard/app/[locale]/change-password/page.tsx` (depends on T040)
- [X] T042 [US2] Add `usePermissions` in `frontend/apps/dashboard/lib/auth/use-permissions.ts`, show only allowed links in `frontend/apps/dashboard/components/Sidebar.tsx` without layout shift, and add the "no access" view for pages opened by address (depends on T040)
- [X] T043 [US2] Build the admins list and its create, edit, deactivate and reset dialogs in `frontend/apps/dashboard/app/[locale]/(admin)/settings/admins/` (depends on T042)
- [X] T044 [US2] Write `frontend/e2e/dashboard-admins.spec.ts`: create an OrdersStaff, forced password change, her menu, "no access" by address (depends on T041, T043)

**Checkpoint**: roles work in the API and the menu.

---

## Phase 5: User Story 3 - Admin enables two-factor authentication (Priority: P2)

**Goal**: 2FA with an authenticator app and recovery codes, optionally required for all, with a way back in.

**Independent Test**: turn 2FA on, sign in with a code, sign in once with a recovery code, then turn it off as an Owner and with the server command.

### Tests for User Story 3

- [X] T045 [P] [US3] Write failing unit tests in `backend/tests/DarKhadija.Domain.Tests/Admins/TwoFactorTests.cs`: one step before and after accepted, a used code refused, recovery codes single use, and the three FR-006 rules (required means not removable, Owner needs her own first, setup due at next sign-in)
- [X] T046 [P] [US3] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Admins/TwoFactorTests.cs`: setup and confirm, sign-in by code and by recovery code, 10 tries a minute per IP, wrong codes across several challenges lock the account, turning off her own 2FA needs a code and `/users/{id}/2fa` refuses her own id, required setup at next sign-in without ending open sessions, Owner turning off another admin's 2FA ends her sessions, secrets encrypted at rest, all audited (FR-011)
- [X] T047 [P] [US3] Add failing tests for `admin disable-2fa --email` to `backend/tests/DarKhadija.Api.IntegrationTests/Admins/AdminCommandTests.cs`: works for the only Owner, ends her sessions, audited without an admin

### Implementation for User Story 3

- [X] T048 [US3] Implement TotpService (secret, otpauth address, QR image) in `backend/src/DarKhadija.Infrastructure/Auth/TotpService.cs` and the 2FA rules on `backend/src/DarKhadija.Domain/Admins/AdminUser.cs`
- [X] T049 [US3] Implement BeginSetup, ConfirmSetup, Disable and RegenerateRecoveryCodes in `backend/src/DarKhadija.Application/Admins/TwoFactor/`, and VerifyTwoFactor with the two 2FA sign-in steps in `backend/src/DarKhadija.Application/Admins/Auth/`; a successful code continues to any remaining step, and Disable checks a code first (depends on T048)
- [X] T050 [US3] Implement Get and UpdateSecuritySettings in `backend/src/DarKhadija.Application/Admins/Security/`, ResetAdminTwoFactor in `backend/src/DarKhadija.Application/Admins/Users/`, and DisableTwoFactorFromServer in `backend/src/DarKhadija.Application/Admins/Recovery/` with its command in `backend/src/DarKhadija.Api/Commands/AdminCommands.cs` (depends on T048)
- [X] T051 [US3] Map the 2FA, `/users/{id}/2fa` and `/security-settings` endpoints and the `admin-2fa` rate limit in `backend/src/DarKhadija.Api/Endpoints/Admin/`, add their rows to the endpoint sweep, and run `gen:api` (depends on T049, T050)
- [X] T075 [P] [US3] Write failing tests (FR-015): in `backend/tests/DarKhadija.Domain.Tests/Admins/TwoFactorTests.cs`, the 2FA date is set when 2FA is turned on and cleared when it is turned off; in `backend/tests/DarKhadija.Api.IntegrationTests/Admins/TwoFactorTests.cs`, `/auth/me` has `twoFactorEnabledAt` and `recoveryCodesLeft`, 10 after setup, 9 after one is used, 10 after new codes, both null while 2FA is off
- [X] T076 [P] [US3] Write failing tests (FR-015) in `backend/tests/DarKhadija.Api.IntegrationTests/Admins/ProfileTests.cs`, `AdminUsersTests.cs` and `AdminCommandTests.cs`: `passwordChangedAt` is set for a new account and moves on her own change, the forced first change, an Owner's reset and the server command; neither date appears in an audit entry
- [X] T077 [US3] Add `TwoFactorEnabledAt` and `PasswordChangedAt` to `backend/src/DarKhadija.Domain/Admins/AdminUser.cs` with one migration, and both dates and `recoveryCodesLeft` to `backend/src/DarKhadija.Application/Admins/Profile/AdminProfile.cs`, so that sign-in answers have them too; run `gen:api` (plan.md, Research: Profile dates; depends on T075, T076)
- [X] T052 [P] [US3] Build the code page with the recovery code option in `frontend/apps/dashboard/app/[locale]/two-factor/page.tsx`, with the same countdown as T074 when the account is locked (depends on T051, T074)
- [X] T053 [P] [US3] Build 2FA setup (QR, typed key, confirm, recovery codes to copy or download) as a shared component in `frontend/apps/dashboard/components/TwoFactorSetup.tsx`, used by `frontend/apps/dashboard/app/[locale]/two-factor-setup/page.tsx` and a first version of `frontend/apps/dashboard/app/[locale]/(admin)/profile/page.tsx`, which shows since when 2FA is on and how many recovery codes are left (depends on T051, T077)
- [X] T054 [US3] Add "turn off 2FA" and "require 2FA for all" to `frontend/apps/dashboard/app/[locale]/(admin)/settings/admins/` (depends on T051)
- [X] T055 [US3] Write `frontend/e2e/dashboard-two-factor.spec.ts`: setup with a generated code, sign-in with a code, one recovery code less on the profile after using one, required setup at sign-in (depends on T052, T053, T054)

**Checkpoint**: nobody can be locked out for good, and the rule reaches everyone within 30 days.

---

## Phase 6: User Story 4 - Owner reviews the audit log (Priority: P2)

**Goal**: the Owner reads and filters who did what and when, sign-in activity included.

**Independent Test**: change an admin's role as the Owner and fail a sign-in, then find both by filter, in Cairo time.

### Tests for User Story 4

- [X] T056 [P] [US4] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Auditing/AuditLogTests.cs`: each filter and paging, date range in Cairo days, Owner only, no way to edit or delete, entries of a deactivated admin still show her name
- [X] T057 [P] [US4] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Auditing/AuditCleanupTests.cs`: only SignIn entries older than 12 months go (FR-013)

### Implementation for User Story 4

- [X] T058 [P] [US4] Implement ListAuditLog in `backend/src/DarKhadija.Application/Admins/Audit/ListAuditLog.cs`, map `/audit-log` in `backend/src/DarKhadija.Api/Endpoints/Admin/AuditEndpoints.cs`, add its row to the endpoint sweep, and run `gen:api`
- [X] T059 [P] [US4] Implement DeleteExpiredSignInEntries in `backend/src/DarKhadija.Application/Admins/Audit/` and the daily AuditCleanupService, deleting in batches, in `backend/src/DarKhadija.Infrastructure/Auth/AuditCleanupService.cs`
- [ ] T060 [US4] Build the audit log page with filters kept in the address, readable action names and before and after values in `frontend/apps/dashboard/app/[locale]/(admin)/settings/audit-log/`, and add its link to `frontend/apps/dashboard/components/Sidebar.tsx` (depends on T058)
- [ ] T061 [US4] Write `frontend/e2e/dashboard-audit-log.spec.ts`: a role change shows old and new values, filters work, a Manager sees "no access" (depends on T060)

**Checkpoint**: every change and sign-in so far can be found in the log.

---

## Phase 7: User Story 5 - Admin manages her own profile (Priority: P3)

**Goal**: she changes her name, password, language and theme.

**Independent Test**: change all four, sign in on another browser, and find them applied.

- [X] T062 [P] [US5] Write failing integration tests in `backend/tests/DarKhadija.Api.IntegrationTests/Admins/ProfileTests.cs`: update name, language and theme; a password change needs the current one, ends her other sessions and keeps this one; role and email cannot be changed here
- [X] T063 [US5] Implement UpdateMe in `backend/src/DarKhadija.Application/Admins/Profile/UpdateMe.cs` and ChangePassword in `backend/src/DarKhadija.Application/Admins/Auth/ChangePassword.cs`, map them, add their rows to the endpoint sweep, and run `gen:api` (depends on T062)
- [ ] T064 [US5] Complete `frontend/apps/dashboard/app/[locale]/(admin)/profile/page.tsx` with name, password and the date of its last change, language, theme, 2FA status and new recovery codes, and apply the saved language and theme after sign-in (depends on T063, T077)
- [ ] T065 [US5] Write `frontend/e2e/dashboard-profile.spec.ts`, including the new date after a password change (depends on T064)

**Checkpoint**: all five stories work.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T066 Add a check in `backend/tests/DarKhadija.Api.IntegrationTests/Auditing/WriteRoutesTests.cs` that every admin write route leaves an audit entry, failing for a route it does not know (SC-003)
- [X] T067 [P] Measure sign-in at p95 against 1 second (SC-001) and adjust the hash cost in `backend/src/DarKhadija.Infrastructure/Auth/AdminPasswordHasher.cs` only if it fails; renew a session across a simulated 8-hour day (SC-004)
- [X] T068 [P] Run `/security-review` on the branch, and confirm that logs, errors and audit entries hold no password, code, secret or token
- [ ] T069 [P] Check every new screen in Arabic light, then English and dark, on mobile and desktop: keyboard, focus, screen reader names, reduced motion, no layout shift; fix in `frontend/apps/dashboard/`
- [X] T070 [P] Align `docs/04-architecture.md`, `docs/05-data-model.md`, `docs/06-api-contract.md` and `CLAUDE.md` (the three server commands) with what was built
- [X] T071 Write `specs/002-admin-auth-rbac/quickstart.md` with a manual check per story and all three server commands and how to create the two production keys (`openssl rand -base64 32`), then follow it from a clean database
- [ ] T078 Bring `docs/05-data-model.md`, `docs/06-api-contract.md` and `specs/002-admin-auth-rbac/quickstart.md` up to date with T072 to T077 and the finished screens (depends on T074, T077)

---

## Dependencies & Execution Order

```text
Setup → Foundational → US1 (P1, MVP) → US2 (P1) ─┬─ US3 (P2) ── US5 (P3) ── Polish
                                                 └─ US4 (P2) ──────────────┘
```

- **US2** needs US1's sign-in. **US3** adds to US2's admins page. **US4** needs US2 only for changes to show. **US5** completes the profile page US3 starts.
- **T001 (designs) blocks only the screens and their browser tests**: T033, T034, T035, T041 to T044, T052 to T055, T060, T061, T064, T065 and T069. Everything else can start now.
- **T072 to T078 were added on 2026-12-16**, after their neighbours were finished. Follow the order on the page, not the numbers: T072 to T074 come before Phase 4.
- Within a story: failing tests first, then implementation in ID order, except tasks marked [P].
- Tasks that run `gen:api` (T030, T040, T051, T058, T063, T073, T077) change the same generated files, so never run two at once.

## Parallel Examples

```text
Foundational: T005, T006   then  T007, T008, T009   then  T015, T016, T017
US1:          T021, T022, T023, T024
US2:          T036, T037
US3:          T045, T046, T047   then  T075, T076   then  T077   then  T052, T053
US4:          T056, T057   then  T058, T059
Polish:       T067, T068, T069, T070
```

## Implementation Strategy

1. **MVP**: Phases 1 to 3. The Owner can sign in; stop and check it on its own.
2. **Without designs**: every backend task through US5 can be finished first, then the screens in story order.
3. **Roles**: US2, after which 003 and 004 have the permissions they need.
4. **Safety**: US3 and US4 in either order, then US5 and Polish, then open the pull request.

Commit after each task or small group, using Conventional Commits. Stop at any checkpoint to check the story on its own.
