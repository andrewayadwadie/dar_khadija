# Implementation Plan: Admin authentication, roles and audit log

**Branch**: `002-admin-auth-rbac` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
JWT bearer auth for the dashboard with a rotating refresh cookie, role-based authorisation policies, TOTP 2FA, admin user management and an EF Core interceptor-driven audit log that also records sign-in activity. Server commands create the first Owner in production and recover an admin who lost her password or her 2FA. Dashboard gets the login flow, route protection in `proxy.ts`, a session provider and role-aware navigation.

## Technical Context
**Language/Version**: C# 15 / .NET 11; TypeScript / Next.js 16.5
**Primary Dependencies**: Microsoft.AspNetCore.Authentication.JwtBearer, `PasswordHasher<AdminUser>` (part of the ASP.NET Core framework, no package), Otp.NET (TOTP), QRCoder; dashboard: TanStack Query, React Hook Form + Zod
**Storage**: SQL Server (AdminUser, RefreshToken, AuditLog); Redis (2FA, setup and password-change challenges)
**Testing**: Unit (password policy, lockout, token rotation), integration (auth flows, policy per endpoint), Playwright (login, 2FA)
**Constraints**: Admin tokens audience `dk-dashboard`, customer tokens audience `dk-storefront`. A session lives at most 30 days from sign-in. Session checks must work while Redis is down
**Preconditions**: approved Claude Design exports of sign-in, 2FA code, 2FA setup, forced password change, admins, audit log, profile and "no access" in `docs/design/002/`, before the screen tasks start. Backend work may start first

## Constitution Check
I (logic in Domain/Application) ✓ · II (OpenAPI) ✓ · VIII (hashed tokens, rate limits, roles, audit) ✓ · X (tests) ✓

## Project Structure
```text
backend/src/
├── DarKhadija.Domain/Admins/ AdminUser.cs, AdminRole.cs, AdminErrors.cs, RefreshToken.cs
├── DarKhadija.Domain/Auditing/ AuditLog.cs, AuditCategory.cs, IAudited.cs
├── DarKhadija.Domain/Settings/ SecuritySettings.cs
├── DarKhadija.Application/Admins/
│   ├── Auth/ Login (command), VerifyTwoFactor, Refresh, Logout, LogoutAll, ChangePassword
│   ├── TwoFactor/ BeginSetup, ConfirmSetup, Disable, RegenerateRecoveryCodes
│   ├── Users/ CreateAdmin, UpdateAdmin, SetAdminActive, ResetAdminPassword, ResetAdminTwoFactor, ListAdmins, GetAdmin
│   ├── Security/ GetSecuritySettings, UpdateSecuritySettings
│   ├── Recovery/ CreateFirstOwner, ResetPasswordFromServer, DisableTwoFactorFromServer   # server commands only, no endpoint
│   ├── Profile/ GetMe, UpdateMe
│   └── Audit/ ListAuditLog, DeleteExpiredSignInEntries
├── DarKhadija.Application/Abstractions/Auth/ ITokenService, IPasswordHasher, ITotpService, IChallengeStore, ICurrentAdmin, ISecurityJournal, Permissions.cs
├── DarKhadija.Infrastructure/Auth/ JwtTokenService, TotpService, AdminPasswordHasher, AuditLogInterceptor, SecurityJournal, AuditCleanupService
└── DarKhadija.Api/Endpoints/Admin/ AdminAuthEndpoints, AdminUsersEndpoints, SecuritySettingsEndpoints, AuditEndpoints; Auth/Policies.cs; Commands/AdminCommands.cs
frontend/apps/dashboard/
├── proxy.ts                       # redirects to /[locale]/login when no session marker cookie
├── app/[locale]/login/page.tsx, two-factor/page.tsx, two-factor-setup/page.tsx, change-password/page.tsx
├── app/[locale]/(admin)/layout.tsx (Sidebar from permissions), settings/admins/, settings/audit-log/, profile/
└── lib/auth/ session-provider.tsx, use-permissions.ts, fetch-with-refresh.ts
```

