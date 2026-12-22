# Feature Specification: Customer accounts (WhatsApp OTP) and profile

**Feature Branch**: `010-customer-auth-account`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Customers sign up and log in with their phone number verified by a WhatsApp OTP. Registration asks for full name, phone, date of birth, gender (male/female) and optional email. Each customer has a profile with personal details, their orders and status tracking, favourites, saved addresses and their reviews. See docs/02-product-spec.md §2.7."

## Clarifications

### Session 2026-12-22
- Q: Do the 30 days of a sign-in count from her last visit or from the sign-in? → A: From her last visit, with a hard limit of 1 year after the sign-in.
- Q: How many codes may one internet address request per hour, given that mobile networks share addresses? → A: 30, plus a configurable hourly cap for the whole shop. The limit of 5 per phone per hour stays.
- Q: What happens when she deletes her account? → A: It is erased at once after she confirms with a new code, and cannot be undone. It is refused while an order is still open (011 adds that check). The same phone can register again as a new customer.
- Q: What must she prove to change her phone? → A: A code sent to the new number. The old number gets a WhatsApp alert, and her other devices are signed out.
- Q: How does she agree to the terms and the privacy policy when registering? → A: With a required checkbox, unticked at first, that links to both pages. The time of agreement is stored. It is not consent to marketing messages.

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
5. **Given** she has not ticked the agreement to the terms and privacy policy, **When** she submits, **Then** she is not registered and the message stands at the checkbox.
6. **Given** registration completes, **When** she returns to the page she came from, **Then** her bag and favourites include her guest items.

---

### User Story 1a - Lists follow her when she logs in (Priority: P1, moved from 009)
When she logs in or registers, her guest bag and favourites merge into her account and from then on are saved to her account on any device.

**Acceptance Scenarios**:
1. **Given** guest bag has variant A×1 and account bag has A×2 and B×1, **When** she logs in, **Then** the bag is A×3 (capped by stock and 10 pieces) and B×1.
2. **Given** guest favourites X, Y and account favourites Y, Z, **When** she logs in, **Then** favourites are X, Y, Z.
3. **Given** she logs out, **When** she continues browsing, **Then** she has a fresh, empty guest bag (the account bag is not shown).

---

### User Story 2 - Returning customer signs in (Priority: P1)
Same phone + OTP flow; existing customers skip the profile step. She stays signed in on that device until she logs out, has not visited for 30 days, or signed in a year ago.

**Acceptance Scenarios**:
1. **Given** she signed in 10 days ago, **When** she returns, **Then** she is still signed in.
2. **Given** she logs out, **When** she visits account pages, **Then** she is asked to sign in.
3. **Given** she signed in 40 days ago and last visited 10 days ago, **When** she returns, **Then** she is still signed in.
4. **Given** she last visited 31 days ago, or signed in more than a year ago, **When** she returns, **Then** she browses as a guest and is asked to sign in on account pages.

---

### User Story 3 - Customer manages her profile and addresses (Priority: P1)
In "حسابي / My account" she edits name, date of birth, gender, email and language; changes phone with a new OTP; and adds, edits, deletes and sets default addresses (governorate, city/area, street, building, floor, apartment, landmark, extra phone, label like Home/Work).

**Acceptance Scenarios**:
1. **Given** she changes phone, **When** she verifies the OTP on the new number, **Then** the phone updates, her other sessions are signed out and the old number gets a WhatsApp alert that says how to reach the shop.
2. **Given** two addresses, **When** she sets one as default, **Then** checkout pre-selects it.

3. **Given** she asks to delete her account, **When** she confirms with a new code sent to her phone, **Then** her personal details, addresses, bag and favourites are erased at once and she is signed out on every device.
4. **Given** she deleted her account, **When** she signs in with the same phone, **Then** she registers as a new customer and sees nothing of the old account.

---

### User Story 4 - Customer sees her orders and reviews (Priority: P2)
Account tabs: Orders (list with status chips; details with timeline — delivered in 011), Favourites, Addresses, My reviews (status of each — delivered in 013), Profile.

**Acceptance Scenarios**:
1. **Given** 011 is not built yet, **When** she opens Orders, **Then** she sees an empty state that leads to the shop. The reviews tab is not shown before 013.
2. **Given** she is signed in, **When** she opens Favourites in her account, **Then** she sees the same list as behind the header's heart.

