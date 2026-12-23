# Implementation Plan: Customer accounts (WhatsApp OTP) and profile

**Branch**: `010-customer-auth-account` | **Date**: 2026-12-15, revised 2026-12-22 | **Spec**: [spec.md](./spec.md)

## Summary
Passwordless sign-in: `send` a code → `verify` it → an existing customer is signed in, a new one gets a short-lived registration token → `register`. Codes live in Redis, only as an HMAC. WhatsApp delivery is behind `IOtpSender` (Meta Cloud API). A session is a 15-minute JWT (audience `dk-storefront`) and a rotated refresh token, both in HttpOnly cookies. Signing in merges the guest's lists into SQL lists behind 009's two store interfaces. New pages: `/login` and `/account`.

Revised after clarify and against the code of 002 to 009. What changed from the first version:

| Before | Now | Why |
|---|---|---|
| libphonenumber | the existing `PhoneNumber` value object, with one more factory for Egyptian mobiles | it already normalises local, `+20`, `0020` and Arabic digits |
| access token in the answer, sent as Bearer | HttpOnly cookie | the browser calls the API on the storefront's own address; no script can read the token, and a page load needs no refresh first |
| refresh tokens shared with admins in one table | own table, one shared rotation rule in Domain | the admins' foreign key stays required, and lifetimes differ |
| code kept per phone | code kept per request (`challengeId`) | a stranger who knows her number cannot use up the tries of her code |
| registration token as JWT | opaque, in Redis, works once | same pattern as `ChallengeStore` (002) |
| hashed phone after deletion | no phone at all | the hash of a phone number is easily guessed back |
| recipient name and phone on an address | dropped | not in the spec; `ExtraPhone` covers it, the order takes her own name and phone (011) |
| `input-otp`, Zod | `UI/CodeInput` (002), React Hook Form with small rules | page weight; `CodeInput` already handles paste, Arabic digits and `one-time-code` |

## Technical Context
**Primary Dependencies**: backend: `IHttpClientFactory` (as the revalidation webhook), StackExchange.Redis, JwtBearer; frontend: TanStack Query, `react-hook-form` (already in the workspace, new to the storefront). No other new package.
**Storage**: SQL tables below, one migration; Redis keys below
**Performance Goals**: merge under 300 ms for 30 lines (SC-002a); the add keeps 009's p95 under 150 ms with a SQL bag
**Constraints**: page scripts stay under 265 KB gz, and existing pages gain only the refresh wrapper; form code loads only on `/login` and `/account`; phones, codes, names and dates of birth never reach the logs

## Constitution Check
I (code, age, session and merge rules are Domain code) ✓ · II (OpenAPI, generated client, stable codes) ✓ · IV (bilingual templates, phones and codes LTR) ✓ · V (exception for `/login` and `/account`, spec Assumptions; new parts go to the design system first) ✓ · VII (the merge caps by server stock) ✓ · VIII (hashed codes and tokens, limits, own audience, HttpOnly cookies) ✓ · IX (guest lists in Redis, customer lists in SQL) ✓ · X (tests in every phase) ✓

## Project Structure
```text
backend/src/
├── Domain/Auth/ SessionToken (rotation rule taken out of RefreshToken), OtpPolicy, OtpPurpose
├── Domain/Customers/ Customer, CustomerAddress, AddressDetails, CustomerRefreshToken, Gender, CustomerErrors
├── Domain/Shopping/ ShopperId (gains the customer kind), Cart, CartItem, Favorite, ListMerge
├── Application/Abstractions/Auth/ IOtpStore, IOtpSender, IOtpLimits, IRegistrationStore, ICurrentCustomer, ICustomerLocks
├── Application/Customers/Auth/ SendCode, VerifyCode, Register, RefreshCustomerSession, LogoutCustomer, CustomerSessions, CustomerSessionCheck
├── Application/Customers/Profile/ GetProfile, UpdateProfile, SendPhoneCode, ConfirmPhone, SendDeletionCode, DeleteAccount
├── Application/Customers/Addresses/ ListAddresses, CreateAddress, UpdateAddress, DeleteAddress, SetDefaultAddress
├── Application/Storefront/Shopping/ GuestMerge
├── Infrastructure/Customers/ OtpStore, OtpLimits, RegistrationStore, CustomerLocks, WhatsAppSender, ConsoleOtpSender
├── Infrastructure/Shopping/ SqlCartStore, SqlFavoritesStore, ShopperCartStore and ShopperFavoritesStore (pick Redis or SQL)
└── Api/Auth/ CustomerAuth, CustomerCookies, CustomerRateLimits; Api/Shopping/ RequestShopper; Api/Endpoints/Storefront/ CustomerAuthEndpoints, ProfileEndpoints, AddressEndpoints
frontend/packages/ui/src/components/ PhoneField, DateOfBirthField, SegmentedControl, AccountNav (new)
frontend/apps/storefront/
├── lib/auth/ renewSession.ts, returnPath.ts, useProfile.ts, signInSteps.ts
├── components/login/ LoginSteps, PhoneStep, CodeStep, ProfileStep
├── components/account/ ProfileForm, PhoneChange, DeleteAccount, LogoutButton, AddressList, AddressCard, AddressForm, OrdersEmpty
├── app/[locale]/(shop)/login/page.tsx
└── app/[locale]/(shop)/account/ layout, page (profile), orders/, favorites/, addresses/
```

