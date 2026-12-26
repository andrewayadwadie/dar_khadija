# Quickstart: Foundation

Run every command from the repository root.

## Prerequisites
- Docker with Compose, running, with at least 4 GB of memory for containers.
  - Apple Silicon: SQL Server has no ARM image and exits at once without Rosetta. Run `softwareupdate --install-rosetta`, then turn Rosetta on: in Docker Desktop under Settings → General, or for Colima by restarting it with `colima stop` and `colima start --vm-type vz --vz-rosetta`.
  - Colima does not include Compose: `brew install docker-compose`, then follow its note about `cliPluginsExtraDirs`.
- .NET 11 SDK, Node 26, pnpm
- bash (Windows: use WSL)

## One-time setup
Takes about 11 minutes with the tools above installed, mostly downloads (SQL Server alone is about 480 MB).

```bash
cp .env.example .env            # then set MSSQL_SA_PASSWORD to a strong password
API=backend/src/DarKhadija.Api
dotnet user-secrets set "ConnectionStrings:Database" "Server=localhost,1433;Database=DarKhadija;User Id=sa;Password=<same password>;TrustServerCertificate=True" --project $API
dotnet user-secrets set "ConnectionStrings:Redis" "localhost:6379" --project $API
dotnet user-secrets set "Seed:OwnerEmail" "<your email>" --project $API          # the first dashboard account
dotnet user-secrets set "Seed:OwnerPassword" "<at least 10 characters, not a common password>" --project $API
dotnet dev-certs https --trust
pnpm -C frontend install
pnpm -C frontend exec playwright install chromium   # only for the browser tests
```
If port 1433 or 6379 is already used, set `MSSQL_PORT` or `REDIS_PORT` in `.env` and the same port in the connection string. The test mailbox uses 1025 and 8025: change them with `MAILPIT_SMTP_PORT` and `MAILPIT_WEB_PORT`, and give the API the same SMTP port in `Email:Port`.

`.env` and user secrets are never committed. The first start creates the Owner from the two `Seed` secrets; changing them later does not change her account. To change a forgotten password, see [002's quickstart](../002-admin-auth-rbac/quickstart.md).

## Start everything
```bash
./scripts/dev.sh
```

| Service | Address |
|---|---|
| Storefront | http://localhost:3000 |
| Dashboard | http://localhost:3001 |
| API reference | https://localhost:7001/scalar |
| Health | https://localhost:7001/health |
| Test mailbox (014) | http://localhost:8025 |

Ctrl+C stops the API and both apps within a few seconds. `docker compose down` stops the database and cache and keeps the data; it also stops the test mailbox and empties it.

Every email of the API lands in the test mailbox and none reaches a real address.

## Check that it works

| # | Do this | Expect |
|---|---|---|
| 1 | Open `/health` within 2 minutes of starting | `Healthy` for `database` and `cache` |
| 2 | `docker compose stop sqlserver`, then open `/health` | 503 within about 5 seconds, `database` is `Unhealthy`, the API keeps running |
| | `docker compose start sqlserver`, then open `/health` again | `Healthy` within about 30 seconds, without restarting the API |
| 3 | Open the storefront in a private window with the browser set to English | Redirect to `/ar`, right-to-left |
| 4 | Switch to English, then open `/` | Redirect to `/en` |
| 5 | Choose dark at the bottom of the page, reload | Dark, with no light flash |
| 6 | Narrow the dashboard and open the menu | Sidebar drawer from the inline-start side |
| 7 | Open `/ar/gallery` in both apps | Every component, in both languages and themes |
| 8 | Turn on "reduce motion" and scroll the gallery | Fades only; nothing moves or turns |
| 9 | Stop `dev.sh`, run `pnpm -C frontend build`, then `pnpm -C frontend --filter @dar-khadija/storefront start` (or `dashboard`), open `/ar/gallery` | 404 |
| 10 | Stop and start `dev.sh` again | No migration or seeding errors, no duplicate data |

Exact behaviour: [web shell](./contracts/web-shell.md), [errors](./contracts/errors.md), [API](./contracts/openapi.yaml).

## After changing the API
```bash
pnpm -C frontend gen:api        # the API must be running
pnpm -C frontend typecheck
```
Commit the regenerated client; CI fails if it is out of date.

## Run the tests
```bash
dotnet test backend             # needs Docker (Testcontainers)
                                # or set TEST_SQL_CONNECTION and TEST_REDIS_CONNECTION to use running servers
pnpm -C frontend lint
pnpm -C frontend test
API_PROXY_TARGET=https://localhost:7001 pnpm -C frontend build && pnpm -C frontend e2e
pnpm -C frontend e2e:gallery   # builds with the gallery on, so run "build" again before "e2e"
```

The dashboard's sign-in tests use the real API, so start it before `e2e` with `Auth__AttemptsPerMinute=1000` (every test signs in from one address) and give `e2e` the Owner's account in `Seed__OwnerEmail` and `Seed__OwnerPassword`. Use a database for tests only: they change data. `DASHBOARD_PORT=3101` runs them beside a dashboard that is already open on 3001; the API must then also allow that address: `Cors__AdminOrigins__0=http://localhost:3101`.
