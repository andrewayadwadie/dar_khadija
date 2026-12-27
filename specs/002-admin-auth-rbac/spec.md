# Feature Specification: Admin authentication, roles and audit log

**Feature Branch**: `002-admin-auth-rbac`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Dashboard authentication: admin login with email and password, optional authenticator-app 2FA, roles Owner / Manager / OrdersStaff, admin user management by the Owner, session refresh, logout, and an audit log of every admin change. See docs/02-product-spec.md §3.1."

## Clarifications

### Session 2026-12-16
- Q: If an admin loses both her phone and her recovery codes, how does she get back into the dashboard? → A: An Owner turns off her 2FA from the dashboard (all her sessions are revoked and it is audited); a locked-out Owner is recovered with a command run on the server.
- Q: When an Owner turns on "require 2FA for all admins", what happens to admins who haven't set it up yet? → A: They keep their current session and must set up 2FA at their next sign-in before reaching the dashboard; the Owner must have 2FA on herself before she can turn the rule on.
- Q: What is the longest an admin can stay signed in before she must enter her password again, even if she uses the dashboard every day? → A: 30 days from sign-in; she is still signed out after 7 days without use.
- Q: Besides changes to data, should the audit log also record sign-in activity? → A: Yes: successful and failed sign-ins, lockouts, sign-outs, and password and 2FA changes, with time and IP address; passwords and codes are never stored.
- Q: How long should audit log entries be kept? → A: Data changes are kept forever; sign-in activity is deleted automatically after 12 months.
- Q: Can OrdersStaff see the catalogue? → A: Yes, view only, as in the permission matrix; every catalogue change is refused.
- Q: If the only Owner forgets her password, how does she get back in? → A: A command run on the server sets a temporary password, ends her sessions and is audited.
- Q: The designs show data that the API does not return. What belongs in this feature? → A: The number of recovery codes left, the dates 2FA was turned on and the password was last changed, and the end of a lockout for a live countdown. The list of active sessions moves to 016 and the counts in the menu to 015.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Admin signs in to the dashboard (Priority: P1)
An admin opens the dashboard, enters email and password, and lands on the dashboard home. Her session stays alive while she works and ends when she logs out.

**Why this priority**: Nothing in the dashboard is usable or safe without it.

**Independent Test**: With a seeded Owner, sign in, navigate, wait past access-token expiry, keep working without being kicked out, log out, and confirm protected pages redirect to login.

**Acceptance Scenarios**:
1. **Given** a valid active admin, **When** she signs in with the correct password, **Then** she reaches the dashboard home.
2. **Given** a wrong password, **When** she submits, **Then** she sees one generic error ("Email or password is incorrect") without revealing which part is wrong.
3. **Given** 5 failed attempts in 15 minutes for one email, **When** she tries again, **Then** the account is temporarily locked for 15 minutes and she sees a live countdown to the moment she can try again. An email without an account gets the same answer and countdown.
4. **Given** a signed-in admin, **When** the short session token expires, **Then** it is renewed silently while the long session is valid.
5. **Given** a signed-in admin, **When** she logs out, **Then** her session is revoked on the server and protected pages require login again.
6. **Given** an admin who uses the dashboard every day, **When** 30 days have passed since she signed in, **Then** her session is no longer renewed and she must sign in again.

---

### User Story 2 - Owner manages admins and roles (Priority: P1)
The Owner creates admin accounts, assigns a role, deactivates accounts, and resets a password.

**Independent Test**: Owner creates a Manager and an OrdersStaff; each signs in and sees only the menu items and actions their role allows.

**Acceptance Scenarios**:
1. **Given** the Owner, **When** she creates an admin with email, name, role and a temporary password, **Then** the new admin must change the password at first sign-in.
2. **Given** an OrdersStaff admin, **When** she opens the admins page by URL, **Then** she sees "You don't have access" and the API refuses the request.
3. **Given** the Owner deactivates an admin, **When** that admin makes any request, **Then** her sessions are revoked immediately.
4. **Given** only one active Owner exists, **When** someone tries to deactivate or demote her, **Then** the action is refused.

---

### User Story 3 - Admin enables two-factor authentication (Priority: P2)
An admin turns on 2FA with an authenticator app (QR code), receives recovery codes, and from then on signs in with password + 6-digit code. The Owner can require 2FA for all admins.