## Data

| Table | Columns |
|---|---|
| Customers | Id, FullName?, PhoneE164? (unique where not null), PhoneVerifiedAt, DateOfBirth? date, Gender? tinyint, Email?, PreferredLocale, TermsAgreedAt?, IsBlocked, LastLoginAt, DeletedAt?, CreatedAt, UpdatedAt |
| CustomerAddresses | Id, CustomerId, Label?, GovernorateId, City, Area?, Street, Building, Floor?, Apartment?, Landmark?, ExtraPhoneE164?, IsDefault, CreatedAt, UpdatedAt · unique (CustomerId) where IsDefault |
| CustomerRefreshTokens | as RefreshTokens, with CustomerId |
| Carts | Id, CustomerId unique, UpdatedAt (`CouponCode?` comes in 012) |
| CartItems | Id, CartId, VariantId, Quantity, PriceSeen, AddedAt · unique (CartId, VariantId) |
| Favorites | CustomerId, ProductId, CreatedAt · PK (CustomerId, ProductId) |

Lengths: FullName 2 to 100, Email 254, Label 30, City, Area and Street 100, Building, Floor and Apartment 20, Landmark 200. Required on an address: governorate, city, street, building. Text is trimmed; control characters are refused.

The nullable personal columns are null only for a deleted account; a check constraint ties them to `DeletedAt`. `Customer` is not `IAudited`: the audit log is for admins.

Redis, with the instance prefix. Tokens, phones and addresses appear in keys only as hashes (phones with the HMAC key, because they can be guessed):
- `otp:{challenge}` HASH: codeHash, phone, purpose, customerId?, attempts; 5 minutes. A Lua script compares, counts the try and deletes the key on success or on the 5th wrong try.
- `otp:cooldown:{phone}` 60 s; `otp:sent:{phone}`, `otp:sent-ip:{ip}`, `otp:sent-all`: counters of 1 hour. One Lua script checks all four and counts only when all allow it.
- `register:{token}`: phone; 15 minutes, works once.

## Contracts
Every answer is `no-store`. Paths are under `/api/v1`.

| Method | Path | Body → answer |
|---|---|---|
| POST | /auth/otp/send | `{ phone, locale }` → `{ challengeId, resendAfterSeconds, expiresInSeconds }`; the same whether or not the phone has an account, except `OTP_BUSY` (see Limits) |
| POST | /auth/otp/verify | `{ challengeId, code }` → `{ status: "signedIn", listsFull }` with cookies, or `{ status: "registrationRequired", registrationToken }` |
| POST | /auth/register | `{ registrationToken, fullName, dateOfBirth, gender, email?, locale, agreedToTerms }` → signedIn answer |
| POST | /auth/refresh | cookie → 204 with new cookies; 401 clears them |
| POST | /auth/logout | 204, also without a session |
| GET · PUT | /me | profile: `{ fullName, phone, dateOfBirth, gender, email?, preferredLocale }`; PUT leaves the phone out |
| POST | /me/phone/code | `{ newPhone }` → send answer |
| POST | /me/phone | `{ challengeId, code }` → profile |
| POST | /me/deletion/code | → send answer |
| POST | /me/deletion | `{ challengeId, code }` → 204, cookies cleared |
| GET · POST | /me/addresses | the default first, then the newest; each has `governorate` (its name, `lang`) and `deliverable`. Every change answers with the whole list, because it can move the default |
| PUT · DELETE | /me/addresses/{id} | |
| POST | /me/addresses/{id}/default | |
| GET | /governorates | exists since 003 (`listPublicGovernorates`): the active ones in display order, with fee and delivery days (`lang`); nothing to add |

