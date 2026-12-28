#!/usr/bin/env bash
# Saves the shop away from the server, encrypted (016 FR-007). At worst one hour of orders is lost.
#   backup.sh hourly     what has changed in the shop's database since the last full backup, guests' bags and the settings
#   backup.sh full       all of the shop's database, the databases of the two tools too, and takes away what is too old
# The timers in systemd/ start it. When it stays away for two hours, GlitchTip sends an email.
. "$(dirname "$0")/lib.sh"
. "$(dirname "$0")/restic.sh"

kind="${1:-}"
[ "$kind" = hourly ] || [ "$kind" = full ] || fail "hourly or full?"
exec 8>"$DK_STATE/backup.lock"
flock --wait 1800 8 || fail "The backup before this one is still at work."

in_backup() { docker exec "dk-$1" sh -c "$2"; }

# A new server has no full backup that a differential one could belong to.
if [ "$kind" = hourly ] && ! in_backup sqlserver '[ -e /backup/sql/full.bak ]'; then
  kind=full
fi

say "Backup: $kind"
in_backup sqlserver 'rm -f /backup/sql/*.new'
sql_value "USE [$SHOP_DATABASE]; $ROW_COUNTS" | docker exec --interactive dk-sqlserver sh -c 'cat >/backup/sql/rows.new'
if [ "$kind" = full ]; then
  file=full how=INIT
else
  file=diff how="INIT, DIFFERENTIAL"
fi
sql -Q "BACKUP DATABASE [$SHOP_DATABASE] TO DISK = N'/backup/sql/$file.new' WITH FORMAT, CHECKSUM, $how"
sql -Q "RESTORE VERIFYONLY FROM DISK = N'/backup/sql/$file.new' WITH CHECKSUM"
# An old differential one does not fit the new full one.
[ "$kind" = hourly ] || in_backup sqlserver 'rm -f /backup/sql/diff.bak'
in_backup sqlserver "cd /backup/sql && mv $file.new $file.bak && mv rows.new rows.txt"

in_backup redis 'cd /backup/redis && redis-cli --rdb dump.new >/dev/null 2>&1 && mv dump.new dump.rdb'
if [ "$kind" = full ]; then
  for tool in umami glitchtip; do
    docker exec --user postgres dk-postgres sh -c "cd /backup/postgres && pg_dump --format=custom --file=$tool.new $tool && mv $tool.new $tool.dump"
  done
fi

# 10: there is nothing at this address yet.
found=0
restic_run -- cat config >/dev/null 2>&1 || found=$?
[ "$found" -ne 10 ] || restic_run -- init
restic_run --volume dk-backup:/backup:ro --volume "$DK_SETTINGS:/settings:ro" --volume "$DK_STATE:/state:ro" \
  -- backup --quiet --host dar-khadija --tag "$kind" /backup /settings /state
if [ "$kind" = full ]; then
  restic_run -- forget --quiet --group-by host --keep-hourly 24 --keep-daily 14 --prune
fi

heartbeat BACKUP_HEARTBEAT
# The restore test runs once a week. As long as the last good one is not older than 8 days, all is well with it too.
if [ -n "$(find "$DK_STATE/drill-ok" -mtime -8 2>/dev/null)" ]; then
  heartbeat DRILL_HEARTBEAT
fi
say "The backup is away"