**Acceptance Scenarios**:
1. **Given** 2FA is enabled, **When** she signs in with a correct password, **Then** she is asked for the 6-digit code before reaching the dashboard.
2. **Given** she lost her phone, **When** she enters a recovery code, **Then** she signs in and that code can't be reused.
3. **Given** an admin lost both her phone and her recovery codes, **When** an Owner turns off her 2FA, **Then** all her sessions are revoked, the action is audited, and she can sign in with her password alone and set 2FA up again.
4. **Given** 2FA is required for all admins and an admin hasn't set it up, **When** she next signs in with a correct password, **Then** she must finish 2FA setup before reaching the dashboard; a session she already had open is not interrupted.
5. **Given** an Owner without 2FA on her own account, **When** she tries to require 2FA for all admins, **Then** the action is refused and she is told to set up her own 2FA first.
6. **Given** 2FA is required for all admins, **When** an admin tries to turn off her own 2FA, **Then** the action is refused.

---

### User Story 4 - Owner reviews the audit log (Priority: P2)
Every change made in the dashboard (create, update, delete, status change, ordering, settings) is recorded with who, when, what and the before/after values. Sign-in activity is recorded too. The Owner can filter it.

**Acceptance Scenarios**:
1. **Given** an Owner changes an admin's role, **When** she opens the audit log, **Then** she sees the entry with the old and new role, the name of the admin who made the change and the time in Cairo time.
2. **Given** the audit log, **When** she filters by admin, entity type or date range, **Then** the list updates accordingly.
3. **Given** someone enters a wrong password for an admin's email until the account locks, **When** the Owner opens the audit log, **Then** she sees each failed sign-in and the lockout with the admin's name, time and IP address.

---

### User Story 5 - Admin manages her own profile (Priority: P3)
She changes her name, password and preferred dashboard language/theme.

**Independent Test**: Change all four, sign in on another browser, and find them applied.

**Acceptance Scenarios**:
1. **Given** a signed-in admin, **When** she saves a new name, language or theme, **Then** it applies at once and on her next sign-in from any device.
2. **Given** a signed-in admin, **When** she changes her password with the correct current password, **Then** her other sessions are revoked and this one continues.
3. **Given** a wrong current password, **When** she tries to change her password, **Then** the change is refused.
4. **Given** an admin with 2FA on who has used 2 of her 10 recovery codes, **When** she opens her profile, **Then** she sees that 8 are left and since when 2FA is on.
5. **Given** a signed-in admin, **When** she changes her password, **Then** her profile shows today as the date of the last change.

