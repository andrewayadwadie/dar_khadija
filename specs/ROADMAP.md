# Dar Khadija — Feature Roadmap (Spec Kit)

16 features, built in this order. Each folder holds `spec.md` (what `/speckit-specify` produces) and `plan.md` (what `/speckit-plan` produces). Run `/speckit-clarify` before `/speckit-plan` if you change anything, then `/speckit-tasks` → `/speckit-analyze` → `/speckit-implement`.

Branch name = folder name (e.g. `001-foundation`).

## Order and dependencies

| # | Feature | Depends on | Phase | Main outcome |
|---|---|---|---|---|
| 001 | [foundation](./001-foundation/spec.md) | — | 1 Foundation | Monorepo, .NET solution, two Next.js apps, `packages/ui` + tokens, i18n, theme, motion primitives, API client generation, Docker, CI |
| 002 | [admin-auth-rbac](./002-admin-auth-rbac/spec.md) | 001 | 1 | Dashboard login, roles, 2FA, admin users, audit log, dashboard shell |
| 003 | [site-settings-content](./003-site-settings-content/spec.md) | 002 | 1 | Brand email, WhatsApp, phones, address, social links, about, policies, governorates + shipping, announcement, home sections |
| 004 | [catalog-management](./004-catalog-management/spec.md) | 002 | 1 | Categories, lookups, products, variants, images, tags, best sellers, drag-and-drop ordering |
| 005 | [storefront-shell-home](./005-storefront-shell-home/spec.md) | 003, 004 | 2 Browse | Header, footer, announcement, home page sections with full motion |
| 006 | [category-listing-product-card](./006-category-listing-product-card/spec.md) | 005 | 2 | Category page, product card (image flip, heart, quick add, stars) |
| 007 | [product-detail](./007-product-detail/spec.md) | 006 | 2 | Product page: gallery, variants, low-stock warning, tags, similar products |
| 008 | [search-filters-sort](./008-search-filters-sort/spec.md) | 006 | 2 | Debounced live search, Arabic normalisation, facets, filters, sort, search logs |
| 009 | [favorites-cart](./009-favorites-cart/spec.md) | 006 | 3 Buy | Guest favourites and cart (Redis), cart page and drawer, favourites page |
| 010 | [customer-auth-account](./010-customer-auth-account/spec.md) | 009 | 3 | WhatsApp OTP login/registration, profile, addresses, saved favourites and cart (SQL), guest merge |
| 011 | [checkout-orders](./011-checkout-orders/spec.md) | 003, 010 | 3 | COD checkout, stock locking, order tracking, dashboard order management |
| 012 | [coupons](./012-coupons/spec.md) | 011 | 3 | Coupon system fully managed from the dashboard, applied in cart and checkout |
| 013 | [reviews-moderation](./013-reviews-moderation/spec.md) | 007, 010 | 4 Trust | Star ratings, comment moderation inbox, "آراء عملائنا" |
| 014 | [contact-messages](./014-contact-messages/spec.md) | 003 | 4 | Contact form → brand email + dashboard inbox, WhatsApp button |
| 015 | [dashboard-overview-customers](./015-dashboard-overview-customers/spec.md) | 011, 012, 013 | 5 Operate | KPIs, low stock, customers list/details/block, reports |
| 016 | [notifications-seo-launch](./016-notifications-seo-launch/spec.md) | all | 5 | WhatsApp order notifications, back-in-stock alerts, SEO, performance, analytics, launch hardening |

```
001 ─┬─ 002 ─┬─ 003 ─────────────┬─ 005 ── 006 ─┬─ 007 ─────────────┐
     │       └─ 004 ─────────────┘              ├─ 008              ├─ 013
     │                                          └─ 009 ── 010 ──────┤
     │                                     003 ─────────── 011 ── 012
     │                                     003 ── 014                │
     └───────────────────────────────────────────── 015 (011,012,013) ── 016
```

008 and 009 can run in parallel after 006. 014 can start any time after 003.

## MVP cut
001 → 011 is a shippable store (browse, cart, OTP login, COD orders, dashboard). 012–016 add coupons, trust, operations and launch polish. If you want coupons at launch, keep 012 in the MVP (recommended: it is small once 011 exists).

## Decisions (confirmed by Andrew on 15 Dec 2026)
The open questions from `docs/02-product-spec.md` §6 are closed. Items 1, 2, 3 and 9 were confirmed explicitly; 4–7 are the agreed defaults; hosting is deliberately left to the end:

1. A new star rating counts in the product average immediately; the comment waits for approval.
2. Guests can rate and comment (rate-limited by `guest_id` + IP).
3. Login (phone OTP) is required at checkout. Guests can browse, favourite, fill a cart and try a coupon without logging in.
4. "النوع / Type" = product type (dress, abaya, bag, shoes, accessory…), managed as a lookup. "السن / Age" = age group (Women, Teens, Girls, Kids), managed as a lookup with an optional age range.
5. WhatsApp OTP and notifications: Meta WhatsApp Cloud API with approved templates, behind `IOtpSender` / `INotificationSender`.
6. Images: Cloudflare R2 (S3-compatible) behind `IFileStorage`; local disk in development.
7. Dashboard: **Next.js** (you asked for it), not Vite. Both apps share one workspace.
8. Hosting: **one rented Linux server with Docker** (decided 27 Dec 2026, 016), with SQL Server 2025 Express. Country and provider are chosen when it is rented.
9. One coupon per order. Coupons do not stack with each other but do apply on top of sale prices unless the coupon says "exclude sale items". A cancelled order gives the coupon use back; a returned order does not.

## Product-page and filter additions recommended (included in 004, 007, 008)
Compare-at price + automatic sale badge · material/fabric and care instructions · model info ("Model is 170 cm, wears S") · fit (regular, loose, slim) · occasion (everyday, evening, wedding, Ramadan/Eid, work) · season · size guide per category/type · delivery estimate + return policy snippet · product video · share (WhatsApp, copy link) · "notify me" for sold-out variants · recently viewed · sticky mobile add-to-bag · SEO slug/meta per language · SKU per variant · weight (for future shipping rules) · "new until" date · hidden search keywords separate from visible tags.

Extra filters: size, colour, availability, on sale, rating 4★+, material, occasion, season, fit, best sellers only.
