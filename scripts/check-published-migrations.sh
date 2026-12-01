#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
# shellcheck source=deploy/kind/fixtures/published-release.env
. deploy/kind/fixtures/published-release.env
paths=$(git ls-tree -r --name-only "$published_revision" -- db/migrations)
count=0
while IFS= read -r path; do
  [[ $path == *.up.sql ]] || continue
  if ! git show "$published_revision:$path" | cmp -s - "$path"; then
    printf 'Published migration bytes differ from %s: %s\n' "$published_version" "$path" >&2
    exit 1
  fi
  count=$((count + 1))
done <<<"$paths"
if (( count == 0 )); then
  printf 'No forward migrations available in published source %s\n' "$published_revision" >&2
  exit 1
fi
printf 'Checked %d immutable migrations from %s\n' "$count" "$published_version"
