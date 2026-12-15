# Feature Specification: Foundation — workspace, shells, design system, i18n

**Feature Branch**: `001-foundation`
**Created**: 2026-12-15
**Status**: Draft
**Input**: User description: "Foundation: monorepo with the backend solution (Clean Architecture), the storefront and the dashboard web apps, a shared UI package built from the Dar Khadija design system, Arabic/English with RTL/LTR, light/dark theme, shared motion primitives, generated API client, local environment with database and cache, and CI. See docs/04-architecture.md and docs/03-design-system.md."

## Clarifications

### Session 2026-12-15
- Q: Should a first visit to `/` always open Arabic, even if the browser is set to English? → A: Yes, always `/ar`; once the visitor switches language, `/` opens the saved choice.
- Q: Should the one start command run everything in Docker, or only the database and cache? → A: Only the database and cache run in Docker; the same command runs the API and both apps directly on the machine with live reload. Secrets are set up once beforehand.
- Q: Will the logo, pattern and font files be added to the repo before 001 is built? → A: Yes, Andrew exports them from Claude Design. Tasks that show the brand wait for them; backend work may start first.
- Q: Should 001 create and fill the governorate, colour, size and product type tables? → A: No, 001 builds only the seeding mechanism; the first Owner admin comes with 002, governorates with 003, and colours, sizes and product types with 004.
- Q: Should the component gallery be reachable on the live website? → A: No, development and automated tests only; in production its address returns the normal not-found page.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Developer runs the whole system locally in one step (Priority: P1)
A developer clones the repository, runs one command, and gets the database, cache, API, storefront and dashboard running, with migrations and any registered seed data applied.

**Why this priority**: Every later feature depends on a working, repeatable environment.

**Independent Test**: On a clean machine with only Docker, .NET SDK, Node and pnpm installed, follow `quickstart.md`; all five services respond and the health endpoint reports healthy.

**Acceptance Scenarios**:
1. **Given** a fresh clone with the one-time setup in `quickstart.md` done (dependencies installed, secrets set), **When** the developer runs the documented start command, **Then** the API health check returns healthy for database and cache within 2 minutes.
2. **Given** the API is running, **When** the developer opens the API reference page, **Then** the OpenAPI document and an interactive reference are shown.
3. **Given** the API contract changed, **When** the developer runs the client generation command, **Then** the typed client is regenerated and both frontends type-check.

---

### User Story 2 - Shopper sees a branded, bilingual empty shell (Priority: P1)
A shopper opens the site and lands on the Arabic version (right-to-left) with the Dar Khadija header, footer, fonts, colours and logo; she can switch to English (left-to-right) and to dark theme.

**Why this priority**: Language, direction and theme affect every screen; they must be right from the start.

**Independent Test**: Open `/`, verify redirect to `/ar`, `dir="rtl"`, Arabic digits; switch to English and dark; reload and see choices kept.

**Acceptance Scenarios**:
1. **Given** a first visit to `/`, **When** the page loads, **Then** the shopper is redirected to `/ar`, whatever the browser language, and the page is right-to-left in Arabic.
2. **Given** the Arabic page, **When** she uses the language switch, **Then** she lands on the same page under `/en`, left-to-right, with Latin digits; **When** she later opens `/`, **Then** she is redirected to `/en`.
3. **Given** the device prefers dark, **When** she visits for the first time, **Then** the dark theme is shown with no flash of the light theme; **When** she chooses light, **Then** the choice persists across visits.

---

### User Story 3 - Admin sees the dashboard shell (Priority: P2)
An admin opens the dashboard address and sees the dashboard layout (sidebar, top bar, content area) in the same design language, in Arabic or English.

**Independent Test**: Open the dashboard app, toggle language and theme, resize to mobile; the sidebar collapses into a drawer.

**Acceptance Scenarios**:
1. **Given** the dashboard URL, **When** it loads, **Then** the shell renders with sidebar navigation placeholders and the brand mark.
2. **Given** a narrow screen, **When** the admin opens the menu, **Then** the sidebar opens as a drawer from the inline-start side.

---

### User Story 4 - Designers' components and motion are reusable (Priority: P2)
Developers build pages from a shared component library that matches the design system (buttons, badges, price, rating, inputs, chips, tabs, alerts, cards) and from shared motion primitives (section reveal, word-by-word title reveal, stagger, section transition).

**Independent Test**: A component gallery page in each app renders every component in Arabic/English and light/dark; motion primitives respect reduced motion.

