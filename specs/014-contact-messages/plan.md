# Implementation Plan: Contact us, WhatsApp and messages inbox

> Note from the 011 plan (revised 2026-12-23): 011 has no outbox, because nothing there needed one. This feature sends the first message, so it builds `OutboxMessage` and its processor.

**Branch**: `014-contact-messages` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
`POST /contact` validates Turnstile + honeypot + rate limit, saves `ContactMessage` and an outbox event; the outbox processor (from 011) sends a templated bilingual email via `IEmailSender` (MailKit SMTP or provider API) with retries. Dashboard inbox and storefront contact page.

## Technical Context
**Primary Dependencies**: MailKit (SMTP) or provider SDK behind `IEmailSender`; Fluid or Razor-free string templates for email HTML (RTL-aware); Turnstile verification over HTTP; libphonenumber
**Storage**: SQL ContactMessage; Redis rate counters

## Constitution Check
VIII (Turnstile, honeypot, rate limit, plain text) ✓ · IV (email template RTL for Arabic) ✓ · I ✓

## Project Structure
```text
backend/src/
├── Domain/Contact/ ContactMessage.cs, ContactMessageStatus.cs, ContactMessageType.cs
├── Application/Contact/ SubmitContactMessage, Admin/ListMessages, Admin/GetMessage, Admin/UpdateMessage
├── Application/Abstractions/ IEmailSender, IHumanVerifier
├── Infrastructure/Email/ SmtpEmailSender, EmailTemplates/ContactMessageEmail; Security/TurnstileVerifier
└── Api/Endpoints/ Storefront/ContactEndpoints, Admin/MessagesEndpoints
frontend/apps/storefront/app/[locale]/(shop)/contact/page.tsx (+ ContactForm.client with Turnstile widget)
frontend/apps/dashboard/app/[locale]/(admin)/messages/ page.tsx, [id]/page.tsx
```

## Data model
| ContactMessage | Id, Name, PhoneE164, Type, OrderNumber?, Message nvarchar(2000), Status (New/InProgress/Replied/Closed), IsRead, InternalNote?, CustomerId?, EmailSentAt?, EmailAttempts, Ip, UserAgent, Locale, CreatedAt, UpdatedAt · index (Status, CreatedAt desc) |

## Contracts
- `POST /contact` `{ name, phone, type, orderNumber?, message, turnstileToken, website (honeypot, must be empty) }` → 202 `{ reference }` (rate limit `contact`: 3/h per IP and per phone)
- Admin (`Messages.Manage`: all roles): `GET /admin/messages?status&type&q&page` (+ counts) · `GET /admin/messages/{id}` (marks read) · `PATCH /admin/messages/{id}` `{ status?, internalNote? }`
- Errors: `CONTACT_RATE_LIMITED`, `CAPTCHA_FAILED`, `VALIDATION_FAILED`.

## Design details
- Honeypot filled → return 202 without saving (silent drop).
- Outbox `ContactMessageReceived` → email to SiteSettings.BrandEmail; subject `[دار خديجة] رسالة جديدة — {type} — {name}`; body includes WhatsApp reply link `https://wa.me/{phone}?text=...` and dashboard link; `Reply-To` none (phone-based).
- "Reply on WhatsApp" in dashboard opens `wa.me` with an Arabic greeting template using the admin's name.
- WhatsApp floating button: `wa.me/{settings.whatsApp}?text={encoded localized greeting}`.

## Testing
- Unit: validation rules; honeypot behaviour.
- Integration: Turnstile fake verifier; outbox sends email via fake sender; retries on failure; rate limit.
- E2E: submit form in Arabic → dashboard sees New.

## Complexity Tracking
None.
