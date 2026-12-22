# Implementation Plan: Customer accounts (WhatsApp OTP) and profile

**Branch**: `010-customer-auth-account` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
Passwordless OTP flow: `send` → `verify` → (existing: tokens | new: registration token) → `register`. OTP state in Redis, hashed with HMAC-SHA256 + pepper. WhatsApp delivery through `IOtpSender` (Meta Cloud API). Customer JWT (audience `dk-storefront`, 15 min) + refresh cookie (30 days, rotated). Account pages in the storefront.

## Technical Context
**Primary Dependencies**: libphonenumber-csharp (normalise/validate), `IHttpClientFactory` + typed `WhatsAppCloudClient`, Polly retries, JwtBearer; frontend React Hook Form + Zod, `input-otp` (accessible OTP input with WebOTP/autocomplete `one-time-code`)
**Storage**: Redis `otp:{phone}` HASH { hash, attempts, expiresAt, purpose } TTL 5 min; `otp:send:{phone}` counter 1 h; `otp:send:ip:{ip}` counter 1 h; `otp:cooldown:{phone}` 60 s; SQL Customer, CustomerAddress, RefreshToken

## Constitution Check
VIII (hashed OTP, rate limits, separate audience, HttpOnly refresh) ✓ · IV (bilingual WhatsApp templates; phones LTR) ✓ · I (OtpPolicy in Domain) ✓

## Project Structure
```text
backend/src/
├── Domain/Customers/ Customer.cs, CustomerAddress.cs, Gender.cs, CustomerErrors.cs; Domain/Auth/ OtpPolicy.cs, OtpPurpose.cs
├── Application/Customers/
│   ├── Auth/ SendOtp, VerifyOtp, Register, Refresh, Logout
│   ├── Profile/ GetMe, UpdateMe, StartPhoneChange, ConfirmPhoneChange, DeleteAccount
│   └── Addresses/ List, Create, Update, Delete, SetDefault
├── Application/Abstractions/ IOtpSender, IOtpStore, IPhoneNormalizer
├── Infrastructure/Messaging/WhatsApp/ WhatsAppCloudClient, WhatsAppOtpSender, FakeOtpSender (dev: logs code + returns 000000 for whitelisted test numbers)
└── Api/Endpoints/Storefront/ CustomerAuthEndpoints, MeEndpoints
frontend/apps/storefront/
├── app/[locale]/(auth)/login/page.tsx (steps: phone → code → complete-profile), ?returnTo=
├── app/[locale]/(shop)/account/ layout (tabs), page (profile), orders/, orders/[number]/, favorites/, addresses/, reviews/
└── lib/auth/ customer-session.tsx, fetch-with-refresh.ts (shared pattern with dashboard)
```

## Data model
| Table | Columns |
|---|---|
| Customer | Id, FullName, PhoneE164 unique, PhoneVerifiedAt, DateOfBirth date, Gender tinyint, Email?, PreferredLocale, IsBlocked, BlockedReason?, LastLoginAt?, DeletedAt?, CreatedAt, UpdatedAt |
| CustomerAddress | Id, CustomerId, Label?, RecipientName, RecipientPhoneE164, GovernorateId, City, Area?, Street, Building, Floor?, Apartment?, Landmark?, ExtraPhoneE164?, Notes?, IsDefault |
| Cart | Id, CustomerId unique, CouponCode? (012), UpdatedAt (moved from 009) |
| CartItem | Id, CartId, VariantId, Quantity, PriceSeen, AddedAt · unique (CartId, VariantId) (moved from 009) |
| Favorite | CustomerId, ProductId, CreatedAt · PK (CustomerId, ProductId) (moved from 009) |

## Contracts
| Method | Path | Body → Response |
|---|---|---|
| POST | /auth/otp/send | `{ phone, purpose: login|changePhone }` → `{ resendAfterSeconds: 60, expiresInSeconds: 300 }` (same response whether or not the phone exists) |
| POST | /auth/otp/verify | `{ phone, code }` → `{ status: "signedIn", accessToken, expiresIn, customer }` or `{ status: "registrationRequired", registrationToken }` |
| POST | /auth/register | `{ registrationToken, fullName, dateOfBirth, gender, email?, locale }` → signedIn payload |
| POST | /auth/refresh · /auth/logout | cookie |
| GET/PUT | /me | profile |
| POST | /me/phone/confirm | `{ newPhone, code }` |
| DELETE | /me | anonymise |
| GET/POST/PUT/DELETE | /me/addresses[/{id}] · POST /me/addresses/{id}/default | |

Errors: `PHONE_INVALID`, `OTP_COOLDOWN` (+ `retryAfter`), `OTP_RATE_LIMITED`, `OTP_INVALID` (+ `attemptsLeft`), `OTP_EXPIRED`, `OTP_LOCKED`, `REGISTRATION_TOKEN_INVALID`, `AGE_TOO_YOUNG`, `PHONE_TAKEN`, `CUSTOMER_BLOCKED`, `OTP_PROVIDER_FAILED`.

## Flow details
- **Send**: normalise (libphonenumber, region EG, mobile only) → check cooldown + counters → generate code with `RandomNumberGenerator.GetInt32(0, 1_000_000):D6` → store HMAC(code, pepper+phone) → send template `dk_otp_ar` / `dk_otp_en` by locale → on provider failure delete OTP and return `OTP_PROVIDER_FAILED`.
- **Verify**: constant-time compare; increment attempts; on success delete key; registration token = signed JWT (10 min, purpose=register, phone claim).
- **Tokens**: on sign-in call `MergeGuestIntoCustomer` when the `guest_id` cookie is present, then clear the cookie.
- **Lists** (moved from 009): `ShopperId` gains the customer kind; SQL implementations of 009's `ICartStore` and `IFavoritesStore`. The merge sums quantities, caps them by stock and the limits, joins favourites, deletes the guest keys, and is safe to repeat. After logout the next write starts a new guest.
- **Phone change**: OTP purpose `changePhone` sent to the new number; confirm updates phone and revokes other refresh tokens.
- **Delete account**: name → "عميلة محذوفة", phone → hashed placeholder, email null, addresses deleted, tokens revoked; orders keep their address snapshot.
- Rate-limit policies: `otp-send` (per IP sliding window 10/h), `otp-verify` (per IP 30/10 min).

## Frontend design
- Login is a narrow single column (`container-narrow`) on `surface-brand` with the pattern; phone input with fixed `+20` prefix and LTR field; OTP input 6 boxes LTR, auto-submit on 6 digits, paste support, resend countdown.
- Complete-profile form: name, date of birth (three selects day/month/year, localised months), gender segmented control (أنثى / ذكر), email optional.
- `returnTo` restored after sign-in (validated to same-origin paths only).
- Account layout: tabs on desktop sidebar, horizontal scroll tabs on mobile; each section uses Reveal.

## Testing
- Unit: phone normalisation table (10 formats), OtpPolicy (attempts, expiry, cooldown), age validation.
- Integration: send/verify/register with FakeOtpSender; rate limits; refresh rotation; merge invoked.
- E2E (Arabic, mobile viewport): register new number → profile → bag kept.

## Complexity Tracking
None.
