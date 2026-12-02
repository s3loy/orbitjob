# Troubleshoot an installation

For a failed installation or upgrade, start with the release namespace and the
first failing Pod or hook Job. For an accepted workload, start with its receipt
and check the [Run](#a-trigger-was-accepted-but-the-run-is-not-complete) or
[Workflow](#a-workflow-stays-pending) before submitting it again.

Record the original error, request or run identity, timestamps and relevant
Kubernetes events while they are still available. Keep credentials and raw
execution output in private storage.

## Before you begin

- For installation diagnostics, obtain the Kubernetes context, release namespace
  and Helm release name from the installation record. Use Bash, Helm 4,
  kubectl and Python 3 on the management workstation. The examples state any
  additional object or proxy permissions they require.
- For workload diagnostics, keep the accepted receipt, workspace and original
  request or Run identity. Start with the matching symptom below. Console-only
  users can inspect authorized Run evidence and ask the installation maintainer
  to perform Kubernetes checks.

## Collect an installation snapshot

Enter the actual context, namespace and release name in an interactive
Bash terminal. The snapshot checks the exact Helm release first, then reads
its revision history and resources in the confirmed namespace. Keep this shell
for the remaining reads.

```bash
unset KUBE_CONTEXT RELEASE_NAMESPACE RELEASE_NAME
if {
  kubectl config get-contexts -o name &&
  printf '%s' 'Installation Kubernetes context: ' >&2 &&
  IFS= read -r KUBE_CONTEXT && [[ -n $KUBE_CONTEXT ]] &&
  printf '%s' 'Release namespace: ' >&2 &&
  IFS= read -r RELEASE_NAMESPACE && [[ -n $RELEASE_NAMESPACE ]] &&
  printf '%s' 'Helm release name: ' >&2 &&
  IFS= read -r RELEASE_NAME && [[ -n $RELEASE_NAME ]] &&
  helm status --kube-context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" -- "$RELEASE_NAME"
} </dev/tty; then
  export KUBE_CONTEXT RELEASE_NAMESPACE RELEASE_NAME
  helm history --kube-context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" --max 10 -- "$RELEASE_NAME" &&
    kubectl --context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" get pods,jobs,pvc &&
    kubectl --context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" get events --sort-by=.metadata.creationTimestamp
else
  unset KUBE_CONTEXT RELEASE_NAMESPACE RELEASE_NAME
  printf 'The release was not confirmed. Check the context, namespace and Helm error before inspecting resources.\n' >&2
  false
fi
```

If the release lookup reports `not found`, set `KUBE_CONTEXT` to the
installation context and use `helm list --kube-context "$KUBE_CONTEXT"
--all-namespaces --max 0` if your permissions allow listing releases across
namespaces. Confirm both `NAME` and `NAMESPACE` before rerunning the snapshot.
If listing is forbidden, obtain the release coordinates from the installation
record. A connection or permission error leaves the release state unknown.

### Collect evidence with restricted support access

Use this path when your support credential can read a specific Kubernetes
object and the Helm snapshot is unavailable. Obtain the cluster context,
release namespace and name, and the affected object's kind and name from the
installation maintainer's handoff. Use the separate diagnostic below after
selecting those coordinates again. A denied Helm lookup can clear the
variables from the full snapshot.

Set `KUBE_CONTEXT`, `RELEASE_NAMESPACE` and `RELEASE_NAME` from the handoff.
Set `SUPPORT_OBJECT_KIND` to `pod`, `job` or `pvc`, and `SUPPORT_OBJECT_NAME`
to the exact object name. The command issues a GET of that object. Listing a
resource type and inspecting a named object are separate Kubernetes permissions.

```bash
(
  set -eu
  context=${KUBE_CONTEXT:?Set the installation context from the handoff}
  namespace=${RELEASE_NAMESPACE:?Set the release namespace from the handoff}
  release=${RELEASE_NAME:?Set the release name from the handoff}
  kind=${SUPPORT_OBJECT_KIND:?Set pod, job or pvc}
  name=${SUPPORT_OBJECT_NAME:?Set the affected object name}
  case $kind in
    pod) detail='phase={.status.phase}{"\n"}ready={.status.conditions[?(@.type=="Ready")].status}{"\n"}' ;;
    job) detail='conditions={range .status.conditions[*]}{.type}:{.status}{" "}{end}{"\n"}active={.status.active}{"\n"}succeeded={.status.succeeded}{"\n"}failed={.status.failed}{"\n"}' ;;
    pvc) detail='phase={.status.phase}{"\n"}storageClass={.spec.storageClassName}{"\n"}request={.spec.resources.requests.storage}{"\n"}capacity={.status.capacity.storage}{"\n"}' ;;
    *) printf '%s\n' 'Select pod, job or pvc.' >&2; exit 1 ;;
  esac
  format='uid={.metadata.uid}{"\n"}resourceVersion={.metadata.resourceVersion}{"\n"}'
  observed=$(date -u '+%Y-%m-%dT%H:%M:%SZ')
  errors=$(mktemp)
  trap 'rm -- "$errors"' EXIT
  printf 'observedAt=%s\ncontext=%s\nnamespace=%s\nreportedRelease=%s\nobject=%s/%s\n' \
    "$observed" "$context" "$namespace" "$release" "$kind" "$name"
  printf '%s\n' 'helmRevision=unverified'
  if result=$(kubectl --context "$context" -n "$namespace" --request-timeout=5s \
    get "$kind" -o "jsonpath=$format$detail" -- "$name" 2>"$errors"); then
    printf 'objectRead=verified\n%s\n' "$result"
  else
    case $(cat "$errors") in
      *Forbidden*|*forbidden*) reason='access denied' ;;
      *NotFound*|*'not found'*) reason='object not found in the selected namespace' ;;
      *) reason='connection or object read failed' ;;
    esac
    printf 'objectRead=unverified (%s)\n' "$reason"
    exit 1
  fi
)
```

Record only the fields the server returned. An empty field has no recorded
value. A successful named read verifies that object's UID and status at the
observation time. Send the report to the installation maintainer so they can
confirm the resource against the intended release and check Helm history with
their existing installation access. Keep raw logs and credentials separate.
For Console-only access, use the [Run investigation workflow](#a-trigger-was-accepted-but-the-run-is-not-complete)
and include the authorized run or attempt identity in the handoff. Workload
records and Kubernetes release verification use separate access.

### Record deployed image identities

For a handoff or upgrade, record which images the deployed Helm revision
requested and which images the current Pods report. Use the confirmed
`KUBE_CONTEXT`, `RELEASE_NAMESPACE` and `RELEASE_NAME` from the snapshot.
The following command uses Helm, kubectl and Python 3. It writes a private
JSON report, including the source cluster UID and capture time, without
including release values, full manifests, credentials or container output.

```bash
umask 077
DEPLOYED_IMAGE_REPORT=$(mktemp "${TMPDIR:-/tmp}/orbitjob-image-report.XXXXXXXX") &&
  python3 - "${KUBE_CONTEXT:?Confirm the installation context first}" \
    "${RELEASE_NAMESPACE:?Confirm the release namespace first}" \
    "${RELEASE_NAME:?Confirm the release first}" > "$DEPLOYED_IMAGE_REPORT" <<'PY' &&
from datetime import datetime, timezone
import json
import re
import subprocess
import sys

context, namespace, release = sys.argv[1:]
helm = ["helm", "--kube-context", context, "--namespace", namespace]
kube = ["kubectl", "--context", context, "--request-timeout=10s"]

def read(command):
    try:
        return subprocess.run(command, capture_output=True, text=True, check=True, timeout=20).stdout
    except (OSError, subprocess.SubprocessError):
        raise SystemExit("Could not collect image evidence. Check the selected release, cluster access and tooling.")

def metadata():
    result = json.loads(read([*helm, "get", "metadata", release, "--output", "json"]))
    return {key: result[key] for key in ("name", "namespace", "revision", "status", "version", "appVersion")}

def images(text):
    matches = re.findall(r'^\s*image:[ \t]*(?:"([^"\n]+)"|(\S+))[ \t]*$', text, re.MULTILINE)
    return sorted({quoted or plain for quoted, plain in matches})

def controller(obj):
    return next((ref["uid"] for ref in obj["metadata"].get("ownerReferences", []) if ref.get("controller")), None)

installed = metadata()
if (installed["namespace"], installed["name"], installed["status"]) != (namespace, release, "deployed"):
    raise SystemExit("Select the intended deployed release before collecting image evidence.")
revision = str(installed["revision"])
live = json.loads(read([*kube, "--namespace", namespace, "get",
                       "deployment,statefulset,daemonset,job,replicaset,pod", "-o", "json"]))["items"]
parents = set()
for item in live:
    if item["kind"] not in ("Deployment", "StatefulSet", "DaemonSet", "Job"):
        continue
    annotations = item["metadata"].get("annotations", {})
    if (annotations.get("meta.helm.sh/release-namespace"), annotations.get("meta.helm.sh/release-name")) == (namespace, release):
        parents.add(item["metadata"]["uid"])
owners = parents | {item["metadata"]["uid"] for item in live
                   if item["kind"] == "ReplicaSet" and controller(item) in parents}
observed = []
for item in live:
    if item["kind"] != "Pod" or controller(item) not in owners:
        continue
    pod, spec, status = item["metadata"], item["spec"], item.get("status", {})
    for containers, statuses in (("containers", "containerStatuses"), ("initContainers", "initContainerStatuses")):
        runtime = {entry["name"]: entry for entry in status.get(statuses, [])}
        for container in spec.get(containers, []):
            record = runtime.get(container["name"], {})
            observed.append({"pod": pod["name"], "pod_uid": pod["uid"], "node": spec.get("nodeName"),
                             "phase": status.get("phase"),
                             "container": container["name"], "requested_image": container["image"],
                             "runtime_image_id": record.get("imageID") or None})

report = {
    "captured_at_utc": datetime.now(timezone.utc).isoformat(),
    "cluster_uid": json.loads(read([*kube, "get", "namespace", "kube-system", "-o", "json"]))["metadata"]["uid"],
    "release": installed,
    "helm_manifest_images": images(read([*helm, "get", "manifest", release, "--revision", revision])),
    "helm_hook_images": images(read([*helm, "get", "hooks", release, "--revision", revision])),
    "observed_pod_images": observed,
}
if metadata() != installed:
    raise SystemExit("The release changed during capture. Repeat the report for the intended revision.")
json.dump(report, sys.stdout, indent=2)
print()
PY
  printf 'Deployed image report: %s\n' "$DEPLOYED_IMAGE_REPORT"
```

The Helm manifest images are the selected revision's recorded requests. Hook
images describe the stored hook templates. Pod records report the image
requested in that Pod and the runtime's current image ID, when available.
The report follows live Helm-managed controllers in the release namespace.
Old hook Pods can be absent after cleanup, so keep historical hook execution
evidence separately where required.

An image ID can be local to the runtime. A bare `sha256:` value alone does not
identify a pullable repository manifest. For a reproducible handoff, retain
the matching chart and verified [image delivery evidence](../setup/installation.md#verify-image-access)
alongside the [coordinated backup](backup-and-recovery.md). Use a confirmed
repository and digest or a verified offline archive for each image. The report
helps the recipient compare the record with a candidate without requiring the
original workstation. A prior component receipt can corroborate a local image
ID and tag. Verify that the matching image is also present in the materials the
recipient can obtain.

### A first install failed before Helm recorded a release

Use this read-only path after verifying that Helm did not record a release.
Set `KUBE_CONTEXT` and `RELEASE_NAMESPACE` from the first-install plan. The
namespace comes from that plan even if it has not been created.

```bash
kubectl --context "${KUBE_CONTEXT:?Select the installation context}" \
  -n "${RELEASE_NAMESPACE:?Select the planned release namespace}" get pods,jobs,pvc &&
  kubectl --context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" \
    get events --sort-by=.metadata.creationTimestamp
```

Inspect a specific failing Pod with `kubectl describe pod` and `kubectl logs`.
For a restarted container, `kubectl logs --previous` can retain its earlier
failure. Match the namespace, source UID, revision, occurrence and original
Job/Pod UID when investigating execution. Resource names alone can identify an
unrelated replacement.

Do not delete a database, clear migration checksums, remove finalizers or
retrigger uncertain work as a diagnostic step. An ambiguous write response
requires an identity/receipt lookup before another mutation.

## The Console or API is unreachable

Start with the [installation snapshot](#collect-an-installation-snapshot) for
the affected context and release. A deployed revision confirms Helm's recorded
state. Inspect the Admin Service and its EndpointSlices to see which Pods the
cluster currently advertises as backends.

```bash
(
  set -euo pipefail
  ns=${RELEASE_NAMESPACE:?Select the release namespace first}
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}"
    --namespace "$ns" --request-timeout=10s)
  "${kube[@]}" get service orbitjob-admin-api
  "${kube[@]}" get endpointslices -l kubernetes.io/service-name=orbitjob-admin-api \
    -o 'custom-columns=SLICE:.metadata.name,PORT:.ports[*].port,POD:.endpoints[*].targetRef.name,READY:.endpoints[*].conditions.ready,SERVING:.endpoints[*].conditions.serving,TERMINATING:.endpoints[*].conditions.terminating'
  "${kube[@]}" get --raw "/api/v1/namespaces/$ns/services/orbitjob-admin-api:http/proxy/api/v1/auth/session" |
    python3 -c '
import json
import sys

try:
    session = json.load(sys.stdin)
except ValueError:
    raise SystemExit("The Admin Service proxy did not return a readable JSON session.")
if not isinstance(session, dict) or session.get("authenticated") is not False:
    raise SystemExit("The Admin Service proxy did not return an anonymous session.")
print("The Admin Service proxy returned an anonymous session.")
'
)
```

If the Service has no Ready backend, inspect the Admin Deployment's Pod
conditions, selector and target port. The anonymous read uses the
[Kubernetes API server's Service proxy](https://kubernetes.io/docs/tasks/access-application-cluster/access-cluster-services/#manually-constructing-apiserver-proxy-urls).
It requires `services/proxy` access. A denied or unavailable proxy leaves that
read unverified. It checks the selected backend through the management route.

From the affected network, run the [Console route check](../setup/installation.md#verify-the-installation)
against the configured user origin. If the backend returns an anonymous
session and the public session route returns HTML or an unexpected JSON object,
check the gateway's `/api/v1` backend and route precedence. Keep its Console
document fallback scoped to Console paths. Record connection, certificate,
status and content failures separately when handing off the incident.

If both routes respond but sign-in or workspace reads fail, use the affected
account through the same origin and capture the first failed request's status
and trace ID. Follow [authentication and authorization](#the-api-rejects-authentication-or-authorization).
The Admin `/healthz` probe and an anonymous session response leave database
and account functionality unverified.

## A hook Pod reports CreateContainerConfigError

Read Pod events for the missing Secret or key. Owner-init, migrate and bootstrap
consume the installation Secret before ordinary application use. By default it
is `orbitjob-database` in the release namespace, with the eight keys documented
in [database configuration](../database-setup.md#create-the-installation-secret).

For a new local kind installation, `make kind-db` prepares that Secret and the
PostgreSQL server. For external PostgreSQL, complete database configuration
before retrying Helm. A Secret in the database namespace does not satisfy a Pod
in the release namespace. Restore existing credentials for an initialized
installation rather than generating a new bootstrap key.

## A migration hook fails

Read the [stored outcomes for the affected Helm revision](../setup/installation.md#record-the-installed-revisions-hook-outcomes).
Use the Job name from that receipt to find the live Job or retained logs.
If Helm reports an unrecorded outcome and the Job is gone, leave its result
unverified while you check the maintenance records and schema ledger.

Inspect the failed Job/Pod and its logs before the hook TTL removes them:

```bash
(
  set -e
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}"
    -n "${RELEASE_NAMESPACE:?Select the release namespace first}")
  "${kube[@]}" get jobs || exit 1
  printf '%s' 'Failed migration Job name from the list: ' >&2
  IFS= read -r MIGRATION_JOB_NAME || exit 1
  [[ $MIGRATION_JOB_NAME =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]] || exit 1
  "${kube[@]}" logs "job/$MIGRATION_JOB_NAME"
) </dev/tty
```

Use maintenance access to inspect all migration rows. Each successful migration
commits separately; a later failure can leave the schema partially advanced.
Check database reachability, role setup, object ownership and the selected SQL
input channel before retrying.

For `checksum mismatch`, compare the original inputs and installed ConfigMap.
Helm's `|-` removes trailing line feeds, so raw-directory SQL is not an
interchangeable migration channel. For the old version-7 development lineage,
stop and use the [compatibility procedure](../database-setup.md#existing-development-lineages).
Do not edit the migration ledger or SQL to suppress the error.

An owner-init role-drift error names the role or attribute to repair. A database
administrator must restore the required role attributes and management grants.
An application connection is not a substitute for that authority.

## Database authentication or TLS fails

Check the selected database, URI encoding, network endpoint, bootstrap account
and certificate trust. An endpoint reachable on the configuration machine may
be unavailable inside Pods. A host-only port-forward or `sslrootcert` path is
not automatically usable by cluster components.

External setup requires a private DSN file and initial connectivity for each
generated role. A repeated setup can refresh the local environment without
opening a new connection for each application role. Inspect the actual Secret
key mapping and deployment environment references without printing credentials
into reports.

If a Secret was rotated, coordinate PostgreSQL passwords, local state, all
DSN/password keys and consumer restarts. Use the
[candidate role credential check](../database-setup.md#check-a-candidate-role-credential-before-restarting-consumers)
to verify the staged pair on a new connection. Pods keep their existing
environment until they restart.

## The Operator exits or definitions have no active revision

Read its startup/reconciliation logs:

```bash
kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
  -n "${RELEASE_NAMESPACE:?Select the release namespace first}" \
  logs deployment/orbitjob-operator --tail=100
```

If startup fails, inspect `OPERATOR_NAMESPACE_TENANTS` in the Deployment. An
empty or malformed mapping prevents startup. The current chart rejects a
missing mapping when the Operator is enabled. Check for an older manifest or
a manual edit if the live value differs. A mapping must
name an existing intended tenant and the namespace containing the source CR.

For a nonprojected definition, inspect its CR conditions, admission errors,
revision status and the original source UID. Check webhook readiness/certificate
validity and native-writer policy. Ordinary clients should use the checked
definition API. An unready fail-closed webhook is not a reason to disable
admission and create unchecked sources.

## Pods cannot pull or start their image

If **Check against cluster** fails with an image error before saving a
version 1 Job, check the image reference, Admin's allowed registries and
Admin's registry access for tag resolution. Checking a pinned digest also
requires an approved registry. A successful check confirms the image
reference in the admitted configuration. The node that runs the Pod pulls
its image when needed.

If a Run already has a Job and Pod, describe that Pod in the execution
namespace. For `ErrImagePull` or `ImagePullBackOff`, inspect the event
message, exact image and assigned node. Check registry reachability and
credentials from the node and confirm the image has a manifest for its
platform. For an image that was pulled but the container cannot start, check
the container state, command, environment and security context. If there is
no Pod, check the owning Job's events for admission rejection.

For installation component images with `global.imagePullPolicy: Never`,
each node must already contain the exact rendered name and tag. Load the
images into the ordinary contributor cluster with the following command.

```bash
make kind-load TAG=dev
```

Use the tag selected by the installation values. A local Docker login does not
configure node image-pull credentials. After rebuilding `:dev`, restart every
affected image consumer; an unchanged Pod template can keep old code.

## The API rejects authentication or authorization

HTTP 401 indicates unavailable/invalid authentication; inspect the credential
used by that client. The delivered local bootstrap integration key is Secret
`bootstrap-api-key`, key `api-key`; `source <(make kind-env)` loads it for scripts.
That API key is not a Console password.

For Console login, use a personal account and the configured HTTPS origin, or
explicitly enabled HTTP loopback mode. Check that the browser's exact origin
matches `adminapi.console.publicOrigin`, including scheme and port. Forwarded
headers are not trusted to select that origin. Follow
[account recovery](../accounts.md#recover-installation-administration) for lost
installation administration.

HTTP 403 requires checking the exact action, tenant/group boundary, explicit
Deny and permission boundary. ReadLogs, DeleteLogs, execution controls and
cancellation are independent grants. Resource detail can return 404 outside an
authorized scope; installation administration does not grant workload access.
Do not broaden permissions merely to make one diagnostic request pass.

## A trigger was accepted but the run is not complete

Start with the [accepted request](../tasks/trigger-and-observe.md#follow-the-accepted-request).
Use the workspace, namespace/name and `occurrence_key` from the receipt.
Repeat observation for the same occurrence after correcting a permission
or filter problem.

1. If there is no matching ledger Run, inspect the original JobRun in the
   receipt's execution namespace. The following command requires Kubernetes
   read permission. Enter the namespace and name from the receipt.

   ```bash
   (
     set -e
     printf "%s" "Execution namespace from the receipt: " >&2
     IFS= read -r EXECUTION_NAMESPACE || exit 1
     printf "%s" "JobRun name from the receipt: " >&2
     IFS= read -r JOBRUN_NAME || exit 1
     [[ $EXECUTION_NAMESPACE =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?$ &&
        $JOBRUN_NAME =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]] || exit 1
     kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
       -n "$EXECUTION_NAMESPACE" get jobruns.workloads.orbitjob.io "$JOBRUN_NAME" -o yaml
   ) </dev/tty
   ```

   Match `spec.occurrenceKey`, `spec.scheduledJobRef.uid` and
   `spec.definitionRevision`, then read `status.conditions`. If the
   admission message is `concurrency` under
   Forbid, inspect the earlier active or uncertain execution first. If status
   remains unobserved, check the Operator's leadership, logs and access to
   the execution namespace.
2. If the ledger Run exists, read its phase and Attempts. Correlate the
   original Kubernetes Job and its Pods by UID and ownership. For an
   Attempt without a Pod, inspect the Job and namespace events for
   admission, quota, Pod Security or scheduling errors. For a Pod that
   cannot start, see [Pod image pull and startup](#pods-cannot-pull-or-start-their-image).
   If the container has started, inspect its state, retained output and
   execution network access for the reported error.

The Admin Service's `/healthz` does not check the database. Scheduler and
Operator readiness include a database ping, but neither proves an accepted Job
has completed. Workloads can still be running when no control plane activity
is observed.

For `ExecutionUnknown` or `CancelUnknown`, inspect original attempt identity,
unknown reason, first unknown time and stored stop evidence. Restore trustworthy
observation of the original objects. Missing Pods, elapsed time or cancellation
request acceptance do not prove termination. Keep concurrency held until the
supported recovery path resolves the evidence. See
[execution recovery](../architecture.md) and [execution logs](../execution-logs.md).

## A Workflow stays Pending

In the Console receipt, select **Check execution history again**. If the
receipt reports an ineligible Job reference, inspect its active revision
and image. Use the original receipt to observe the same request while
correcting the reference.

Use the namespace/name from the accepted WorkflowRun receipt. With
Kubernetes read permission, inspect the resource in its execution namespace.

```bash
(
  set -e
  printf '%s' 'Execution namespace from the receipt: ' >&2
  IFS= read -r EXECUTION_NAMESPACE || exit 1
  printf '%s' 'WorkflowRun name from the receipt: ' >&2
  IFS= read -r WORKFLOWRUN_NAME || exit 1
  [[ $EXECUTION_NAMESPACE =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?$ &&
     $WORKFLOWRUN_NAME =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]] || exit 1
  kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    -n "$EXECUTION_NAMESPACE" get workflowruns.workloads.orbitjob.io "$WORKFLOWRUN_NAME" -o yaml
) </dev/tty
```

Match `spec.occurrenceKey`, `spec.workflowRef.uid` and
`spec.definitionRevision` with the original request and inspect
`status.conditions`. For a `ConcurrencyBlocked` condition with message
`workflow_reference_not_ready`, review the referenced ScheduledJobs of
the pinned Workflow revision. Check that each referenced job exists in that
namespace and has an active revision with resolved execution policy version 1
and an immutable image digest. A retained version 0 Job can fail this check
even when it still runs on its own. The Operator reports this condition before
creating the parent ledger or child Runs.

Coordinate with the Job author to check and save compliant referenced
definitions, then wait for those revisions to become active. Observe the
original WorkflowRun as the Operator retries admission. If the request
must stop before a ledger row exists, the installation's authorized
Kubernetes writer must verify the original resource UID and set
`spec.cancelRequested: true` with UID and resource-version preconditions.
Wait for the Operator to report `Canceled` on that WorkflowRun before
issuing a new trigger. Once a ledger run ID exists, use
[Workflow cancellation](../tasks/cancel-a-run.md).

## Cancellation or uninstall is blocked

Keep PostgreSQL and a compatible Operator available until original Jobs are
confirmed stopped and required Pod termination evidence is committed. Inspect
`orbitjob.io/termination-evidence` finalizers and the attempt's pending release
state. A manual finalizer removal discards that recovery boundary.

Stop new submissions and follow [draining](upgrading.md#stop-submissions-and-drain).
Do not delete namespaces or PVCs while retained evidence obligations remain.
An uninstall command returning does not establish a recoverable backup or
physical stop proof.

## Execution logs are missing, partial or at capacity

Check the authorized run/attempt and archive identity first, then collector
queue/offset state, mTLS connectivity, archive readiness and the directory's
reported state. `partial`, `capacity`, `expired` and `deleted` describe different
evidence conditions. Empty output cannot substitute for missing collection.

Inspect archive allocation, actual PVC capacity, metadata storage and each
collector's physical quota separately. Helm's quota declaration does not create
a filesystem quota. Do not delete queued chunks or mix an older `tail.db` with
new chunks. Restore a consistent stopped collector snapshot when recovery is
needed. See [execution logs](../execution-logs.md) for cleanup permissions and
capacity recovery.

## Monitoring is absent or incomplete

Follow [monitoring checks](monitoring.md#check-targets-rules-and-dashboard).
Check monitor namespace/label/port selectors, discovered Prometheus targets,
rule health and the exact run-ledger dashboard UID. The local monitoring helper
does not deploy PostgreSQL exporter or archive/collector monitors.

Check execution-isolation collection success and timestamp before interpreting
its count. The supplied CR StateSet omits `ExecutionUnknown`; it cannot prove
the absence of execution uncertainty. `kubectl top` needs a separate Metrics API.

## A load test is inconclusive

Read the specific run's `result.json` and `report.md`. Confirm its original
configuration, generated corpus, source identity, accepted receipts, tenant
keys, namespaces, fixture boot identity and journal sequence. Rejected/skipped
work, unfinished runs and missing independent fault evidence prevent a complete
verdict. Restarting the fixture loses its in-memory evidence and cannot repair
that run's continuity. Follow [load testing](../loadtest-guide.md) and retain
the original artifacts before starting a new run ID.
