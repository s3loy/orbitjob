#!/usr/bin/env bash
# Sourced by verify-install.sh after a new, dedicated cluster is created.
# shellcheck disable=SC2154
published_install() {
  bash "$root/scripts/check-published-migrations.sh"
  # shellcheck source=/dev/null
  . "$root/deploy/kind/fixtures/published-release.env"
  workdir=$(mktemp -d)
  git -C "$root" archive "$published_revision" charts/orbitjob | tar -xf - -C "$workdir"
  old_migrations=$(find "$workdir/charts/orbitjob/migrations" -name '*.up.sql' | wc -l | tr -d ' ')
  [[ $old_migrations =~ ^[1-9][0-9]*$ ]]
  helm install "$release" "$workdir/charts/orbitjob" -n "$namespace" \
    --set-string "operator.namespaceTenants=$upgrade_namespace=$upgrade_tenant" \
    --set-string "images.admin.tag=$published_version@sha256:$published_admin" \
    --set-string "images.scheduler.tag=$published_version@sha256:$published_scheduler" \
    --set-string "operator.image.tag=$published_version@sha256:$published_operator" \
    --set-string "images.migrate.tag=$published_version@sha256:$published_migrate" \
    --set-string "images.bootstrap.tag=$published_version@sha256:$published_bootstrap" \
    --wait --wait-for-jobs --timeout 8m
  assert_eq "$(psql_exec 'SELECT count(*) FROM schema_migrations')" "$old_migrations" 'published schema version count'
  psql_exec "SELECT version,name,checksum,applied_at FROM schema_migrations ORDER BY version" >"$workdir/published-ledger"
  namespace_uid=$(kubectl get namespace "$upgrade_namespace" -o jsonpath='{.metadata.uid}')
  [[ -n $namespace_uid ]]
  kubectl apply -f "$root/deploy/kind/fixtures/upgrade-job.yaml"
  local revision=
  for _ in $(seq 1 90); do
    revision=$(kubectl -n "$upgrade_namespace" get scheduledjob published-upgrade-history -o jsonpath='{.status.activeRevision}')
    if [[ $revision =~ ^[1-9][0-9]*$ ]]; then break; fi
    sleep 2
  done
  [[ $revision =~ ^[1-9][0-9]*$ ]]
  start_upgrade_api
  run_upgrade_job "$revision" upgrade-before >"$workdir/published-run.json"
  stop_upgrade_api

  # This fixture has no possible cron occurrence. Its single manual Run is
  # already terminal and no other client can submit through the private API.
  local component
  for component in admin-api scheduler operator; do
    kubectl -n "$namespace" scale "deployment/orbitjob-$component" --replicas=0
    kubectl -n "$namespace" wait --for=delete pod -l "app.kubernetes.io/name=orbitjob-$component" --timeout=3m
  done
  kubectl apply -f "$root/charts/orbitjob/crds"
}

start_upgrade_api() {
  local log="$workdir/port-forward-admin.log"
  kubectl port-forward -n "$namespace" service/orbitjob-admin-api :8080 >"$log" 2>&1 &
  port_forward_pid=$!
  for _ in $(seq 1 30); do
    kill -0 "$port_forward_pid" 2>/dev/null || break
    upgrade_port=$(sed -n 's/^Forwarding from 127\.0\.0\.1:\([0-9][0-9]*\) -> .*$/\1/p' "$log")
    if [[ -n $upgrade_port ]]; then return; fi
    sleep 1
  done
  cat "$log" >&2
  return 1
}

stop_upgrade_api() {
  kill "$port_forward_pid"
  wait "$port_forward_pid" 2>/dev/null || true
  port_forward_pid=
}

upgrade_api() {
  curl --silent --show-error --fail-with-body --max-time 15 \
    --header "Authorization: Bearer $bootstrap_key" "$@"
}

run_upgrade_job() {
  local revision=$1 identity=$2 receipt occurrence runs id details
  local origin="http://127.0.0.1:$upgrade_port/api/v1"
  if ! receipt=$(upgrade_api --data '{}' --header 'Content-Type: application/json' \
    --header "X-OrbitJob-Idempotency-Key: $identity" "$origin/jobs/$revision/trigger"); then
    printf 'Trigger failed for verification request %s: %s\n' "$identity" "$receipt" >&2
    return 1
  fi
  occurrence=$(jq -er '.occurrence_key | select(length > 0)' <<<"$receipt")
  for _ in $(seq 1 100); do
    runs=$(upgrade_api --get --data-urlencode "occurrence_key=$occurrence" "$origin/instances")
    id=$(jq -er --arg key "$occurrence" '[.items[] | select(.occurrence_key == $key and .phase == "Succeeded")] | if length == 1 then .[0].id else empty end' <<<"$runs" || true)
    if [[ -n $id ]]; then
      details=$(upgrade_api "$origin/instances/$id")
      upgrade_history <<<"$details"
      return
    fi
    sleep 2
  done
  printf 'No successful run found for verification request %s\n' "$identity" >&2
  return 1
}

upgrade_history() {
  jq -ceS 'select(.phase == "Succeeded" and (.attempts | length) == 1 and
    (.attempts[0].kubernetes_job_uid | length) > 0) |
    {id, revision_id, occurrence_key, source_uid, phase, job_uid: .attempts[0].kubernetes_job_uid}'
}

verify_published_history() {
  local current_revision old_id
  assert_eq "$(kubectl get namespace "$upgrade_namespace" -o jsonpath='{.metadata.uid}')" "$namespace_uid" 'execution namespace survives upgrade'
  psql_exec "SELECT version,name,checksum,applied_at FROM schema_migrations WHERE version <= $old_migrations ORDER BY version" >"$workdir/candidate-ledger"
  cmp "$workdir/published-ledger" "$workdir/candidate-ledger"
  old_id=$(jq -er '.id' "$workdir/published-run.json")
  start_upgrade_api
  upgrade_api "http://127.0.0.1:$upgrade_port/api/v1/instances/$old_id" | upgrade_history >"$workdir/candidate-history.json"
  cmp "$workdir/published-run.json" "$workdir/candidate-history.json"
  current_revision=$(kubectl -n "$upgrade_namespace" get scheduledjob published-upgrade-history -o jsonpath='{.status.activeRevision}')
  [[ $current_revision =~ ^[1-9][0-9]*$ ]]
  run_upgrade_job "$current_revision" upgrade-after >"$workdir/candidate-run.json"
  stop_upgrade_api
}

record_published_upgrade() {
  local target=${ORBITJOB_UPGRADE_RECEIPT:-}
  if [[ -n $target ]]; then
    jq -n --arg publishedVersion "$published_version" --arg publishedRevision "$published_revision" \
      --arg namespaceUID "$namespace_uid" --arg candidateImageTag "$tag" \
      --argjson migrationsBefore "$old_migrations" --argjson migrationsAfter "$migration_count" \
      --slurpfile preserved "$workdir/published-run.json" --slurpfile candidate "$workdir/candidate-run.json" \
      '{ $publishedVersion, $publishedRevision, $candidateImageTag, $namespaceUID, $migrationsBefore,
         $migrationsAfter, preservedRun: $preserved[0], candidateRun: $candidate[0] }' >"$target"
  fi
}
