# Feature Specification: Admin authentication, roles and audit log

**Feature Branch**: `002-admin-auth-rbac`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Dashboard authentication: admin login with email and password, optional authenticator-app 2FA, roles Owner / Manager / OrdersStaff, admin user management by the Owner, session refresh, logout, and an audit log of every admin change. See docs/02-product-spec.md §3.1."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Admin signs in to the dashboard (Priority: P1)
An admin opens the dashboard, enters email and password, and lands on the dashboard home. Her session stays alive while she works and ends when she logs out.

**Why this priority**: Nothing in the dashboard is usable or safe without it.

**Independent Test**: With a seeded Owner, sign in, navigate, wait past access-token expiry, keep working without being kicked out, log out, and confirm protected pages redirect to login.

**Acceptance Scenarios**:
1. **Given** a valid active admin, **When** she signs in with the correct password, **Then** she reaches the dashboard home.
2. **Given** a wrong password, **When** she submits, **Then** she sees one generic error ("Email or password is incorrect") without revealing which part is wrong.
3. **Given** 5 failed attempts in 15 minutes for one email, **When** she tries again, **Then** the account is temporarily locked for 15 minutes and she is told to try later.
4. **Given** a signed-in admin, **When** the short session token expires, **Then** it is renewed silently while the long session is valid.
5. **Given** a signed-in admin, **When** she logs out, **Then** her session is revoked on the server and protected pages require login again.

---

### User Story 2 - Owner manages admins and roles (Priority: P1)
The Owner creates admin accounts, assigns a role, deactivates accounts, and resets a password.

**Independent Test**: Owner creates a Manager and an OrdersStaff; each signs in and sees only the menu items and actions their role allows.

**Acceptance Scenarios**:
1. **Given** the Owner, **When** she creates an admin with email, name, role and a temporary password, **Then** the new admin must change the password at first sign-in.
2. **Given** an OrdersStaff admin, **When** she opens the products page by URL, **Then** she sees "You don't have access" and the API refuses the request.
3. **Given** the Owner deactivates an admin, **When** that admin makes any request, **Then** her sessions are revoked immediately.
4. **Given** only one active Owner exists, **When** someone tries to deactivate or demote her, **Then** the action is refused.

---

### User Story 3 - Admin enables two-factor authentication (Priority: P2)
An admin turns on 2FA with an authenticator app (QR code), receives recovery codes, and from then on signs in with password + 6-digit code. The Owner can require 2FA for all admins.

**Acceptance Scenarios**:
1. **Given** 2FA is enabled, **When** she signs in with a correct password, **Then** she is asked for the 6-digit code before reaching the dashboard.
2. **Given** she lost her phone, **When** she enters a recovery code, **Then** she signs in and that code can't be reused.

---

### User Story 4 - Owner reviews the audit log (Priority: P2)
Every change made in the dashboard (create, update, delete, status change, ordering, settings) is recorded with who, when, what and the before/after values. The Owner can filter it.

**Acceptance Scenarios**:
1. **Given** a Manager edits a product price, **When** the Owner opens the audit log, **Then** she sees the entry with the old and new price, the admin's name and the time in Cairo time.
2. **Given** the audit log, **When** she filters by admin, entity type or date range, **Then** the list updates accordingly.

---

### User Story 5 - Admin manages her own profile (Priority: P3)
She changes her name, password and preferred dashboard language/theme.

### Edge Cases
- Stolen refresh token reused after rotation → the whole token family is revoked and the admin must sign in again.
- Admin signed in on several devices → each has its own session; "sign out everywhere" revokes all.
- Clock skew on the 2FA device → codes from one step before/after are accepted.
- Password reset by Owner → all sessions of that admin revoked.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: Admins MUST sign in with email + password; passwords MUST meet a policy (min 10 chars, not in a common-password list) and be stored with a strong adaptive hash.
- **FR-002**: The system MUST lock an account for 15 minutes after 5 failed attempts within 15 minutes and rate-limit sign-in by IP.
- **FR-003**: Sessions MUST use a short-lived access token (15 min) and a rotating refresh token (7 days, sliding) held in a secure, HttpOnly cookie; refresh tokens MUST be stored hashed and reuse MUST revoke the token family.
- **FR-004**: The system MUST support roles **Owner**, **Manager** and **OrdersStaff** with the permission matrix below, enforced on every API endpoint and reflected in the dashboard menu.
- **FR-005**: The Owner MUST be able to create, edit, deactivate, reactivate admins, change roles and reset passwords; at least one active Owner MUST always exist.
- **FR-006**: Admins MUST be able to enable TOTP 2FA with QR provisioning and 10 single-use recovery codes; the Owner MAY require 2FA for all admins.
- **FR-007**: Every admin write action MUST create an audit entry (admin, action, entity type, entity id, before/after JSON, IP, time).
- **FR-008**: The audit log MUST be viewable and filterable by Owner only, and MUST be append-only.
- **FR-009**: Admin and customer tokens MUST be separated (a customer token can never call admin endpoints).
- **FR-010**: First sign-in with a temporary password MUST force a password change.

**Permission matrix**

| Area | Owner | Manager | OrdersStaff |
|---|---|---|---|
| Overview | ✓ | ✓ | orders KPIs only |
| Catalogue (categories, products, lookups, ordering, stock) | ✓ | ✓ | view only |
| Orders | ✓ | ✓ | ✓ |
| Coupons | ✓ | ✓ | — |
| Reviews | ✓ | ✓ | — |
| Customers | ✓ | ✓ | view (for orders) |
| Messages | ✓ | ✓ | ✓ |
| Settings, home sections, shipping | ✓ | view | — |
| Admins, audit log | ✓ | — | — |

### Key Entities
- **AdminUser**: email, full name, role, password hash, 2FA secret and recovery codes (protected), active flag, must-change-password flag, failed attempts, lockout end, last login.
- **RefreshToken**: owner (admin), hash, family id, expiry, revoked/replaced info, device/IP.
- **AuditLog**: admin, action, entity type/id, changes, IP, time.

## Success Criteria *(mandatory)*
- **SC-001**: Sign-in completes in under 1 second p95 (excluding 2FA typing).
- **SC-002**: 100% of admin write endpoints are covered by an authorisation integration test.
- **SC-003**: 100% of admin write actions produce an audit entry (verified by test).
- **SC-004**: No admin is logged out while active, during an 8-hour working day.

## Assumptions
- No self-registration for admins; the first Owner is seeded from secrets.
- Password reset by email is out of scope; the Owner resets passwords.
- Dashboard is served on its own subdomain (e.g. `admin.`) of the same site as the API so cookies are same-site.
