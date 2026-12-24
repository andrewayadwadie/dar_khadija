# Dar Khadija — Architecture

> Updated 15 Dec 2026: dashboard moves to Next.js (Andrew's decision), versions pinned (see `.specify/memory/constitution.md` → Technology Baseline), `middleware.ts` is `proxy.ts` in Next.js 16, coupons added (feature 012), HybridCache for Redis caching, outbox for notifications.

## 1. Repository layout (monorepo)
```
dar-khadija/
├─ backend/
│  ├─ src/
│  │  ├─ DarKhadija.Domain/          # Entities, value objects, enums, domain rules (no dependencies)
│  │  ├─ DarKhadija.Application/     # Use cases (commands/queries + handlers), dispatcher, decorators, DTOs, validators, interfaces
│  │  ├─ DarKhadija.Infrastructure/  # EF Core (SQL Server), migrations, seeding, Redis, health checks; later OTP, email, files, search
│  │  └─ DarKhadija.Api/             # Minimal APIs grouped per feature, middleware, OpenAPI; later auth
│  └─ tests/
│     ├─ DarKhadija.Domain.Tests/
│     ├─ DarKhadija.Application.Tests/
│     ├─ DarKhadija.ArchitectureTests/       # Which layer may use which
│     └─ DarKhadija.Api.IntegrationTests/   # Testcontainers: SQL Server + Redis
├─ frontend/
│  ├─ apps/
│  │  ├─ storefront/   # Next.js App Router, /[locale]/..., prebuilt pages; ISR with the catalogue
│  │  └─ dashboard/    # Next.js App Router (admin), /[locale]/...
│  ├─ packages/
│  │  ├─ ui/           # Dar Khadija components, design tokens, brand files, theme, gallery
│  │  ├─ motion/       # Reveal, RevealWords, Stagger, SectionTransition, PageTransition…
│  │  ├─ i18n/         # Messages (ar, en), locale routing, money/date formatters, bidi helpers
│  │  ├─ api-client/   # Generated from OpenAPI (openapi-typescript, openapi-fetch, openapi-react-query)
│  │  └─ config/       # tsconfig, eslint, stylelint, prettier
│  └─ e2e/             # Playwright tests of both apps
├─ .github/            # CI workflow and its shared steps
├─ specs/              # Spec Kit specs, plans, tasks
├─ scripts/dev.sh      # one start command for local development
├─ docker-compose.yml  # sqlserver, redis
└─ CLAUDE.md
```
The frontend uses pnpm workspaces with Turborepo. Always build with `pnpm -C frontend build`, not `turbo run build`: it first clears the pages kept from the previous build.

## 2. Backend (.NET 11, C# 15, EF Core 11 — .NET 10 LTS as fallback)
- **Clean Architecture** (mirrors Andrew's Flutter structure: domain → application → infrastructure → presentation).
- **Use cases:** one command/query + handler per feature folder (vertical slices inside Application). Avoid MediatR (its licence became commercial); a small in-house dispatcher finds the handler, and decorators (Scrutor) add validation, logging and transactions. They never log request values.
- **Validation:** FluentValidation; **errors** returned as RFC 9457 ProblemDetails with an error `code` the frontends translate and a `traceId`, which is also the `X-Correlation-Id` header and is on every log line of the request. Server failures never explain themselves to callers (`specs/001-foundation/contracts/errors.md`).
- **Persistence:** EF Core + SQL Server, migrations in Infrastructure (applied on start in Development only, then every `IDataSeeder` runs in order), `DisplayOrder` integer columns for all ordering (a reorder rewrites the whole list 1..n and must name every item, or it is refused with `ORDER_OUT_OF_DATE`), soft delete (`IsDeleted`) on catalogue tables, `RowVersion` concurrency on `Product` (it also covers the variant matrix and the picture order, through a `Revision` counter), `ProductVariant`, `Order`, `ContentPage` and `HomeSection`; each settings tab has its own integer version in `SiteSettings`. An interceptor writes an audit entry for every change to an `IAudited` entity in the same transaction.
- **Stock safety:** placing an order runs in a transaction, re-reads variant stock with `UPDLOCK`, decrements, and fails cleanly if insufficient. A coupon (012) is held the same way, after the variants, before its uses are counted from the orders, so its limits are never passed. Locks are taken in the order customer, order, variants, coupon.
- **Redis (StackExchange.Redis):** cached reads go through `ICacheService` (HybridCache: 1 minute in memory, 10 minutes in Redis, invalidated by tag). The API also starts and works while Redis is down.
  - `guest:{guestId}:cart` (hash variantId → `quantity|priceSeen|addedAt`; `_coupon` is the code she applied, 012) and `guest:{guestId}:fav` (sorted set of productId, scored by the time it was saved). Both expire 30 days after the last write or `GET /shopper`. Lines are written by a small script that checks the quantity the server read and the number of lines, so two adds at once never lose a piece. While Redis is down these calls answer 503 and the shop keeps browsing.
  - `new-guests:{address}` counts writes from shoppers with nothing stored, 100 per 10 minutes per address (`Shopping:NewGuestsPer10Minutes`). An invented `guest_id` counts too.
  - `coupon-tries:{shopper}` and `coupon-tries-ip:{address}` (012, both hashed) count the codes that are not valid, 10 and 100 per 10 minutes. A try is counted before its code is looked up and given back when the code exists. Every limit per shopper's address takes an IPv6 address by its network (/64), because one line has all of it.
  - Sign-in codes (010): `otp:{challenge}` (hash: HMAC of the code, phone, purpose, customer, wrong tries; 5 minutes), `otp:cooldown:{phone}` (60 s), the hourly counters `otp:sent:{phone}`, `otp:sent-ip:{address}` and `otp:sent-all`, and `register:{token}` (the verified phone; 15 minutes, works once). A script counts a send only when all four limits allow it. Tokens, phones and addresses stand in keys only as hashes, phones with the HMAC key because they can be guessed.
  - Cached reads for home, category lists, product detail, settings (tag-based invalidation on admin changes; the catalogue uses `catalog`, `category:{id}`, `product:{id}` and `best-sellers`, the same names as the storefront's tags).
  - Search matches and suggestions (2 minutes) and filter counts (5 minutes), all under `catalog`.
- **Auth:**
  - Customers (010): phone + WhatsApp OTP → JWT access token (15 min, audience `dk-storefront`) and a rotated refresh token (30 days since the last renewal, at most 1 year after sign-in), stored hashed in its own table `CustomerRefreshTokens`. Customers and admins share the rotation rule (`SessionToken`: 30 s grace for two tabs, reuse ends the session). Both tokens travel only in cookies, never in a body or an `Authorization` header, so no script can read them: `dk_access` (path `/api/v1`), `dk_refresh` (path `/api/v1/auth`) and `dk_session` (no secret, path `/`, tells `proxy.ts` and the API that she should be signed in). All are HttpOnly, SameSite=Lax, Secure outside development, without `Domain`. The session is checked in the database on each call, so logout, blocking and deletion work at once.
  - Who is shopping (010): a valid session is the customer, whose bag and favourites are in SQL Server; otherwise the guest cookie, whose lists are in Redis. Both stand behind `ICartStore` and `IFavoritesStore`. With `dk_session` but no valid access token the answer is 401 `SESSION_ENDED`, never a guest.
  - Codes are an HMAC with a third key, `Auth:OtpKey`, required outside development like the other two.
  - Admins: email + password (ASP.NET Core Identity password hasher), optional TOTP 2FA, roles Owner / Manager / OrdersStaff, separate JWT audience `dk-dashboard` (customers: `dk-storefront`). Access token 15 min; refresh token 7 days sliding, at most 30 days from sign-in. The API checks the session on every admin request, so revoking it works at once. 2FA secrets are encrypted with a key from secrets (`Auth:TwoFactorKey`); access tokens are signed with another (`Auth:SigningKey`). The API refuses to start outside development without both. The API executable also runs server commands: `admin create-owner`, `admin reset-password --email`, `admin disable-2fa --email` and, from 008, `admin rebuild-search`.
- **Search (008):** our own word table, `ProductSearchTerm`: each product's normalised words with the place they came from (name, keyword, attribute, description), so matches can be ranked. `ProductSearch` rebuilds it on every product save and whenever a tag, colour, material or category is renamed. Typed words match by prefix, synonyms included; each word's rows are read from the index and put together in code, because SQL Server plans joins of common words badly; when fewer than 3 products match, a misspelled word is replaced by the closest word the shop uses. No full-text search, so any SQL Server works. `Product.SearchText` serves only the dashboard's product list. Everything sits behind `ISearchService`, so Meilisearch/Typesense can replace it later. `admin rebuild-search` builds the words of products saved before 008.
- **Integrations behind interfaces:** `IOtpSender` (WhatsApp Cloud API: the code and the "your number was changed" alert, from approved templates in both languages; settings `WhatsApp:PhoneNumberId`, `AccessToken`, `ApiVersion`, `OtpTemplate`, `PhoneChangedTemplate`. In development the code is written to the console, and `Otp:FixedCode` sets a known one for browser tests. Elsewhere the API refuses to start without the WhatsApp settings or with a fixed code. `Otp:SendsPerHour` is the shop-wide cap), `INotificationSender` (WhatsApp order updates), `IEmailSender` (SMTP via MailKit or a provider), `IFileStorage` (Cloudflare R2 / S3-compatible in production, a local folder served at `/uploads` in development; uploads are checked by their first bytes (JPEG, PNG, WebP), decoded and re-encoded to WebP with SkiaSharp, behind `IImageProcessor`; product pictures are kept at 480, 960, 1200 and 1600 px wide under `products/{id}/{guid}` with a tiny LQIP), `IHtmlSanitizer` (rich page content and product descriptions are sanitised on save with HtmlSanitizer; images must come from our own storage), `IStorefrontRevalidator` (the signed revalidation webhook, sent in the background after the transaction).
- **Cross-cutting:** Serilog, health checks (`/health`: database and cache, names and states only, at most 5 seconds each), rate limiting middleware (search reads drawn on the storefront's server carry the shopper's address, believed only with the shared secret, so each shopper has their own limit), CORS for the two front-end origins, response compression, API versioning `/api/v1`, OpenAPI document.

## 3. Storefront (Next.js App Router + TypeScript)
- Routes under `app/[locale]/` with `locale ∈ {ar, en}`; `proxy.ts` redirects `/` to the saved language choice, or `/ar` when there is none (browser language ignored). i18n with `next-intl`.
- Server Components fetch catalogue data from the API (ISR/revalidate tags), Client Components for cart, favourites, filters, animations. Pages are prebuilt; the API's webhook (`app/api/revalidate`) clears their tags at once, and each copy is read again after 25 seconds in case a call is lost.
- The home page uses one localised `GET /home` for ordered sections and their card data. Header navigation uses `GET /categories`; the paged best-sellers page uses `GET /products/best-sellers`. These reads share shopper visibility rules and use the `home`, `catalog`, `best-sellers` and `settings` tags as appropriate. They retain the last successful response per locale during an API outage.
- Newsletter joins are limited in Redis to five parsed requests per minute per address. SQL Server inserts the first consent for each normalised number. Only the command name and outcome appear in application logs.
- Listings (006): `/c/[slug]`, `/new` and `/best-sellers` read `GET /categories/{slug}` and `GET /products` on the server under the `catalog` tag (plus `category:{id}` or `best-sellers`) and keep the last good answer, never storing not-found ones. Sort, chips and page are read from the address with nuqs; Load more and the variant picker call the API in the browser through the storefront's `/api/v1` forwarding (`API_PROXY_TARGET`) with TanStack Query.
- Shop store adapter (006): cart and favourites go through the `ShopStore` interface (`lib/shop/shopStore.ts`) and the `ShopProvider` hooks (`useFavourite`, `useAddToCart`, the counts). The adapter is `serverShopStore` (009): it reads `GET /shopper` once per page load and on focus, changes hearts and quantities at once and takes them back when the server refuses, and waits for the server on an add. A `dk-shop` entry left in `localStorage` by 006 is read as untrusted, sent to `/shopper/import` once and removed after a good answer.
- State: TanStack Query for client fetching/mutations; the cart and favourites counts come from the shop store above.
- Guest identity (009): the API sets the `guest_id` cookie on the first add, heart or import that succeeds; reads never create a guest. It holds 128 random bits; HttpOnly, SameSite=Lax, Secure outside development, path `/api/v1`, 30 days, no `Domain`, because the browser calls `/api/v1` on the storefront's own address. The id is never logged.
- Behind a proxy: the API believes `X-Forwarded-For` only from this machine and from the networks in `ForwardedHeaders:TrustedNetworks` (a list of CIDR ranges, empty by default). Without it every shopper behind the host's proxy shares one address and one limit, so setting it is a launch requirement (016).
- Styling: Tailwind v4 mapped to the CSS variables of `design-tokens.css`. Lint rejects raw hex and left/right properties. Tailwind's own theme is switched off, so its default colours, sizes and animations do not exist.
- Motion: `packages/motion` (built on `motion/react`): `<Reveal>`, `<RevealWords>`, `<Stagger>` and others, which only fade under reduced motion.
- Script size: at most 265 KB gzipped on first load for any storefront page. The shared packages declare `sideEffects` in `package.json`; a new file that must run on import (such as a stylesheet) has to be listed there. Browser code imports `switchLocalePath` from `@dar-khadija/i18n`, never from `/routing`, which carries Next.js server code. A page that keeps state in the address wraps it in its own `NuqsAdapter`. Measurements: `specs/007-product-detail/quickstart.md`.
- Images: `next/image` with the R2 domain, 3:4 sizes, blur placeholders.
- SEO: `generateMetadata` per locale, `hreflang`, sitemap.ts, JSON-LD.
- Page list: `/` home · `/c/[slug]` category · `/p/[slug]` product · `/search` · `/best-sellers` · `/favorites` · `/cart` · `/checkout` · `/login` (phone → OTP → complete profile) · `/account` (profile, orders, orders/[number], favorites, addresses; reviews come in 013) · `/reviews` (what our customers say) · `/about` · `/policies/[key]` (returns, delivery, privacy, terms; not found until published) · `/contact`.

## 4. Dashboard (Next.js 16 App Router + React 19 + TypeScript)
- Next.js App Router + TanStack Query, React Hook Form + Zod, a data-table (TanStack Table), dnd-kit for drag-and-drop ordering, the same `packages/ui` tokens; Arabic (RTL) and English like the storefront.
- Pages: login · overview · catalogue (004): categories (sortable tree, two levels) · products (list with search, filters and bulk actions; editor with variant matrix, picture manager and publishing; stock per product with its history) · low stock · product order per category · best-sellers order · attributes and sizes (nine lookup lists and size guides) · orders (list, detail, status timeline) · reviews (moderation inbox) · customers · messages · settings (tabs: contact & social, pages (about and the four policies, draft and publish), shipping & governorates, announcement, home sections, search appearance; Managers see them read-only) · admins & roles · audit log.
- Built with Next.js App Router like the storefront: mostly Client Components behind `proxy.ts` auth redirect; access token in memory, refresh token in an HttpOnly cookie. Pages add: coupons (list, form, report with the codes of a batch), reports, search (`/insights/search`: report, popular searches, synonyms).

## 5. Environments and deployment (to confirm)
- Local: `./scripts/dev.sh` → SQL Server 2025 and Redis 8 in Docker; API, storefront and dashboard run directly on the machine with live reload.
- Production suggestion: API + Redis on a container host (Azure App Service / a VPS with Docker), Azure SQL or SQL Server on the VPS, storefront on Vercel or Netlify (or the same VPS), dashboard beside it (it needs a Node host too, because `proxy.ts` runs on the server), images on Cloudflare R2 + CDN.
- CI: GitHub Actions on every pull request and push to `main`, jobs side by side: `backend` (build, all tests, in 3 parts), `frontend` (API client up to date, typecheck, lint, unit tests, build), `e2e` (Playwright against the running API and production builds, in 5 parts, each with its own API and database). In both, the part `rest` runs whatever the other parts leave out, so a new test is never skipped.
