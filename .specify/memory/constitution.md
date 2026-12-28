<!--
Sync Impact Report
- Version: 1.1.2 (27 Dec 2026): the Technology Baseline names the `Sentry` package alone in the place of `Sentry.AspNetCore` and `Sentry.Serilog`, because those two attach the address, query and headers of a request and the log lines before an error by themselves, and a report may hold only what our own code allows. No principle changes. Decided by Andrew in 016, Phase 10. Added/removed sections: none. Templates: no change needed.
- Version: 1.1.1 (27 Dec 2026): the Technology Baseline names where the shop runs, which was left open until now, and the tools that come with it: one rented Linux server with Docker, SQL Server 2025 Express, Caddy, Umami and GlitchTip with their PostgreSQL, restic. No principle changes. Decided by Andrew in 016 clarify. Added/removed sections: none. Templates: no change needed.
- Version: 1.1.0 (21 Dec 2026): principle V gains one exception. A screen with no Claude Design image may be built from existing design-system parts if any missing part is first added to the design system and the Owner approves the screen from screenshots. Covers the 005 desktop category menu and the 006 category page and quick-add sheet. Decided by Andrew in 006 analyze. Modified: V. Added/removed sections: none. Templates: no change needed (plan Constitution Check reads principles at run time).
- Version: 1.0.1 (16 Dec 2026): SkiaSharp replaces ImageSharp in the Technology Baseline, because every patched ImageSharp release needs a licence key to build. Decided by Andrew in 003.
- Version: 1.0.0 (initial ratification)
- Principles added: I–XII
- Templates to check after ratification: .specify/templates/plan-template.md (Constitution Check gates), spec-template.md, tasks-template.md
- Deferred TODOs: none (the hosting target of ROADMAP decision 8 was decided in 1.1.1)
-->

# Dar Khadija Constitution

Dar Khadija (دار خديجة) is an e-commerce storefront and a full-control admin dashboard for a women's fashion house in Egypt. Slogan: أناقة مُفصلة لكِ — "Elegance tailored for you". These principles are non-negotiable for every spec, plan, task and line of code.

## Core Principles