Errors: `PHONE_INVALID` 400, `PHONE_NOT_EGYPTIAN` 400, `OTP_COOLDOWN` 429 and `OTP_RATE_LIMITED` 429 (both with `retryAfterSeconds` and `Retry-After`), `OTP_BUSY` 503 (shop-wide cap, or its reserved part), `OTP_INVALID` 400 (+ `attemptsLeft`), `OTP_EXPIRED` 410 (also unknown), `OTP_LOCKED` 410, `OTP_PROVIDER_FAILED` 502, `REGISTRATION_EXPIRED` 410, `AGE_TOO_YOUNG` 400, `TERMS_REQUIRED` 400, `PHONE_TAKEN` 409, `CUSTOMER_BLOCKED` 403, `SESSION_ENDED` 401, `ADDRESS_LIMIT` 409, `ADDRESS_NOT_FOUND` 404, `GOVERNORATE_NOT_SERVED` 409.

## Design details
- **Phone**: `PhoneNumber.CreateEgyptianMobile` accepts what `Create` does, plus `10…` typed after the fixed `+20` and `20…` without a plus. Anything that is not an Egyptian mobile is `PHONE_NOT_EGYPTIAN`.
- **Code**: `RandomNumberGenerator.GetInt32(1_000_000)`, six digits; stored as HMAC-SHA256 over challenge and code with `Auth:OtpKey`, a third key in `AuthKeys` with the same rules (required outside development); compared in constant time.
- **Limits** (`OtpPolicy`, Domain): 5 minutes, 5 tries, 60 s between sends, 5 per phone and 30 per address per hour. The shop-wide cap is `Otp:SendsPerHour` (300). Its last third is kept for sign-in to an existing account and for codes that a signed-in customer asks for; other sends get `OTP_BUSY` from two thirds on. `SendCode` therefore looks the phone up before asking `IOtpLimits`. During such an attack `OTP_BUSY` shows that a phone has no account, which is accepted to keep customers able to sign in (FR-010). Reaching two thirds and reaching the cap each log one error per hour. The address comes from `ShopperAddress` (009). All purposes share the counters. When WhatsApp refuses a message, the phone's count and cooldown are given back, the others stay. Verify and register: 100 calls per address per 10 minutes, generous because networks share addresses and the tries per code already bound guessing. Settings raise the limits for browser tests.
- **Sending**: `WhatsAppSender` posts the template to the Cloud API with a 5 s timeout and one retry on a timeout or 5xx. Settings: `WhatsApp:PhoneNumberId`, `AccessToken`, `ApiVersion`, `OtpTemplate`, `PhoneChangedTemplate`. Check the current request format in Meta's documentation when building it. The API answers "accepted" before delivery, so a number without WhatsApp is often not known at once; the code step therefore always says how to check the number once the timer ends. Delivery reports need a webhook, which is left to 016.
- **Development**: `ConsoleOtpSender` writes the code to the console, and `Otp:FixedCode` sets a known one for browser tests. Both exist only in Development; elsewhere the API refuses to start without the WhatsApp settings or with a fixed code.
- **Cookies** (`CustomerCookies`), all HttpOnly, SameSite=Lax, Secure outside development, no `Domain`: `dk_access` (JWT, path `/api/v1`), `dk_refresh` (path `/api/v1/auth`), `dk_session` (no secret, path `/`), which tells `proxy.ts` and the API that she should be signed in. All live as long as the refresh token. SameSite=Lax with JSON-only bodies is the protection against cross-site writes, as for the guest cookie.
- **Who is shopping** (`RequestShopper` replaces `GuestCookie` as `IShopper`): a valid session is the customer, otherwise the guest cookie. When `dk_session` is there but the access token is missing or has expired, shopping calls answer 401 `SESSION_ENDED` and never fall back to a guest, or an expired token would put her things in a stray guest bag. The session is checked in the database on each call, as for admins, so logout, blocking and deletion work at once.
- **Session**: 30 days since the last renewal, at most 1 year after sign-in, in `CustomerRefreshToken`; `SessionToken` holds the shared rule (30 s grace for two tabs, reuse ends the session). `/shopper` is read on every page, so every visit renews. `AuditCleanupService` also deletes ended customer tokens.
- **Renewing in the browser** (`renewSession.ts`): a `SendRequest` for `createApi`. On 401 `SESSION_ENDED` it renews once, shared by all waiting calls, and repeats the call. If the renewal answers 401 the cookies are gone, and the repeated call is a guest's; on account pages she goes to `/login`. A network failure never signs her out.
- **Sign-in command**: the code or registration token is used up before the database transaction starts, so a retried transaction cannot fail on it. The transaction locks the customer (`ICustomerLocks`), merges, starts the session and sets `LastLoginAt`. Two registrations of one phone at once: the unique index lets one through, the other answers `PHONE_TAKEN`.
- **Merge** (`ListMerge`, Domain): guest lists are read from Redis before the transaction and deleted after the commit, and the guest cookie is cleared in the same answer. Per line: the sum, capped by stock and 10 pieces, but never less than either line had, so a sold-out or reduced line stays and the bag explains it as in 009. An existing line keeps its `PriceSeen`. Account lines come first; guest lines fill what is left of 30, newest first, and favourites likewise up to 200. `listsFull` says that something did not fit, and she is told once.
- **SQL stores**: `SqlCartStore.SaveAsync` keeps 009's contract (expected quantity, `Changed`, `Full`) in one short transaction that locks the `Carts` row. `KeepAsync` does nothing. The use cases of 009 do not change. The new-guest limit does not count customers.
- **Logout**: ends the session and clears the three cookies. The next write starts a new guest.
- **Changing the phone**: the code goes to the new number and its challenge belongs to this customer. Confirming ends her other sessions, then sends the alert to the old number after the commit; a failed alert is logged without the number. `PHONE_TAKEN` is said only after the code proves that the number is hers.
- **Deleting**: after a code to her own phone, one transaction clears the personal columns, deletes addresses, bag, favourites and tokens, and sets `DeletedAt`. 011 adds the check for open orders here and shows such a customer's orders as "عميلة محذوفة / Deleted customer". A new account on the same phone knows nothing of the old one, so 012 has to decide what that means for first-order and per-customer coupons (noted in its spec).
- **Blocked** (set by 015): told `CUSTOMER_BLOCKED` only after a correct code; the session check refuses her other sessions.
- **Addresses**: at most 10. The first is the default; deleting the default makes the newest other one the default. A new or changed address needs an active governorate. One that is switched off later leaves the address in place with `deliverable: false`. Another customer's address is `ADDRESS_NOT_FOUND`.
- **Age**: 13 on today's date in Cairo (`CairoTime`); not in the future, not over 120 years.