**Acceptance Scenarios**:
1. **Given** the component gallery, **When** viewed in Arabic dark, **Then** all components use semantic tokens and mirror correctly.
2. **Given** the OS setting "reduce motion", **When** a section enters the viewport, **Then** it only fades (no movement, no parallax).
3. **Given** an Arabic heading, **When** it is revealed, **Then** it animates by words and letters stay joined.
4. **Given** a production build, **When** someone opens the gallery address in either app, **Then** the normal not-found page is shown with a 404 status.

---

### User Story 5 - Every change is checked automatically (Priority: P3)
Each push runs build, lint, unit tests, integration tests and a client-generation drift check.

**Acceptance Scenarios**:
1. **Given** a pull request, **When** CI runs, **Then** it fails if the generated API client differs from the committed one, if any test fails, or if lint fails.

### Edge Cases
- Unsupported locale in URL (e.g. `/fr/...`) → 404 page in Arabic with link home.
- Browser with JavaScript disabled → server-rendered content still readable; theme defaults to light.
- Database not reachable at start → API starts, health check reports unhealthy, endpoints return 503 ProblemDetails.
- Mixed Arabic text with Latin brand words or numbers → Latin parts are isolated and display correctly.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: The repository MUST contain the backend solution, the storefront app, the dashboard app, shared frontend packages, the specs folder and the docs folder, as laid out in docs/04-architecture.md (updated).
- **FR-002**: The system MUST start locally (database, cache, API, both apps) with one documented command, and apply database migrations and registered seed data automatically in development. Seeding MUST be safe to run repeatedly (no duplicates) and MUST let later features register their own data; 001 ships no business seed data. The command MUST run the database and cache in containers and the API and both apps directly on the machine with live reload. One-time setup (installing dependencies, setting secrets) is documented separately in `quickstart.md`.
- **FR-003**: The API MUST expose a versioned base path `/api/v1`, a health endpoint, an OpenAPI document and an interactive API reference in development.
- **FR-004**: The API MUST return all errors in one consistent problem format with a machine-readable error code and a correlation id.
- **FR-005**: The frontends MUST consume the API only through a typed client generated from the OpenAPI document.
- **FR-006**: Both apps MUST support Arabic (default, RTL) and English (LTR) with locale-prefixed URLs, translated UI strings, locale-aware number, currency and date formatting, and a language switch that keeps the current page. `/` MUST redirect to the saved language choice, or to `/ar` when there is none; the browser language MUST NOT be used.
- **FR-007**: Both apps MUST support light (default) and dark themes, following the device until the user chooses, persisted per browser, without a flash on load.
- **FR-008**: A shared UI package MUST provide the design-system components listed in docs/03-design-system.md §6 with the props in `design-system-components.d.ts`, using semantic tokens only. Each app MUST have a gallery page showing every component, available only in development and automated tests.
- **FR-009**: A shared motion package MUST provide section reveal, word/line text reveal, stagger, section-to-section transition, hover-reactive title and button behaviours, page transitions and skeleton shimmer, all honouring reduced motion.
- **FR-010**: The brand fonts (Lemonada, Rubik), logo files and pattern MUST be served from the app with optimal loading (no layout shift). The real files MUST be used; no placeholder or redrawn logo.
- **FR-011**: The storefront MUST render a layout shell (announcement bar slot, header, main, footer) and the dashboard a shell (sidebar, top bar, content) ready for later features.
- **FR-012**: CI MUST build, lint, test and verify the generated client on every pull request.
- **FR-013**: Configuration and secrets MUST come from environment variables / user secrets; none committed.

### Key Entities
- No business entities. Introduces the base entity conventions (Id, CreatedAt, UpdatedAt, soft delete flag, concurrency token) used by later features.

## Success Criteria *(mandatory)*
- **SC-001**: A new developer reaches a running system in under 15 minutes following quickstart.
- **SC-002**: Empty shell pages score ≥ 95 Lighthouse performance and 100 accessibility on mobile.
- **SC-003**: Zero raw hex colours and zero physical `left/right` CSS properties in app code (lint-enforced).
- **SC-004**: CI completes in under 10 minutes.

## Assumptions
- Before any task that shows the brand starts, the brand files named in docs/03-design-system.md are exported from Claude Design into `docs/brand/`: the four logo PNGs, `pattern-background.png`, and the Lemonada and Rubik font files. Backend work may start first.
- Before the shells are built, approved Claude Design exports of the storefront shell, dashboard shell and not-found page are in `docs/design/001/`.
- Developers use Docker Desktop (or compatible) locally.
- The dashboard uses the same framework as the storefront (decision 7 in ROADMAP).
- Business seed data arrives with the feature that owns it: the first Owner admin in 002, the 27 Egyptian governorates in 003, and base colours, sizes and product types in 004.