## Phase 0 — Research
| Topic | Decision |
|---|---|
| Identity framework | Use `PasswordHasher<T>` only, not full ASP.NET Identity — we need 3 roles and simple tables; fewer moving parts |
| Token storage in browser | Access token in memory (React context); refresh token HttpOnly Secure SameSite=Lax cookie scoped to `/api/v1/admin/auth`. Because of that path the dashboard's own pages never receive it, so the API also sets `dk_admin_session=1` (HttpOnly, `Path=/`, shared parent domain in production, same expiry). It holds no secret and only tells `proxy.ts` whether to show the login page |
| Session length | 7 days sliding, capped by `SessionExpiresAt` = sign-in + 30 days, copied unchanged on every rotation |
| Immediate revocation | The access token carries the session id (`sid` = FamilyId). Every admin request checks in SQL Server that the admin is active and the session is not revoked. Not cached: dashboard traffic is small, and revocation must hold while Redis is down |
| Writes on a failed sign-in | `TransactionDecorator` rolls back when a command returns a failure, which would undo the failed-attempt counter, the lockout, the failed sign-in entry and the revocation after token reuse. These go through `ISecurityJournal`, which commits in its own scope |
| Server commands | The API executable runs `admin create-owner`, `admin reset-password --email` and `admin disable-2fa --email` and exits without starting the web server. `IDataSeeder` runs in Development only, so production needs the first command. Passwords come from secrets or a prompt, never from arguments. `create-owner` reads `Seed:OwnerEmail`, `Seed:OwnerName` and `Seed:OwnerPassword` and asks for what is missing. The first Owner chose that password, so need not change it |
| Permissions | Role → permission set in code (`Permissions.Catalog.Write`…); policies `RequirePermission(...)` endpoint filter; dashboard reads `permissions[]` from `/admin/auth/me` |
| 2FA secret storage | Encrypted with AES-256-GCM and bound to the admin's id, so a value copied to another row does not decrypt. The key is `Auth:TwoFactorKey` (32 random bytes, base64) from secrets, never from the database, so a leaked database does not expose the 2FA secrets. Simpler than ASP.NET Data Protection, which would need a key table and a certificate. Losing the key makes every 2FA secret unreadable, so it must be backed up; `admin disable-2fa` is the way back in |
| Signing and encryption keys | `Auth:SigningKey` signs access tokens (32 random bytes, base64) and is separate from `Auth:TwoFactorKey`. In production the API refuses to start without both. In Development the signing key is random per start and the 2FA key is fixed |
| Cookies on localhost | `http://localhost:3001` and `https://localhost:7001` are different sites to the browser (the scheme counts), so a SameSite=Lax cookie would not work between them. In development and E2E the dashboard calls `/api` on its own address and `next.config.ts` forwards it to `API_PROXY_TARGET`. In production both are subdomains of one site |
| Unknown emails | Failed attempts for an unknown email are counted in Redis under a hash of the email, with the same limit and answer, so `AUTH_LOCKED` never reveals that an account exists. While Redis is down they are answered `AUTH_INVALID_CREDENTIALS` without a count |
| Last Owner | Deactivating and demoting lock the active Owner rows first, so two requests at once cannot remove the last two |
| Two tabs at once | Tabs take turns renewing through a browser lock (Web Locks). A token replaced less than 30 seconds ago, whose replacement is still valid, is accepted again and rotates within the same family; after that, reuse revokes the family |
| Failed attempts | Wrong passwords, 2FA codes and recovery codes share one count, so a new challenge gives no extra guesses. A correct password alone does not reset it; a completed sign-in or an Owner's password reset does |
| Open sign-in steps | Each step loads the admin again and refuses if she is inactive or locked, or if her password changed since the challenge was issued |
| Own account | `/users/{id}/2fa` and `/users/{id}/reset-password` refuse the Owner's own id with `ADMIN_OWN_ACCOUNT`; she uses her profile, which asks for proof |
| Proxy addresses | Rate limits and audit entries need the real client IP. Trusted proxies are set when hosting is chosen; a launch check for 016 |
| Own password change | Revokes her other sessions and keeps the current one |
| Audit capture | `SaveChangesInterceptor` inspects `ChangeTracker` for entities marked `IAudited` (`IAuditable` from 001 only means created/updated times), writes AuditLog rows in the same transaction; reorder/status actions log a semantic action name. Properties marked `[NotAudited]` (hashes, secrets, recovery codes, and the sign-in fields LastLoginAt, FailedAttempts, FirstFailedAttemptAt, LockoutEndsAt, LastTwoFactorStep, TwoFactorEnabledAt, PasswordChangedAt) are never written, and an update that touches only those leaves no entry. Entries for new rows are written after the save that gives them an Id, in the same transaction |
| Lockout end | `AUTH_LOCKED` carries `lockoutEndsAt` (UTC, whole seconds) in the problem body, from every endpoint that can answer it. For an unknown email the end is stored in Redis when the lockout starts, not worked out from the remaining lifetime of the key on each request. Both kinds are rounded up to whole seconds. Otherwise the precision, or an end that moves between two tries, would reveal which emails have an account. The dashboard never counts down from more than 15 minutes, in case the device's clock is wrong |
| Profile dates | `TwoFactorEnabledAt` is set when setup is confirmed and cleared when 2FA is turned off. `PasswordChangedAt` is set when an account is created and on every password change or reset. Both are `[NotAudited]`: the security entries already record these events. They stay empty for accounts from before the migration, and the profile then leaves the date out |
| Audit retention | `AuditCleanupService` runs daily and deletes entries with Category = SignIn older than 12 months; nothing else can update or delete entries. The same run deletes refresh tokens whose session is over |
| Token reuse in the log | Recorded with Category = Security, so it is kept forever |
| Browser access | CORS policy `admin` allows only `Cors:AdminOrigins`. `Auth:CookieDomain` sets the shared parent domain of the marker cookie |

