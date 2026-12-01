# Monitor an installation

On a local kind installation, you can use the supplied Prometheus and Grafana
configuration to inspect scrape targets, alert rules and the OrbitJob run-ledger
dashboard. Install it as a separate Helm release. For a shared cluster, use the
scrape selectors and alert rules with your existing monitoring stack.

When investigating an execution, use metrics to locate the affected component,
then check the Run and its Attempts for the workload outcome.

## Before you begin

Start with a running OrbitJob installation and the selected source checkout.
On the management workstation, install Bash, GNU make, Helm 4, kubectl,
Python 3 and curl. The local walkthrough also uses free loopback ports 9090
and 3000 for Prometheus and Grafana.

Obtain permission to install monitoring CRDs and cluster readers, a persistent
StorageClass, sufficient cluster capacity and kubectl access to the intended
context. The helper installs `kube-prometheus-stack` in `monitoring`, with a
10-GiB Prometheus PVC, 36-hour retention and an 8-GiB retention size. The
Makefile pins chart version 91.4.1.

The supplied monitors target control plane namespace `orbitjob-system` and
PostgreSQL namespace `orbitjob`. Adjust a maintained copy for other namespaces,
ports or workload labels before applying it. The helper values disable kind's
unavailable controller-manager, scheduler, etcd and proxy scrape endpoints.
They also configure Grafana `admin` / `admin` and anonymous Viewer access.
Restrict this profile to a trusted local environment; set the installation's
normal access policy before exposing a shared monitoring service.

## Install the local stack

Install the stack, add the local database exporter if needed, then open the two
loopback forwards. Continue to the checks only when those services respond.

From the repository root, paste the block into an interactive Bash terminal.
Select the intended local context and review the listed nodes before confirming.
The Make target runs with a private kubeconfig containing only that context.
The shell removes the temporary file when the operation ends. Keep this shell
for the remaining commands.

```bash
unset MONITORING_CONTEXT
if kubectl config get-contexts -o name &&
   printf '%s' 'Local Kubernetes context to install into: ' >&2 &&
   IFS= read -r MONITORING_CONTEXT </dev/tty &&
   [[ -n $MONITORING_CONTEXT ]] &&
  (
    umask 077
    selected=$(mktemp "${TMPDIR:-/tmp}/orbitjob-monitoring-kubeconfig.XXXXXXXX") || exit 1
    trap 'rm -f -- "$selected"' EXIT
    trap 'exit 1' HUP INT TERM
    kubectl --context "$MONITORING_CONTEXT" config view --minify --flatten --raw \
      > "$selected" || exit 1
    [[ $(kubectl --kubeconfig "$selected" config current-context) == "$MONITORING_CONTEXT" ]] || exit 1
    export KUBECONFIG="$selected" HELM_KUBECONTEXT="$MONITORING_CONTEXT" || exit 1
    unset HELM_KUBEAPISERVER HELM_KUBEASGROUPS HELM_KUBEASUSER HELM_KUBECAFILE \
      HELM_KUBEINSECURE_SKIP_TLS_VERIFY HELM_KUBETLS_SERVER_NAME HELM_KUBETOKEN || exit 1
    kubectl get nodes || exit 1
    printf 'To install into %s, type "install monitoring": ' "$MONITORING_CONTEXT" >&2
    IFS= read -r CONFIRM || exit 1
    [[ $CONFIRM == 'install monitoring' ]] || exit 1
    make monitoring-up || exit 1
    kubectl rollout status -n monitoring deployment/kube-prometheus-stack-grafana --timeout=5m &&
      kubectl get pods,pvc -n monitoring
  ) </dev/tty; then
  printf 'Monitoring installed in %s.\n' "$MONITORING_CONTEXT"
else
  unset MONITORING_CONTEXT
  printf 'Check the context, confirmation and installation result before continuing.\n' >&2
  false
fi
```

The helper installs kube-prometheus-stack, OrbitJob monitors, alert rules and
the run-ledger dashboard. It does not deploy PostgreSQL exporter. For the
repository's local PostgreSQL manifest, deploy the exporter separately:

