# shellcheck shell=bash
# restic for backup.sh, restore.sh and drill.sh, read after lib.sh. It encrypts everything before it leaves the server.

# restic_run <options of docker run> -- <words for restic>
restic_run() {
  local options=()
  while [ "$1" != -- ]; do
    options+=("$1")
    shift
  done
  shift
  RESTIC_REPOSITORY="$(setting BACKUP_REPOSITORY)" RESTIC_PASSWORD="$(setting BACKUP_PASSWORD)" \
    AWS_ACCESS_KEY_ID="$(setting BACKUP_ACCESS_KEY)" AWS_SECRET_ACCESS_KEY="$(setting BACKUP_SECRET_KEY)" \
    AWS_DEFAULT_REGION="$(setting BACKUP_REGION)" \
    docker run --rm --hostname dar-khadija --network "${DK_BACKUP_NETWORK:-bridge}" \
    --env RESTIC_REPOSITORY --env RESTIC_PASSWORD --env AWS_ACCESS_KEY_ID --env AWS_SECRET_ACCESS_KEY \
    --env AWS_DEFAULT_REGION \
    --volume dk-restic:/root/.cache/restic "${options[@]}" "$RESTIC_IMAGE" "$@"
}

# shellcheck disable=SC2034 # For the scripts that read this.
# How many rows each table has, one table in a line. SQL Server keeps these numbers, so it takes no time.
ROW_COUNTS="SELECT CONCAT(t.name, ' ', SUM(p.rows)) FROM sys.tables t JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0, 1) GROUP BY t.name ORDER BY t.name"

# restore_shop <folder in the container>: the full backup, and the differential one on top when there is one.
restore_shop() {
  local folder="$1" more
  more="$(docker exec "${SQL_CONTAINER:-dk-sqlserver}" bash -c "[ ! -e '$folder/diff.bak' ] || echo yes")"
  sql -Q "RESTORE DATABASE [$SHOP_DATABASE] FROM DISK = N'$folder/full.bak' WITH REPLACE, CHECKSUM, $([ -n "$more" ] && echo NORECOVERY || echo RECOVERY)"
  [ -z "$more" ] || sql -Q "RESTORE DATABASE [$SHOP_DATABASE] FROM DISK = N'$folder/diff.bak' WITH CHECKSUM, RECOVERY"
}
