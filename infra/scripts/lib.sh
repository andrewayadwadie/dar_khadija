# shellcheck shell=bash
# shellcheck disable=SC2034 # The names below are for the scripts that read this.
# What the scripts of the live server share. Read by them, never started.
set -euo pipefail
umask 077

INFRA="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# Settings with every password, and what the scripts remember. The rehearsal puts both somewhere else.
export DK_SETTINGS="${DK_SETTINGS:-/etc/dar-khadija}"
export DK_STATE="${DK_STATE:-/var/lib/dar-khadija}"
SHOP_DATABASE=DarKhadija
RESTIC_IMAGE=restic/restic:0.20.0

say() { echo "$(date '+%F %T') $*"; }

fail() {
  echo "✗ $*" >&2
  exit 1
}

# One setting out of the files, the way Docker Compose reads it: the last one counts, quotes around it do not belong to it.
setting() {
  local value
  value="$(sed -n "s/^$1=//p" "$DK_SETTINGS/shop.env" "$DK_SETTINGS/secrets.env" | tail -n 1)"
  case "$value" in
    \'*\') value="${value#\'}" value="${value%\'}" ;;
    \"*\") value="${value#\"}" value="${value%\"}" ;;
  esac
  printf '%s' "$value"
}

compose() {
  # GlitchTip has two switches where the API has one word.
  local security
  security="$(setting EMAIL_SECURITY)"
  GLITCHTIP_STARTTLS="$([ "$security" = StartTls ] && echo True || echo False)" \
    GLITCHTIP_TLS="$([ "$security" = Tls ] && echo True || echo False)" \
    docker compose --env-file "$DK_SETTINGS/shop.env" --env-file "$DK_SETTINGS/secrets.env" "$@"
}

data() { compose --file "$INFRA/data.compose.yml" "$@"; }

# app <colour> <commit> <words for Docker Compose>
app() {
  local colour="$1" release="$2"
  shift 2
  COLOUR="$colour" RELEASE="$release" compose --project-name "dk-$colour" --file "$INFRA/app.compose.yml" "$@"
}

# SQL as sa, with the password the container already has. Other names go along with --env. By number, because a container
# without a network (drill.sh) does not know the name localhost.
sql() {
  local names=()
  while [ "${1:-}" = --env ]; do
    names+=(--env "$2")
    shift 2
  done
  docker exec --interactive "${names[@]}" "${SQL_CONTAINER:-dk-sqlserver}" \
    bash -c 'SQLCMDPASSWORD="$MSSQL_SA_PASSWORD" exec /opt/mssql-tools18/bin/sqlcmd -S 127.0.0.1 -U sa -C -b -I -r 1 "$@"' sqlcmd "$@"
}

# One value, without headings and blanks.
sql_value() { sql -h -1 -W -Q "SET NOCOUNT ON; $1" | tr -d '\r'; }

# Which copy is live, and which commit it is. Both are empty before the first release.
live_colour() { cat "$DK_STATE/live-colour" 2>/dev/null || true; }
live_release() { cat "$DK_STATE/live-release" 2>/dev/null || true; }

# A file that others read appears whole or not at all.
write_file() {
  local file="$1"
  cat >"$file.new"
  mv "$file.new" "$file"
}

# Readable, because Caddy may be another user than the one who writes. No plain password stands in them.
write_caddy() {
  write_file "$DK_STATE/caddy/$1"
  chmod 644 "$DK_STATE/caddy/$1"
}

reload_caddy() { docker exec dk-caddy caddy reload --config /etc/dk/Caddyfile --adapter caddyfile 2>&1; }

# Tells GlitchTip that something worked. It sends an email when this stays away, so a failure here is not one of its own.
heartbeat() {
  docker exec dk-caddy wget -q -O /dev/null --post-data '' \
    "http://glitchtip:8000/api/0/organizations/dar-khadija/heartbeat_check/$(setting "$1")/" \
    || say "The error tracker could not be told: $1"
}

# Two scripts that change what is live never run at the same time. The second one waits for a while.
only_one() {
  exec 9>"$DK_STATE/lock"
  flock --wait "${1:-600}" 9 || fail "Another script is still at work. Try again later."
}
