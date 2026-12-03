#!/usr/bin/env bash
# Sourced by verify-install.sh in its isolated installation.
# shellcheck disable=SC2154
verify_failed_migration() {
  local version=$((expected_max + 1)) name revision job uid
  name=$(printf '%04d_fail' "$version")
  cp -R "$root/charts/orbitjob" "$workdir/chart"
  cp "$root/deploy/kind/fixtures/fail.up.sql" "$workdir/chart/migrations/$name.up.sql"
  revision=$(helm get metadata "$release" -n "$namespace" -o json |
    python3 -c 'import json, sys; print(json.load(sys.stdin)["revision"])')
  [[ $revision =~ ^[1-9][0-9]*$ ]] || { echo 'Cannot determine the next migration hook revision' >&2; return 1; }
  job="$release-migrate-$((revision + 1))"
  if helm upgrade "$release" "$workdir/chart" "${helm_args[@]}" --wait --wait-for-jobs --timeout 3m; then
    echo 'Failure migration unexpectedly succeeded' >&2
    return 1
  fi

  # An unrelated Helm error can also leave both the ledger and the probe untouched.
  kubectl -n "$namespace" wait --for=condition=Failed "job/$job" --timeout=1m
  uid=$(kubectl -n "$namespace" get job "$job" -o jsonpath='{.metadata.uid}')
  [[ -n $uid ]] || { echo "Missing UID for failed migration hook $job" >&2; return 1; }
  kubectl -n "$namespace" logs -l "batch.kubernetes.io/controller-uid=$uid" -c migrate --tail=-1 >"$workdir/failed-migration.log"
  if ! grep -Eq "apply migration ${name}: .*division by zero" "$workdir/failed-migration.log"; then
    echo "Failed hook $job did not report the injected division by zero in $name" >&2
    return 1
  fi
  assert_eq "$(psql_exec "SELECT count(*) FROM schema_migrations WHERE version=$version")" 0 \
    "failed migration $version is not recorded"
  assert_eq "$(psql_exec "SELECT to_regclass('public.failure_probe') IS NULL")" t \
    'failed migration rolled back its CREATE TABLE'
}