### Edge Cases
- Stolen refresh token reused after rotation → the whole token family is revoked and the admin must sign in again.
- Admin signed in on several devices → each has its own session; "sign out everywhere" revokes all.
- Clock skew on the 2FA device → codes from one step before/after are accepted.
- Password reset by Owner → all sessions of that admin revoked and any lockout cleared.
- Two dashboard tabs renew the session at the same moment → both keep working; this is not treated as a stolen token.
- The only Owner loses her phone and recovery codes → a recovery command run on the server turns off her 2FA, revokes her sessions and writes an audit entry; no public endpoint offers this.
- The only Owner forgets her password → a recovery command run on the server sets a temporary password, which she must change at her next sign-in; no public endpoint offers this.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: Admins MUST sign in with email + password; passwords MUST meet a policy (min 10 chars, not in a common-password list) and be stored with a strong adaptive hash.
- **FR-002**: The system MUST lock an account for 15 minutes after 5 failed attempts within 15 minutes and rate-limit sign-in by IP. Wrong 2FA and recovery codes count as failed attempts, and only a completed sign-in resets the count. Every answer that refuses because of the lockout MUST say when it ends, in the same form whether or not the email has an account.
- **FR-003**: Sessions MUST use a short-lived access token (15 min) and a rotating refresh token (7 days, sliding, never beyond 30 days from sign-in) held in a secure, HttpOnly cookie; refresh tokens MUST be stored hashed and reuse MUST revoke the token family, except within 30 seconds of the rotation, when two tabs may renew together.
- **FR-004**: The system MUST support roles **Owner**, **Manager** and **OrdersStaff** with the permission matrix below, enforced on every API endpoint and reflected in the dashboard menu.
- **FR-005**: The Owner MUST be able to create, edit, deactivate, reactivate admins, change roles and reset passwords; at least one active Owner MUST always exist.
- **FR-006**: Admins MUST be able to enable TOTP 2FA with QR provisioning and 10 single-use recovery codes; the Owner MAY require 2FA for all admins once her own is on. While required, an admin without 2FA MUST complete setup at her next sign-in before any other access, and no admin can turn off her own 2FA. Turning off her own 2FA otherwise MUST need a current code or a recovery code. The Owner's actions on other admins (turn off 2FA, reset password) MUST be refused on her own account.
- **FR-007**: Every admin write action MUST create an audit entry (admin, action, entity type, entity id, before/after JSON, IP, time).
- **FR-008**: The audit log MUST be viewable and filterable by Owner only, and MUST be append-only: nobody can edit or delete an entry, and the only removal is the automatic clean-up in FR-013.
- **FR-009**: Admin and customer tokens MUST be separated (a customer token can never call admin endpoints).
- **FR-010**: First sign-in with a temporary password MUST force a password change.
- **FR-011**: An Owner MUST be able to turn off another admin's 2FA, and a server-side command MUST be able to do the same for any admin, including the only Owner. Both MUST revoke all of that admin's sessions and create an audit entry.
- **FR-012**: The audit log MUST also record successful sign-ins, failed sign-ins, lockouts, sign-outs, and password and 2FA changes, with time and IP address. A failed sign-in for an unknown email is recorded without an admin and without the text that was typed. Passwords, 2FA codes, recovery codes, secrets and tokens, and their hashes, MUST never appear in an audit entry.
- **FR-013**: Sign-in activity (successful and failed sign-ins, lockouts, sign-outs) MUST be deleted automatically after 12 months. All other entries, including password, 2FA and admin account changes, MUST be kept forever.
- **FR-014**: A server-side command MUST be able to reset any admin's password, including the only Owner's. It MUST set a temporary password that follows the password policy and must be changed at the next sign-in (FR-010), revoke all of that admin's sessions, clear any lockout, leave her 2FA on, and create an audit entry without the password.
- **FR-015**: An admin's own profile MUST show how many recovery codes she has left and when 2FA was turned on, while 2FA is on, and when her password was last set: by herself, by an Owner's reset or by the server command. A date that is not known is left out. The codes themselves are never shown again.

**Permission matrix**

| Area | Owner | Manager | OrdersStaff |
|---|---|---|---|
| Overview | ✓ | ✓ | orders KPIs only |
| Reports (015) | ✓ | ✓ | — |
| Catalogue (categories, products, lookups, ordering, stock) | ✓ | ✓ | view only |
| Orders | ✓ | ✓ | ✓ |
| Coupons | ✓ | ✓ | — |
| Reviews | ✓ | ✓ | — |
| Customers | ✓ | ✓ | view (for orders): search by name or phone, and a basic page (015) |
| Customers, CSV export (015) | ✓ | — | — |
| Messages | ✓ | ✓ | ✓ |
| Settings, home sections, shipping | ✓ | view | — |
| Admins, audit log | ✓ | — | — |

### Key Entities
- **AdminUser**: email, full name, role, password hash, 2FA secret and recovery codes (protected), active flag, must-change-password flag, failed attempts, lockout end, last login, when 2FA was turned on, when the password was last set, preferred language and theme.
- **RefreshToken**: owner (admin), hash, family id, expiry, revoked/replaced info, device/IP.
- **AuditLog**: admin (empty for a failed sign-in with an unknown email or a server command), action, entity type/id, changes, IP, time.
- **SecuritySettings**: whether 2FA is required for all admins.

## Success Criteria *(mandatory)*
- **SC-001**: Sign-in completes in under 1 second p95 (excluding 2FA typing).
- **SC-002**: 100% of admin write endpoints are covered by an authorisation integration test.
- **SC-003**: 100% of admin write actions produce an audit entry (verified by test).
- **SC-004**: No admin is logged out while active, during an 8-hour working day, except when her session reaches the 30-day limit.

## Assumptions
- No self-registration for admins; the first Owner is seeded from secrets.
- The list of active sessions, with ending a single one, is out of scope here and comes with 016; "sign out everywhere" covers the need until then. The counts in the menu come with 015.
- Password reset by email is out of scope; the Owner resets passwords, or the server command in FR-014 does.
- Dashboard is served on its own subdomain (e.g. `admin.`) of the same site as the API so cookies are same-site.