### I. Clean Architecture backend (NON-NEGOTIABLE)
- The API is **ASP.NET Core on .NET 11 (C# 15)** with four projects: `DarKhadija.Domain` → `DarKhadija.Application` → `DarKhadija.Infrastructure` → `DarKhadija.Api`. Dependencies point inward only; Domain references nothing.
- Business rules live in Domain entities, value objects and domain services. Application holds use cases (one command or query + handler per use case, grouped in vertical feature folders), DTOs, validators and ports (interfaces). Infrastructure implements ports (EF Core, Redis, WhatsApp, email, storage). Api is thin: endpoints map HTTP to use cases and nothing else.
- No business logic in endpoints, EF configurations or React components. No MediatR (commercial licence); use a small in-house `ICommandHandler<TCommand, TResult>` / `IQueryHandler<TQuery, TResult>` registered by assembly scanning.
- Expected failures return a `Result<T>` with a stable error `code`; exceptions are for the unexpected.

### II. API-first contract
- The frontends talk to the backend **only** through versioned REST endpoints under `/api/v1`, described by the built-in OpenAPI document.
- The TypeScript client in `frontend/packages/api-client` is **generated** from that document and never edited by hand. After any API change the client is regenerated and type errors are fixed in the same change.
- Errors are RFC 9457 ProblemDetails with a machine `code` (e.g. `OUT_OF_STOCK`, `COUPON_EXPIRED`) that the frontends translate. Lists are paged `{ items, page, pageSize, total }`.

### III. Next.js for both frontends
- Storefront and dashboard are **Next.js 16 (App Router) + React 19 + TypeScript**, in one pnpm + Turborepo workspace sharing `packages/ui`, `packages/api-client` and `packages/config`.
- Server Components fetch and render; Client Components are used only for interactivity (cart, favourites, filters, forms, animation). Data fetched in the browser goes through TanStack Query.

### IV. Bilingual and RTL first
- Arabic (RTL, default, `/ar`) and English (LTR, `/en`) on both apps. Every content field is stored in both languages (`NameAr` / `NameEn`).
- Logical CSS only (`inline-start/end`, `padding-inline`); never `left` / `right`. Test Arabic + light theme first, then English and dark.
- Arabic copy addresses the shopper in the feminine ("أضيفي إلى الحقيبة"). No emoji, no exclamation marks in UI. English is sentence case.
- Arabic pages show Arabic-Indic digits and ج.م; English pages show Latin digits and EGP. Phones, codes, coupon codes, order numbers and URLs are always LTR.

### V. Design system is the source of truth
- `docs/03-design-system.md`, `docs/design-tokens.css` and `docs/design-system-components.d.ts` (from the Dar Khadija system in Claude Design) define every colour, type style, spacing, radius, shadow and component.
- Semantic tokens only (`surface`, `ink`, `primary`…); no raw hex in UI code. One pink `primary` action per view, and text on pink is `on-primary` burgundy, never white.
- Every screen is designed in Claude Design first; code matches the design, not the other way round.
- Exception: a screen with no Claude Design image MAY be built only from the design system's components, tokens and existing screen patterns. Any part it needs that the system lacks (for example a popover or a bottom sheet) MUST first be added to `docs/03-design-system.md` and the storefront gallery. The Owner MUST approve the screen from screenshots (Arabic, light, mobile and desktop) before the feature is finished. The spec names each screen that uses this exception.

### VI. Motion everywhere, accessible always
- Every section animates in, sections transition into each other, and titles, text and buttons react to scroll and hover, following `docs/03-design-system.md` §8.
- Use Motion (`motion/react`) through shared primitives (`Reveal`, `RevealWords`, `Stagger`, `SectionTransition`). Arabic text is animated by words or lines, never letters.
- `prefers-reduced-motion` is always honoured (fades only). Animate only `transform`, `opacity`, `filter` and `clip-path`. CLS stays 0.

### VII. Server is the authority
- Prices, discounts, coupon eligibility, shipping fees and stock are always computed and re-validated on the server. The client never sends a price or a total that the server trusts.
- Stock decrement and coupon redemption happen inside one database transaction with row locks. Money is `decimal(18,2)` EGP. Timestamps are UTC `datetime2`; display in Africa/Cairo.

### VIII. Security by default
- Validate every input server-side with FluentValidation. Rate-limit OTP, login, review, contact and coupon endpoints.
- Customer auth is passwordless (phone + WhatsApp OTP). Admin auth is email + password with roles (Owner, Manager, OrdersStaff) and optional TOTP 2FA. Access tokens are short-lived JWTs; refresh tokens and OTPs are stored hashed; refresh cookies are HttpOnly, Secure, SameSite.
- Every admin write is authorised by role policy and recorded in the audit log. Secrets never live in the repository.

### IX. Cache with intent
- Redis holds guest carts, guest favourites, OTPs, rate-limit counters and read caches (HybridCache L1 + Redis L2).
- Every admin write invalidates the related cache tags and triggers storefront revalidation (`revalidateTag`) through a signed webhook. A cache miss is always correct, only slower.

### X. Test-first quality gates
- Domain and Application: unit tests (xUnit v3) for every rule, including all coupon, stock and pricing rules.
- API: integration tests with Testcontainers (SQL Server + Redis) for every endpoint group.
- Frontend: Vitest + Testing Library for components and hooks; Playwright E2E for browse → cart → coupon → checkout in Arabic on mobile and desktop viewports.
- Budgets: Lighthouse mobile ≥ 90 on home, category and product pages; WCAG 2.2 AA; p95 API latency < 300 ms for catalogue reads.

### XI. Clean code
- Small, intention-revealing names; one responsibility per class or component; no dead code; no commented-out code.
- C#: nullable reference types on, `TreatWarningsAsErrors`, .NET analyzers + `.editorconfig`. TypeScript: `strict`, ESLint + Prettier, no `any`.
- Conventional Commits; every pull request links its spec folder and passes CI.

### XII. Spec-driven changes
- Work follows `specs/ROADMAP.md` in order. Each feature goes `/speckit.specify` → `/speckit.clarify` → `/speckit.plan` → `/speckit.tasks` → `/speckit.analyze` → `/speckit.implement`.
- Specs stay aligned with `docs/02-product-spec.md`, `docs/05-data-model.md` and `docs/06-api-contract.md`. Any deviation updates those docs first, in the same pull request.

## Technology Baseline (verified 15 Dec 2026)

| Area | Choice |
|---|---|
| Runtime | .NET 11 (C# 15), ASP.NET Core 11, EF Core 11. .NET 10 LTS is the drop-in fallback (same support end: Nov 2028) |
| Database | SQL Server 2025 (Azure SQL compatible), EF Core migrations. Express on the live server: at most 4 cores of one socket, 1,410 MB for its pages, 50 GB per database, no compressed or encrypted backups, no Agent. Queries are measured on that edition |
| Cache | Redis 8 via StackExchange.Redis + `Microsoft.Extensions.Caching.Hybrid` |
| Backend libs | FluentValidation 12, Serilog, built-in OpenAPI + Scalar UI, built-in rate limiter, SkiaSharp, MailKit, `Sentry` |
| Frontend | Node 26 LTS, pnpm, Turborepo, Next.js 16.5, React 19.3, TypeScript (latest stable), Tailwind CSS 4.3 mapped to design tokens |
| Frontend libs | next-intl 4, Motion 15, TanStack Query 5, TanStack Table, React Hook Form + Zod 4, dnd-kit, openapi-typescript + openapi-fetch |
| Testing | xUnit v3, Testcontainers, NSubstitute, Vitest, Testing Library, Playwright 1.66, Lighthouse 13; gitleaks and the audits of NuGet and npm in CI |
| Hosting | One rented Linux server (x86) with Docker; Caddy 2 in front, two copies of the apps during a release; restic for encrypted backups to a second place; Cloudflare R2 for pictures. Released by GitHub Actions |
| Visits and errors | Umami 3 (no cookies) and GlitchTip on the same server, with PostgreSQL 18 only for the two. No tracking by third parties |

Upgrading a major version of any of these is a spec'd change of its own.

## Governance
- This constitution overrides any other practice. `/speckit.analyze` treats a violation as CRITICAL.
- Amendments: a pull request that edits this file, explains the reason, bumps the version (MAJOR: principle removed or redefined; MINOR: principle added; PATCH: wording) and updates dependent templates.
- A plan that must break a principle records it in its Complexity Tracking table with the simpler alternative it rejected.

**Version**: 1.1.2 | **Ratified**: 2026-12-15 | **Last Amended**: 2026-12-27
