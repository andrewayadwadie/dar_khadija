# Feature Specification: Contact us, WhatsApp and messages inbox

**Feature Branch**: `014-contact-messages`
**Created**: 2026-12-15 (clarified 2026-12-25)
**Status**: Draft
**Input**: User description: "Contact us page: shoppers reach the brand either by a WhatsApp button (number from dashboard settings) or a form with name, phone and message/complaint. The form is emailed to the brand email set in the dashboard and also saved in a dashboard inbox with status. Spam protection. See docs/02-product-spec.md §2.10 and §3.8."

## Clarifications

### Session 2026-12-25
- Q: What happens to a message when the invisible human check cannot run for a real shopper (blocked by her browser, or the service is down)? → A: It is accepted: saved, emailed and marked "not checked" in the dashboard, with a stricter sending limit. A message that fails the check is still refused.
- Q: What happens when a member of staff presses "Reply on WhatsApp" on a New message? → A: The message moves to In progress and everyone sees who took it and when. Replied is set by hand, because opening WhatsApp does not prove that a reply was sent.
- Q: What can staff do with spam or abuse that reaches the inbox? → A: Mark it as Spam. It leaves the normal lists and the count of new messages and is deleted by itself after 30 days; until then it can be undone. Every role that handles messages can do it.
- Q: How long are messages kept? → A: 12 months after the last change of a message that is finished, then they are deleted by themselves. Messages still being handled are never deleted by age. Deleting an account erases her messages at once.
- Q: What does the email to the brand address contain? → A: The full message: name, phone, type, order number and text, with links to reply on WhatsApp and to open it in the dashboard. Emails that reached the mailbox are deleted there by hand.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Shopper sends a message (Priority: P1)
On "تواصلي معنا / Contact us" she sees WhatsApp, phone numbers, address with a link to the map, working hours and social links (from settings), and a form: name, phone, type (inquiry, complaint, order issue, other), optional order number, message. She submits and sees a confirmation.

**Why this priority**: Andrew asked for both channels; the form must reach the brand email.

**Independent Test**: Submit the form; the brand email inbox receives a formatted email with a WhatsApp reply link, and the dashboard inbox shows the message as New.

**Acceptance Scenarios**:
1. **Given** valid input, **When** she submits, **Then** the message is saved, an email is sent to the brand email, and she sees "وصلتنا رسالتكِ، هنرد عليكِ قريباً / We received your message".
2. **Given** she is signed in, **When** the form opens, **Then** name and phone are prefilled and she can change them.
3. **Given** the email provider is down, **When** she submits, **Then** the message is still saved, she sees the same confirmation and the email is retried later.
4. **Given** she taps the WhatsApp button, **When** it opens, **Then** WhatsApp opens with a prefilled greeting in her language.
5. **Given** sending fails or a limit is reached, **When** she reads the reason, **Then** everything she typed is still in the form and WhatsApp is offered if a number is set.

---

### User Story 2 - Admin handles messages (Priority: P1)
In Dashboard → Messages she sees messages with status New / In progress / Replied / Closed / Spam, newest first, filters and searches, opens one, replies via a "Reply on WhatsApp" link, adds an internal note and changes status.

**Why this priority**: The dashboard is the only complete list of messages: an email can be lost or never sent.

**Independent Test**: With messages of every status, find one by phone, press "Reply on WhatsApp", and see in a second admin's dashboard that it is In progress and who took it.

**Acceptance Scenarios**:
1. **Given** a New message, **When** she opens it, **Then** it is marked read (still New until its status changes).
2. **Given** a message with the number of an order that exists, **When** she opens it, **Then** a link to the order shows, with a warning when the message's phone belongs neither to that order nor to its customer.
3. **Given** a New message, **When** she presses "Reply on WhatsApp", **Then** WhatsApp opens with a greeting in the shopper's language, the message is In progress and shows who took it and when.
4. **Given** a message a colleague took, **When** she opens it, **Then** she sees who has it before she replies, and pressing "Reply on WhatsApp" does not take it away from the colleague.
5. **Given** a colleague changed the message after she opened it, **When** she saves a status or a note, **Then** nothing is overwritten and she sees the current message.
6. **Given** a message marked as Spam, **When** she looks at the other lists and the menu count, **Then** it is in none of them; taking it out of Spam makes it New again.

---

### User Story 3 - Spam is blocked (Priority: P2)
Bots are stopped by an invisible challenge and a hidden field; one visitor can send at most 3 messages per hour.

**Why this priority**: The form works without it, but the brand mailbox fills with spam soon after launch.

**Independent Test**: Send with the hidden field filled, with a failed check, without a check, and a fourth time within the hour; compare what is saved.

**Acceptance Scenarios**:
1. **Given** the hidden field is filled, **When** the form is sent, **Then** the answer looks like success, and nothing is saved or emailed.
2. **Given** the check ran and failed, **When** the form is sent, **Then** it is refused with a reason she can act on.
3. **Given** the check could not run, **When** she sends her first message in an hour, **Then** it is saved, emailed and marked "not checked"; a second one within the hour is refused and WhatsApp is offered.
4. **Given** three messages within an hour, **When** she sends a fourth, **Then** it is refused and she reads when she can send again.

