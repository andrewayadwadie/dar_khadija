# Implementation Plan: Admin authentication, roles and audit log

**Branch**: `002-admin-auth-rbac` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
JWT bearer auth for the dashboard with a rotating refresh cookie, role-based authorisation policies, TOTP 2FA, admin user management and an EF Core interceptor-driven audit log. Dashboard gets the login flow, route protection in `proxy.ts`, a session provider and role-aware navigation.

## Technical Context
**Language/Version**: C# 15 / .NET 11; TypeScript / Next.js 16.5
**Primary Dependencies**: Microsoft.AspNetCore.Authentication.JwtBearer, `PasswordHasher<AdminUser>` (Identity core, without full Identity UI), Otp.NET (TOTP), QRCoder; dashboard: TanStack Query, React Hook Form + Zod
**Storage**: SQL Server (AdminUser, RefreshToken, AuditLog); Redis (login attempt counters, revoked-session cache)
**Testing**: Unit (password policy, lockout, token rotation), integration (auth flows, policy per endpoint), Playwright (login, 2FA)
**Constraints**: Admin tokens audience `dk-dashboard`, customer tokens audience `dk-storefront`

## Constitution Check
I (logic in Domain/Application) ✓ · II (OpenAPI) ✓ · VIII (hashed tokens, rate limits, roles, audit) ✓ · X (tests) ✓

## Project Structure
```text
backend/src/
├── DarKhadija.Domain/Admins/ AdminUser.cs, AdminRole.cs, AdminErrors.cs, RefreshToken.cs
├── DarKhadija.Domain/Auditing/ AuditLog.cs
├── DarKhadija.Application/Admins/
│   ├── Auth/ Login (command), VerifyTwoFactor, Refresh, Logout, LogoutAll, ChangePassword
│   ├── TwoFactor/ BeginSetup, ConfirmSetup, Disable, RegenerateRecoveryCodes
│   ├── Users/ CreateAdmin, UpdateAdmin, SetAdminActive, ResetAdminPassword, ListAdmins, GetAdmin
│   └── Audit/ ListAuditLog
├── DarKhadija.Application/Abstractions/Auth/ ITokenService, IPasswordHasher, ITotpService, ICurrentAdmin, Permissions.cs
├── DarKhadija.Infrastructure/Auth/ JwtTokenService, TotpService, AdminPasswordHasher, AuditInterceptor
└── DarKhadija.Api/Endpoints/Admin/ AdminAuthEndpoints, AdminUsersEndpoints, AuditEndpoints; Auth/Policies.cs
frontend/apps/dashboard/
├── proxy.ts                       # redirects to /[locale]/login when no refresh cookie
├── app/[locale]/login/page.tsx, two-factor/page.tsx, change-password/page.tsx
├── app/[locale]/(admin)/layout.tsx (Sidebar from permissions), admins/, audit-log/, profile/
└── lib/auth/ session-provider.tsx, use-permissions.ts, fetch-with-refresh.ts
```

## Phase 0 — Research
| Topic | Decision |
|---|---|
| Identity framework | Use `PasswordHasher<T>` only, not full ASP.NET Identity — we need 3 roles and simple tables; fewer moving parts |
| Token storage in browser | Access token in memory (React context); refresh token HttpOnly Secure SameSite=Lax cookie scoped to `/api/v1/admin/auth` |
| Permissions | Role → permission set in code (`Permissions.Catalog.Write`…); policies `RequirePermission(...)` endpoint filter; dashboard reads `permissions[]` from `/admin/auth/me` |
| 2FA secret storage | Encrypted with ASP.NET Data Protection (keys persisted to Redis / DB) |
| Audit capture | `SaveChangesInterceptor` inspects `ChangeTracker` for entities marked `IAuditable`, writes AuditLog rows in the same transaction; reorder/status actions log a semantic action name |

## Phase 1 — Data model
| Table | Columns |
|---|---|
| AdminUser | Id, Email (unique, normalised), FullName, Role tinyint, PasswordHash, MustChangePassword, IsActive, TwoFactorEnabled, TwoFactorSecretProtected?, RecoveryCodesHashJson?, FailedAttempts, LockoutEndsAt?, PreferredLocale, LastLoginAt?, CreatedAt, UpdatedAt |
| RefreshToken | Id, AdminUserId?, CustomerId?, TokenHash (unique), FamilyId (Guid), ExpiresAt, CreatedAt, CreatedByIp, UserAgent, RevokedAt?, ReplacedByTokenHash?, RevokeReason? |
| AuditLog | Id bigint, AdminUserId, Action nvarchar(100), EntityType, EntityId, ChangesJson nvarchar(max), Ip, CreatedAt; index (CreatedAt desc), (EntityType, EntityId), (AdminUserId, CreatedAt) |
| SecuritySettings (in SiteSettings, 003) | RequireTwoFactorForAdmins bit |

## Phase 1 — Contracts (`/api/v1/admin`)
| Method | Path | Body → Response |
|---|---|---|
| POST | /auth/login | `{ email, password }` → `{ accessToken, expiresIn, admin }` or `{ twoFactorRequired: true, challengeToken }` or `{ mustChangePassword: true, challengeToken }`; sets refresh cookie |
| POST | /auth/2fa | `{ challengeToken, code | recoveryCode }` → tokens |
| POST | /auth/refresh | cookie → `{ accessToken, expiresIn }` (rotates) |
| POST | /auth/logout · /auth/logout-all | revoke |
| GET | /auth/me | `{ id, fullName, email, role, permissions[], twoFactorEnabled, preferredLocale }` |
| PUT | /auth/password | `{ currentPassword, newPassword }` |
| POST | /auth/2fa/setup · /auth/2fa/confirm · DELETE /auth/2fa | QR (otpauth URI) / `{ code }` → recovery codes |
| GET/POST | /users | list / create `{ email, fullName, role, temporaryPassword }` (Owner) |
| GET/PUT | /users/{id} | detail / update `{ fullName, role }` |
| PATCH | /users/{id}/active | `{ isActive }` |
| POST | /users/{id}/reset-password | `{ temporaryPassword }` |
| GET | /audit-log | `?adminId&entityType&from&to&page` |

Error codes: `AUTH_INVALID_CREDENTIALS`, `AUTH_LOCKED`, `AUTH_2FA_INVALID`, `AUTH_TOKEN_REUSED`, `ADMIN_LAST_OWNER`, `FORBIDDEN`.

## Key flows
1. **Login**: normalise email → load admin → check active/lockout → verify hash (constant time; dummy hash when not found) → on fail increment + maybe lock → if 2FA, issue 5-min challenge token (Redis) → else issue tokens.
2. **Refresh rotation**: hash incoming → find → if revoked and has `ReplacedBy` ⇒ reuse detected ⇒ revoke family → else create new, mark old replaced.
3. **Dashboard**: `proxy.ts` checks for the refresh cookie presence only (UX); real protection is the API. `fetch-with-refresh` retries once after `/auth/refresh` on 401; concurrent 401s share one refresh promise.
4. Rate limits: `admin-login` fixed window 10/min per IP; `admin-2fa` 5/min per challenge.

## Testing
- Unit: lockout math, password policy, TOTP window, recovery code single-use, last-owner rule.
- Integration: every `/admin/**` endpoint enumerated by reflection and called with each role → expected 200/403 table (prevents forgetting a policy).
- E2E: Arabic login, 2FA setup with a generated code, role-based menu.

## Complexity Tracking
None.
