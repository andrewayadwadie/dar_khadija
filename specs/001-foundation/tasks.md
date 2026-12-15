# Tasks: Foundation — workspace, shells, design system, i18n

**Input**: Design documents from `specs/001-foundation/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included. Constitution principle X requires them. Write each story's tests first and see them fail before implementing.

**Organization**: Tasks are grouped by user story so each story can be built and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel with its neighbours (different files, no unfinished dependency)
- **[Story]**: the user story the task belongs to
- Paths are relative to the repository root. `data-model.md`, `research.md` and `contracts/` mean the files in `specs/001-foundation/`.

---

## Phase 1: Setup

**Purpose**: prerequisites checked, empty projects that build.

- [X] T001 Confirm the seven brand files listed in research.md R4 exist in `docs/brand/` and that both fonts contain Arabic and Latin glyphs; if any is missing, ask Andrew and block only T024 and Phases 4 to 6
  - **Done 2026-12-15**: exported from the "Dar Khadija" design system in Claude; checksums match the originals. Both fonts have all Arabic and Latin glyphs checked, with weights 300-700 (Lemonada) and 300-900 (Rubik).
- [X] T002 Confirm approved Claude Design exports exist in `docs/design/001/` for the storefront shell, the dashboard shell (desktop and mobile drawer) and the not-found page, in Arabic light at minimum; if any is missing, ask Andrew and block only Phases 4 to 6
  - **Done 2026-12-15**: Andrew approved the exports in `docs/design/001/` and the two decisions in its README (dashboard mobile drawer, brand name beside the logo).
- [X] T003 Create `.gitignore` (.DS_Store, .env, bin/, obj/, node_modules/, .next/, .turbo/, test output, .claude/settings.local.json), untrack the committed `.DS_Store` files, and delete the duplicate root `constitution.md` (the copy in `.specify/memory/` stays)
- [X] T004 Create `docker-compose.yml` (SQL Server 2025 and Redis 8 with health checks and named volumes, ports bound to 127.0.0.1) and `.env.example` (MSSQL_SA_PASSWORD, no real value); confirm both containers turn healthy on Apple Silicon per research.md R2
  - **Done 2026-12-15**: with Rosetta installed and Colima restarted, SQL Server 2025 (17.0.5075.4) and Redis turn healthy in 16 s on an Apple M4, and all 116 backend tests pass against SQL Server 2025.
- [X] T005 Create the solution `backend/DarKhadija.slnx` with `global.json` (at the root, see plan.md), `backend/Directory.Build.props`, `backend/Directory.Packages.props`, `backend/.editorconfig`, the four projects under `backend/src/` and the four test projects under `backend/tests/` with inward-only references, per plan.md
- [X] T006 [P] Create the frontend workspace: `frontend/package.json` (scripts dev, build, lint, typecheck, test, e2e, gen:api), `frontend/pnpm-workspace.yaml`, `frontend/turbo.json`
- [X] T007 Create shared tsconfig (strict), ESLint (no `any`, no raw hex in TSX), Prettier and Stylelint (no hex, no physical left/right properties) in `frontend/packages/config/`; allow raw hex only in `frontend/packages/ui/tokens/` and `frontend/packages/ui/gallery/sample-data.ts`
- [X] T008 Scaffold two minimal Next.js 16 apps that build and show a blank page: `frontend/apps/storefront/` on port 3000 and `frontend/apps/dashboard/` on port 3001

**Checkpoint**: `dotnet build backend` and `pnpm -C frontend build` pass.

---

## Phase 2: Foundational (blocks all user stories)

**Purpose**: backend building blocks, shared tokens and the frontend test setup.

- [X] T009 [P] Write failing unit tests for Result, Entity equality, Money, LocalizedText, PhoneNumber and Slug in `backend/tests/DarKhadija.Domain.Tests/`
- [X] T010 [P] Write architecture tests for dependency direction (Domain references nothing; Api uses Infrastructure only in the composition root) in `backend/tests/DarKhadija.ArchitectureTests/DependencyTests.cs`
- [X] T011 [P] Write failing unit tests for the dispatcher and the validation, logging and transaction decorators in `backend/tests/DarKhadija.Application.Tests/DispatcherTests.cs`
- [X] T012 Implement Result, Error and ErrorType in `backend/src/DarKhadija.Domain/Common/`; follow data-model.md `Error.Code` and `Error.Type`
- [X] T013 [P] Implement Entity, AuditableEntity, ISoftDelete, IAggregateRoot and DomainEvent in `backend/src/DarKhadija.Domain/Common/`; follow data-model.md `Entity.Id`, data-model.md `AuditableEntity.CreatedAt`, data-model.md `AuditableEntity.UpdatedAt` and data-model.md `ISoftDelete.IsDeleted`
- [X] T014 Implement the value objects in `backend/src/DarKhadija.Domain/ValueObjects/`; follow data-model.md `Money.Amount`, data-model.md `LocalizedText.Ar`, data-model.md `LocalizedText.En`, data-model.md `PhoneNumber.Value` and data-model.md `Slug.Value` (depends on T012)
- [X] T015 Define the interfaces listed in plan.md in `backend/src/DarKhadija.Application/Abstractions/`, including IDataSeeder per data-model.md `IDataSeeder.Order`
- [X] T016 Implement the dispatcher and the three decorators in `backend/src/DarKhadija.Application/Behaviors/` and register handlers by assembly scanning in `backend/src/DarKhadija.Application/DependencyInjection.cs` (depends on T015)
- [X] T017 Implement AppDbContext, the auditable and soft-delete interceptors, the soft-delete query filter, and conventions for value objects and data-model.md `RowVersion` in `backend/src/DarKhadija.Infrastructure/Persistence/` (depends on T013, T014, T015)
- [X] T018 [P] Implement ICacheService with HybridCache and Redis, including tag invalidation, in `backend/src/DarKhadija.Infrastructure/Caching/` (depends on T015)
- [X] T019 [P] Write failing tests for every row of contracts/errors.md and the `X-Correlation-Id` rules in `backend/tests/DarKhadija.Api.IntegrationTests/ErrorShapeTests.cs`, using a minimal test host with no database (depends on T012)
- [X] T020 Implement correlation id and ProblemDetails mapping exactly as in contracts/errors.md in `backend/src/DarKhadija.Api/Middleware/` (depends on T019)
- [X] T021 Compose the API in `backend/src/DarKhadija.Api/Program.cs`: Serilog, OpenAPI, rate limiter, CORS for both origins, compression, forwarded headers, the `/api/v1` group and IEndpointGroup discovery in `backend/src/DarKhadija.Api/Endpoints/` (depends on T016, T017, T018, T020)
- [X] T022 Create the integration test fixture (WebApplicationFactory with Testcontainers for SQL Server and Redis) in `backend/tests/DarKhadija.Api.IntegrationTests/Fixtures/` (depends on T021)
- [X] T023 Write integration tests with a test-only entity in `backend/tests/DarKhadija.Api.IntegrationTests/PersistenceTests.cs` and `backend/tests/DarKhadija.Api.IntegrationTests/CachingTests.cs`: UTC timestamps, soft delete hidden by default, an edit conflict returns `CONCURRENCY_CONFLICT`, and invalidating a tag refreshes the cached value (depends on T022)
- [X] T024 [P] Create the import step that copies `docs/design-tokens.css` without its `@font-face` rules to `frontend/packages/ui/tokens/` and the brand files to `frontend/packages/ui/brand/`, and map Tailwind 4 `@theme` to the tokens in `frontend/packages/ui/tokens/theme.css` (research.md R4)
- [X] T025 [P] Set up Vitest with Testing Library and Playwright 1.66 (Arabic mobile and desktop projects) in `frontend/vitest.config.ts` and `frontend/playwright.config.ts`

**Checkpoint**: unit and architecture tests pass; the API starts.

---

## Phase 3: User Story 1 - Developer runs the whole system in one step (Priority: P1) 🎯 MVP

**Goal**: after one-time setup, `./scripts/dev.sh` starts the database, cache, API and both apps.

**Independent Test**: follow quickstart.md on a clean clone; checks 1, 2 and 10 pass and the API reference opens.

### Tests for User Story 1

- [X] T026 [P] [US1] Write failing tests for `/health` in `backend/tests/DarKhadija.Api.IntegrationTests/HealthTests.cs`: 200 when healthy; 503 with the API still running when the database is down; no internal details, per contracts/openapi.yaml
- [X] T027 [P] [US1] Write failing tests for `/api/v1/ping` and the OpenAPI document in `backend/tests/DarKhadija.Api.IntegrationTests/ApiContractTests.cs`, per contracts/openapi.yaml
- [X] T028 [P] [US1] Write failing tests with a test-only seeder in `backend/tests/DarKhadija.Api.IntegrationTests/SeedingTests.cs`: runs in order, a second run adds nothing, edited rows are kept, retries until the database is reachable

### Implementation for User Story 1

- [X] T029 [US1] Implement DatabaseInitializer (Development only, background, retrying) in `backend/src/DarKhadija.Infrastructure/Persistence/Seeding/` and add the first, empty migration in `backend/src/DarKhadija.Infrastructure/Persistence/Migrations/`, per research.md R3
- [X] T030 [P] [US1] Implement `/health` with database and cache checks in `backend/src/DarKhadija.Api/Endpoints/HealthEndpoints.cs`
- [X] T031 [P] [US1] Implement `/api/v1/ping` in `backend/src/DarKhadija.Api/Endpoints/PingEndpoints.cs`
- [X] T032 [US1] Expose the Scalar API reference in Development only and set the `https://localhost:7001` launch profile in `backend/src/DarKhadija.Api/Program.cs` and `backend/src/DarKhadija.Api/Properties/launchSettings.json`
- [X] T033 [US1] Create the API client package in `frontend/packages/api-client/`: the `gen:api` script, committed `openapi.json` and `schema.d.ts`, `client.ts` that turns ProblemDetails into typed errors, the shared TanStack Query provider, and a ping query hook (depends on T031, T032)
- [X] T034 [US1] Write `scripts/dev.sh`: check tools, `.env` and Docker with clear messages, start the containers and wait, run the API and both apps with live reload and `--use-system-ca`, stop all three on Ctrl+C or when one fails, per research.md R2 and R6
- [X] T035 [P] [US1] Put a short English getting-started section that links to quickstart.md in `README.md`, and update the commands in `CLAUDE.md`

