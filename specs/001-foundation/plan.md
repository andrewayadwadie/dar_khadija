# Implementation Plan: Foundation — workspace, shells, design system, i18n

**Branch**: `001-foundation` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

## Summary
Create the monorepo: a .NET 11 Clean Architecture Web API with SQL Server and Redis, two Next.js 16 apps (storefront, dashboard) in a pnpm + Turborepo workspace, shared `ui`, `motion`, `api-client`, `i18n` and `config` packages, Docker Compose for local infra, and GitHub Actions CI. No business features yet.

## Technical Context
**Language/Version**: C# 15 / .NET 11; TypeScript (latest stable) on Node 26 LTS
**Primary Dependencies**: ASP.NET Core 11, EF Core 11 (SqlServer), StackExchange.Redis, Microsoft.Extensions.Caching.Hybrid, FluentValidation 12, Serilog, Microsoft.AspNetCore.OpenApi + Scalar.AspNetCore; Next.js 16.5, React 19.3, next-intl 4, Tailwind CSS 4.3, Motion 15, TanStack Query 5, openapi-typescript + openapi-fetch
**Storage**: SQL Server 2025 (container `mcr.microsoft.com/mssql/server:2025-latest`), Redis 8
**Testing**: xUnit v3, Testcontainers (MsSql, Redis), NSubstitute, Vitest, Testing Library, Playwright 1.66
**Target Platform**: Linux containers; evergreen browsers; mobile first
**Project Type**: Web application (API + two web apps)
**Performance Goals**: Shell pages LCP < 1.5 s on 4G mid-range phone
**Constraints**: RTL first, semantic tokens only, reduced-motion support, CLS 0
**Scale/Scope**: ~5k products, ~50k customers, ~500 orders/day peak (Ramadan/Eid)

## Constitution Check
| Gate | Status |
|---|---|
| I Clean Architecture, 4 projects, no MediatR | Pass — dispatcher built here |
| II API-first, generated client | Pass — `gen:api` + CI drift check |
| III Next.js for both apps | Pass |
| IV Bilingual / RTL first | Pass — next-intl, `[locale]` segment, logical CSS lint |
| V Tokens only | Pass — Stylelint `color-no-hex` in apps, Tailwind theme mapped to CSS vars |
| VI Motion primitives + reduced motion | Pass — `packages/motion` |
| X Test gates | Pass — test projects + CI |

## Project Structure

