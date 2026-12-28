#!/usr/bin/env bash
# The whole life of the live server on this machine, with made-up settings and certificates (016 US4, SC-003, SC-004): sets
# it up, releases while visitors go on, fails on purpose, closes, opens, saves, loses everything and brings it back.
#   infra/test/rehearsal.sh           goes through all of it and takes everything away again
#   infra/test/rehearsal.sh --keep    leaves the server as it is at the end, or where it failed: https://shop.localhost
# It needs Linux with Docker, sudo, Node.js, the packages of frontend/, the Chromium of Playwright and the free ports 80 and
# 443. The containers and volumes are named as on the live server, so it refuses to run there.
set -euo pipefail
cd "$(dirname "$0")/../.."
[ ! -e /etc/dar-khadija ] && [ ! -e /opt/dar-khadija ] || { echo "✗ This is the live server. The rehearsal would delete it." >&2; exit 1; }

first=$(printf 'a%.0s' {1..40}) second=$(printf 'b%.0s' {1..40}) broken=$(printf 'c%.0s' {1..40}) silent=$(printf 'd%.0s' {1..40})
shop=https://shop.localhost admin=https://admin.localhost
images=localhost/dar-khadija
# An address that looks like one on the internet, because the shop fetches no pictures from private ones. It is only here.
storage=11.0.0.1
folder="$(mktemp --directory)"
export DK_SETTINGS="$folder/settings" DK_STATE="$folder/state" CERT_ISSUER=internal DK_DRAIN_SECONDS=5 DK_START_SECONDS=240
scripts=infra/scripts
door="$(openssl rand -hex 12)" tools="$(openssl rand -hex 12)" owner_password="$(openssl rand -hex 12)Aa1!"

title() { printf '\n%s  %s\n' "$(date +%T)" "$*"; }
check() {
  local what="$1"
  shift
  if "$@"; then echo "  ✓ $what"; else echo "  ✗ $what"; return 1; fi
}
# What the scripts say is only of interest when something fails.
quiet() { "$@" >>"$folder/log" 2>&1; }
# has <text> <command>: whether the command says it.
has() { grep -qF -- "$1" <<<"$("${@:2}" 2>&1)"; }

# clean [container that stays]
clean() {
  local names
  mapfile -t names < <(docker ps --all --format '{{.Names}}' --filter name=^dk- | grep -vx "${1:-}")
  [ "${#names[@]}" = 0 ] || docker rm --force --volumes "${names[@]}" >/dev/null
  mapfile -t names < <(docker volume ls --quiet --filter name=^dk-)
  [ "${#names[@]}" = 0 ] || docker volume rm --force "${names[@]}" >/dev/null
  docker network rm dk dk-outside >/dev/null 2>&1 || true
}
finish() {
  local code=$?
  trap - EXIT
  [ ! -e "$folder/traffic.pid" ] || kill "$(cat "$folder/traffic.pid")" 2>/dev/null || true
  if [ "$code" -ne 0 ]; then
    title "It failed. What the scripts said last:"
    tail -n 60 "$folder/log" || true
    for name in $(docker ps --all --format '{{.Names}}' --filter name=^dk-); do
      printf '\n--- %s\n' "$name"
      docker logs --tail 15 "$name" 2>&1 | cut -c 1-400
    done
  fi
  if [ "${keep:-}" != yes ]; then
    clean
    sudo ip address del "$storage/32" dev lo 2>/dev/null || true
    rm -rf "$folder"
  fi
  exit "$code"
}
[ "${1:-}" != --keep ] || keep=yes
clean
trap finish EXIT