```bash
kubectl --context "${MONITORING_CONTEXT:?Select the monitoring context first}" \
  apply -f deploy/monitoring/postgres-exporter.yaml &&
kubectl --context "$MONITORING_CONTEXT" rollout status -n orbitjob \
  deployment/orbitjob-postgres-exporter --timeout=3m
```

That exporter reads the local `orbitjob-postgres` Secret and endpoint. External
PostgreSQL needs an appropriately scoped monitoring credential and the external
service's exporter/monitoring procedure; do not apply the local credential
manifest unchanged.

Start each port-forward in its own terminal. Set `MONITORING_CONTEXT`
to the verified context in each terminal before running the command.

```bash
kubectl --context "${MONITORING_CONTEXT:?Set the verified monitoring context}" \
  port-forward -n monitoring svc/kube-prometheus-stack-prometheus 9090:9090
```

```bash
kubectl --context "${MONITORING_CONTEXT:?Set the verified monitoring context}" \
  port-forward -n monitoring svc/kube-prometheus-stack-grafana 3000:80
```

Open Prometheus at `http://localhost:9090` and Grafana at
`http://localhost:3000`. Keep them bound to loopback unless the installation's
access controls permit broader exposure. Leave both terminals running while
checking the stack; stop each forward with Ctrl+C when finished.

## Check targets, rules and dashboard

Keep both port-forwards pointed at the selected installation. Run the check
with a private snapshot of that Kubernetes context:

```bash
(
  context=${MONITORING_CONTEXT:?Set the context used for the port-forwards}
  umask 077
  selected=$(mktemp "${TMPDIR:-/tmp}/orbitjob-monitoring-kubeconfig.XXXXXXXX") || exit 1
  trap 'rm -f -- "$selected"' EXIT
  trap 'exit 1' HUP INT TERM
  kubectl --context "$context" config view --minify --flatten --raw > "$selected" || exit 1
  [[ $(kubectl --kubeconfig "$selected" config current-context) == "$context" ]] || exit 1
  export KUBECONFIG="$selected" HELM_KUBECONTEXT="$context" || exit 1
  unset HELM_KUBEAPISERVER HELM_KUBEASGROUPS HELM_KUBEASUSER HELM_KUBECAFILE \
    HELM_KUBEINSECURE_SKIP_TLS_VERIFY HELM_KUBETLS_SERVER_NAME HELM_KUBETOKEN || exit 1
  make observability-status
)
```

Check the results for three parts of the stack:

- **Prometheus.** The monitoring release must exist, Prometheus must report
  ready, and the OrbitJob scrape pools must contain healthy targets. The
  script checks OrbitJob pools present in the running Prometheus configuration.
  It can miss a pool omitted from that configuration. In Prometheus **Targets**,
  verify that every expected pool appears and each expected target is `UP`.
  If you installed the sample database exporter, confirm the
  `orbitjob-postgres-exporter` Deployment is ready and that Prometheus
  discovers its target. A healthy exporter scrape establishes reachability
  to the exporter. Check the database health signal `pg_up` separately.
  For a missing or empty pool, check selectors, Pod labels and ports. A
  missing Prometheus PVC produces a warning.
- **Alerts.** The OrbitJob rules must load and evaluate. If neither the pools
  nor the rules appear, check the monitor and rule selectors and make sure
  Prometheus can discover their CRDs.
- **Grafana.** The dashboard ConfigMap must carry the sidecar label
  `grafana_dashboard=1` and contain dashboard UID `orbitjob-run-ledger`.
  If the Grafana forward is unavailable, the script warns and cannot verify
  the dashboard through Grafana. With the forward running, a missing
  dashboard, HTTP error, invalid JSON or unexpected UID fails the check.

## Component endpoints

Operational endpoints are internal installation interfaces. The default public
Ingress forwards Console/API paths and excludes health and metrics paths.
NodePort or LoadBalancer exposure includes the whole Admin listener.

| Component | Listener | Health/readiness | Metrics |
|---|---|---|---|
| Admin API | 8080 | `/healthz`; no database-dependent `/readyz` | `/metrics` |
| Scheduler | 6060 | `/healthz`; `/readyz` checks its database | `/metrics` |
| Operator | 8082 by default | `/healthz`, `/readyz` | `/metrics` |
| Log archive | 8083, separate from mTLS archive port 8443 | `/healthz`, `/readyz` | `/metrics` |
| Admission | 8084, separate from webhook port 8443 | `/healthz`, `/readyz` checks the serving certificate and database | `/metrics` |
| Fluent Bit collector | 2020 | `/api/v1/metrics` is used for readiness | Fluent Bit HTTP metrics interface |

