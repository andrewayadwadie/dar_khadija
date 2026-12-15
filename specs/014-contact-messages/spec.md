# Feature Specification: Contact us, WhatsApp and messages inbox

**Feature Branch**: `014-contact-messages`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Contact us page: shoppers reach the brand either by a WhatsApp button (number from dashboard settings) or a form with name, phone and message/complaint. The form is emailed to the brand email set in the dashboard and also saved in a dashboard inbox with status. Spam protection. See docs/02-product-spec.md §2.10 and §3.8."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Shopper sends a message (Priority: P1)
On "تواصلي معنا / Contact us" she sees WhatsApp, phone numbers, address with map, working hours and social links (from settings), and a form: name, phone, type (inquiry, complaint, order issue, other), optional order number, message. She submits and sees a confirmation.

**Why this priority**: Andrew asked for both channels; the form must reach the brand email.

**Independent Test**: Submit the form; the brand email inbox receives a formatted email with reply-to WhatsApp link, and the dashboard inbox shows the message as New.

**Acceptance Scenarios**:
1. **Given** valid input, **When** she submits, **Then** the message is saved, an email is sent to the brand email, and she sees "وصلتنا رسالتك، هنرد عليكِ قريباً / We received your message".
2. **Given** she is signed in, **When** the form opens, **Then** name and phone are prefilled.
3. **Given** the email provider is down, **When** she submits, **Then** the message is still saved and the email is retried later.
4. **Given** she taps the WhatsApp button, **When** it opens, **Then** WhatsApp opens with a prefilled greeting in her language.

---

### User Story 2 - Admin handles messages (Priority: P1)
In Dashboard → Messages she sees messages with status New / In progress / Replied / Closed, filters and searches, opens one, replies via a "Reply on WhatsApp" link, adds an internal note and changes status.

**Acceptance Scenarios**:
1. **Given** a New message, **When** she opens it, **Then** it is marked read (still New until status changes).
2. **Given** a message with an order number, **When** she opens it, **Then** a link to the order shows.

---

### User Story 3 - Spam is blocked (Priority: P2)
Bots are stopped by an invisible challenge and a hidden field; one visitor can send at most 3 messages per hour.

### Edge Cases
- Brand email not set → saved only; dashboard warning.
- Phone in local format → normalised; foreign numbers allowed for contact (not for login).
- Message with HTML → stored as plain text.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: The contact page MUST show WhatsApp button, phones, address, map, hours and social links from settings.
- **FR-002**: The form MUST collect name, phone, type, optional order number and message (10–2,000 chars).
- **FR-003**: Submissions MUST be saved and emailed to the brand email (reliably, with retries).
- **FR-004**: Admins MUST list, filter, search, view, note and change status of messages.
- **FR-005**: The form MUST be protected by an invisible human check, a honeypot field and rate limits.
- **FR-006**: A floating WhatsApp button MUST be available site-wide (except checkout).

### Key Entities
- **ContactMessage** (name, phone, type, order number?, message, status, internal note, email sent at, ip, locale, customer?).

## Success Criteria *(mandatory)*
- **SC-001**: 99% of messages emailed within 2 minutes.
- **SC-002**: < 1% spam in the inbox after launch month.

## Assumptions
- Email via an SMTP/transactional provider (e.g. Resend, Brevo or Amazon SES) behind `IEmailSender`.
- Cloudflare Turnstile as the invisible challenge.
