# Research: Foundation

**Date**: 2026-12-15 | **Plan**: [plan.md](./plan.md)

The stack is fixed by the constitution's Technology Baseline, so it is not re-evaluated here. This file covers the decisions that came out of the spec clarifications. No open "NEEDS CLARIFICATION" items remain.

## R1. Language redirect at `/`
- **Decision**: `proxy.ts` handles `/` before next-intl: valid saved cookie → that locale, otherwise `/ar`. next-intl runs with `localeDetection: false`. The redirect is temporary (307) and `Cache-Control: no-store`.
- **Rationale**: next-intl's built-in detection reads both the cookie and `Accept-Language`, and turning it off turns off both. The spec needs only the saved choice. A cached or permanent redirect would pin visitors to the wrong language.
- **Cookie**: written only by `LanguageSwitch`, for one year, `Path=/`, `SameSite=Lax`. Opening an `/en` link does not count as a choice. Names differ per app (`dk-locale`, `dk-admin-locale`) because `localhost:3000` and `localhost:3001` share cookies.
- **Alternatives considered**: next-intl detection (uses the browser language); `localStorage` (the server cannot read it, so the page would flash).

## R2. One start command
- **Decision**: `scripts/dev.sh` starts SQL Server and Redis with `docker compose up -d --wait`, then runs `dotnet watch` and `pnpm -C frontend dev`, and stops both on Ctrl+C.
- **Rationale**: no extra dependency, live reload, normal editor debugging.
- **Alternatives considered**: all five services in Docker (slow rebuilds, rejected in clarification); .NET Aspire (another tool to learn, can be added later); `concurrently` (needs a root package only for this).
- **Limits**: the script needs bash, so Windows developers use WSL. The SQL Server image is amd64 only; Apple Silicon needs Rosetta installed on the Mac and enabled in Docker Desktop or Colima. Confirmed on 2026-12-15 that it exits at once under QEMU, the fallback when Rosetta is missing.

## R3. Migrations and seeding
- **Decision**: `DatabaseInitializer`, a hosted background service active only in Development, applies migrations and then runs registered `IDataSeeder`s by `Order`. It retries while the database is unreachable.
- **Rationale**: the spec requires the API to start without a database, so this work cannot block startup. Seeders registered through dependency injection let 002, 003 and 004 add data without editing 001 code.
- **Alternatives considered**: EF Core `UseSeeding` (one callback on the context, awkward for per-feature registration and injected services); `HasData` (puts data in migrations, poor fit for secrets such as the Owner password).
- **Production**: migrations are not applied by the API. How they run is decided with hosting, before 016.

## R4. Brand files
- **Decision**: Andrew exports these from Claude Design into `docs/brand/` before any task that shows the brand starts. The build copies them unchanged into `packages/ui/brand`.

| File | Used for |
|---|---|
| `logo-mark-transparent.png` | header, footer, favicon |
| `logo-full-on-pattern.png` | splash, about, social image |
| `logo-full-outlined.png` | campaign art only |
| `logo-mark-on-white.png` | light backgrounds that need a solid ground |
| `pattern-background.png` | hero and empty states |
| `Lemonada-Variable.woff2` | headings (weights 300–700) |
| `Rubik-Variable.woff2` | text (weights 300–900) |

- **Fonts**: both must include Arabic and Latin glyphs; check this when the files arrive. `design-tokens.css` is generated and must not be edited by hand, so the import step drops its `@font-face` rules and the app overrides the two font variables with the `next/font` ones.
- **Alternatives considered**: placeholders (rejected in clarification).

## R5. Gallery availability
- **Decision**: on in `next dev`; in production builds the route calls `notFound()` unless `ENABLE_GALLERY=true` at build time. Only the CI gallery test build sets it. The route has no `loading.tsx`, so the response status is a real 404.
- **Rationale**: tests need a production-like build, while release builds stay safe by default.
- **Alternatives considered**: `noindex` on a hidden address (still public); Storybook (a third app to maintain, and the spec asks for a page in each app).

## R6. Calling the API from server-side code
- **Decision**: keep `https://localhost:7001`. Trust the certificate with `dotnet dev-certs https --trust` and start the apps with Node's `--use-system-ca`, set by `dev.sh`.
- **Rationale**: browsers trust the development certificate through the system store, but Node uses its own list by default.
- **Alternatives considered**: `NODE_TLS_REJECT_UNAUTHORIZED=0` (turns off certificate checks, easy to leak into other environments).
