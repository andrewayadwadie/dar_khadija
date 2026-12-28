#!/usr/bin/env bash
# The only thing that the key of the workflows may do on the server (setup.sh): release a commit of main, open and close.
# Their log is public, so it gets the steps and nothing else; the rest is in the journal: journalctl -t dar-khadija
# The words come from outside. Only the three below are known, and nothing of them is ever run as a command.
. "$(dirname "$0")/lib.sh"
# One stream for all that is said. The workflow throws the other one away, because SSH names the server in it.
exec 2>&1

read -r word commit rest <<<"${1:-}"
[ -z "$rest" ] || fail "Too many words."
repository="$INFRA/.."

journal() { systemd-cat --identifier=dar-khadija; }

case "$word" in
  release)
    [[ "$commit" =~ ^[0-9a-f]{40}$ ]] || fail "Which commit? All 40 characters of it."
    # The password of the registry for this one time, from the standard input. It ends with the workflow.
    read -r -t 10 token || token=""

    git -C "$repository" fetch --quiet origin main 2>&1 | journal || fail "The repository could not be read."
    git -C "$repository" merge-base --is-ancestor "$commit" origin/main 2>/dev/null || fail "This commit is not in main."
    # These scripts only move forward. An older commit is released with the newest of them.
    if git -C "$repository" merge-base --is-ancestor HEAD "$commit"; then
      git -C "$repository" checkout --quiet --detach "$commit" 2>&1 | journal
    fi

    DOCKER_CONFIG="$(mktemp --directory)"
    export DOCKER_CONFIG
    trap 'rm -rf "$DOCKER_CONFIG"' EXIT
    if [ -n "$token" ]; then
      images="$(setting IMAGES)"
      docker login --username token --password-stdin "${images%%/*}" <<<"$token" 2>&1 | journal \
        || fail "The registry refuses the workflow."
    fi

    exec 3>&1
    DK_PUBLIC=3 "$INFRA/scripts/release.sh" "$commit" > >(journal) 2>&1 \
      || fail "The release stopped there, and the shop goes on as before. Why: journalctl -t dar-khadija, on the server."
    ;;

  open | close)
    [ -z "$commit" ] || fail "Too many words."
    # What it says is meant to be read: no name and no address stands in it.
    "$INFRA/scripts/shop.sh" "$word"
    ;;

  *)
    fail "Only release, open and close."
    ;;
esac
