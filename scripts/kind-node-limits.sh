#!/usr/bin/env bash
#
# Put a cgroup ceiling on kind nodes and stop Docker from auto-starting every
# cluster at once after OrbStack/Docker restarts. Use the named cluster's start
# script (make kind-start) to bring it back one node at a time.
set -euo pipefail

cluster=${1:?usage: kind-node-limits.sh <cluster>}
command -v kind >/dev/null || { echo "kind not found" >&2; exit 1; }
command -v docker >/dev/null || { echo "docker not found" >&2; exit 1; }

nodes=$(kind get nodes --name "$cluster")
[[ -n $nodes ]] || { echo "no nodes found for cluster $cluster" >&2; exit 1; }

for node in $nodes; do
    if [[ $node == *-control-plane ]]; then
        docker update --cpu-shares 4096 --memory 3g --memory-swap 3g --memory-reservation 1536m --restart=no "$node" >/dev/null
        echo "limit $node cpu-shares=4096 memory=3g swap=3g restart=no"
    else
        docker update --cpu-shares 1024 --memory 2g --memory-swap 2g --memory-reservation 1g --restart=no "$node" >/dev/null
        echo "limit $node cpu-shares=1024 memory=2g swap=2g restart=no"
    fi
done
