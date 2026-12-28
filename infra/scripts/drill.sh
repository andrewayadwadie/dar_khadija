#!/usr/bin/env bash
# Proves every week that the newest backup can be restored (016 SC-003): brings it back into a database server of its own,
# lets SQL Server look through it, compares how many rows there are, and writes down how long it took. The shop notices
# nothing of it. When it fails or stays away, GlitchTip sends an email (backup.sh).
. "$(dirname "$0")/lib.sh"
. "$(dirname "$0")/restic.sh"
started=$SECONDS

clean() { docker rm --force --volumes dk-drill >/dev/null 2>&1 || true; docker volume rm dk-drill >/dev/null 2>&1 || true; }
clean
trap clean EXIT

say "Restore test: fetching the newest backup"
restic_run -- check --quiet --read-data-subset=5%
restic_run --volume dk-drill:/restored -- restore latest:/backup/sql --target /restored --quiet

image="$(docker inspect --format '{{.Config.Image}}' dk-sqlserver)"
docker run --rm --user 0 --platform linux/amd64 --network none --volume dk-drill:/restored --entrypoint chown "$image" -R 10001 /restored
MSSQL_SA_PASSWORD="Dk1-$(openssl rand -hex 20)" docker run --detach --name dk-drill --platform linux/amd64 --network none --memory 3g \
  --env ACCEPT_EULA=Y --env MSSQL_PID=Express --env MSSQL_MEMORY_LIMIT_MB=2048 --env MSSQL_SA_PASSWORD \
  --volume dk-drill:/restored "$image" >/dev/null
export SQL_CONTAINER=dk-drill
for _ in $(seq 60); do
  ! sql -Q "SELECT 1" >/dev/null 2>&1 || break
  sleep 2
done

restore_shop /restored
say "Restore test: looking through it"
sql -Q "DBCC CHECKDB ([$SHOP_DATABASE]) WITH NO_INFOMSGS"

# rows.txt was written just before the backup. Orders are never deleted, so none may be missing; in other tables a few rows
# come and go, but none may have lost everything.
rows="$(sql_value "USE [$SHOP_DATABASE]; $ROW_COUNTS")"
docker exec dk-drill cat /restored/rows.txt | while read -r table expected; do
  found="$(awk -v table="$table" '$1 == table { print $2 }' <<<"$rows")"
  [ -n "$found" ] || fail "The table $table is missing."
  [ "$table" != Orders ] || [ "$found" -ge "$expected" ] || fail "Orders are missing: $found instead of $expected."
  [ "$found" -gt 0 ] || [ "$expected" -lt 20 ] || fail "The table $table is empty instead of having $expected rows."
done

touch "$DK_STATE/drill-ok"
say "Restore test: good, $((SECONDS - started)) seconds, $(awk '$1 == "Orders" { print $2 }' <<<"$rows") orders" | tee -a "$DK_STATE/drills"
