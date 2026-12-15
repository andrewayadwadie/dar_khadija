# Implementation Plan: Foundation — workspace, shells, design system, i18n

**Branch**: `001-foundation` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
Create the monorepo: a .NET 11 Clean Architecture Web API with SQL Server and Redis, two Next.js 16 apps (storefront, dashboard) in a pnpm + Turborepo workspace, shared `ui`, `motion`, `api-client`, `i18n` and `config` packages, Docker Compose for the local database and cache, one start script that runs everything, and GitHub Actions CI. No business features or business seed data yet.

**Updated 2026-12-15** to match the spec clarifications: language redirect, start command, brand files, seeding scope, gallery availability.

## Technical Context
**Language/Version**: C# 15 / .NET 11; TypeScript 6.0 on Node 26 LTS (7.x once typescript-eslint and the Next.js lint rules support it; ESLint stays on 9 for the same reason)
**Primary Dependencies**: ASP.NET Core 11, EF Core 11 (SqlServer), StackExchange.Redis, Microsoft.Extensions.Caching.Hybrid, FluentValidation 12, Serilog, Microsoft.AspNetCore.OpenApi + Scalar.AspNetCore; Next.js 16.5, React 19.3, next-intl 4, Tailwind CSS 4.3, Motion 15, TanStack Query 5, openapi-typescript + openapi-fetch
**Storage**: SQL Server 2025 (container `mcr.microsoft.com/mssql/server:2025-latest`), Redis 8
**Testing**: xUnit v3, Testcontainers (MsSql, Redis), NSubstitute, Vitest, Testing Library, Playwright 1.66
**Target Platform**: Linux containers; evergreen browsers; mobile first
**Project Type**: Web application (API + two web apps)
**Performance Goals**: Shell pages LCP < 1.5 s on 4G mid-range phone
**Constraints**: RTL first, semantic tokens only, reduced-motion support, CLS 0
**Preconditions**: brand files (research.md R4) in `docs/brand/`, and approved Claude Design exports of the storefront shell, dashboard shell and not-found page in `docs/design/001/`, before any task that shows the brand starts. Backend work may start first
**Scale/Scope**: ~5k products, ~50k customers, ~500 orders/day peak (Ramadan/Eid)

## Constitution Check
| Gate | Status |
|---|---|
| I Clean Architecture, 4 projects, no MediatR | Pass — dispatcher built here |
| II API-first, generated client | Pass — `gen:api` + CI drift check |
| III Next.js for both apps | Pass |
| IV Bilingual / RTL first | Pass — next-intl, `[locale]` segment, logical CSS lint |
| V Tokens only, design first | Pass — shells wait for approved designs in `docs/design/001/`; Stylelint `color-no-hex` in apps, Tailwind theme mapped to CSS vars |
| VI Motion primitives + reduced motion | Pass — `packages/motion` |
| VII Server authority | Not applicable — no prices, stock or orders in 001 |
| VIII Security | Pass — secrets from `.env` / user secrets, none committed; no auth until 002 |
| IX Cache with intent | Pass — `ICacheService` with tag invalidation; nothing cached yet |
| X Test gates | Pass — test projects + CI |
| XI Clean code | Pass — analyzers, `TreatWarningsAsErrors`, strict TypeScript, ESLint + Prettier |
| XII Spec-driven | Pass — `docs/04-architecture.md` updated with this plan |

Re-checked after Phase 1 design: no violations.

## Project Structure

### Documentation (this feature)
```text
specs/001-foundation/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md
├── contracts/   openapi.yaml, errors.md, web-shell.md
└── tasks.md     # created by /speckit-tasks
```

