# Dar Khadija — Architecture

> Updated 15 Dec 2026: dashboard moves to Next.js (Andrew's decision), versions pinned (see `.specify/memory/constitution.md` → Technology Baseline), `middleware.ts` is `proxy.ts` in Next.js 16, coupons added (feature 012), HybridCache for Redis caching, outbox for notifications.

## 1. Repository layout (monorepo)
```
dar-khadija/
├─ backend/
│  ├─ src/
│  │  ├─ DarKhadija.Domain/          # Entities, value objects, enums, domain rules (no dependencies)
│  │  ├─ DarKhadija.Application/     # Use cases (commands/queries + handlers), DTOs, validators, interfaces
│  │  ├─ DarKhadija.Infrastructure/  # EF Core (SQL Server), Redis, WhatsApp OTP, email, file storage, search
│  │  └─ DarKhadija.Api/             # ASP.NET Core Web API: controllers/minimal APIs, auth, OpenAPI, middleware
│  └─ tests/
│     ├─ DarKhadija.Domain.Tests/
│     ├─ DarKhadija.Application.Tests/
│     └─ DarKhadija.Api.IntegrationTests/   # Testcontainers: SQL Server + Redis
├─ frontend/
│  ├─ apps/
│  │  ├─ storefront/   # Next.js App Router, /[locale]/..., SSR/ISR
│  │  └─ dashboard/    # Next.js App Router (admin), /[locale]/...
│  └─ packages/
│     ├─ ui/           # Dar Khadija components (from Claude Design) + design-tokens.css
│     ├─ api-client/   # Generated from OpenAPI (openapi-typescript + openapi-fetch, or Orval)
│     └─ config/       # tsconfig, eslint, prettier
├─ specs/              # SpecKit specs, plans, tasks
├─ scripts/dev.sh      # one start command for local development
├─ docker-compose.yml  # sqlserver, redis
└─ CLAUDE.md
```
Use pnpm workspaces (or Turborepo) for the frontend.

## 2. Backend (.NET 11, C# 15, EF Core 11 — .NET 10 LTS as fallback)
- **Clean Architecture** (mirrors Andrew's Flutter structure: domain → application → infrastructure → presentation).
- **Use cases:** one command/query + handler per feature folder (vertical slices inside Application). Avoid MediatR (its licence became commercial); a tiny in-house dispatcher or direct handler injection is enough.
- **Validation:** FluentValidation; **errors** returned as RFC 7807 ProblemDetails with an error `code` the frontends translate.
- **Persistence:** EF Core + SQL Server, migrations in Infrastructure, `DisplayOrder` integer columns for all ordering, soft delete (`IsDeleted`) on catalogue tables, `RowVersion` concurrency on `ProductVariant` and `Order`.
- **Stock safety:** placing an order runs in a transaction, re-reads variant stock with `UPDLOCK`, decrements, and fails cleanly if insufficient.
- **Redis (StackExchange.Redis):**
  - `guest:{guestId}:cart` (hash variantId → qty), `guest:{guestId}:fav` (set productId), TTL 30 days sliding.
  - `otp:{phone}` (hashed code, attempts), `otp:rl:{phone}` rate limits.
  - Output cache for home, category lists, product detail, settings (tag-based invalidation on admin changes).
  - Search suggestion cache.
- **Auth:**
  - Customers: phone + WhatsApp OTP → JWT access token (15 min) + refresh token (30 days, HttpOnly Secure cookie, rotated, stored hashed).
  - Admins: email + password (ASP.NET Core Identity password hasher), optional TOTP 2FA, roles Owner / Manager / OrdersStaff, separate JWT audience `dashboard`.
- **Search:** SQL Server full-text index on a computed `SearchText` column (name ar/en, tags, category, colours) built with Arabic normalisation in the application layer; fall back to `LIKE` on normalised text. Can move to Meilisearch/Typesense later behind `ISearchService` if typo tolerance needs to improve.
- **Integrations behind interfaces:** `IOtpSender` (WhatsApp Cloud API), `INotificationSender` (WhatsApp order updates), `IEmailSender` (SMTP via MailKit or a provider), `IFileStorage` (Cloudflare R2 / S3-compatible; image resize to WebP variants on upload with ImageSharp).
- **Cross-cutting:** Serilog, health checks (`/health`), rate limiting middleware, CORS for the two front-end origins, response compression, API versioning `/api/v1`, OpenAPI document.

## 3. Storefront (Next.js App Router + TypeScript)
- Routes under `app/[locale]/` with `locale ∈ {ar, en}`; `proxy.ts` redirects `/` to the saved language choice, or `/ar` when there is none (browser language ignored). i18n with `next-intl`.
- Server Components fetch catalogue data from the API (ISR/revalidate tags), Client Components for cart, favourites, filters, animations.
- State: TanStack Query for client fetching/mutations; cart & favourites counts in a small store (Zustand) hydrated from the API.
- Guest identity: API sets `guest_id` HttpOnly cookie on first cart/fav call; requests go through Next.js route handlers or same-site API domain so cookies work.
- Styling: `design-tokens.css` + CSS Modules or Tailwind v4 mapped to the CSS variables (no raw hex). Logical properties only.
- Motion: `motion/react`; shared `<Reveal>`, `<RevealWords>`, `<Stagger>` components that respect reduced motion.
- Images: `next/image` with the R2 domain, 3:4 sizes, blur placeholders.
- SEO: `generateMetadata` per locale, `hreflang`, sitemap.ts, JSON-LD.
- Page list: `/` home · `/c/[slug]` category · `/p/[slug]` product · `/search` · `/best-sellers` · `/favorites` · `/cart` · `/checkout` · `/login` (phone → OTP → complete profile) · `/account` (profile, orders, order/[number], addresses, reviews) · `/reviews` (what our customers say) · `/about` · `/contact`.

## 4. Dashboard (Next.js 16 App Router + React 19 + TypeScript)
- Next.js App Router + TanStack Query, React Hook Form + Zod, a data-table (TanStack Table), dnd-kit for drag-and-drop ordering, the same `packages/ui` tokens; Arabic (RTL) and English like the storefront.
- Pages: login · overview · categories (sortable tree) · products (list, editor with variant matrix and image uploader, best-seller toggle) · product order per category · best-sellers order · orders (list, detail, status timeline) · reviews (moderation inbox) · customers · messages · settings (contact & social, about, shipping & governorates, announcement, home sections, size guides) · admins & roles · audit log.
- Built with Next.js App Router like the storefront: mostly Client Components behind `proxy.ts` auth redirect; access token in memory, refresh token in an HttpOnly cookie. Pages add: coupons (list, editor, batches, report), reports, search insights.

## 5. Environments and deployment (to confirm)
- Local: `./scripts/dev.sh` → SQL Server 2025 and Redis 8 in Docker; API, storefront and dashboard run directly on the machine with live reload.
- Production suggestion: API + Redis on a container host (Azure App Service / a VPS with Docker), Azure SQL or SQL Server on the VPS, storefront on Vercel or Netlify (or the same VPS), dashboard as static files on Cloudflare Pages, images on Cloudflare R2 + CDN.
- CI: GitHub Actions — build, test, generate API client, lint, Playwright smoke test.
