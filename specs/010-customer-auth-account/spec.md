# Feature Specification: Customer accounts (WhatsApp OTP) and profile

**Feature Branch**: `010-customer-auth-account`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Customers sign up and log in with their phone number verified by a WhatsApp OTP. Registration asks for full name, phone, date of birth, gender (male/female) and optional email. Each customer has a profile with personal details, their orders and status tracking, favourites, saved addresses and their reviews. See docs/02-product-spec.md §2.7."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - New shopper registers with WhatsApp OTP (Priority: P1)
She taps "تسجيل الدخول / Sign in", enters her Egyptian mobile number, receives a 6-digit code on WhatsApp, enters it, then completes name, date of birth, gender and optional email. She is signed in and her guest bag and favourites are kept.

**Why this priority**: Checkout requires a verified phone.

**Independent Test**: With a test WhatsApp sender, register a new number end-to-end and land back where she started with the bag intact.

**Acceptance Scenarios**:
1. **Given** a valid number, **When** she requests a code, **Then** a WhatsApp message with a 6-digit code arrives and the screen shows a 60-second resend timer.
2. **Given** the correct code within 5 minutes, **When** she submits, **Then** a new number continues to "complete your profile" and an existing number signs in directly.
3. **Given** a wrong code, **When** she submits 5 times, **Then** the code is invalidated and she must request a new one.
4. **Given** she is under 13 by date of birth, **When** she submits, **Then** she is told the minimum age.
5. **Given** registration completes, **When** she returns to the page she came from, **Then** her bag and favourites include her guest items.

---

### User Story 1a - Lists follow her when she logs in (Priority: P1, moved from 009)
When she logs in or registers, her guest bag and favourites merge into her account and from then on are saved to her account on any device.

**Acceptance Scenarios**:
1. **Given** guest bag has variant A×1 and account bag has A×2 and B×1, **When** she logs in, **Then** the bag is A×3 (capped by stock) and B×1.
2. **Given** guest favourites X, Y and account favourites Y, Z, **When** she logs in, **Then** favourites are X, Y, Z.
3. **Given** she logs out, **When** she continues browsing, **Then** she has a fresh, empty guest bag (the account bag is not shown).

---

### User Story 2 - Returning customer signs in (Priority: P1)
Same phone + OTP flow; existing customers skip the profile step. She stays signed in for 30 days on that device unless she logs out.

**Acceptance Scenarios**:
1. **Given** she signed in 10 days ago, **When** she returns, **Then** she is still signed in.
2. **Given** she logs out, **When** she visits account pages, **Then** she is asked to sign in.

---

### User Story 3 - Customer manages her profile and addresses (Priority: P1)
In "حسابي / My account" she edits name, date of birth, gender, email and language; changes phone with a new OTP; and adds, edits, deletes and sets default addresses (governorate, city/area, street, building, floor, apartment, landmark, extra phone, label like Home/Work).

**Acceptance Scenarios**:
1. **Given** she changes phone, **When** she verifies the OTP on the new number, **Then** the phone updates and other sessions are signed out.
2. **Given** two addresses, **When** she sets one as default, **Then** checkout pre-selects it.

---

### User Story 4 - Customer sees her orders and reviews (Priority: P2)
Account tabs: Orders (list with status chips; details with timeline — delivered in 011), Favourites, Addresses, My reviews (status of each — delivered in 013), Profile.

### Edge Cases
- WhatsApp delivery fails → show "لم يصلك الرمز؟" with resend after timer; admin overview logs provider failures.
- Number not on WhatsApp → provider error → message suggests checking the number (SMS fallback is a future option behind the same interface).
- Too many code requests (5 per hour per phone, 10 per hour per IP) → wait message with time.
- Blocked customer → cannot sign in; generic message to contact support.
- Phone formats: 01xxxxxxxxx, +201xxxxxxxxx, 00201..., Arabic-Indic digits → all normalised.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: Customers MUST authenticate with phone number + 6-digit one-time code delivered via WhatsApp; no passwords.
- **FR-002**: Codes MUST expire after 5 minutes, allow 5 attempts, allow resend after 60 s, max 5 sends per phone per hour, and be stored only hashed.
- **FR-003**: New customers MUST provide full name, date of birth (age ≥ 13), gender (female/male) and MAY provide email; phone is verified by the OTP.
- **FR-004**: Sessions MUST last 30 days (rotating refresh) and be revocable by logout.
- **FR-005**: On sign-in/registration, guest bag and favourites (009) MUST merge into the customer's: quantities are summed and capped by stock and the line limits, favourites are joined. The guest data MUST then be cleared. (Moved here from 009 on 2026-12-22.)
- **FR-005a**: A customer's bag and favourites MUST be stored in the database and be the same on every device; two devices editing one line → the last write wins. After logout she has a fresh, empty guest bag.
- **FR-006**: Customers MUST edit profile fields; changing phone MUST require OTP on the new number and MUST be unique.
- **FR-007**: Customers MUST manage multiple saved addresses with one default; governorate MUST come from active governorates.
- **FR-008**: The account area MUST show orders, favourites, addresses, reviews and profile.
- **FR-009**: Customers MUST be able to delete their account (anonymise personal data; keep orders for accounting).
- **FR-010**: OTP and auth endpoints MUST be rate-limited and protected against enumeration where practical.

### Key Entities
- **Customer** (name, phone, DOB, gender, email?, locale, blocked, last login), **CustomerAddress**, **RefreshToken** (shared table with admins, different audience).

## Success Criteria *(mandatory)*
- **SC-001**: 90% of codes arrive within 10 s.
- **SC-002**: Registration from phone entry to signed in in under 90 s for a typical shopper.
- **SC-002a**: Merge on login completes in < 300 ms for 30 lines.
- **SC-003**: No OTP brute force possible (attempt and send limits verified by tests).

## Assumptions
- Provider: Meta WhatsApp Cloud API with an approved Authentication template (copy-code button), Arabic and English templates.
- Egyptian numbers only at launch (+20).