### Source Code (repository root)
```text
dar-khadija/
├── backend/
│   ├── DarKhadija.slnx
│   ├── Directory.Build.props            # net11.0, Nullable, TreatWarningsAsErrors, analyzers
│   ├── Directory.Packages.props         # central package versions
│   ├── src/
│   │   ├── DarKhadija.Domain/
│   │   │   ├── Common/ (Entity, AuditableEntity, ISoftDelete, IAggregateRoot, DomainEvent, Result, Error)
│   │   │   └── ValueObjects/ (Money, LocalizedText, PhoneNumber, Slug)
│   │   ├── DarKhadija.Application/
│   │   │   ├── Abstractions/ (ICommand, IQuery, ICommandHandler, IQueryHandler, IDispatcher, IAppDbContext, IClock, ICurrentUser, ICacheService, IDataSeeder, IExceptionTranslator)
│   │   │   ├── Behaviors/ (ValidationDecorator, LoggingDecorator, TransactionDecorator)
│   │   │   └── DependencyInjection.cs
│   │   ├── DarKhadija.Infrastructure/
│   │   │   ├── Persistence/ (AppDbContext, Configurations/, Interceptors/ (Auditable, SoftDelete), Migrations/, Seeding/ (DatabaseInitializer, runs registered IDataSeeder))
│   │   │   ├── Caching/ (HybridCache + Redis, tag invalidation)
│   │   │   └── DependencyInjection.cs
│   │   └── DarKhadija.Api/
│   │       ├── Endpoints/ (IEndpointGroup per feature, minimal APIs, MapGroup("/api/v1"))
│   │       ├── Middleware/ (ProblemDetails mapping, CorrelationId)
│   │       └── Program.cs
│   └── tests/
│       ├── DarKhadija.Domain.Tests/  DarKhadija.Application.Tests/
│       ├── DarKhadija.Api.IntegrationTests/ (WebApplicationFactory + Testcontainers fixtures)
│       └── DarKhadija.ArchitectureTests/ (NetArchTest: dependency direction)
├── frontend/
│   ├── pnpm-workspace.yaml  turbo.json  package.json
│   ├── apps/
│   │   ├── storefront/  app/[locale]/(shop)/layout.tsx, page.tsx; app/[locale]/gallery/; global-not-found.tsx; proxy.ts (locale redirect)
│   │   └── dashboard/   app/[locale]/(admin)/layout.tsx; app/[locale]/gallery/; proxy.ts
│   └── packages/
│       ├── ui/          tokens/design-tokens.css, components/*, brand/ (logos, pattern, fonts), gallery/ (shared gallery content)
│       ├── motion/      Reveal, RevealWords, RevealLines, Stagger, SectionTransition, HoverTitle, MagneticButton, PageTransition, Shimmer, useReducedMotionSafe
│       ├── i18n/        messages/ar.json, en.json, formatters (money, number, date, phone)
│       ├── api-client/  openapi.json (committed), schema.d.ts (generated), client.ts, query hooks
│       └── config/      tsconfig, eslint, prettier, stylelint
├── docker-compose.yml   # sqlserver, redis only
├── scripts/dev.sh       # the one start command
├── global.json          # SDK version and test runner; at the root because .NET reads it from the folder commands run in
├── .config/dotnet-tools.json   # dotnet-ef
├── .env.example  .gitignore
├── .github/workflows/ci.yml
├── docs/ (incl. brand/, design/001/)  specs/  .specify/  CLAUDE.md
```
**Structure Decision**: Web application layout with a backend solution and a frontend workspace; two Next.js apps share packages so the dashboard and storefront look and behave the same.

## Phase 0 — Research decisions (research.md)
| Decision | Choice | Why / alternative |
|---|---|---|
| .NET version | .NET 11 (STS, supported to Nov 2028) | Latest; same end-of-support as .NET 10 LTS, which remains a drop-in fallback |
| Endpoint style | Minimal APIs grouped by feature (`IEndpointGroup`) | Less ceremony than controllers, first-class OpenAPI; controllers acceptable if preferred |
| CQRS dispatch | In-house dispatcher + decorators (Scrutor) | MediatR is commercial; decorators give validation/logging/transactions |
| Read queries | EF Core `AsNoTracking` projections to DTOs | Simple; Dapper only if a query needs it |
| Cache | HybridCache (in-memory L1 + Redis L2, tags) | Stampede protection + tag invalidation built in |
| API docs | Built-in OpenAPI 3.1 + Scalar | Swashbuckle no longer in the templates |
| Error format | ProblemDetails (RFC 9457) + `code` + `traceId` | Frontends map `code` → translated message |
| Frontend monorepo | pnpm workspaces + Turborepo | Cached builds, simple |
| i18n | next-intl with `[locale]` segment and `proxy.ts` | Next 16 renamed middleware to proxy |
| Styling | Tailwind 4 `@theme` mapped to `var(--token)` + CSS Modules where needed | Utilities without raw hex; logical utilities (`ps-`, `pe-`, `ms-`) |
| Motion | Motion 15 + optional Lenis | Matches design system §8 |
| API client | openapi-typescript + openapi-fetch + openapi-react-query | Tiny, typed, no runtime codegen |
| Local orchestration | Docker Compose for SQL Server + Redis; `scripts/dev.sh` runs the API and both apps on the machine | One command, live reload, easy debugging. App containers are deferred to the hosting decision before 016 |
| Language at `/` | Saved choice cookie, else `/ar`; browser language ignored | Spec FR-006 |
| Seeding | Registered, idempotent `IDataSeeder`s run by a background initializer | API still starts when the database is down; later features plug in data |
| Gallery | Route built only when enabled; 404 in production | Spec FR-008 |