**Checkpoint**: US1 tests pass and one command starts everything.

---

## Phase 4: User Story 2 - Shopper sees a branded, bilingual empty shell (Priority: P1)

**Goal**: the storefront opens in Arabic with the real brand, and switches language and theme.

**Independent Test**: quickstart.md checks 3, 4 and 5 pass on the storefront.

### Tests for User Story 2

- [X] T036 [P] [US2] Write failing unit tests for money, number, date and phone formatting in both languages, and for Latin brand words, numbers and codes inside Arabic text, in `frontend/packages/i18n/src/formatters.test.ts`
- [X] T037 [P] [US2] Write failing unit tests for every routing row of contracts/web-shell.md, including an English `Accept-Language` and an invalid cookie, in `frontend/apps/storefront/proxy.test.ts`
- [X] T038 [P] [US2] Write failing Playwright tests for redirect, language switch keeping path and query, `dir`, theme persistence without flash, unsupported locale and JavaScript disabled in `frontend/e2e/storefront-shell.spec.ts`

### Implementation for User Story 2

- [X] T039 [US2] Implement messages (`ar.json`, `en.json`), formatters, a BidiText helper that isolates Latin parts with `<bdi>`, and next-intl settings with `localeDetection: false` in `frontend/packages/i18n/`
- [X] T040 [US2] Implement the shared redirect logic in `frontend/packages/i18n/src/routing.ts`, with the cookie name as a parameter, following data-model.md `dk-locale` and data-model.md `dk-admin-locale`
- [X] T041 [US2] Use it with `dk-locale` in `frontend/apps/storefront/proxy.ts` (depends on T040)
- [X] T042 [P] [US2] Implement the pre-paint theme script and useTheme in `frontend/packages/ui/src/theme/`, following data-model.md `dk-theme`
- [X] T043 [P] [US2] Load Lemonada and Rubik with `next/font/local` and point the two font variables at them in `frontend/packages/ui/src/fonts.ts` (depends on T024)
- [X] T044 [US2] Implement LocaleProvider, LanguageSwitch, Icon (custom set, Lucide fallback, RTL mirroring), Button, IconButton and ThemeToggle in `frontend/packages/ui/src/components/`, with props from `docs/design-system-components.d.ts` (depends on T039, T042)
- [X] T045 [US2] Implement AnnouncementBar, Header and Footer with the real logo in `frontend/packages/ui/src/components/` (depends on T044)
- [X] T046 [US2] Build the storefront root layout and shell in `frontend/apps/storefront/app/[locale]/layout.tsx`, `frontend/apps/storefront/app/[locale]/(shop)/layout.tsx` and `frontend/apps/storefront/app/[locale]/(shop)/page.tsx`, with favicon and bilingual metadata, wrapped in the shared TanStack Query provider; match the design in `docs/design/001/` (depends on T002, T033, T041, T043, T045)
- [X] T047 [US2] Build the Arabic-first not-found page with a link home in `frontend/apps/storefront/app/global-not-found.tsx` and `frontend/apps/storefront/app/[locale]/not-found.tsx`; match the design in `docs/design/001/` (depends on T002, T046)

