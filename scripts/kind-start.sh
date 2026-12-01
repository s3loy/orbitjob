#!/usr/bin/env bash
#
# Start a stopped kind cluster one node at a time. Starting the control plane
# first and waiting for the API server avoids the thundering herd that happens
# when Docker restarts every node container at once.
set -euo pipefail

cluster=${1:?usage: kind-start.sh <cluster>}
command -v kind >/dev/null || { echo "kind not found" >&2; exit 1; }
command -v docker >/dev/null || { echo "docker not found" >&2; exit 1; }
command -v kubectl >/dev/null || { echo "kubectl not found" >&2; exit 1; }

nodes=$(kind get nodes --name "$cluster")
control=$(grep -- '-control-plane$' <<<"$nodes" || true)
workers=$(grep -v -- '-control-plane$' <<<"$nodes" || true)
[[ -n $control ]] || { echo "control-plane node not found for $cluster" >&2; exit 1; }

echo "starting $control"
docker start "$control" >/dev/null

kubeconfig=$(mktemp "${TMPDIR:-/tmp}/orbitjob-kind.XXXXXXXX")
trap 'rm -f -- "$kubeconfig"' EXIT

ready=0
for _ in $(seq 1 60); do
    if kind get kubeconfig --name "$cluster" >"$kubeconfig" 2>/dev/null &&
        KUBECONFIG="$kubeconfig" kubectl get --raw=/healthz >/dev/null 2>&1; then
        ready=1
        break
    fi
    sleep 2
done
((ready)) || { echo "apiserver did not become ready for $cluster" >&2; exit 1; }

for worker in $workers; do
    echo "starting $worker"
    docker start "$worker" >/dev/null
done

KUBECONFIG="$kubeconfig" kubectl wait --for=condition=Ready nodes --all --timeout=300s
KUBECONFIG="$kubeconfig" kubectl get nodes