Details and alternatives are in [research.md](./research.md).

## Phase 1 — Design
### Backend building blocks
- `Result<T>` / `Error(code, message, type)`; `ErrorType` → HTTP status mapping in Api.
- Base `Entity<TId>`, `AuditableEntity` (CreatedAt/UpdatedAt set by interceptor using `IClock`), `ISoftDelete` with global query filter, `byte[] RowVersion` where needed.
- `LocalizedText(Ar, En)` value object mapped as two columns via complex properties.
- `AppDbContext : IAppDbContext`; migrations in Infrastructure; `DatabaseInitializer` (hosted service, Development only) applies migrations, then runs every registered `IDataSeeder` in `Order`. It runs in the background and retries, so the API starts and reports unhealthy while the database is down.
- 001 registers no business seeders; integration tests register a test seeder to prove ordering and repeat-safe runs. Owner admin → 002, governorates → 003, colours, sizes and product types → 004.
- `ICacheService` wraps HybridCache with `GetOrCreateAsync(key, factory, tags)` and `InvalidateTagsAsync`.
- Program.cs: Serilog, ProblemDetails, OpenAPI, Scalar (dev), rate limiter (policies registered empty), CORS (two origins), response compression, health checks (`/health` with SqlServer + Redis), forwarded headers, `/api/v1` group.