### Documentation (this feature)
```text
specs/001-foundation/
├── plan.md  research.md  quickstart.md  tasks.md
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
│   │   │   ├── Abstractions/ (ICommand, IQuery, ICommandHandler, IQueryHandler, IDispatcher, IAppDbContext, IClock, ICurrentUser, ICacheService)
│   │   │   ├── Behaviors/ (ValidationDecorator, LoggingDecorator, TransactionDecorator)
│   │   │   └── DependencyInjection.cs
│   │   ├── DarKhadija.Infrastructure/
│   │   │   ├── Persistence/ (AppDbContext, Configurations/, Interceptors/ (Auditable, SoftDelete), Migrations/, Seed/)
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
│   │   ├── storefront/  app/[locale]/(shop)/layout.tsx, page.tsx, not-found.tsx; proxy.ts (locale redirect)
│   │   └── dashboard/   app/[locale]/(admin)/layout.tsx; proxy.ts
│   └── packages/
│       ├── ui/          tokens/design-tokens.css, components/*, gallery stories
│       ├── motion/      Reveal, RevealWords, RevealLines, Stagger, SectionTransition, HoverTitle, MagneticButton, PageTransition, Shimmer, useReducedMotionSafe
│       ├── i18n/        messages/ar.json, en.json, formatters (money, number, date, phone)
│       ├── api-client/  openapi.json (committed), schema.d.ts (generated), client.ts, query hooks
│       └── config/      tsconfig, eslint, prettier, stylelint
├── docker-compose.yml   # sqlserver, redis, (api, storefront, dashboard profiles)
├── .github/workflows/ci.yml
├── docs/  specs/  .specify/  CLAUDE.md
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
| Local orchestration | Docker Compose (Aspire optional later) | Familiar, host-agnostic |

## Phase 1 — Design
### Backend building blocks
- `Result<T>` / `Error(code, message, type)`; `ErrorType` → HTTP status mapping in Api.
- Base `Entity<TId>`, `AuditableEntity` (CreatedAt/UpdatedAt set by interceptor using `IClock`), `ISoftDelete` with global query filter, `byte[] RowVersion` where needed.
- `LocalizedText(Ar, En)` value object mapped as two columns via complex properties.
- `AppDbContext : IAppDbContext`; migrations in Infrastructure; dev seeding via `UseSeeding/UseAsyncSeeding` (governorates, colours, sizes, product types, age groups, the Owner admin from secrets).
- `ICacheService` wraps HybridCache with `GetOrCreateAsync(key, factory, tags)` and `InvalidateTagsAsync`.
- Program.cs: Serilog, ProblemDetails, OpenAPI, Scalar (dev), rate limiter (policies registered empty), CORS (two origins), response compression, health checks (`/health` with SqlServer + Redis), forwarded headers, `/api/v1` group.

### Frontend building blocks
- `packages/ui`: copy `design-tokens.css`; implement LocaleProvider-compatible components with the `.d.ts` props: Button, IconButton, Icon (custom set + Lucide fallback), Badge, Price, Rating, TextField, Select, Checkbox, QuantityStepper, SizePicker, ColorSwatches, Chip, Tabs, Breadcrumbs, Alert/Toast, Drawer, Modal, Skeleton, AnnouncementBar, Header, Footer, ProductCard (skeleton only here), DataTable shell for dashboard.
- Theme: inline head script reads `localStorage['dk-theme']` → `data-theme` before paint; `ThemeToggle` writes it.
- Locale: `app/[locale]/layout.tsx` sets `<html lang dir>`; `generateStaticParams` for `ar`, `en`; `proxy.ts` redirects `/` → `/ar` (Accept-Language aware, cookie remembered).
- Fonts via `next/font/local` (Lemonada, Rubik) with `display: swap` and size-adjust.
- Formatters: `money(1295, 'ar')` → `١٬٢٩٥ ج.م`; `money(1295, 'en')` → `1,295 EGP`; phones wrapped in `<bdi dir="ltr">`.
- Motion: `Reveal` (fade + rise 24px, 600ms, `cubic-bezier(.22,1,.36,1)`, `once`, `amount: .2`), `RevealWords` (split by spaces using `Intl.Segmenter` word granularity, 50ms/word, blur 4px→0), `SectionTransition` (clip-path / scale .98→1 scroll-linked via `useScroll`), `HoverTitle` (accent colour + butterfly icon), `PressableButton` (scale .97, icon nudge 4px inline-end). All read `useReducedMotion()` and fall back to 150ms fade.
- Lint rules: Stylelint `declaration-property-value-disallowed-list` for hex, `property-disallowed-list` for `left|right|margin-left|padding-right…`; ESLint `no-restricted-syntax` for raw hex in TSX.

### Contracts
- `GET /health` → `{ status, entries }`
- `GET /api/v1/ping` → `{ version, time }` (used to prove client generation)

### Quickstart (quickstart.md)
1. `docker compose up -d sqlserver redis`
2. `dotnet user-secrets set ...` (connection strings, Owner admin) — documented list
3. `dotnet run --project backend/src/DarKhadija.Api` → `https://localhost:7001/scalar`
4. `pnpm -C frontend install && pnpm -C frontend gen:api && pnpm -C frontend dev` → storefront :3000, dashboard :3001

### CI (`.github/workflows/ci.yml`)
Jobs: `backend` (restore, build, unit tests, integration tests with Testcontainers), `frontend` (install, gen:api, `git diff --exit-code packages/api-client`, typecheck, lint, Vitest, build), `e2e-smoke` (compose up, Playwright shell test in Arabic).

## Testing strategy
- Architecture tests: Domain has no references; Api does not reference Infrastructure types except in composition root.
- Integration: health endpoint healthy with containers; ProblemDetails shape for 404/validation.
- Frontend: locale redirect, `dir` attribute, theme persistence, reduced-motion snapshot of `Reveal`.

## Complexity Tracking
None.