## Frontend design
- `/login`: `container-narrow` on `surface-brand` with the pattern. Steps: phone → code → profile; the heading takes focus at each step. A signed-in visitor goes on to her destination. The step, challenge and registration token are kept in `sessionStorage`, because a phone may drop the page while she is in WhatsApp; they are removed when she finishes.
- Code step: her number (LTR) with "change", six boxes, sent by itself on the sixth digit, countdown to resend, then "لم يصلك الرمز؟" with the hint about the number.
- Profile step: name, date of birth (three selects, localised months), gender (أنثى / ذكر), optional email, the agreement checkbox with links to the published pages.
- `returnTo` accepts only the storefront's own pages, by the same rule as the dashboard's `safeReturnPath`; that rule moves to `packages/i18n` and both apps use it.
- `/account`: links at the side on desktop, a scrolling row on mobile: profile, orders, favourites, addresses, and logout. `proxy.ts` sends a visitor without `dk_session` to `/login?returnTo=`. Frames are prebuilt, content is read in the browser with skeletons of the same height, not indexed. Orders shows its empty state until 011; "My reviews" joins with 013. Favourites shows 009's `FavoritesView`.
- After sign-in, logout and deletion the page is loaded afresh, so no state of the other person stays in memory. Recently viewed products are removed from the device on logout and deletion.

## Testing
- Unit: phone table, `OtpPolicy`, `SessionToken` with both lifetimes, age, merge table, address defaults.
- Integration (Testcontainers): every error code; limits with a fake clock; same answer for known and unknown phones; two verifies at once; cookie flags; refresh rotation and reuse; 30 days and 1 year; logout, blocked and deleted sessions; the 009 cart and favourites tests also run for a customer; merge; no phone, code or name in the logs; provider failure and timeout with a fake HTTP handler; the API refuses to start in production without its settings.
- E2E (Arabic, mobile): register with a bag and come back to it; returning customer; expired access token during an add; logout; phone change; address; deletion; axe on every new page.

## Launch requirements
Meta Business verification, a WhatsApp phone number, both templates approved in both languages, the `WhatsApp:*` settings and `Auth:OtpKey`, and the terms and privacy pages published (003).

## Complexity Tracking

| Deviation | Why | Simpler alternative rejected |
|---|---|---|
| The storefront's forms use React Hook Form without Zod, which the Technology Baseline lists beside it | page weight: the shop's scripts have a budget of 265 KB gz, the rules are few, and the server validates everything (FluentValidation) | Zod as in the dashboard: more script on the sign-in page for rules the server repeats |