## Phase 1 — Data model
| Table | Columns |
|---|---|
| AdminUser | Id, Email (unique, normalised), FullName, Role tinyint, PasswordHash, MustChangePassword, IsActive, TwoFactorEnabled, TwoFactorSecretProtected?, RecoveryCodesHashJson?, FailedAttempts, FirstFailedAttemptAt?, LockoutEndsAt?, LastTwoFactorStep? (a used code is refused), TwoFactorEnabledAt?, PasswordChangedAt?, PreferredLocale?, PreferredTheme?, LastLoginAt?, CreatedAt, UpdatedAt |
| RefreshToken | Id, AdminUserId (010 makes it optional and adds CustomerId), TokenHash (unique), FamilyId (Guid), ExpiresAt, SessionExpiresAt, CreatedAt, CreatedByIp, UserAgent, RevokedAt?, ReplacedByTokenHash?, RevokeReason? |
| AuditLog | Id bigint, AdminUserId? (empty for an unknown email or a server command), Category tinyint (Change, Security, SignIn), Action nvarchar(100), EntityType, EntityId?, ChangesJson? nvarchar(max), Ip?, CreatedAt; index (CreatedAt desc), (Category, CreatedAt), (EntityType, EntityId), (AdminUserId, CreatedAt) |
| SecuritySettings | Id = 1, RequireTwoFactorForAdmins bit, UpdatedAt. Its own table: 002 ships before SiteSettings (003), and it is Owner-only while Managers can view site settings |

## Phase 1 — Contracts (`/api/v1/admin`)
| Method | Path | Body → Response |
|---|---|---|
| POST | /auth/login | `{ email, password }` → `{ step, challengeToken?, accessToken?, expiresIn?, admin? }`, where `step` is `SignedIn`, `TwoFactorCode`, `NewPassword` or `TwoFactorSetup`. Only `SignedIn` has tokens and sets the refresh cookie; the others have a `challengeToken` |
| POST | /auth/2fa | `{ challengeToken, code | recoveryCode }` → same responses as login |
| POST | /auth/refresh | cookie → `{ accessToken, expiresIn }` (rotates) |
| POST | /auth/logout · /auth/logout-all | revoke |
| GET | /auth/me | `{ id, fullName, email, role, permissions[], twoFactorEnabled, twoFactorEnabledAt?, recoveryCodesLeft?, passwordChangedAt?, preferredLocale, preferredTheme }`; the two 2FA values are null while 2FA is off |
| PUT | /auth/me | `{ fullName, preferredLocale, preferredTheme }` |
| POST | /auth/2fa/recovery-codes | `{ code }` → 10 new recovery codes; the old ones stop working |
| PUT | /auth/password | `{ currentPassword, newPassword }`; signed in |
| POST | /auth/password/first | `{ challengeToken, newPassword }` → same responses as login |
| POST | /auth/2fa/setup | → `{ key, otpAuthUri, qrImage }`. Signed in, or with a setup `challengeToken` |
| POST | /auth/2fa/confirm | `{ code }` → `{ recoveryCodes, signIn? }`; `signIn` is a login response, present when a setup `challengeToken` was used |
| POST | /auth/2fa/disable | `{ code | recoveryCode }` → off; signed in |
| GET/POST | /users | list `?page&pageSize` / create `{ email, fullName, role, temporaryPassword }` (Owner) |
| GET/PUT | /users/{id} | detail / update `{ fullName, role }` |
| PATCH | /users/{id}/active | `{ isActive }` |
| POST | /users/{id}/reset-password | `{ temporaryPassword }` |
| DELETE | /users/{id}/2fa | turn off another admin's 2FA and revoke her sessions (Owner) |
| GET/PUT | /security-settings | `{ requireTwoFactorForAdmins }` (Owner) |
| GET | /audit-log | `?adminId&category&entityType&from&to&page&pageSize` (Owner) |

