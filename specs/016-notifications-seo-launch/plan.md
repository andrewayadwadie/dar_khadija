# Implementation Plan: Notifications, SEO, performance and launch readiness

> Note from the 011 plan (revised 2026-12-23): the outbox comes from 014, not from 011. Placing an order and changing its status do not write to it yet; `OrderHistory` holds what happened and `Orders.Locale` the language.
>
> Note from the 014 plan (revised 2026-12-26): events go through `IOutbox.Add` and an `IOutboxHandler`; every event is handled at least once, so `NotificationLog` stays needed. The content security policy must allow `https://challenges.cloudflare.com` (scripts and frames) on `/contact`, and an alert should fire when an outbox row gets `FailedAt`.
>
> Note from the 015 plan (revised 2026-12-26): a blocked customer's open orders go on, so she still gets their messages. The privacy page should say that the shop can block an account. A profit report can later be built on `OrderItems.CostPrice`.

**Branch**: `016-notifications-seo-launch` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
Outbox-driven `INotificationSender` (WhatsApp Cloud API templates) with a `NotificationLog` for idempotency; back-in-stock subscriptions triggered by a `VariantRestocked` domain event; Next.js metadata/sitemap/robots/JSON-LD; Lighthouse CI + bundle budgets; OpenTelemetry + error tracking; backups; production pipeline.

## Technical Context
**Primary Dependencies**: WhatsApp Cloud API (Graph API, template messages), OpenTelemetry .NET + Next.js instrumentation, Sentry (or self-hosted GlitchTip) SDKs, Plausible/Umami analytics, Lighthouse CI, `@next/bundle-analyzer` / `next build --analyze`, GitHub Actions + container registry
**Storage**: SQL NotificationLog, BackInStockSubscription

## Constitution Check
VIII (security headers, scanning, secrets) ✓ · X (budgets in CI) ✓ · IV (templates ar/en; hreflang) ✓

## Project Structure
```text
backend/src/
├── Domain/Notifications/ NotificationType.cs, NotificationLog.cs; Domain/Catalog/Events/VariantRestocked.cs
├── Application/Notifications/ OrderNotificationHandler (outbox consumer), BackInStock/{Subscribe, NotifySubscribers}
├── Infrastructure/Messaging/WhatsApp/ WhatsAppNotificationSender, TemplateCatalog (name + params per type/locale)
└── Api/Endpoints/Storefront/BackInStockEndpoints
frontend/apps/storefront/app/ sitemap.ts (generateSitemaps for chunks), robots.ts, [locale]/opengraph-image.tsx, lib/seo/jsonld.ts
infra/ docker/ (Dockerfiles: api, storefront, dashboard), compose.prod.yml or IaC for chosen host, backup/ (sqlcmd/ola hallengren scripts → R2), .github/workflows/deploy.yml, lighthouserc.json
```

## Data model
| Table | Columns |
|---|---|
| NotificationLog | Id, OrderId?, Type, Channel (WhatsApp), Recipient, Locale, Status (Pending/Sent/Failed), Attempts, ProviderMessageId?, Error?, CreatedAt, SentAt? · unique (OrderId, Type) for order events |
| BackInStockSubscription | Id, VariantId, PhoneE164, CustomerId?, Locale, CreatedAt, NotifiedAt?, CancelledAt? · unique (VariantId, PhoneE164) where NotifiedAt is null |

## Contracts
- `POST /products/{id}/notify-me` `{ variantId, phone }` → 202 (rate-limited; OTP not required, but phone normalised; max 20 active per phone)
- Admin: order detail includes `notifications[]` (from NotificationLog) with "resend" action `POST /admin/orders/{id}/notifications/{type}/resend`

- Admin sessions (deferred from 002): `GET /admin/auth/sessions` → `[{ id, device, ip, signedInAt, lastActiveAt, isCurrent }]` · `DELETE /admin/auth/sessions/{id}`. A session is a RefreshToken family (`FamilyId`), so no new table: sign-in time is its first token, last activity its newest. `device` is read from the stored `UserAgent`. `/admin/auth/sessions` is inside the refresh cookie's path, and access still needs the access token

## Notification templates (WhatsApp, utility)
| Type | Params |
|---|---|
| dk_order_placed_{ar,en} | name, order number, total, tracking URL |
| dk_order_confirmed / dk_order_shipped / dk_order_delivered / dk_order_cancelled | name, order number, URL |
| dk_back_in_stock | product name, colour/size, product URL |

## SEO details
- `generateMetadata` everywhere with `alternates: { canonical, languages: { ar, en, 'x-default': ar } }`.
- `sitemap.ts` reads `/api/v1/seo/sitemap` (slugs + updatedAt) and emits both locales; chunked when > 45k.
- JSON-LD: Organization (logo, sameAs from social links), WebSite + SearchAction (`/search?q=`), Product (+ offers, aggregateRating ≥ 3), BreadcrumbList.
- Dynamic OG images for products/categories (`ImageResponse`, Lemonada font, brand colours).

## Performance & observability
- Lighthouse CI on `/ar`, `/ar/c/{seed}`, `/ar/p/{seed}` mobile: perf ≥ 90, a11y ≥ 95, SEO 100, CLS 0.
- Bundle budget per route (fail CI when +10%).
- OpenTelemetry traces API ↔ SQL ↔ Redis; Serilog to a log sink; health checks wired to uptime monitor.
- Error tracking with source maps for both apps; alerts on error rate and on failed notifications > 5%.

## Security hardening
- Headers via Next.js `headers()` and ASP.NET middleware: CSP (nonces for inline theme script), HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors 'none'`.
- Dependabot + `dotnet list package --vulnerable` + `pnpm audit` in CI; GitHub secret scanning; optional admin IP allowlist in API.
- Backups: daily full + 15-min log backups (if SQL on VM) or Azure SQL PITR; weekly restore test script.

## Deployment
- Containers for API, storefront, dashboard; migrations as a separate job (`dotnet ef migrations bundle`) before rollout; blue/green or rolling; CDN in front of storefront and R2 images.

## Testing
- Integration: outbox retries produce exactly one Sent log; restock triggers subscriptions once; admin sessions: own only, ending one refuses its next request, audited.
- E2E: metadata/hreflang assertions; sitemap valid XML; Lighthouse CI.

## Complexity Tracking
None.