The supplied PodMonitors cover Admin API, Scheduler, Operator and Admission. They do not
configure archive or collector scraping. Add installation-appropriate monitors
before relying on archive/collector metrics or alerts. `kubectl top` additionally
requires a working Kubernetes Metrics API; application Prometheus scraping does
not provide that API.

## Read execution and storage signals

Read component health signals alongside execution facts:

| Signal | Interpretation and next check |
|---|---|
| `orbitjob_operator_reconcile_errors_total` | Inspect affected resource reconciliation logs and original CR identity |
| `orbitjob_operator_job_creation_failures_total` | Inspect admission, RBAC, quota and Job create/adopt responses |
| Operator singleton Lease | Missing/stale renewal prevents singleton schedule/retention work; inspect Operator and API connectivity |
| `orbitjob_execution_isolated_runs` | Ledger snapshot of isolated execution phases; inspect authorized run attempts and evidence |
| `orbitjob_execution_isolation_collection_success` | Zero means the inventory could not be collected completely |
| `orbitjob_execution_isolation_observed_timestamp_seconds` | Check freshness before interpreting isolation counts |
| `orbitjob_admission_tls_not_after_seconds` | Check serving certificate expiry and [renew internal TLS certificates](upgrading.md#renew-internal-tls-certificates) before expiry |
| `orbitjob_archive_storage_bytes` / `orbitjob_archive_budget_bytes` | Allocated archive bytes versus configured allocation ceiling; scrape archive first |
| `orbitjob_http_requests_total` and `orbitjob_ratelimit_hits_total` | Request errors and admission pressure; compare route, status and tenant scope |

Isolation gauges are snapshots. Use the Operator scrape target and `max`
across replicas of the same installation and phase. Other component listeners
can expose the shared metric names with initialization values. A stale or
failed collection retains prior counts. The snapshot covers the Operator's
configured tenant mappings, including suspended tenants in that mapping.
`ExecutionIsolationObservationStale` also reports a missing Operator scrape
target or a reachable target with missing inventory metrics.

The supplied kube-state-metrics `jobrun_phase` is a StateSet: only series with
value `1` identify the current listed phase. Presence of a phase-labelled series
alone does not indicate a run is in that phase. Its current phase list omits
`ExecutionUnknown`; use the dedicated isolation inventory and authorized run
evidence for uncertainty. CR metrics and database ledger evidence can also
lag one another, so inspect identity and timestamps before concluding they
contradict.

Archive allocation metrics do not measure collector directory quotas or database
metadata capacity. Inspect all three separately. ReadLogs and DeleteLogs are
independent capabilities; a monitoring role should not gain cleanup authority
merely to inspect storage.

## Hand off an installation before a batch

Record the installation context, release namespace, release name, revision
and observation time. Start with the
[installation snapshot](troubleshooting.md#collect-an-installation-snapshot)
to confirm the release status and component readiness for that installation.
Check the Operator Lease separately.

The [CLI diagnostics](../cli.md#configuration) report an observed renewal
and expiry for a verified Lease. On a workstation with Helm and kubectl,
use the context and release namespace from the same snapshot:

```bash
kubectl --context "${KUBE_CONTEXT:?Select the installation context}" \
  -n "${RELEASE_NAMESPACE:?Select the release namespace}" --request-timeout=5s \
  get lease orbitjob-operator-singleton \
  -o 'jsonpath=holder={.spec.holderIdentity}{"\n"}renewed={.spec.renewTime}{"\n"}durationSeconds={.spec.leaseDurationSeconds}{"\n"}' &&
  date -u '+observed=%Y-%m-%dT%H:%M:%SZ'
```

Add the duration to the renewal time to determine when the Lease expires.
With synchronized clocks, a Lease with a holder is fresh from its renewal
until expiry. At expiry or later, the Lease is stale. If the observed second
contains the renewal or expiry timestamp, use `orbitjob doctor` or repeat the
read until the order is clear. An unreadable Lease, an absent object, a missing
field or a future renewal leaves this check unverified. The default `kubectl
get lease` age measures time since the object was created. Use the renewal
time to check freshness.

Record three results for the next operator:

- **Control plane.** Record the confirmed Helm revision and which required
  components reported Ready or could not be checked.
- **Operator leadership.** Record when the Lease was read, the renewal and
  duration, or the exact reason the read could not establish freshness.
- **Batch admission and execution.** Confirm the intended workspace and
  execution namespace, review quota and the
  [Operator's unresolved execution observation](#verify-unresolved-execution-evidence-from-the-operator),
  and check recent evidence for a representative execution in that scope. A controlled check
  execution requires workload authorization. Use
  [trigger and observe](../tasks/trigger-and-observe.md#follow-the-accepted-request)
  when running one. Mark batch readiness unverified while the required
  operational or workload evidence is missing.

### Verify unresolved execution evidence from the Operator

Use the same release context, namespace and observation window as the Lease
check. With Prometheus, check the selected installation's `orbitjob-operator`
scrape target. With kubectl and Python 3, use the block below if the cluster
permits reading the Lease and Pod and requesting `pods/proxy` in the release
namespace. It reads the current holder's Operator Pod over its actual numeric
metrics port. It checks the Lease before and after the read to keep the
handoff tied to the same holder. An Operator replica observes the ledger
independently of leadership. Keep Lease and collection results distinct.

```bash
python3 - "${KUBE_CONTEXT:?Select the installation context}" \
  "${RELEASE_NAMESPACE:?Select the release namespace}" <<'PY'
from datetime import datetime, timezone
import json
import math
import subprocess
import sys

context, namespace = sys.argv[1:]
kube = ["kubectl", "--context", context, "--namespace", namespace, "--request-timeout=5s"]

def read(*args):
    try:
        return subprocess.run([*kube, "get", *args], check=True, capture_output=True, text=True).stdout
    except (OSError, subprocess.SubprocessError):
        raise SystemExit("Unverified: could not read the selected Operator's Kubernetes evidence.")

def lease():
    spec = json.loads(read("lease", "orbitjob-operator-singleton", "-o", "json")).get("spec", {})
    holder = spec.get("holderIdentity")
    duration = spec.get("leaseDurationSeconds")
    try:
        renewed = datetime.fromisoformat(spec["renewTime"].replace("Z", "+00:00"))
        age = (datetime.now(timezone.utc) - renewed).total_seconds()
    except (KeyError, ValueError, TypeError):
        raise SystemExit("Unverified: the Operator Lease has no valid renewal time.")
    if not holder or type(duration) is not int or not 0 <= age < duration:
        raise SystemExit("Unverified: the Operator Lease does not have a fresh holder.")
    return holder, spec.get("acquireTime"), spec.get("leaseTransitions")

before = lease()
pod_name = before[0].split("_", 1)[0]
pod = json.loads(read("pod", pod_name, "-o", "json"))
metadata = pod["metadata"]
if metadata.get("labels", {}).get("app.kubernetes.io/name") != "orbitjob-operator" or metadata.get("deletionTimestamp"):
    raise SystemExit("Unverified: the holder does not identify the expected Operator Pod.")
ports = [port["containerPort"] for container in pod["spec"]["containers"] if container["name"] == "operator"
         for port in container.get("ports", []) if port.get("name") == "metrics"]
if len(ports) != 1:
    raise SystemExit("Unverified: could not resolve the holder's metrics port.")
metrics = read("--raw", f"/api/v1/namespaces/{namespace}/pods/{pod_name}:{ports[0]}/proxy/metrics")
if lease() != before:
    raise SystemExit("Unverified: the Lease holder changed during the read. Repeat the observation.")

names = ["orbitjob_execution_isolation_collection_success", "orbitjob_execution_isolation_observed_timestamp_seconds",
         'orbitjob_execution_isolated_runs{phase="ExecutionUnknown"}', 'orbitjob_execution_isolated_runs{phase="CancelUnknown"}']
samples = {name: [] for name in names}
for line in metrics.splitlines():
    fields = line.split()
    if len(fields) >= 2 and fields[0] in samples:
        samples[fields[0]].append(fields[1])
try:
    (success,), (timestamp,), (execution,), (cancel,) = [samples[name] for name in names]
    success, timestamp, execution, cancel = map(float, (success, timestamp, execution, cancel))
except ValueError:
    raise SystemExit("Unverified: the expected Operator samples are missing or invalid.")
observed = datetime.now(timezone.utc)
age = observed.timestamp() - timestamp
if success != 1 or not 0 <= age <= 180 or any(not math.isfinite(n) or n < 0 or not n.is_integer() for n in (execution, cancel)):
    raise SystemExit("Unverified: the Operator has no fresh, complete isolation observation.")
print(f"Operator Pod {pod_name}, verified as the same fresh Lease holder before and after the read.")
print(f"Checked at {observed.isoformat()}.")
print(f"Last complete isolation observation: {age:.1f}s ago. ExecutionUnknown={int(execution)} CancelUnknown={int(cancel)}.")
if execution or cancel:
    print("Review unresolved execution evidence before handing off batch readiness.")
PY
```

The 180-second freshness window matches the supplied alert's observation age
threshold. Record an unverified result if the required samples or fresh Lease
are unavailable. A complete observation with nonzero counts identifies
existing unresolved execution evidence in the Operator's mapped scope. Review
the authorized Run and Attempts before deciding whether the incoming batch can
proceed. A zero count covers the measured isolation phases only.

## Alert response

The supplied rules include scrape failures, Admin API availability, Operator
reconcile/creation errors, stale leadership, Pending runs, cancellation delay,
isolation backlog/staleness, exporter failures, node pressure and API error
rate. Review thresholds against the workload and avoid treating example rules
as a production service objective.

For an isolation or cancellation alert, retain the original Job and Pod evidence.
Do not clear finalizers or retry an uncertain attempt to remove an alert.
For storage pressure, preserve offsets/chunks and archive identity while
following [execution logs](../execution-logs.md) and
[troubleshooting](troubleshooting.md). Database audit/history cleanup requires
its own authorized maintenance procedure.

## Remove local monitoring

Stop only the port-forward processes started for this task. The following command deletes the entire
`monitoring` namespace. Use it only if the namespace is dedicated to this local
installation. Check PVC and PV retention and save any metrics you need first.
Select the target context and review the nodes before confirming removal.
The command uses a private copy of the selected kubeconfig context for this operation.

```bash
(
  kubectl config get-contexts -o name || exit 1
  printf '%s' 'Local Kubernetes context to remove from: ' >&2
  IFS= read -r MONITORING_CONTEXT || exit 1
  [[ -n $MONITORING_CONTEXT ]] || exit 1
  umask 077
  selected=$(mktemp "${TMPDIR:-/tmp}/orbitjob-monitoring-kubeconfig.XXXXXXXX") || exit 1
  trap 'rm -f -- "$selected"' EXIT
  trap 'exit 1' HUP INT TERM
  kubectl --context "$MONITORING_CONTEXT" config view --minify --flatten --raw \
    > "$selected" || exit 1
  [[ $(kubectl --kubeconfig "$selected" config current-context) == "$MONITORING_CONTEXT" ]] || exit 1
  export KUBECONFIG="$selected" HELM_KUBECONTEXT="$MONITORING_CONTEXT" || exit 1
  unset HELM_KUBEAPISERVER HELM_KUBEASGROUPS HELM_KUBEASUSER HELM_KUBECAFILE \
    HELM_KUBEINSECURE_SKIP_TLS_VERIFY HELM_KUBETLS_SERVER_NAME HELM_KUBETOKEN || exit 1
  kubectl get nodes || exit 1
  printf 'To delete the dedicated monitoring namespace in %s, type "remove monitoring": ' \
    "$MONITORING_CONTEXT" >&2
  IFS= read -r CONFIRM || exit 1
  [[ $CONFIRM == 'remove monitoring' ]] || exit 1
  make monitoring-down
) </dev/tty
```

The OrbitJob release and the PostgreSQL exporter in the database namespace
remain installed. If you deployed the sample exporter separately, remove that
manifest when you no longer need it.