Error codes: `AUTH_INVALID_CREDENTIALS`, `AUTH_LOCKED`, `AUTH_2FA_INVALID`, `AUTH_TOKEN_REUSED`, `AUTH_CHALLENGE_EXPIRED`, `ADMIN_LAST_OWNER`, `ADMIN_EMAIL_TAKEN`, `ADMIN_OWN_ACCOUNT`, `TWO_FACTOR_REQUIRED` (own 2FA cannot be turned off), `OWNER_TWO_FACTOR_NEEDED` (rule cannot be turned on), `FORBIDDEN`, `AUTH_SESSION_ENDED`, `AUTH_PASSWORD_WRONG`, `PASSWORD_TOO_SHORT`, `PASSWORD_TOO_LONG`, `PASSWORD_TOO_COMMON`, `PASSWORD_UNCHANGED`, `TWO_FACTOR_ALREADY_ON`, `TWO_FACTOR_NOT_STARTED`, `ADMIN_OWNER_EXISTS` (server command), `ADMIN_NOT_FOUND`. A unique-key clash that slips past the checks is `CONCURRENCY_CONFLICT`.

`AUTH_LOCKED` adds `lockoutEndsAt` to the problem body (FR-002). No other error has it.

Lists return `{ items, page, pageSize, total }`, 24 per page by default and 100 at most.

## Key flows
1. **Login**: normalise email → load admin → verify hash (constant time; dummy hash when not found) → only then check active/lockout, so every refusal takes the same time → on fail increment + maybe lock, through `ISecurityJournal` → then the first step that applies, each with a 5-min challenge token (Redis): 2FA code, forced password change, required 2FA setup → else issue tokens.
2. **Refresh rotation**: hash incoming → find → if unknown, expired, or revoked without a replacement ⇒ sign in again → if replaced more than 30 seconds ago ⇒ reuse detected ⇒ revoke family through `ISecurityJournal` → if replaced less than 30 seconds ago but the family is revoked ⇒ sign in again → if past `SessionExpiresAt` ⇒ sign in again → else create new with `ExpiresAt` = min(now + 7 days, `SessionExpiresAt`), mark old replaced.
3. **Dashboard**: `proxy.ts` checks only that the session marker cookie exists (UX); real protection is the API. `fetch-with-refresh` retries once after `/auth/refresh` on 401; concurrent 401s share one refresh promise.
4. Rate limits: `admin-login` fixed window 10/min per IP, shared by sign-in and both password changes; `admin-2fa` 10/min per IP. Per IP rather than per challenge, because guesses are already limited by the shared failed count, which locks the account after 5.

## Testing
- Unit: lockout math, password policy, TOTP window, recovery code single-use, last-owner rule, 30-day session limit, 2FA requirement rules.
- Integration: every `/admin/**` endpoint enumerated by reflection and called with each role → expected 200/403 table (prevents forgetting a policy). Also: failed attempts, lockout and token-reuse revocation survive the failed request; a deactivated admin's unexpired access token is refused, also with Redis stopped; every write leaves an audit entry without secrets; clean-up removes only old sign-in entries; all three server commands.
- E2E: Arabic login, 2FA setup with a generated code, role-based menu, required 2FA setup at sign-in.

## Complexity Tracking
None.
