#!/usr/bin/env bash
# Brings the shop back from the backups (016 SC-003), on a new server or after the data was lost.
#   restore.sh                      the newest backup; refuses when this server already has orders or customers
#   restore.sh --replace            the same, and what is there is thrown away
#   restore.sh [--replace] <id>     an older one, as "restore.sh --list" names it
# A new server knows none of the settings that open the backups, so it asks for them: BACKUP_REPOSITORY, BACKUP_REGION
# (Enter when there is none), BACKUP_ACCESS_KEY, BACKUP_SECRET_KEY and BACKUP_PASSWORD. All others are in the backup.
. "$(dirname "$0")/lib.sh"
. "$(dirname "$0")/restic.sh"
started=$SECONDS

replace="" snapshot=latest list=""
for word in "$@"; do
  case "$word" in
    --replace) replace=yes ;;
    --list) list=yes ;;
    -*) fail "Unknown: $word" ;;
    *) snapshot="$word" ;;
  esac
done
[[ "$snapshot" =~ ^(latest|[0-9a-f]{8,64})$ ]] || fail "That is not the name of a backup: $snapshot"

mkdir -p "$DK_SETTINGS" "$DK_STATE/caddy"
touch "$DK_SETTINGS/shop.env" "$DK_SETTINGS/secrets.env"
# setup.sh has made up a BACKUP_PASSWORD for a new server too, which opens nothing. So such a server is asked for all of them.
is_new=yes
[ -z "$(setting BACKUP_REPOSITORY)" ] || is_new=""
asked=()
for name in BACKUP_REPOSITORY BACKUP_REGION BACKUP_ACCESS_KEY BACKUP_SECRET_KEY BACKUP_PASSWORD; do
  value="${!name:-}"
  if [ -z "$value" ] && [ -z "$is_new" ]; then
    value="$(setting "$name")"
  elif [ -z "$value" ] && [ -t 0 ]; then
    read -r -s -p "$name: " value
    echo
  fi
  [ -n "$value" ] || [ "$name" = BACKUP_REGION ] || fail "Without $name nothing can be brought back."
  asked+=("$name=$value")
done
# Until the real settings are back, only these.
real="$DK_SETTINGS"
DK_SETTINGS="$(mktemp --directory)"
trap 'rm -rf "$DK_SETTINGS"' EXIT
printf '%s\n' "${asked[@]}" >"$DK_SETTINGS/secrets.env"
touch "$DK_SETTINGS/shop.env"

if [ -n "$list" ]; then
  restic_run -- snapshots
  exit
fi

only_one
if [ -z "$replace" ] && [ -n "$(docker ps --quiet --filter name=^dk-sqlserver$)" ]; then
  there="$(sql_value "IF OBJECT_ID('$SHOP_DATABASE.dbo.Orders') IS NULL SELECT 0 ELSE EXEC('SELECT (SELECT COUNT(*) FROM $SHOP_DATABASE.dbo.Orders) + (SELECT COUNT(*) FROM $SHOP_DATABASE.dbo.Customers)')")"
  [ "$there" = 0 ] || fail "This server has a shop with orders or customers. To throw them away: restore.sh --replace"
fi

say "Fetching the backup"
for colour in blue green; do
  docker stop "dk-storefront-$colour" "dk-dashboard-$colour" "dk-api-$colour" >/dev/null 2>&1 || true
done
restored="$(mktemp --directory)"
restic_run --volume "$restored:/restored" -- restore "$snapshot" --target /restored --quiet
# They come back with the owners that they had inside the containers.
docker run --rm --network none --volume "$restored:/restored" --entrypoint chown "$RESTIC_IMAGE" -R "$(id -u):$(id -g)" /restored
for file in shop.env secrets.env; do
  [ -s "$restored/settings/$file" ] || fail "There are no settings in this backup."
done
if [ -s "$real/shop.env" ]; then
  mkdir -p "$real/before-restore"
  mv "$real"/*.env "$real/before-restore/"
fi
cp "$restored"/settings/*.env "$real/"
rm -rf "$DK_SETTINGS"
trap 'rm -rf "$restored"' EXIT
DK_SETTINGS="$real"

# Closed or open and the two passwords as they were. No copy of the shop is live here yet.
for file in door.caddy shop-password.caddy tools-password.caddy; do
  write_caddy "$file" <"$restored/state/caddy/$file"
done
rm -f "$DK_STATE/caddy/live.caddy" "$DK_STATE/live-colour" "$DK_STATE/live-release"

"$INFRA/scripts/data.sh" databases
say "Restoring the shop's database"
docker exec dk-sqlserver mkdir -p /backup/sql/restore
for file in full.bak diff.bak; do
  [ ! -e "$restored/backup/sql/$file" ] \
    || docker exec --interactive dk-sqlserver sh -c "cat >/backup/sql/restore/$file" <"$restored/backup/sql/$file"
done
sql -Q "ALTER DATABASE [$SHOP_DATABASE] SET SINGLE_USER WITH ROLLBACK IMMEDIATE"
restore_shop /backup/sql/restore
sql -Q "ALTER DATABASE [$SHOP_DATABASE] SET MULTI_USER"
docker exec dk-sqlserver rm -rf /backup/sql/restore
# The next differential backup needs a full one of this server.
docker exec dk-sqlserver sh -c 'rm -f /backup/sql/*.bak'

say "Restoring guests' bags and the two tools"
data stop redis umami glitchtip >/dev/null
data run --rm --no-deps --interactive --no-TTY --entrypoint sh redis -c 'cat >/data/dump.rdb' <"$restored/backup/redis/dump.rdb"
for tool in umami glitchtip; do
  docker exec --interactive dk-postgres pg_restore --username postgres --dbname "$tool" --clean --if-exists --no-owner --role "$tool" \
    <"$restored/backup/postgres/$tool.dump"
done
"$INFRA/scripts/data.sh"

release="$(cat "$restored/state/live-release" 2>/dev/null || true)"
say "The data is back after $(((SECONDS - started) / 60)) minutes. The newest order: $(sql_value "SELECT COALESCE(MAX(Number), 'none') FROM $SHOP_DATABASE.dbo.Orders WHERE PlacedAt = (SELECT MAX(PlacedAt) FROM $SHOP_DATABASE.dbo.Orders)")"
[ -z "$release" ] || say "Now release the commit that was live: $release"