### Edge Cases
- Brand email not set → saved only; dashboard warning (003). Setting it later does not send the older messages.
- The email still fails after a day → no more tries; the message shows "not emailed" in the dashboard.
- Phone in local format → normalised; foreign numbers allowed for contact (not for login), typed with their country code. An Egyptian landline needs +20 as well.
- The phone has no WhatsApp → the dashboard also offers a link to call it.
- Message with HTML → stored as plain text. Web addresses are allowed (she may paste a product) and shown as text, never as a link.
- Her browser blocks cookies → she can still send; the limits per phone and network address hold.
- She taps Send twice, or repeats after a lost connection → one message, one email.
- The check asks her to tick a box and she does not → after a while she is told, keeps her text and can send again.
- An order number that does not exist, or is written in another way → the message is accepted as typed; the form never says whether an order exists.
- A contact detail that is not set in the settings → its part is left out; without a WhatsApp number there is no WhatsApp button.
- Staff answer from the link in the email → the message stays New until someone changes it in the dashboard.
- Two admins press "Reply on WhatsApp" at the same moment → the first one has it, and the other is told who.
- She deletes her account before the email was sent → the email is not sent.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: The contact page MUST show WhatsApp button, phones, address, a link to the map, hours and social links from settings, and leave out what is not set.
- **FR-002**: The form MUST collect name (up to 100 chars), phone, type, optional order number and message (10–2,000 chars without surrounding spaces). For a signed-in customer name and phone are prefilled, and the message is tied to her account even if she changes them.
- **FR-003**: Submissions MUST be saved and emailed to the brand email (reliably, with retries for up to 24 hours). Saving never waits for the email. One message leads to one saved message and one email, also when she repeats the sending. Only when the server stops in the moment between sending an email and noting it may that email arrive twice, marked so that mail programs can recognise it.
- **FR-004**: Admins MUST list, filter (status, type), search (name, phone, order number), view, note (up to 500 chars) and change status of messages. All three roles may do this (002).
- **FR-005**: The form MUST be protected by an invisible human check, a honeypot field and rate limits: per hour 3 messages from one visitor (customer or guest), 3 with one phone number and 30 from one network address, because mobile networks share addresses. Without the check it is 1 per visitor and 5 per network address. A try whose check failed counts too.
- **FR-006**: A floating WhatsApp button MUST be available site-wide (except checkout; built in 003). It and the button on the contact page open with a greeting in the language of the page.
- **FR-007**: A message whose human check could not run MUST be accepted and marked "not checked" in the dashboard and in the email. One whose check failed MUST be refused. The server decides which it is: a result it does not accept is a failed check, and a message that arrives without a result, or whose result cannot be looked up, is one whose check could not run.
- **FR-008**: "Reply on WhatsApp" on a New message MUST move it to In progress and record who took it and when. It MUST NOT change a message that is not New, and is not offered for Spam. Going back to New clears who took it.
- **FR-009**: Staff MUST be able to mark a message as Spam and undo it (it is New again). Spam is only in its own list, is not counted as new, and is deleted 30 days after it was marked.
- **FR-010**: A Replied or Closed message MUST be deleted 12 months after its last change. New and In progress messages are never deleted by age.
- **FR-011**: Deleting an account MUST delete the messages of that account and every message with its phone number, whatever their status, including those she sent as a guest.
- **FR-012**: The email MUST be in Arabic (RTL) and contain name, phone, type, order number, text, the time in Cairo, the language she used, a WhatsApp reply link and a link to the message in the dashboard. Everything she typed is shown as plain text.
- **FR-013**: The dashboard MUST show for each message whether it was emailed, is waiting, could not be emailed, or was not emailed because no brand email was set. The inbox MUST show a warning while emails are not getting through: the newest message that is more than an hour old and should have been emailed was not.
- **FR-014**: The dashboard MUST show how many messages are New, next to the menu entry and on the status tabs. Screen readers hear what the number counts.
- **FR-015**: A change of status or note MUST be refused when the message changed since the admin read it. "Reply on WhatsApp" needs no such check, because it changes only a message that is still New. Every admin change, also the first reading of a message, MUST be recorded in the audit log without the name, phone, text or note.
- **FR-016**: Names, phones, texts, notes and network addresses MUST NOT go into a log, a cache key or an address of the site, and the network address is not stored with the message. The greeting in a WhatsApp link names neither the shopper nor the member of staff; the phone in it is the only personal data, because WhatsApp needs it.

### Key Entities
- **ContactMessage** (name, phone, type, order number as typed?, text, status, read, who took it and when, internal note, checked or not, how the email went, language, customer?, when it was sent and last changed).

## Success Criteria *(mandatory)*
- **SC-001**: 99% of messages emailed within 2 minutes while the email provider works; after an outage of up to 24 hours none is lost.
- **SC-002**: In the month after launch, less than 1% of the messages in the inbox are marked as Spam.
- **SC-003**: Staff find a message by phone number and open WhatsApp to answer it in under 20 seconds.
- **SC-004**: No message is lost when the email provider is down or the server restarts while sending, and none is saved twice when she sends it twice.

## Assumptions
- Email via an SMTP/transactional provider (e.g. Resend, Brevo or Amazon SES) behind `IEmailSender`. The real account is chosen with the hosting, before 016; until then emails are checked against a local test mailbox.
- Cloudflare Turnstile as the invisible challenge. It loads only on the contact page, and its real keys come with the same Cloudflare account as the pictures.
- The map is a link, as in the footer: the settings hold only a map address, and an embedded map would add weight and another company's cookies.
- She gets no copy, no automatic answer and no list of her messages in the account; the reply comes on WhatsApp or by phone.
- No attachments in v1: photos of a piece go through WhatsApp.
- A message sent as a guest does not move into her account when she signs in.
- New messages on the overview, and a customer's messages on her dashboard page, come in 015.
- There is no design image for these screens. They use the exception of constitution principle V: existing design-system parts, new parts in docs/03 and the gallery first, and Andrew approves the screens from screenshots: the contact page with its form, confirmation and refusals, and in the dashboard the messages inbox, one message with the reply button, note and status, and the count next to the menu entry. The email is approved from a screenshot too.
