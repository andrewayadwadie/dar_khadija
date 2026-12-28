#!/usr/bin/env bash
# Looks for secrets in every commit of every branch (016 FR-008). The repository and the logs of its workflows are
# public, so what is found is named by its place and never shown.
# A finding that is no secret gets its fingerprint in .gitleaksignore, with the reason. A real secret is changed first:
# it stays in the history.
# Another repository can be given: ./scripts/check-secrets.sh path
set -euo pipefail
repository="$(realpath "${1:-"$(dirname "$0")/.."}")"
IMAGE="ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f"

if [ "$(git -C "$repository" rev-parse --is-shallow-repository)" != false ]; then
  echo "✗ Only a part of the history is here. Fetch all of it: git fetch --unshallow" >&2
  exit 1
fi

found=0
report="$(docker run --rm --network none --volume "$repository:/repo:ro" "$IMAGE" \
  git --redact --verbose --no-banner --no-color /repo 2>&1)" || found=$?
echo "$report"

# When git fails inside the container, gitleaks reads nothing and still ends without an error.
if grep --quiet ' ERR ' <<<"$report" || ! grep --quiet --extended-regexp ' [1-9][0-9]* commits scanned' <<<"$report"; then
  echo "✗ The history could not be read." >&2
  exit 1
fi
exit "$found"
