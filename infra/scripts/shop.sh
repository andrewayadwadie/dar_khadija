#!/usr/bin/env bash
# Closes and opens the shop (016 FR-011). No release and no restart is needed.
#   shop.sh close             everybody is asked for the shared password (user name: khadija)
#   shop.sh open              everybody may come in; refuses while something is still missing (admin can-open)
#   shop.sh password shop     sets the shared password of the closed shop
#   shop.sh password tools    sets the password that stands in front of the visits and the errors
# The password is asked for, or read from the standard input, and never shown.
. "$(dirname "$0")/lib.sh"

set_door() {
  local before
  before="$(cat "$DK_STATE/caddy/door.caddy" 2>/dev/null || true)"
  write_caddy door.caddy <<<"(door) {
	import $1
}"
  if ! message="$(reload_caddy)"; then
    [ -z "$before" ] || write_caddy door.caddy <<<"$before"
    fail "Caddy refuses it, and nothing has changed: $(tail -n 3 <<<"$message")"
  fi
}

case "${1:-} ${2:-}" in
  "close ")
    only_one
    set_door closed
    say "The shop is closed"
    ;;

  "open ")
    only_one
    colour="$(live_colour)"
    [ -n "$colour" ] || fail "Nothing is released yet."
    # Inside the copy that is live, so it reads the same settings.
    docker exec "dk-api-$colour" dotnet DarKhadija.Api.dll admin can-open || exit 1
    set_door open
    say "The shop is open"
    ;;

  "password shop" | "password tools")
    mkdir -p "$DK_STATE/caddy"
    chmod 755 "$DK_STATE" "$DK_STATE/caddy"
    [ ! -t 0 ] || read -r -s -p "New password for the $2: " password
    [ -t 0 ] || read -r password
    [ "${#password}" -ge 12 ] || fail "Use at least 12 characters."
    caddy="$(sed -n 's/^    image: \(caddy:.*\)$/\1/p' "$INFRA/data.compose.yml")"
    # Asks for it twice.
    hash="$(printf '%s\n%s\n' "$password" "$password" | docker run --rm --interactive --network none "$caddy" caddy hash-password 2>/dev/null | tail -n 1)"
    [ -n "$hash" ] || fail "Caddy made no hash of it."
    write_caddy "$2-password.caddy" <<<"khadija $hash"
    if [ -n "$(docker ps --quiet --filter name=^dk-caddy$)" ]; then
      message="$(reload_caddy)" || fail "Caddy refuses it: $(tail -n 3 <<<"$message")"
    fi
    say "The password is set"
    ;;

  *)
    sed -n '2,8p' "$0" | cut -c3-
    exit 2
    ;;
esac