# What a visitor gets. The certificates are Caddy's own, so nobody checks them.
code() { curl --silent --insecure --output /dev/null --write-out '%{http_code}' "$@"; }
headers() { curl --silent --insecure --output /dev/null --dump-header - "$@" | tr -d '\r' | tr '[:upper:]' '[:lower:]'; }
answers() { [ "$(code "${@:2}")" = "$1" ] || { echo "    $(code "${@:2}") instead of $1: ${*:2}"; return 1; }; }
says() { has "$1" headers "${@:2}" || { echo "    no \"$1\": ${*:2}"; return 1; }; }
inside=(--user "khadija:$door")
live_is() { [ "$(cat "$DK_STATE/live-release")" = "$1" ]; }
count() { docker exec dk-postgres psql --username postgres --tuples-only --no-align --dbname "$1" --command "$2"; }
# The scripts' own functions, for a look into the database.
sql_value() { bash -c '. infra/scripts/lib.sh; sql_value "$1"' _ "$1"; }
eventually() { for _ in $(seq 30); do ! "$@" || return 0; sleep 1; done; return 1; }
browser() {
  HOME_STOREFRONT_URL="$shop" DASHBOARD_URL="$admin" Seed__OwnerEmail=owner@example.com Seed__OwnerPassword="$owner_password" \
    REHEARSAL_FOLDER="$folder" REHEARSAL_DOOR="khadija:$door" frontend/node_modules/.bin/playwright test \
    --config frontend/playwright.rehearsal.config.ts "$@"
}

title "The images of two releases, and of two that cannot start"
build() {
  local name="$1" release="$2" which=(--file frontend/Dockerfile --target "$1")
  [ "$name" != api ] || which=(--file backend/Dockerfile)
  docker build --quiet "${which[@]}" --tag "$images/$name:$release" \
    --build-arg RELEASE="$release" --build-arg SITE_URL="$shop" --build-arg IMAGES_ADDRESS="http://$storage:9090/pictures" \
    --build-arg TURNSTILE_SITE_KEY=1x00000000000000000000AA . >/dev/null
}
build api "$first"
build storefront "$first"
build dashboard "$first"
build storefront "$second"
for name in api dashboard; do docker tag "$images/$name:$first" "$images/$name:$second"; done
for name in api storefront dashboard; do
  for release in "$broken" "$silent"; do docker tag "$images/$name:$second" "$images/$name:$release"; done
