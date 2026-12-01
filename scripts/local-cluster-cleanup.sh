#!/usr/bin/env bash
#
# List (and optionally delete) orbitjob-* kind clusters that are not part of the
# canonical local set. Dry-run by default: pass --yes to delete.
set -euo pipefail

readonly ALLOWED=(orbitjob-dev orbitjob-verify orbitjob-console-e2e)

apply=0
case "${1:-}" in
    --yes) apply=1 ;;
    "") ;;
    *) echo "usage: $0 [--yes]" >&2; exit 2 ;;
esac

command -v kind >/dev/null || { echo "kind not found" >&2; exit 1; }

clusters=$(kind get clusters | grep -E '^orbitjob-' || true)
if [[ -z $clusters ]]; then
    echo "no orbitjob-* kind clusters found"
    exit 0
fi

now=$(date +%s)
found=0
for name in $clusters; do
    skip=0
    for allowed in "${ALLOWED[@]}"; do
        [[ $name == "$allowed" ]] && skip=1
    done
    if ((skip)); then
        echo "keep   $name (canonical)"
        continue
    fi

    found=1
    node="${name}-control-plane"
    created=$(docker inspect -f '{{.Created}}' "$node" 2>/dev/null || true)
    age="unknown"
    if [[ -n $created ]]; then
        stamp=${created%%.*}
        stamp=${stamp%Z}
        epoch=$(date -j -f "%Y-%m-%dT%H:%M:%S" "$stamp" +%s 2>/dev/null ||
            date -d "$stamp" +%s 2>/dev/null || true)
        if [[ -n $epoch ]]; then
            age="$(( (now - epoch) / 3600 ))h"
        fi
    fi

    if ((apply)); then
        echo "delete $name (age $age)"
        kind delete cluster --name "$name"
    else
        echo "stale  $name (age $age) -> kind delete cluster --name $name"
    fi
done

if ((found == 0)); then
    echo "no stale orbitjob-* clusters"
elif ((apply == 0)); then
    echo
    echo "dry-run only; re-run with --yes to delete the stale clusters"
fi
