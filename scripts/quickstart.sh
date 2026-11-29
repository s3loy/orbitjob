#!/usr/bin/env bash
#
# Installs OrbitJob on a disposable local kind cluster.
#
# Prerequisites: docker, kind, kubectl, helm, make, go, nc (netcat).
# Registry mirror profiles also require python3, checked by preflight.

set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
readonly PROJECT_ROOT
readonly CLUSTER_NAME="orbitjob-dev"
readonly KUBE_CONTEXT="kind-$CLUSTER_NAME"
readonly NAMESPACE="orbitjob-system"
readonly DB_NAMESPACE="${ORBITJOB_DB_NAMESPACE:-orbitjob}"
readonly RELEASE="orbitjob"
readonly TAG="dev"
# The single source for everything the chart reads: the dev tag, the Never
# pull policy, and the operator.namespaceTenants mapping. Comma-separated
# values must be changed there or with -f, never with --set.
readonly VALUES_FILE="deploy/kind/values-dev.yaml"

log() { printf '[quickstart] %s\n' "$*" >&2; }
ok() { printf '[quickstart] [OK] %s\n' "$*" >&2; }
die() { printf '[quickstart] [FAIL] %s\n' "$*" >&2; exit 1; }

check_prerequisites() {
    log "Step 1/6: checking prerequisites and installation state"
    local missing=() helm_version
    for cmd in docker kind kubectl helm make go nc; do
        command -v "$cmd" >/dev/null || missing+=("$cmd")
    done
    [[ ${#missing[@]} -eq 0 ]] || die "missing commands: ${missing[*]}"
    helm_version=$(helm version --short)
    [[ $helm_version == v4.* ]] || die "Helm 4 is required, found $helm_version"
    docker info >/dev/null 2>&1 || die "docker is not running"
    check_cluster_budget
    check_installation_state
    bash scripts/preflight-local.sh
    ok "prerequisites present"
}

check_cluster_budget() {
    local extra
    extra=$(kind get clusters | grep -E '^orbitjob-' | grep -vE '^(orbitjob-dev|orbitjob-verify|orbitjob-console-e2e)$' || true)
    [[ -z $extra ]] ||
        die "extra kind clusters detected: $(tr '\n' ' ' <<<"$extra"). Reuse $CLUSTER_NAME; run 'make kind-clean-stale' to list stale clusters (add ARGS=--yes to delete)."
}

check_installation_state() (
    local clusters config releases namespace state
    clusters=$(kind get clusters)
    if ! grep -Fxq -- "$CLUSTER_NAME" <<<"$clusters"; then
        return 0
    fi
    umask 077
    config=$(mktemp "${TMPDIR:-/tmp}/orbitjob-quickstart.XXXXXXXX")
    trap 'rm -f -- "$config"' EXIT
    kind get kubeconfig --name "$CLUSTER_NAME" > "$config"
    local -a kube=(kubectl --kubeconfig "$config" --context "$KUBE_CONTEXT")
    releases=$(helm list --kubeconfig "$config" --kube-context "$KUBE_CONTEXT" -n "$NAMESPACE" --short)
    [[ -z $releases ]] ||
        die "Helm state exists in $KUBE_CONTEXT/$NAMESPACE. Follow docs/operations/upgrading.md or docs/setup/installation.md#if-installation-fails."
    namespace=$("${kube[@]}" get namespace "$NAMESPACE" --ignore-not-found -o name)
    if [[ -n $namespace ]]; then
        state=$("${kube[@]}" -n "$NAMESPACE" get secret/orbitjob-database secret/bootstrap-api-key \
            pvc/data-orbitjob-log-archive-0 --ignore-not-found -o name)
        [[ -z $state ]] ||
            die "Installation credentials or archive storage already exist in $KUBE_CONTEXT/$NAMESPACE. Resume the reviewed installation with the same credentials and storage. See docs/setup/installation.md#if-installation-fails."
    fi
    namespace=$("${kube[@]}" get namespace "$DB_NAMESPACE" --ignore-not-found -o name)
    if [[ -n $namespace ]]; then
        state=$("${kube[@]}" -n "$DB_NAMESPACE" get deployment/orbitjob-postgres pvc/orbitjob-postgres \
            --ignore-not-found -o name)
        [[ -z $state ]] ||
            die "PostgreSQL already exists in $KUBE_CONTEXT/$DB_NAMESPACE. Follow the database and install steps in docs/local-deployment.md."
    fi
)

create_cluster() {
    log "Step 2/6: ensuring kind cluster $CLUSTER_NAME"
    make kind-up
    [[ $(kubectl config current-context) == "$KUBE_CONTEXT" ]] ||
        die "kind setup did not select $KUBE_CONTEXT"
    ok "kind cluster $CLUSTER_NAME ready"
}

prepare_database() {
    log "Step 3/6: preparing PostgreSQL and the installation Secret"
    ORBITJOB_NAMESPACE="$NAMESPACE" ORBITJOB_DB_NAMESPACE="$DB_NAMESPACE" make kind-db
    bash scripts/preflight-local.sh --cluster
    ok "database and installation Secret ready"
}

build_images() {
    log "Step 4/6: building images and loading them into kind"
    make docker-build TAG="$TAG"
    make kind-load TAG="$TAG"
    ok "images built and loaded"
}

install_chart() {
    log "Step 5/6: installing the chart"
    # The chart references images by the tag in the values file, and the
    # Never pull policy turns a mismatch with the TAG built above into pods
    # that can never start, so the two must be pinned together.
    grep -q "^[[:space:]]*imageTag:[[:space:]]*$TAG\$" "$PROJECT_ROOT/$VALUES_FILE" \
        || die "$VALUES_FILE does not set global.imageTag: $TAG (must match the tag the images were built with)"
    helm install "$RELEASE" ./charts/orbitjob \
        --kube-context "$KUBE_CONTEXT" \
        --namespace "$NAMESPACE" \
        -f "$VALUES_FILE" \
        --wait --wait-for-jobs --timeout=10m ||
        die "Helm install failed. Preserve its state and see docs/setup/installation.md#if-installation-fails."
    ok "release $RELEASE deployed from $VALUES_FILE"
}

report() {
    log "Step 6/6: opening instructions for the installed Console"
    printf '\nOrbitJob is running in namespace %s, Kubernetes context %s.\n' "$NAMESPACE" "$KUBE_CONTEXT"
    printf 'Run this command in each terminal that will use the release instructions.\n  export KUBE_CONTEXT=%s\n\n' "$KUBE_CONTEXT"
    helm get notes "$RELEASE" --kube-context "$KUBE_CONTEXT" --namespace "$NAMESPACE"
    ok "quickstart complete"
}

main() {
    cd "$PROJECT_ROOT"
    check_prerequisites
    create_cluster
    prepare_database
    build_images
    install_chart
    report
}

main "$@"