**Checkpoint**: US2 tests pass in Arabic and English, light and dark.

---

## Phase 5: User Story 3 - Admin sees the dashboard shell (Priority: P2)

**Goal**: the dashboard layout in the same design language, in both languages.

**Independent Test**: quickstart.md check 6 passes, and language and theme work on the dashboard.

**Depends on**: the shared i18n, theme and core components from US2.

### Tests for User Story 3

- [X] T048 [P] [US3] Write failing Playwright tests for the sidebar, the mobile drawer (inline-start side, focus trap, Escape), language, theme and a language choice separate from the storefront in `frontend/e2e/dashboard-shell.spec.ts`

### Implementation for User Story 3

- [X] T049 [P] [US3] Implement Drawer with focus trap, Escape, scrim and inline-start or inline-end side in `frontend/packages/ui/src/components/Drawer.tsx`
- [X] T050 [P] [US3] Use the shared redirect logic with `dk-admin-locale` in `frontend/apps/dashboard/proxy.ts`
- [X] T051 [US3] Implement Sidebar (placeholder links, brand mark) and TopBar in `frontend/apps/dashboard/components/`; match the design in `docs/design/001/` (depends on T002, T049)
- [X] T052 [US3] Build the dashboard layouts, home page and not-found page in `frontend/apps/dashboard/app/[locale]/layout.tsx`, `frontend/apps/dashboard/app/[locale]/(admin)/` and `frontend/apps/dashboard/app/global-not-found.tsx`, with `noindex`, wrapped in the shared TanStack Query provider; match the design in `docs/design/001/` (depends on T002, T033, T050, T051)

