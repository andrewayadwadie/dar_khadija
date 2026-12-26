#!/usr/bin/env bash
# Starts everything for local development: SQL Server, Redis and a test mailbox in Docker, then the API
# and both apps on this machine with live reload. Ctrl+C stops the API and the apps;
# the containers keep running. One-time setup: specs/001-foundation/quickstart.md
set -euo pipefail
cd "$(dirname "$0")/.."

API=backend/src/DarKhadija.Api
GUIDE="specs/001-foundation/quickstart.md"

problems=0
problem() {
  echo "✗ $1" >&2
  problems=1
}

has() { command -v "$1" >/dev/null 2>&1; }

stop_on_problems() {
  if [ "$problems" -ne 0 ]; then
    echo >&2
    echo "Fix the points above and try again. Full setup: $GUIDE" >&2
    exit 1
  fi
}

port_in_use() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

# --- Tools -------------------------------------------------------------------
if ! has dotnet; then
  problem ".NET SDK is missing. Install .NET 11: https://dotnet.microsoft.com/download"
elif ! dotnet --version >/dev/null 2>&1; then
  problem "This project needs the .NET 11 SDK. Installed: $(cd / && dotnet --version 2>/dev/null || echo none)"
fi

if ! has node; then
  problem "Node is missing. Install Node 26: https://nodejs.org"
elif [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 26 ]; then
  problem "Node 26 or newer is needed. Installed: $(node --version)"
fi

has openssl || problem "openssl is missing. It makes the key that the API and the storefront share."
has pnpm || problem "pnpm is missing. Install it: https://pnpm.io/installation"

if ! has docker; then
  problem "Docker is missing. Install Docker Desktop or a compatible tool."
elif ! docker info >/dev/null 2>&1; then
  problem "Docker is not running. Start it and try again."
elif ! docker compose version >/dev/null 2>&1; then
  problem "Docker Compose is missing. With Homebrew: brew install docker-compose (then follow its note about cliPluginsExtraDirs)."
fi
stop_on_problems

# --- One-time setup ----------------------------------------------------------
if [ ! -f .env ]; then
  problem ".env is missing. Run: cp .env.example .env   then set MSSQL_SA_PASSWORD in it."
elif ! grep -Eq '^MSSQL_SA_PASSWORD=.+' .env; then
  problem "MSSQL_SA_PASSWORD is empty in .env."
fi

[ -d frontend/node_modules ] || problem "Frontend packages are missing. Run: pnpm -C frontend install"

secrets="$(dotnet user-secrets list --project "$API" 2>/dev/null || true)"
for name in Database Redis; do
  variable="ConnectionStrings__$name"
  if [ -z "${!variable:-}" ] && ! grep -q "^ConnectionStrings:$name = " <<<"$secrets"; then
    problem "ConnectionStrings:$name is not set. See One-time setup in the guide."
  fi
done
for name in OwnerEmail OwnerPassword; do
  variable="Seed__$name"
  if [ -z "${!variable:-}" ] && ! grep -q "^Seed:$name = ." <<<"$secrets"; then
    problem "Seed:$name is not set, so there is no account to sign in to the dashboard with. See One-time setup in the guide."
  fi
done
unset secrets

if ! dotnet dev-certs https --check --trust >/dev/null 2>&1; then
  problem "The HTTPS development certificate is not trusted. Run: dotnet dev-certs https --trust"
fi

for port in 3000 3001 7001; do
  if port_in_use "$port"; then
    problem "Port $port is already in use. Is dev.sh running in another window?"
  fi
done
stop_on_problems

# --- Database, cache and test mailbox -----------------------------------------
echo "Starting SQL Server, Redis and the test mailbox…"
if ! docker compose up --detach --wait; then
  echo >&2
  echo "✗ The containers did not start. Common reasons:" >&2
  echo "  - Port already allocated: set MSSQL_PORT, REDIS_PORT, MAILPIT_SMTP_PORT or MAILPIT_WEB_PORT in .env. See One-time setup in $GUIDE" >&2
  echo "  - SQL Server exits at once on Apple Silicon: Rosetta is off. See Prerequisites in $GUIDE" >&2
  echo "  - Details: docker compose logs sqlserver" >&2
  exit 1
fi

# --- API and apps ------------------------------------------------------------
# Job control gives each one its own process group, so stopping it also stops its children.
set -m
pids=()

stop_all() {
  trap - EXIT
  trap '' INT TERM # A second Ctrl+C must not leave half of them running.
  local pid
  for pid in ${pids[@]+"${pids[@]}"}; do
    kill -TERM -- "-$pid" 2>/dev/null || true
  done
  # The API and the apps stop at once, but "dotnet watch" ignores the signal. Left alone, it
  # would start the API again after the next file change.
  for _ in {1..30}; do
    any_left || break
    sleep 0.1
  done
  for pid in ${pids[@]+"${pids[@]}"}; do
    kill -KILL -- "-$pid" 2>/dev/null || true
  done
  wait 2>/dev/null || true
}

any_left() {
  local pid
  for pid in ${pids[@]+"${pids[@]}"}; do
    if kill -0 -- "-$pid" 2>/dev/null; then return 0; fi
  done
  return 1
}
trap stop_all EXIT
trap 'stop_all; exit 0' INT TERM

# The API signs its calls to the storefront with it. A new one each time, known only to these programs.
revalidation_secret="$(openssl rand -hex 32)"

Storefront__RevalidationSecret="$revalidation_secret" \
  dotnet watch --non-interactive --project "$API" run --launch-profile https </dev/null &
pids+=($!)

# Node uses its own certificate list unless told to trust this machine's.
API_PROXY_TARGET=https://localhost:7001 API_URL=https://localhost:7001 \
  IMAGES_ADDRESS=https://localhost:7001/uploads REVALIDATION_SECRET="$revalidation_secret" \
  NODE_OPTIONS="${NODE_OPTIONS:-} --use-system-ca" pnpm -C frontend dev </dev/null &
pids+=($!)

mailbox="$(docker compose port mailpit 8025)"

cat <<TEXT

  Storefront     http://localhost:3000
  Dashboard      http://localhost:3001
  API reference  https://localhost:7001/scalar
  Health         https://localhost:7001/health
  Test mailbox   http://localhost:${mailbox##*:}

  Ctrl+C stops the API and both apps.

TEXT

while kill -0 "${pids[0]}" 2>/dev/null && kill -0 "${pids[1]}" 2>/dev/null; do
  sleep 1
done

echo "✗ One of the programs stopped, so the others are stopped too. The reason is above." >&2
exit 1