done
docker build --quiet --tag "$images/api:$broken" - >/dev/null <<<"FROM $images/api:$second
ENTRYPOINT [\"false\"]"
docker build --quiet --tag "$images/storefront:$silent" - >/dev/null <<<"FROM $images/storefront:$second
CMD [\"node\", \"--eval\", \"process.exit(1)\"]"

title "An empty machine"
sudo ip address add "$storage/32" dev lo 2>/dev/null || true
docker run --detach --name dk-storage --publish "$storage:9090:9090" \
  --env COM_ADOBE_TESTING_S3MOCK_STORE_INITIAL_BUCKETS=pictures,backups adobe/s3mock:4.12.4 >/dev/null
stops_for_settings() {
  local code=0
  $scripts/settings.sh >"$folder/empty" || code=$?
  [ "$code" = 3 ] && grep -q SHOP_HOST "$folder/empty" && ! grep -q PASSWORD_ "$folder/empty"
}
check "The settings are made, and the ones that are still empty are named" stops_for_settings
fill() { sed -i "s|^$1=.*|$1=$2|" "$DK_SETTINGS/shop.env"; }
while read -r name value; do fill "$name" "$value"; done <<END
SHOP_HOST shop.localhost
ADMIN_HOST admin.localhost
VISITS_HOST visits.localhost
ERRORS_HOST errors.localhost
ACME_EMAIL nobody@example.com
IMAGES $images
EMAIL_HOST mail.invalid
EMAIL_PORT 587
EMAIL_SECURITY StartTls
EMAIL_USER nobody
EMAIL_PASSWORD 'a\$b#c'
EMAIL_FROM Dar Khadija <shop@example.com>
ALERT_EMAIL alarm@example.com
PICTURES_ADDRESS http://$storage:9090/pictures
R2_ENDPOINT http://$storage:9090
R2_BUCKET pictures
R2_ACCESS_KEY key
R2_SECRET_KEY secret
TURNSTILE_SITE_KEY 1x00000000000000000000AA
TURNSTILE_SECRET_KEY nobody-asks-cloudflare
WHATSAPP_MODE Mailbox
WHATSAPP_MAILBOX codes@example.com
BACKUP_REPOSITORY s3:http://$storage:9090/backups
BACKUP_REGION us-east-1
BACKUP_ACCESS_KEY key
BACKUP_SECRET_KEY secret
END
cp "$DK_SETTINGS/secrets.env" "$folder/secrets"
check "Now it has all of them" quiet $scripts/settings.sh
check "The passwords that it made up stay" cmp -s "$DK_SETTINGS/secrets.env" "$folder/secrets"
$scripts/shop.sh password shop <<<"$door" >/dev/null
$scripts/shop.sh password tools <<<"$tools" >/dev/null
check "Caddy, the databases and the two tools start" quiet $scripts/data.sh
check "Nothing is there yet" answers 503 "${inside[@]}" "$shop/ar"
check "It can run a second time" quiet $scripts/data.sh

both_tools_ask() {
  local tool
  for tool in visits errors; do
    answers 401 "https://$tool.localhost/" && answers 200 --location --cookie "$folder/cookies-$tool" --cookie-jar "$folder/cookies-$tool" \
      --user "khadija:$tools" "https://$tool.localhost/" && answers 200 --location --cookie "$folder/cookies-$tool" "https://$tool.localhost/" || return 1
  done
}
check "The two tools ask for their password once" both_tools_ask
no_registration() { has '"enableUserRegistration": false' curl --silent --insecure --user "khadija:$tools" https://errors.localhost/api/settings/; }
check "Nobody can make an account in the error tracker" no_registration
no_default() { answers 401 --cookie "$folder/cookies-visits" --json '{"username":"admin","password":"umami"}' https://visits.localhost/api/auth/login; }
check "The well-known first password of the counter is gone" no_default

title "The first release"
check "It becomes live" quiet $scripts/release.sh "$first"
check "It is the one that was asked for" live_is "$first"
docker exec --env Seed__OwnerEmail=owner@example.com --env Seed__OwnerName=Owner --env Seed__OwnerPassword="$owner_password" \
  "dk-api-$(cat "$DK_STATE/live-colour")" dotnet DarKhadija.Api.dll admin create-owner >>"$folder/log" 2>&1
check "The dashboard fills the shop, pictures too" quiet browser demo-shop
curl --silent --insecure "${inside[@]}" "$shop/api/v1/products?pageSize=1" >"$folder/products"
# sed reads to the end, unlike head: with pipefail a pipe that is closed early counts as a failure.
product="$(grep -o '"slug":"[^"]*"' "$folder/products" | sed -n 1p | cut -d '"' -f 4)"
[ -n "$product" ] || { cat "$folder/products"; exit 1; }
category="$(sql_value "SELECT TOP 1 Slug FROM DarKhadija.dbo.Categories WHERE IsActive = 1 ORDER BY Id")"
page="$(curl --silent --insecure "${inside[@]}" "$shop/ar/p/$product")"
script="$(grep -o '/_next/static/[^"?\\]*\.js' <<<"$page" | sed -n 1p)"
picture="$(grep -o '/_next/image?url=[^" ]*' <<<"$page" | sed -n '1s/&amp;/\&/gp')"
[ -n "$category" ] && [ -n "$script" ] && [ -n "$picture" ] || { echo "category $category, script $script, picture $picture"; exit 1; }

title "The closed shop"
# Every kind of address that the shop has.
addresses=(/ /ar /en "/ar/c/$category" "/ar/p/$product" /ar/search /ar/checkout /ar/account /sitemap.xml /robots.txt
  "$script" "$picture" /icon.svg /api/v1/home /api/v1/cart /visits "/ar/p/$product?_rsc=1" /not-there)
all_ask() {
  local address
  for address in "${addresses[@]}"; do
    answers 401 "$shop$address" && says "x-robots-tag: noindex" "$shop$address" && says "cache-control: private, no-store" "$shop$address" || return 1
    [ "$(curl --silent --insecure "$shop$address" | wc -c)" = 0 ] || { echo "    not empty: $address"; return 1; }
  done
}
check "All ${#addresses[@]} kinds of address ask for the password, and say nothing else" all_ask
check "Its password opens it" answers 200 "${inside[@]}" "$shop/ar"
no_copies() { says "cache-control: private, no-store" "${inside[@]}" "$shop$script" && says "cache-control: private, no-store" "${inside[@]}" "$shop/ar"; }
check "Nobody may keep a copy, also of a script and with the password" no_copies
check "The check from outside comes through" answers 200 "$shop/health"
check "So does Meta" answers 403 "$shop/api/v1/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=no&hub.challenge=1"
check "The dashboard has its own sign-in" answers 200 "$admin/ar/login"
never() { answers 404 "${inside[@]}" "$shop/api/v1/admin/auth/me" && answers 404 "${inside[@]}" --request POST "$shop/api/revalidate"; }
check "The admin's part is not at the shop's address" never
check "http leads to https" answers 308 http://shop.localhost/ar
check "www leads to the shop" says "location: $shop/ar" https://www.shop.localhost/ar

title "A release while visitors go on"
check "A picture is made smaller" answers 200 "${inside[@]}" "$shop$picture"
small_pictures() { docker run --rm --volume dk-images:/images --entrypoint sh caddy:2.11.9-alpine -c 'cd /images && find . -type f | sort'; }
small_pictures >"$folder/pictures"
REHEARSAL_CATEGORY="/ar/c/$category" REHEARSAL_PRODUCT="/ar/p/$product" browser rehearsal --grep "before a release" >"$folder/browser" 2>&1 &
browser_pid=$!
for _ in $(seq 60); do
  if [ -e "$folder/opened" ] || ! kill -0 "$browser_pid" 2>/dev/null; then break; fi
  sleep 1
done
NODE_TLS_REJECT_UNAUTHORIZED=0 node --no-warnings infra/test/traffic.mjs "$folder/traffic" "khadija:$door" "$shop/ar" "$shop/en" "$shop/ar/c/$category" \
  "$shop/ar/p/$product" "$shop/api/v1/home" "$shop$script" "$shop$picture" "$admin/ar/login" &
echo $! >"$folder/traffic.pid"
sleep 3
in_static() { docker run --rm --volume dk-static:/static --workdir /static/storefront/_next/static --entrypoint sh caddy:2.11.9-alpine -c "$1"; }
now=$(date +%s)
in_static "touch -d @$((now - 15 * 86400)) old.js && touch -d @$((now - 13 * 86400)) newer.js"
check "The second release becomes live" quiet $scripts/release.sh "$second"
touch "$folder/released"
sleep 3
kill "$(cat "$folder/traffic.pid")"
wait "$(cat "$folder/traffic.pid")" || true
rm "$folder/traffic.pid"
no_gap() { head -n 1 "$folder/traffic" | sed 's/^/    /'; grep -q '"failures":0}' "$folder/traffic" || { sed -n '2,$p' "$folder/traffic"; return 1; }; }
check "No visitor noticed" no_gap
wait_for_browser() { wait "$browser_pid" || { cat "$folder/browser"; return 1; }; }
check "A page that was open before finds its scripts, its filters and its bag" wait_for_browser
new_release() { live_is "$second" && has "data-dpl-id=\"$second\"" curl --silent --insecure "${inside[@]}" "$shop/ar"; }
check "Visitors get the new release" new_release
old_scripts() {
  local file
  docker run --rm --entrypoint sh "$images/storefront:$first" -c 'cd apps/storefront/.next/static && find . -type f' | cut -c 3- >"$folder/files"
  docker run --rm --entrypoint sh "$images/storefront:$second" -c 'cd apps/storefront/.next/static && find . -type f' | cut -c 3- | sort >"$folder/newer"
  sort "$folder/files" | comm -23 - "$folder/newer" >"$folder/only-old"
  [ -s "$folder/only-old" ] || { echo "    Both releases have the same files, so this proves nothing."; return 1; }
  while read -r file; do answers 200 "${inside[@]}" "$shop/_next/static/$file" || return 1; done <"$folder/only-old"
  echo "    $(wc -l <"$folder/only-old") files that only the first release has"
}
check "The files of the first one are still there" old_scripts
check "What nobody released for 14 days is gone" in_static '[ ! -e old.js ] && [ -e newer.js ]'
same_pictures() {
  [ -s "$folder/pictures" ] && [ -z "$(small_pictures | comm -23 "$folder/pictures" -)" ] && says "x-nextjs-cache: hit" "${inside[@]}" "$shop$picture"
}
check "The smaller pictures too" same_pictures

title "Releases that fail"
changes_nothing() {
  local before
  before="$(cat "$DK_STATE/caddy/live.caddy" "$DK_STATE/live-colour" "$DK_STATE/live-release")"
  ! quiet $scripts/release.sh "$1" || { echo "    It became live."; return 1; }
  [ "$(cat "$DK_STATE/caddy/live.caddy" "$DK_STATE/live-colour" "$DK_STATE/live-release")" = "$before" ] && answers 200 "${inside[@]}" "$shop/ar"
}
check "Tables that cannot be changed leave everything as it is" changes_nothing "$broken"
silent_copy() { DK_START_SECONDS=60 changes_nothing "$silent"; }
check "So does a copy that does not start" silent_copy
unknown() { ! quiet $scripts/release.sh abc && ! quiet $scripts/release.sh "$(printf 'e%.0s' {1..40})" && live_is "$second"; }
check "So does a commit without images" unknown

title "Back to the older commit"
# As if the second one had changed the tables: the older one meets a change that it does not know.
sql_value "INSERT INTO DarKhadija.dbo.__EFMigrationsHistory VALUES ('20991231000000_Later', '11.0.0')" >/dev/null
check "It becomes live, also with newer tables" quiet $scripts/release.sh "$first"
check "Visitors get it" live_is "$first"

title "The opening"
refused() { ! $scripts/shop.sh open >"$folder/refused" 2>&1 && sed 's/^/    /' "$folder/refused" && answers 401 "$shop/ar"; }
check "It is refused as long as something is missing" refused
quiet browser rehearsal --grep "pages of the law"
while read -r name value; do fill "$name" "$value"; done <<END
WHATSAPP_MODE Meta
WHATSAPP_PHONE_NUMBER_ID 1
WHATSAPP_ACCESS_TOKEN token
WHATSAPP_OTP_TEMPLATE code
WHATSAPP_PHONE_CHANGED_TEMPLATE changed
WHATSAPP_APP_SECRET secret
WHATSAPP_VERIFY_TOKEN verify
END
check "Releasing reads the new settings" quiet $scripts/release.sh "$second"
check "Now it opens" $scripts/shop.sh open
is_open() { answers 200 "$shop/ar" && ! says "x-robots-tag" "$shop/ar" >/dev/null && says "cache-control: public, max-age=31536000, immutable" "$shop$script"; }
check "Everybody may come in, search engines too, and keep the scripts" is_open
closes() { quiet $scripts/shop.sh close && answers 401 "$shop/ar" && quiet $scripts/shop.sh open && answers 200 "$shop/ar"; }
check "It closes and opens again without a release" closes

title "Who the visitors are"
docker network create --subnet 172.31.99.0/24 dk-outside >/dev/null
docker network connect dk-outside dk-caddy
caddy="$(docker inspect --format '{{(index .NetworkSettings.Networks "dk-outside").IPAddress}}' dk-caddy)"
visitor() {
  docker run --rm --interactive --network dk-outside --ip "$1" --env EMAIL=owner@example.com --env PASSWORD="$owner_password" \
    node:26.15.1-slim node --input-type=module - "$caddy" admin.localhost <infra/test/visitor.mjs
}
own_addresses() { local address; for address in 172.31.99.41 172.31.99.42; do [ "$(visitor "$address")" = "$address" ] || { visitor "$address"; return 1; }; done; }
check "Two visitors have two addresses, whatever they claim" own_addresses
docker network disconnect dk-outside dk-caddy

title "Visits and errors"
agent=(--user-agent "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36")
website="$(sed -n 's/^ANALYTICS_WEBSITE_ID=//p' "$DK_SETTINGS/secrets.env")"
visits="$(count umami "SELECT COUNT(*) FROM website_event")"
answers 200 "${agent[@]}" --json "{\"type\":\"event\",\"payload\":{\"website\":\"$website\",\"hostname\":\"shop.localhost\",\"language\":\"ar\",\"screen\":\"390x844\",\"url\":\"/ar\"}}" "$shop/visits"
more_visits() { [ "$(count umami "SELECT COUNT(*) FROM website_event")" -gt "$visits" ]; }
check "A visit is counted" eventually more_visits
answers 204 "${agent[@]}" --json "{\"app\":\"Storefront\",\"kind\":\"Script\",\"message\":\"TypeError: rehearsal\",\"stack\":null,\"page\":\"/ar\",\"release\":\"$second\"}" "$shop/api/v1/problems"
an_issue() { [ "$(count glitchtip "SELECT COUNT(*) FROM issue_events_issue")" -gt 0 ]; }
check "An error arrives at the error tracker" eventually an_issue
no_words() { answers 200 "$shop/ar/search?q=secretword" && ! has secretword docker logs dk-caddy; }
check "Caddy's log has no words of a shopper" no_words

title "Everything is lost"
subscribe() { answers 204 --json "{\"phone\":\"$1\",\"locale\":\"ar\"}" "$shop/api/v1/newsletter"; }
subscribers() { sql_value "SELECT COUNT(*) FROM DarKhadija.dbo.NewsletterSubscribers"; }
subscribe 01012345678
check "A full backup" quiet $scripts/backup.sh full
subscribe 01112345678
piece="$(sql_value "SELECT MIN(Id) FROM DarKhadija.dbo.Products")"
answers 204 --request PUT --cookie-jar "$folder/guest" "$shop/api/v1/favorites/$piece"
check "What came after it is in the next hour's" quiet $scripts/backup.sh hourly
for name in REPOSITORY REGION ACCESS_KEY SECRET_KEY PASSWORD; do
  export "BACKUP_$name=$(sed -n "s/^BACKUP_$name=//p" "$DK_SETTINGS/shop.env" "$DK_SETTINGS/secrets.env")"
done
cp -R "$DK_SETTINGS" "$folder/settings-before"
check "They can be listed" has hourly $scripts/restore.sh --list
clean dk-storage
rm -rf "$DK_SETTINGS" "$DK_STATE"
check "A new server has other settings, and none that opens the backups" stops_for_settings
began=$SECONDS
check "The settings of the backups bring it back" quiet $scripts/restore.sh
unset BACKUP_REPOSITORY BACKUP_REGION BACKUP_ACCESS_KEY BACKUP_SECRET_KEY BACKUP_PASSWORD
same_settings() { diff -rq --exclude=before-restore "$DK_SETTINGS" "$folder/settings-before"; }
check "The settings are the old ones" same_settings
check "The release that was live becomes live" quiet $scripts/release.sh "$second"
echo "    It took $((SECONDS - began)) seconds"
check "The shop is as open as before" answers 200 "$shop/ar/p/$product"
everything_back() {
  [ "$(subscribers)" = 2 ] && [ "$(count umami "SELECT COUNT(*) FROM website_event")" -gt "$visits" ] && an_issue \
    && has "\"id\":$piece," curl --silent --insecure --cookie "$folder/guest" "$shop/api/v1/favorites"
}
check "What came after the full backup is there, a guest's list, the visits and the errors too" everything_back
check "Backups go on" quiet $scripts/backup.sh hourly
drill() { quiet $scripts/drill.sh && sed 's/^/    /' "$DK_STATE/drills"; }
check "The restore test succeeds" drill
check "It tells the error tracker" quiet $scripts/backup.sh hourly

title "The key of the workflows"
only_three_words() {
  local words
  for words in "" bash "release" "release abc" "release $first; id" "open now" "close; id" "\$(id)" "password shop" "release $first"; do
    ! $scripts/remote.sh "$words" </dev/null >"$folder/remote" 2>&1 || { echo "    It accepted: $words"; return 1; }
    ! grep -q "uid=" "$folder/remote" || { echo "    It ran: $words"; return 1; }
  done
}
check "It knows three words, and a commit has to be in main" only_three_words
remote_door() { quiet $scripts/remote.sh close && answers 401 "$shop/ar" && quiet $scripts/remote.sh open && answers 200 "$shop/ar"; }
check "It closes and opens the shop" remote_door

title "The rehearsal went well, after $((SECONDS / 60)) minutes"
if [ "${keep:-}" = yes ]; then
  echo "User khadija, password of the closed shop: $door, of the tools: $tools. Owner: owner@example.com, $owner_password"
  echo "export DK_SETTINGS=$DK_SETTINGS DK_STATE=$DK_STATE CERT_ISSUER=internal"
fi