**Checkpoint**: US3 tests pass on mobile and desktop.

---

## Phase 6: User Story 4 - Reusable components and motion (Priority: P2)

**Goal**: every design-system component and motion primitive, shown in a gallery in each app.

**Independent Test**: quickstart.md checks 7, 8 and 9 pass.

**Depends on**: core components from US2 and Drawer from US3.

### Tests for User Story 4

- [X] T053 [P] [US4] Write failing component tests (keyboard use, accessible names, Arabic digits, controlled and uncontrolled values) next to each component in `frontend/packages/ui/src/components/*.test.tsx`
- [X] T054 [P] [US4] Write failing tests for words staying whole in Arabic and for fade-only output under reduced motion, including PageTransition, in `frontend/packages/motion/src/motion.test.tsx`
- [X] T055 [P] [US4] Write failing Playwright tests in `frontend/e2e/gallery.spec.ts`: all components in both languages and themes with automated accessibility checks in the gallery build, the API version shown through the generated client in both apps, and 404 in a normal production build of both apps

### Implementation for User Story 4

- [X] T056 [P] [US4] Implement Badge, Price and Rating in `frontend/packages/ui/src/components/`
- [X] T057 [P] [US4] Implement TextField, Select, Checkbox and QuantityStepper in `frontend/packages/ui/src/components/`
- [X] T058 [P] [US4] Implement SizePicker, ColorSwatches and Chip in `frontend/packages/ui/src/components/`
- [X] T059 [P] [US4] Implement Tabs, Breadcrumbs, Alert (also as toast), Modal and Skeleton in `frontend/packages/ui/src/components/`
- [X] T060 [US4] Implement display-only ProductCard, CartItem and OrderSummary in `frontend/packages/ui/src/components/` (depends on T056, T057)
- [X] T061 [US4] Implement the DataTable shell (header, rows, empty and loading states) in `frontend/packages/ui/src/components/DataTable.tsx` (depends on T059)
- [X] T062 [P] [US4] Implement useReducedMotionSafe, Reveal, RevealWords, RevealLines and Stagger in `frontend/packages/motion/src/`, with timings from `docs/03-design-system.md` §8
- [X] T063 [US4] Implement SectionTransition, HoverTitle, MagneticButton, PressableButton, PageTransition and Shimmer in `frontend/packages/motion/src/` (depends on T062)
- [X] T064 [US4] Use PageTransition in both shells in `frontend/apps/storefront/app/[locale]/(shop)/` and `frontend/apps/dashboard/app/[locale]/(admin)/`, fade only under reduced motion (depends on T063)
- [X] T065 [US4] Build the shared gallery content in `frontend/packages/ui/gallery/`, including the API version read through the ping hook (depends on T058, T060, T061, T063)
- [X] T066 [US4] Add the gallery route to `frontend/apps/storefront/app/[locale]/gallery/page.tsx` and `frontend/apps/dashboard/app/[locale]/gallery/page.tsx`, controlled by `ENABLE_GALLERY` per research.md R5 (depends on T065)

