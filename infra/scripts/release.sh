#!/usr/bin/env bash
# Puts a commit live without a gap (016 FR-009): changes the tables, starts the copy that is idle, fills its pages, and only
# then leads the visitors to it. Until that moment nothing has changed for them, and every failure leaves it so.
#   release.sh <commit>     40 characters; an older one goes back to it, the one that is live reads the settings afresh
. "$(dirname "$0")/lib.sh"

release="${1:-}"
[[ "$release" =~ ^[0-9a-f]{40}$ ]] || fail "Which commit? All 40 characters of it."

# What everybody may read: remote.sh sends it into the public log of the workflow. The rest stays on the server.
step() {
  say "$1"
  [ -z "${DK_PUBLIC:-}" ] || echo "$1" >&"$DK_PUBLIC"
}

only_one 60
"$INFRA/scripts/settings.sh" || fail "Fill in the settings first."
images="$(setting IMAGES)"
old="$(live_colour)"
old_release="$(live_release)"
[ "$old" = blue ] && new=green || new=blue

step "1/5 Fetching the images and changing the tables"
for name in api storefront dashboard; do
  docker image inspect "$images/$name:$release" >/dev/null 2>&1 || docker pull --quiet "$images/$name:$release"
done
app "$new" "$release" run --rm --no-deps migrate || fail "The tables could not be changed. The shop goes on as before."

abandon() {
  trap - ERR
  say "What the new copy wrote last:"
  app "$new" "$release" logs --no-color --tail 40 || true
  app "$new" "$release" stop || true
  fail "$1 The shop goes on as before."
}
trap 'abandon "Line $LINENO failed."' ERR

step "2/5 Starting the new copy"
app "$new" "$release" up --detach --force-recreate --wait --wait-timeout "${DK_START_SECONDS:-120}" api storefront dashboard \
  || abandon "The new copy did not start."

step "3/5 Filling its pages"
docker exec "dk-storefront-$new" node scripts/warm.ts || abandon "The new copy shows no pages."

# Puts the script and style files of one release beside the others. A file that is there has the same content, because its
# name says so; it only counts as new again. One that is not there appears whole, since somebody may ask for it meanwhile.
keep_files() {
  local name
  for name in storefront dashboard; do
    docker run --rm --interactive --user 0 --network none --volume dk-static:/static --entrypoint bash \
      "$images/$name:$1" -euc '
        cd "/app/apps/$0/.next/static"
        to="/static/$0/_next/static"
        find . -type f | while read -r file; do
          if [ -e "$to/$file" ]; then
            touch "$to/$file"
          else
            mkdir -p "$to/$(dirname "$file")"
            cp "$file" "$to/$file.new"
            mv "$to/$file.new" "$to/$file"
          fi
        done' "$name"
  done
}

step "4/5 Leading the visitors to it"
# The one that goes now counts its 14 days from today, however long it was live.
if [ -n "$old_release" ] && docker image inspect "$images/storefront:$old_release" >/dev/null 2>&1; then
  keep_files "$old_release"
fi
keep_files "$release"

before="$(cat "$DK_STATE/caddy/live.caddy")"
write_caddy live.caddy <<<"# Written by release.sh.
(to) {
	reverse_proxy {args[0]}-$new:{args[1]} {
		import visitor
	}
}"
if ! message="$(reload_caddy)"; then
  write_caddy live.caddy <<<"$before"
  say "$(tail -n 3 <<<"$message")"
  abandon "Caddy refuses the new copy."
fi
trap - ERR
write_file "$DK_STATE/live-colour" <<<"$new"
write_file "$DK_STATE/live-release" <<<"$release"
echo "$release" >>"$DK_STATE/releases"

if [ -n "$old" ]; then
  step "5/5 Stopping the old copy"
  sleep "${DK_DRAIN_SECONDS:-30}"
  app "$old" "$old_release" stop
fi

# Files of releases that ended more than 14 days ago, and images of all but the last five.
docker run --rm --user 0 --network none --volume dk-static:/static --entrypoint find \
  "$images/storefront:$release" /static -type f -mtime +14 -delete
tac "$DK_STATE/releases" | awk '!seen[$0]++' | tail -n +6 | while read -r past; do
  for name in api storefront dashboard; do
    docker image rm "$images/$name:$past" >/dev/null 2>&1 || true
  done
done

# Caddy and the databases are never changed along the way: that can take the shop away for a moment.
while read -r service hash; do
  [ "$(docker inspect --format '{{index .Config.Labels "com.docker.compose.config-hash"}}' "dk-$service" 2>/dev/null)" = "$hash" ] \
    || step "Something about $service has changed with this release. Run setup.sh again at a quiet hour."
done < <(data config --hash '*')

step "The release is live"