### Frontend building blocks
- `packages/ui`: copy `design-tokens.css`; implement LocaleProvider-compatible components with the `.d.ts` props: Button, IconButton, Icon (custom set + Lucide fallback), Badge, Price, Rating, TextField, Select, Checkbox, QuantityStepper, SizePicker, ColorSwatches, Chip, Tabs, Breadcrumbs, Alert/Toast, Drawer, Modal, Skeleton, AnnouncementBar, Header, Footer, ProductCard, CartItem and OrderSummary (display only here), DataTable shell for dashboard.
- Theme: inline head script reads `localStorage['dk-theme']` → `data-theme` before paint; `ThemeToggle` writes it.
- Locale: `app/[locale]/layout.tsx` sets `<html lang dir>`; `generateStaticParams` for `ar`, `en`; `proxy.ts` handles `/` itself: redirect to the saved locale cookie when it is `ar` or `en`, otherwise `/ar`. next-intl runs with `localeDetection: false`, so `Accept-Language` is never read. Only `LanguageSwitch` writes the cookie (`dk-locale` in the storefront, `dk-admin-locale` in the dashboard, because cookies on `localhost` are shared between ports).
- 404: an address that matches no page gets `app/global-not-found.tsx` (Next's experimental `globalNotFound`), drawn on the server in the language `proxy.ts` passes in `x-dk-locale`; an unsupported locale gets it in Arabic. A root `not-found.tsx` reading that header would stop every page from being prebuilt. A page that calls `notFound()` shows `[locale]/not-found.tsx`, which Next draws in the browser.
- Dashboard shell: the `(admin)` layout draws the sidebar, and each page starts with `components/Page.tsx`, which draws the top bar with the page's title. From 1024px the sidebar is beside the page; below that `MenuDrawer` shows it. The design's admin name, signing out, notifications and counts wait for the features that supply them.
- App addresses, read at build time: `NEXT_PUBLIC_API_URL` (both apps, default `https://localhost:7001`) and `NEXT_PUBLIC_STOREFRONT_URL` (the dashboard's "View store" link, default `http://localhost:3000`).
- Gallery: `app/[locale]/gallery` in both apps renders shared content from `packages/ui/gallery`. It is on under `next dev`; a production build calls `notFound()` (404) unless `ENABLE_GALLERY=true` is set at build time, which only the test job does.
- Brand files: copied unchanged from `docs/brand/` into `packages/ui/brand`; logos and pattern through `next/image`, never redrawn.
- Fonts via `next/font/local` (Lemonada, Rubik) with `display: swap` and size-adjust. `next/font` replaces the two `@font-face` rules in `design-tokens.css`; `--font-display` and `--font-sans` are pointed at its variables so each font loads once.
- Formatters: `money(1295, 'ar')` → `١٬٢٩٥ ج.م`; `money(1295, 'en')` → `1,295 EGP`; phones wrapped in `<bdi dir="ltr">`; `BidiText` isolates Latin words, numbers and codes inside Arabic text.
- API access: `packages/api-client` exports the TanStack Query provider used by both app layouts; the gallery shows the API version through the ping hook.
- Motion: `Reveal` (fade + rise 24px, 600ms, `cubic-bezier(.22,1,.36,1)`, `once`, `amount: .2`), `RevealWords` (split at spaces, so Arabic letters stay joined and punctuation stays with its word, 50ms/word, blur 4px→0), `SectionTransition` (clip-path / scale .98→1 scroll-linked via `useScroll`), `HoverTitle` (accent colour + butterfly icon), `PressableButton` (scale .97, icon nudge 4px inline-end). All read `useReducedMotion()` and fall back to 150ms fade.
- Build with `pnpm build`, not `turbo run build`: it first deletes `.next/server/route-cache`, where `next start` keeps rendered pages. Turborepo leaves that folder in place when it restores a cached build, so pages of the previous build would still be served.
- Page transitions: both shells use `PageTransition` (React's `ViewTransition`) in a `template.tsx`, because a layout stays mounted when the page changes.
- Lint rules (raw hex allowed only in the token files and `packages/ui/gallery/sample-data.ts`): Stylelint `color-no-hex` for hex, `property-disallowed-list` for `left|right|margin-left|padding-right…`; ESLint `no-restricted-syntax` for raw hex in TSX.

### Contracts
- `GET /health` → `{ status, entries }`
- `GET /api/v1/ping` → `{ version, time }` (used to prove client generation)

### Quickstart (quickstart.md)
One-time setup: copy `.env.example` to `.env`, set the user secrets (connection strings), trust the dev certificate, `pnpm -C frontend install`.

Every day: `./scripts/dev.sh`
1. Checks the tools, `.env` and Docker, with a clear message when something is missing.
2. `docker compose up -d --wait` (SQL Server + Redis).
3. Runs `dotnet watch` for the API (`https://localhost:7001/scalar`) and `pnpm -C frontend dev` (storefront :3000, dashboard :3001) together with live reload.
4. Ctrl+C stops the API and both apps within about 3 seconds; the containers keep running. `dotnet watch` ignores the normal stop signal, so it is ended by force after that.

`pnpm -C frontend gen:api` is run only after an API change; the generated client is committed.

### CI (`.github/workflows/ci.yml`)
Jobs: `backend` (restore, build, unit tests, integration tests with Testcontainers), `frontend` (install, gen:api, `git diff --exit-code packages/api-client`, typecheck, lint, Vitest, build), `e2e-smoke` (compose up for SQL Server + Redis, run the API and production builds of both apps on the runner, Playwright shell tests in Arabic; gallery tests use a separate build with `ENABLE_GALLERY=true`). Each run creates its own development certificate and a random database password. Steps shared by two jobs (set up the frontend, run the API) are local actions in `.github/actions/`; third-party actions are pinned to a commit.

## Testing strategy
- Architecture tests: Domain has no references; Api does not reference Infrastructure types except in composition root.
- Integration: health endpoint healthy with containers; API starts and `/health` returns 503 when the database is down; ProblemDetails shape for 404/validation; seeders run in order and running twice adds nothing; timestamps, soft delete, edit conflicts and cache tag invalidation.
- Error shapes are tested on a minimal host with no database, before the middleware is written.
- Frontend: `/` → `/ar` with an English `Accept-Language`, `/` → `/en` after switching, gallery is 404 in a normal production build, `dir` attribute, theme persistence, reduced-motion snapshot of `Reveal`.

## Complexity Tracking
None.