**Checkpoint**: the gallery is complete in both apps and returns 404 in production builds.

---

## Phase 7: User Story 5 - Every change is checked automatically (Priority: P3)

**Goal**: CI builds, lints, tests and checks the generated client on every pull request.

**Independent Test**: a test pull request with an out-of-date client, a failing test or a lint error fails; a clean one passes.

- [ ] T067 [US5] Create the `backend` job (restore, build, unit, architecture and integration tests, caching) in `.github/workflows/ci.yml`, with read-only permissions
- [ ] T068 [US5] Add the `frontend` job to `.github/workflows/ci.yml`: install from the lockfile, create a development certificate in the job and trust it for the API and Node, start the API, run `gen:api`, fail on any difference in `frontend/packages/api-client`, then typecheck, lint, test and build (depends on T067)
- [ ] T069 [US5] Add the `e2e-smoke` job to `.github/workflows/ci.yml`: database and cache from `docker-compose.yml` with a random `MSSQL_SA_PASSWORD` generated per run and never stored in the workflow file, production builds on the runner, shell tests, and a separate `ENABLE_GALLERY=true` build for gallery tests (depends on T068)
- [ ] T070 [US5] Prove the checks in `.github/workflows/ci.yml` work by trying each failure case on a throwaway branch, and confirm a run takes under 10 minutes (SC-004); ask Andrew before pushing (depends on T069)

**Checkpoint**: CI is green on the feature branch.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T071 Measure both empty shells with Lighthouse mobile on production builds and fix `frontend/apps/storefront/` and `frontend/apps/dashboard/` until performance is at least 95 and accessibility 100 (SC-002)
- [ ] T072 [P] Confirm lint reports zero raw hex colours and zero physical left/right properties across `frontend/apps/` and `frontend/packages/` (SC-003)
- [ ] T073 [P] Confirm no secret is committed and that error, health and log output expose no internal details, checking `.env.example`, `backend/` and `frontend/`
- [ ] T074 [P] Align `docs/04-architecture.md`, `docs/07-speckit-playbook.md` (hyphenated command names, active feature from `.specify/feature.json`) and `CLAUDE.md` with what was built
- [ ] T075 Run every check in `specs/001-foundation/quickstart.md` from a fresh clone, time it against 15 minutes (SC-001), and correct the guide where it is wrong

---

## Dependencies & Execution Order

```text
Setup → Foundational ─┬─ US1 (P1, MVP) ──────────────┐
                      └─ US2 (P1) ── US3 (P2) ── US4 (P2) ── US5 (P3) ── Polish
```

- **US1** and **US2** can run in parallel after Phase 2, except that T046 (storefront layout) needs the API client from T033.
- **US3** uses the shared components from US2. **US4** also uses Drawer from US3.
- **US5** checks everything above, so it needs US1 to US4. Its `backend` job (T067) can be added as soon as US1 is done.
- Within a story: failing tests first, then implementation in ID order, except tasks marked [P].
- T001 (brand files) blocks T024 and Phases 4 to 6. T002 (screen designs) blocks Phases 4 to 6. Setup, the backend and US1 can start before either is ready; US1 does not need T024.

## Parallel Examples

```text
Foundational: T009, T010, T011   then  T018 with T019
US1:          T026, T027, T028   then  T030 with T031
US2:          T036, T037, T038   then  T042 with T043
US3:          T049 with T050
US4:          T053, T054, T055   then  T056, T057, T058, T059 with T062
Polish:       T072, T073, T074
```

## Implementation Strategy

1. **MVP**: Phases 1 to 3. Stop and run quickstart.md checks 1, 2 and 10.
2. **Visible brand**: add US2 and review the Arabic shell on a phone.
3. **Dashboard and library**: US3, then US4.
4. **Safety net**: US5, then Polish, then open the pull request.

Commit after each task or small group, using Conventional Commits. Stop at any checkpoint to check the story on its own.
