#!/usr/bin/env bash
# Brings the folder of settings up to date with env.example/: adds what is missing, with its sentence, and makes up the
# passwords nobody has to know. What is there stays as it is. Ends with 3 while the Owner still has something to fill in.
. "$(dirname "$0")/lib.sh"

mkdir -p "$DK_SETTINGS"
chmod 700 "$DK_SETTINGS"

# What the rules of the databases ask for: capital and small letters, a digit and a sign. Nothing that has a meaning in
# an address, a connection string or a shell.
password() { echo "Dk1-$(openssl rand -hex 20)"; }

make_up() {
  case "$1" in
    AUTH_*_KEY) openssl rand -base64 32 ;;
    ANALYTICS_WEBSITE_ID | *_HEARTBEAT) cat /proc/sys/kernel/random/uuid ;;
    GLITCHTIP_KEY) tr -d '-' </proc/sys/kernel/random/uuid ;;
    *_SECRET | TOOLS_COOKIE) openssl rand -hex 32 ;;
    *_PASSWORD) password ;;
    *) fail "Nobody said how to make up $1." ;;
  esac
}

touch "$DK_SETTINGS/shop.env" "$DK_SETTINGS/secrets.env"
chmod 600 "$DK_SETTINGS/shop.env" "$DK_SETTINGS/secrets.env"

empty=()
for name in shop.env secrets.env; do
  file="$DK_SETTINGS/$name"
  [ -s "$file" ] || sed '/^$/q' "$INFRA/env.example/$name" >"$file"

  sentence=""
  while IFS= read -r line; do
    case "$line" in
      '' | '# ---'*) sentence="" ;;
      '#'*) sentence+="$line"$'\n' ;;
      *=)
        key="${line%=}"
        if ! grep -q "^$key=" "$file"; then
          value=""
          [ "$name" = shop.env ] || value="$(make_up "$key")"
          printf '%s%s=%s\n' "$sentence" "$key" "$value" >>"$file"
        fi
        if [ -z "$(setting "$key")" ] && [[ "$sentence" != *"(may stay empty)"* ]]; then
          empty+=("$key")
        fi
        sentence=""
        ;;
    esac
  done <"$INFRA/env.example/$name"
done
[ -e "$DK_SETTINGS/api.env" ] || cp "$INFRA/env.example/api.env" "$DK_SETTINGS/api.env"
chmod 600 "$DK_SETTINGS/api.env"

if [ "${#empty[@]}" -gt 0 ]; then
  echo "These settings are still empty in $DK_SETTINGS/shop.env:"
  printf '  %s\n' "${empty[@]}"
  exit 3
fi