### Edge Cases
- WhatsApp delivery fails → show "لم يصلك الرمز؟" with resend after timer; the server log records provider failures (the dashboard overview only comes in 015).
- Number not on WhatsApp → the provider often reports this only later, so once the timer ends the code step always suggests checking the number (SMS fallback is a future option behind the same interface).
- Merging would pass 30 lines or 200 favourites → what the account already had stays, the newest guest items fill the rest, and she is told that some did not fit.
- A line that sold out or whose stock dropped, in either bag → it stays in the merged bag with the quantity it had, and the bag explains it as in 009.
- Her sign-in ends while she shops → she is a guest with an empty bag again; her account's lists are untouched.
- The page is closed or reloaded while she fetches the code from WhatsApp → the code step is still there when she returns.
- A governorate is switched off after she saved an address there → the address stays, marked as not deliverable for now.
- Too many code requests (5 per hour per phone, 30 per hour per IP) → wait message with time.
- Two thirds of the shop-wide hourly cap are used → new phones are asked to try again later, while customers still get codes. When all of it is used, nobody is sent a code until it frees up. The server logs an error at both points so that the team can react. Customers who are already signed in keep shopping.
- Blocked customer → cannot sign in; generic message to contact support.
- Phone formats: 01xxxxxxxxx, +201xxxxxxxxx, 00201..., Arabic-Indic digits → all normalised.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: Customers MUST authenticate with phone number + 6-digit one-time code delivered via WhatsApp; no passwords.
- **FR-002**: Codes MUST expire after 5 minutes, allow 5 attempts, allow resend after 60 s, max 5 sends per phone per hour and 30 per IP per hour, and be stored only hashed.
- **FR-002a**: All sends together MUST stay under an hourly cap for the whole shop, set in the server configuration (300 by default). The last third MUST be kept for phones that have an account and for customers who are signed in, so that an attack with invented numbers cannot lock customers out.
- **FR-003**: New customers MUST provide full name, date of birth (age ≥ 13), gender (female/male) and MAY provide email; phone is verified by the OTP.
- **FR-003a**: Registration MUST require a checkbox, unticked at first, by which she agrees to the terms and the privacy policy. It links to those of the two pages that are published (003); while neither is published there is no checkbox. The server MUST check it and store the time of agreement.
- **FR-004**: A session MUST end 30 days after her last visit and at the latest 1 year after the sign-in (rotating refresh), and MUST be revocable by logout.
- **FR-005**: On sign-in/registration, guest bag and favourites (009) MUST merge into the customer's: quantities are summed up to what stock and the line limits allow, but a line never gets fewer pieces than it had in either bag (what stock no longer covers is explained in the bag, as in 009); favourites are joined. The guest data MUST then be cleared. (Moved here from 009 on 2026-12-22.)
- **FR-005a**: A customer's bag and favourites MUST be stored in the database and be the same on every device; two devices editing one line → the last write wins. After logout she has a fresh, empty guest bag.
- **FR-006**: Customers MUST edit profile fields; changing phone MUST require OTP on the new number, which MUST not belong to another customer, MUST sign out her other sessions and MUST send a WhatsApp alert to the old number. A failed alert is logged and does not undo the change.
- **FR-007**: Customers MUST manage multiple saved addresses (at most 10) with one default; governorate MUST come from active governorates.
- **FR-008**: The account area MUST show orders (011), favourites, addresses, reviews (013) and profile.
- **FR-009**: Customers MUST be able to delete their account. It MUST need a new code sent to the account's phone, take effect at once, and be final: personal data is anonymised, addresses, bag and favourites are deleted, every session ends and the phone is free to register again. Orders are kept for accounting. From 011 on it MUST be refused while an order is still open.
- **FR-010**: OTP and auth endpoints MUST be rate-limited. Until a correct code is given, their answers MUST be the same for phones with and without an account. The one exception is the reserved part of the shop-wide cap (FR-002a).

### Key Entities
- **Customer** (name, phone, DOB, gender, email?, locale, terms agreed at, blocked, last login), **CustomerAddress**, **CustomerRefreshToken** (same rotation rule as for admins, own table and audience), **Cart**, **CartItem** and **Favorite** of a customer (moved from 009).

## Success Criteria *(mandatory)*
- **SC-001**: 90% of codes arrive within 10 s.
- **SC-002**: Registration from phone entry to signed in in under 90 s for a typical shopper.
- **SC-002a**: Merge on login completes in < 300 ms for 30 lines.
- **SC-003**: No OTP brute force possible (attempt and send limits verified by tests).

## Assumptions
- Provider: Meta WhatsApp Cloud API with an approved Authentication template (copy-code button) and an approved Utility template for the "your number was changed" alert, both in Arabic and English.
- Egyptian numbers only at launch (+20).
- There is no Claude Design image for these screens. `/login` (all steps) and `/account` (profile, orders, favourites, addresses) use the exception in constitution V: built from design-system parts, new parts added to the design system first, and approved from screenshots before the feature is finished.
- SC-001 is measured by hand with the real WhatsApp account before launch; automatic delivery reports are left to 016.
