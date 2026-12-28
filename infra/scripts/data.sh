#!/usr/bin/env bash
# Starts everything that stays (data.compose.yml) and brings it to what the settings say: the shop's database with its two
# logins, the databases of the two tools and their accounts. setup.sh and restore.sh call it. It can run again at any time;
# a container is started anew only when something about it has changed, and then the shop is away for a moment.
#   data.sh               all of it
#   data.sh databases     only the databases, for restore.sh
. "$(dirname "$0")/lib.sh"

"$INFRA/scripts/settings.sh" || fail "Fill in the settings first."

# Caddy's four files, as they are before the first release and before the opening.
mkdir -p "$DK_STATE/caddy"
chmod 755 "$DK_STATE" "$DK_STATE/caddy"
[ -e "$DK_STATE/caddy/live.caddy" ] || write_caddy live.caddy <<<'(to) {
	# No release yet.
	respond 503
}'
[ -e "$DK_STATE/caddy/door.caddy" ] || write_caddy door.caddy <<<'(door) {
	import closed
}'
for file in shop-password.caddy tools-password.caddy; do
  [ -e "$DK_STATE/caddy/$file" ] || fail "There is no password yet. First: shop.sh password ${file%-password.caddy}"
done

say "Starting the databases"
data up --detach --wait sqlserver redis postgres
# Each database writes its backups into a folder of its own.
docker exec --user 0 dk-postgres sh -c 'cd /backup && mkdir -p sql redis postgres && chown 10001 sql && chown 999 redis && chown postgres postgres'

DK_OWNER_PASSWORD="$(setting DK_OWNER_PASSWORD)" DK_APP_PASSWORD="$(setting DK_APP_PASSWORD)" SHOP_DATABASE="$SHOP_DATABASE" \
  sql --env DK_OWNER_PASSWORD --env DK_APP_PASSWORD --env SHOP_DATABASE <"$INFRA/sql/shop.sql"

for tool in umami glitchtip; do
  secret="$(setting "${tool^^}_DATABASE_PASSWORD")"
  docker exec --interactive dk-postgres psql --username postgres --quiet --set ON_ERROR_STOP=1 >/dev/null <<END
SELECT 'CREATE ROLE $tool' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '$tool') \gexec
ALTER ROLE $tool LOGIN PASSWORD '$secret';
SELECT 'CREATE DATABASE $tool OWNER $tool' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '$tool') \gexec
END
done

[ "${1:-}" != databases ] || exit 0

# Pictures in the sizes that were asked for. Both copies of the shop use it, and nothing here does.
docker volume create dk-images >/dev/null

say "Starting Caddy and the two tools"
data up --detach --wait --remove-orphans

for name in ALERT_EMAIL GLITCHTIP_ADMIN_PASSWORD GLITCHTIP_KEY BACKUP_HEARTBEAT DRILL_HEARTBEAT \
  UMAMI_ADMIN_PASSWORD ANALYTICS_WEBSITE_ID SHOP_HOST; do
  export "$name=$(setting "$name")"
done
docker exec --interactive --env ALERT_EMAIL --env GLITCHTIP_ADMIN_PASSWORD --env GLITCHTIP_KEY --env BACKUP_HEARTBEAT \
  --env DRILL_HEARTBEAT dk-glitchtip python manage.py shell --verbosity 0 <"$INFRA/tools/glitchtip.py"
docker exec --interactive --env UMAMI_ADMIN_PASSWORD --env ANALYTICS_WEBSITE_ID --env SHOP_HOST dk-umami \
  node --input-type=module - <"$INFRA/tools/umami.mjs"

reload_caddy >/dev/null || fail "Caddy refuses its settings: $(reload_caddy | tail -n 3)"
say "Everything that stays is running"
