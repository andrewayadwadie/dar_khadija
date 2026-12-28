#!/usr/bin/env bash
# Fails when a NuGet package of the API, or one that it brings along, has a known hole that is high or critical, like
# "pnpm audit --audit-level high" does for the websites. Lesser ones are only listed. "dotnet list" finds them all, but
# always ends without an error.
# Another folder or project can be given: ./scripts/check-nuget.sh path
set -euo pipefail
project="$(realpath "${1:-"$(dirname "$0")/../backend"}")"

dotnet restore "$project" --verbosity quiet
report="$(dotnet list "$project" package --vulnerable --include-transitive --format json)"

# Such as an address of NuGet that did not answer: no holes found would then mean nothing.
if ! jq --exit-status '(.problems // []) == [] and (.projects | length) > 0' >/dev/null <<<"$report"; then
  echo "✗ The packages could not be checked:" >&2
  jq --raw-output '.problems[]?.text' <<<"$report" >&2
  exit 1
fi

holes="$(jq --raw-output '
  [.projects[].frameworks[]? | (.topLevelPackages[]?, .transitivePackages[]?)
    | . as $package | .vulnerabilities[]
    | "\(.severity)\t\($package.id) \($package.resolvedVersion)\t\(.advisoryurl)"]
  | unique[]' <<<"$report")"

if [ -z "$holes" ]; then
  echo "No package has a known hole."
  exit 0
fi
echo "$holes"
if grep --quiet --extended-regexp '^(High|Critical)' <<<"$holes"; then
  echo "✗ Update these packages, or the one that brings them along." >&2
  exit 1
fi
