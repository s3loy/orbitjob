# Upgrade OrbitJob

Use a maintenance window to upgrade a cluster that already has OrbitJob data
or workloads. Start with the version running in the cluster. In particular,
v0.2.1 needs a different drain procedure because it predates execution
controls and the log archive.

Keep the database, archive, collector state, workload identities and credentials
together through the upgrade. Before reopening submissions, check both retained
history and a controlled execution on the candidate. For a retained
`orbitjob-dev` kind cluster, see [local installation maintenance](../local-maintenance.md)
for node networking and collector storage.

## Before you begin

The installation administrator needs Kubernetes write access, database
maintenance access and authority to pause every affected workload. Obtain:

- The currently deployed Helm values, rendered manifests, image digests,
  component replica counts, CRDs, workload CRs and namespace-to-tenant mapping.
- A candidate chart, CRDs, ordered migrations and all seven component images
  from one reviewed version. Confirm registry availability on every node.
- A coordinated [backup and recovery plan](backup-and-recovery.md), including
  PostgreSQL, archive, collectors, Secrets and the migration input channel.
- A defined maintenance window, test workload and decision point for recovery.

Work through the upgrade in five stages:

1. Identify the installed release and prepare the candidate without stopping work.
2. Save the live configuration, block new submissions and drain accepted work.
3. Stop the old writers and verify a coordinated backup.
4. Apply the reviewed CRDs and upgrade with the candidate values.
5. Check history, account access, logs and one controlled execution, then restore
   only the pauses introduced by this maintenance window.

Certificate renewal and uninstall are separate tasks at the end of this page.
Use the failure-recovery section if a stage cannot complete.

Verify the candidate in an isolated environment before changing a retained
installation. Read [database compatibility](../database-setup.md#migration-execution-and-compatibility)
and the applicable [known limitations](../known-issues.md). For a worked
example, the [verification record](../verification.md) covers a Linux arm64
upgrade from the five published v0.2.1 images, including an isolated restore
of the old database and execution against the candidate. Test the version,
architecture, database history and storage you will actually upgrade.

Enter the context, namespace and Helm release of the existing installation.
Check that `helm status` identifies the intended release. Use the same Bash
session from candidate preparation through verification, including the backup
steps. [Record the deployed image identities](troubleshooting.md#record-deployed-image-identities)
for the upgrade handoff, alongside the retained artifact and backup records.

```bash
unset KUBE_CONTEXT RELEASE_NAMESPACE RELEASE_NAME
if {
  kubectl config get-contexts &&
    printf '%s' 'Installation Kubernetes context: ' >&2 &&
    IFS= read -r KUBE_CONTEXT && [[ -n $KUBE_CONTEXT ]] &&
    printf '%s' 'Release namespace: ' >&2 &&
    IFS= read -r RELEASE_NAMESPACE && [[ -n $RELEASE_NAMESPACE ]] &&
    printf '%s' 'Helm release name: ' >&2 &&
    IFS= read -r RELEASE_NAME && [[ -n $RELEASE_NAME ]] &&
    helm status --kube-context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" -- "$RELEASE_NAME"
} </dev/tty; then
  export KUBE_CONTEXT RELEASE_NAMESPACE RELEASE_NAME
else
  unset KUBE_CONTEXT RELEASE_NAMESPACE RELEASE_NAME
  printf 'Select the existing OrbitJob release before continuing.\n' >&2
  false
fi
```

### Verify kubectl for the selected installation

Before preparing the candidate, record the active `kubectl` executable and
compare its major and minor versions with the selected Kubernetes API server.
Use the [tool versions required for this procedure](../setup/prerequisites.md#tools).
Helm can read its release metadata independently of `kubectl`. The `kubectl
version` command can also succeed while reporting a version skew warning.

```bash
if command -v kubectl &&
  kube_versions=$(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    --request-timeout=10s version --output json) &&
  printf '%s\n' "$kube_versions" | python3 -c '
import json
import re
import sys

def minor_version(entry):
    return re.fullmatch(r"[0-9]+\.[0-9]+\+?", "{}.{}".format(entry["major"], entry["minor"]))

try:
    versions = json.load(sys.stdin)
    client = minor_version(versions["clientVersion"])
    server = minor_version(versions["serverVersion"])
except (KeyError, TypeError, ValueError):
    client = server = None
if client is None or server is None:
    raise SystemExit("Could not establish the kubectl and server major/minor versions.")
client_minor = client.group().rstrip("+")
server_minor = server.group().rstrip("+")
print(f"kubectl {client_minor} / Kubernetes server {server_minor} in {sys.argv[1]}", flush=True)
if client_minor != server_minor:
    raise SystemExit(f"Select kubectl {server_minor}.x before continuing.")
' "$KUBE_CONTEXT"; then
  printf '%s\n' 'kubectl major/minor matches the selected cluster.'
else
  printf '%s\n' 'Resolve the kubectl version or cluster access before preparing the candidate.' >&2
  false
fi
```

If the versions differ, obtain the matching client for the management
workstation from the cluster operator or your verified software distribution
channel. Put its directory first in `PATH` in this Bash session, run `hash -r`,
and repeat the check. Retain the successful result with the upgrade plan. It
verifies the workstation client for the selected cluster. Candidate Chart,
database and storage checks follow separately.

### Confirm the upgrade target

Record the target in the same Bash session before obtaining site values or
preparing candidate files. Compare the Kubernetes UID and the deployed
release reference with the approved maintenance record. Context aliases,
namespace and release names can be reused on another cluster.

```bash
read_upgrade_target() (
  set -o pipefail
  context=${KUBE_CONTEXT:?Select the installation context first}
  namespace=${RELEASE_NAMESPACE:?Select the release namespace first}
  release=${RELEASE_NAME:?Select the release name first}
  cluster_uid=$(kubectl --context "$context" --request-timeout=10s \
    get namespace kube-system -o jsonpath='{.metadata.uid}') || exit 1
  helm get metadata "$release" --kube-context "$context" --namespace "$namespace" --output json |
    python3 -c '
import json
import sys

cluster_uid, namespace, release = sys.argv[1:]
metadata = json.load(sys.stdin)
if not isinstance(metadata, dict):
    raise SystemExit("Could not read the selected Helm release metadata.")
revision, chart = metadata.get("revision"), metadata.get("version")
if (not cluster_uid or metadata.get("namespace") != namespace or metadata.get("name") != release
        or metadata.get("status") != "deployed" or type(revision) is not int or revision < 1
        or not isinstance(chart, str) or not chart):
    raise SystemExit("Could not establish the selected deployed release and cluster UID.")
print(f"{cluster_uid} {namespace}/{release} revision={revision} chart={chart}")
' "$cluster_uid" "$namespace" "$release"
)

verify_upgrade_target() {
  local actual
  if [[ -z ${UPGRADE_TARGET_REF:-} ]]; then
    printf '%s\n' 'Record the upgrade target before continuing.' >&2
    return 1
  fi
  if ! actual=$(read_upgrade_target); then
    printf '%s\n' 'Could not recheck the recorded upgrade target.' >&2
    return 1
  fi
  if [[ $actual != "$UPGRADE_TARGET_REF" ]]; then
    printf 'Upgrade target changed.\nExpected %s\nObserved %s\n' "$UPGRADE_TARGET_REF" "$actual" >&2
    return 1
  fi
  printf 'Verified upgrade target: %s\n' "$actual"
}

if [[ -n ${UPGRADE_TARGET_REF:-} ]]; then
  verify_upgrade_target
elif UPGRADE_TARGET_REF=$(read_upgrade_target); then
  printf 'Recorded upgrade target: %s\n' "$UPGRADE_TARGET_REF"
else
  unset UPGRADE_TARGET_REF
  false
fi
```

If the target later changes or cannot be verified, stop. Reconnect to the
recorded installation. For a new cluster or deployed revision, start a new
Bash session and prepare a change for that target with new evidence. Rerunning
the block in the original session checks its recorded target again.
Keep the selected kubeconfig fixed from verification through each command.
If credentials or configuration files need replacement, finish the current
step and verify the target again before any further changes. Each command
reads its configuration when it starts.

## Prepare the candidate

Build or obtain all component images before the outage. Use a unique tag and
record digests; a rebuilt mutable tag may leave existing Pods unchanged. Review
candidate values against the installation's current values. Preserve tenant
mappings, storage classes, capacity budgets, TLS origin, Secrets and allowed
network destinations. Do not replace existing values with a fresh example file.
For any added execution namespace, use the [namespace ownership check](../setup/installation.md#check-execution-namespace-ownership)
with the intended release before preparing its updated mapping.

Inspect the existing Helm manifest for a managed `Namespace`. If the release
manages the execution namespace, preserve its name and keep
`taskNamespace.create: true` for this upgrade. The current chart records
`helm.sh/resource-policy: keep` in that Namespace manifest. Removing the
Namespace from an older release's manifest during an upgrade can trigger
deletion of the Namespace and its contents. Check the stored manifest after the
upgrade before changing its ownership or uninstalling the release.

For a packaged candidate, complete only the
[package retrieval and verification](../setup/installation.md#use-a-packaged-release)
section to set `CHART` and `RELEASE_IMAGE_VALUES_FILE`. Export the installation's
explicit Helm overrides as JSON into a private file. Use those overrides as the
starting point for review. The `--all` output includes old chart defaults and
can carry those defaults into the candidate as explicit settings.

```bash
umask 077
verify_upgrade_target &&
  SITE_OVERRIDES=$(mktemp "${TMPDIR:-/tmp}/orbitjob-site-values.XXXXXXXX") &&
  helm get values "${RELEASE_NAME:?Select the existing release first}" \
    --kube-context "${KUBE_CONTEXT:?Select the installation context first}" \
    --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" \
    --output json > "$SITE_OVERRIDES" &&
  printf 'Review site overrides in: %s\n' "$SITE_OVERRIDES"
```

For the packaged upgrade, review the JSON file, including the destination
registry prefix, component repository paths and image pull policies. The
render below keeps these site settings and uses the matching release package
for all seven OrbitJob image digests and tags. It lists any superseded pin fields
by name. If the installation intentionally uses complete component repository
paths, retain those paths and the corresponding empty `global.imageRegistry`.
Verify the candidate digests at the resulting repository paths using
[the image access checks](../setup/installation.md#verify-image-access).

Keep the existing release context and database selected above. For a source
candidate, use the reviewed checkout with `CHART` and `RELEASE_IMAGE_VALUES_FILE`
unset and set the intended source image references in the reviewed Helm values.
Enter the absolute path of the reviewed values to render the manifests. Keep
this file and the rendered output private. They can include credentials or TLS
keys.

```bash
umask 077
unset CANDIDATE_VALUES_FILE CANDIDATE_SITE_VALUES CANDIDATE_MANIFEST CANDIDATE_HELM_VALUES CANDIDATE_CRDS
unset CANDIDATE_MIGRATION_LEDGER CANDIDATE_MIGRATION_MANIFEST
CANDIDATE_CHART=${CHART:-./charts/orbitjob}
if {
  printf '%s' 'Absolute path of the reviewed candidate values: ' >&2 &&
  IFS= read -r CANDIDATE_VALUES_FILE &&
    [[ $CANDIDATE_VALUES_FILE == /* && -f $CANDIDATE_VALUES_FILE && -r $CANDIDATE_VALUES_FILE ]] &&
    CANDIDATE_HELM_VALUES=(-f "$CANDIDATE_VALUES_FILE") &&
    {
      if [[ -n ${RELEASE_IMAGE_VALUES_FILE:-} ]]; then
        CANDIDATE_SITE_VALUES=$(mktemp "${TMPDIR:-/tmp}/orbitjob-site-reviewed.XXXXXXXX") &&
          python3 - "$CANDIDATE_VALUES_FILE" > "$CANDIDATE_SITE_VALUES" <<'PY' &&
import json
import sys

try:
    with open(sys.argv[1]) as stream:
        values = json.load(stream)
except (OSError, ValueError):
    raise SystemExit("Use the reviewed JSON export of explicit Helm overrides for a packaged upgrade.")
if values is None:
    values = {}
if not isinstance(values, dict):
    raise SystemExit("The reviewed Helm overrides must be a JSON object.")

images = ["images.admin", "images.scheduler", "images.migrate", "images.bootstrap",
          "operator.image", "logs.image", "admission.image"]
pins = ["global.imageTag", *(f"{image}.{field}" for image in images for field in ("tag", "digest"))]
for pin in pins:
    *parents, field = pin.split(".")
    entry = values
    for parent in parents:
        entry = entry.get(parent) if isinstance(entry, dict) else None
    if isinstance(entry, dict) and field in entry:
        del entry[field]
        print(f"Using package pin instead of site override {pin}.", file=sys.stderr)
json.dump(values, sys.stdout)
PY
          CANDIDATE_HELM_VALUES=(-f "$RELEASE_IMAGE_VALUES_FILE" -f "$CANDIDATE_SITE_VALUES")
      else
        make helm-migrations-check
      fi
    } &&
    helm lint "$CANDIDATE_CHART" "${CANDIDATE_HELM_VALUES[@]}" &&
    CANDIDATE_MANIFEST=$(mktemp "${TMPDIR:-/tmp}/orbitjob-candidate.XXXXXXXX") &&
    helm template "${RELEASE_NAME:?Select the existing release first}" "$CANDIDATE_CHART" \
      --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" \
      --is-upgrade "${CANDIDATE_HELM_VALUES[@]}" > "$CANDIDATE_MANIFEST"
} </dev/tty; then
  printf 'Rendered candidate manifest: %s\n' "$CANDIDATE_MANIFEST"
else
  unset CANDIDATE_VALUES_FILE CANDIDATE_SITE_VALUES CANDIDATE_MANIFEST CANDIDATE_HELM_VALUES
  printf 'Check the candidate chart and reviewed values before continuing.\n' >&2
  false
fi
```

Check the rendered registry and complete repository path, tag and digest for
each image. The collector uses its independent `logs.collectorImage` setting.
Confirm that mirrored candidate digests are available to the actual nodes and
that the chosen pull policies suit those nodes before entering the maintenance
window. For an offline upgrade, use the [per-node local image check](registry-mirrors.md#check-local-images-before-an-offline-change)
with `RENDERED_MANIFEST="$CANDIDATE_MANIFEST"` and confirm all eligible placements.
Compare the rendered Console origin, namespace RBAC, PVC behavior,
admission settings and network rules with the installed configuration. The
chart's pre-upgrade hooks run migrations before updating
Deployments; they do not stop old processes. A successful Helm rollback cannot
undo committed migrations or external workload effects.

Review the candidate's `taskNamespace.serviceAccountName` and the task
ServiceAccount in every mapped execution namespace. New task Pods use that
account, which defaults to `orbitjob-task`; existing Jobs retain their original
Pod identity. New Pods inherit image-pull credentials from the selected account.
If the old installation kept private-registry credentials only on `default`,
configure the corresponding references on the selected task account before any
controlled or resumed workload starts.

The Chart also manages this task account in additional mapped namespaces.
If a namespace already contains an account with the same name, check its Helm
ownership before upgrading. Prefer an unused name dedicated to this installation.
Adopting an existing account requires a separate review of its owner, consumers
and pull credentials; do not take ownership of unrelated resources to make an
upgrade succeed.

Review how maintenance writes will pass the candidate's admission policy.
`admission.nativeWriters` defaults to `[]`; a principal that previously used
`kubectl` may be unable to restore a workload CR after the upgrade. Use an
authorized checked-definition API where it supports the resource, or review
and configure the actual native-writer identity before the outage. Do not
broadly allow `kubernetes-admin` as a native writer to make restoration pass.
Legacy v0 execution-profile compatibility does not establish that the checked
v1 definition API can replace every historical resource.

### Check archive storage before upgrade

For a retained log archive, review the existing StatefulSet template, the
claim bound to the current Pod and that claim's StorageClass before stopping
writers. `logs.storage` and `logs.storageClass` set the archive StatefulSet's
claim template. Changing an existing PVC is a separate Kubernetes operation.
The default archive claim is `data-orbitjob-log-archive-0`.

```bash
(
  set -euo pipefail
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}")
  namespace=${RELEASE_NAMESPACE:?Select the release namespace first}
  claim=${ARCHIVE_CLAIM:-data-orbitjob-log-archive-0}
  "${kube[@]}" -n "$namespace" get statefulset orbitjob-log-archive \
    -o 'custom-columns=STATEFULSET:.metadata.name,TEMPLATE:.spec.volumeClaimTemplates[*].metadata.name,REQUEST:.spec.volumeClaimTemplates[*].spec.resources.requests.storage,CLASS:.spec.volumeClaimTemplates[*].spec.storageClassName'
  "${kube[@]}" -n "$namespace" get pvc "$claim" \
    -o 'custom-columns=CLAIM:.metadata.name,STATE:.status.phase,REQUEST:.spec.resources.requests.storage,CAPACITY:.status.capacity.storage,CLASS:.spec.storageClassName,PV:.spec.volumeName'
  volume=$("${kube[@]}" -n "$namespace" get pvc "$claim" -o jsonpath='{.spec.volumeName}')
  storage_class=$("${kube[@]}" -n "$namespace" get pvc "$claim" -o jsonpath='{.spec.storageClassName}')
  "${kube[@]}" get pv "${volume:?The archive claim has no bound PV}" \
    -o 'custom-columns=CAPACITY:.spec.capacity.storage,CLASS:.spec.storageClassName,RECLAIM:.spec.persistentVolumeReclaimPolicy'
  if [[ -n $storage_class ]]; then
    "${kube[@]}" get storageclass "$storage_class" \
      -o 'custom-columns=CLASS:.metadata.name,PROVISIONER:.provisioner,CAN-EXPAND:.allowVolumeExpansion'
  else
    printf '%s\n' 'The live claim has no StorageClass. Review the bound volume with the storage administrator.'
  fi
)
```

Next, use the candidate chart and reviewed values from this session to submit
only the archive template as a Kubernetes server dry-run patch. Run this when
the existing archive and its candidate are both enabled. The command uses the
cluster's update validation without persisting the patch. It requires patch
permission on the existing StatefulSet. A render or Helm server dry run alone
can succeed when this API check rejects a claim-template change.

```bash
(
  set -euo pipefail
  umask 077
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}")
  namespace=${RELEASE_NAMESPACE:?Select the release namespace first}
  : "${CANDIDATE_MANIFEST:?Render the candidate first}"
  patch_file=$(mktemp "${TMPDIR:-/tmp}/orbitjob-archive-template.XXXXXXXX")
  trap 'rm -- "$patch_file"' EXIT
  helm template "${RELEASE_NAME:?Select the existing release first}" "${CANDIDATE_CHART:?Select the candidate chart first}" \
    --namespace "$namespace" --is-upgrade "${CANDIDATE_HELM_VALUES[@]}" \
    --show-only templates/log-archive.yaml |
    "${kube[@]}" create --dry-run=client --validate=false -f - -o json |
    python3 -c '
import json
import sys

remaining = sys.stdin.read().lstrip()
templates = []
decoder = json.JSONDecoder()
while remaining:
    obj, end = decoder.raw_decode(remaining)
    remaining = remaining[end:].lstrip()
    if obj.get("kind") == "StatefulSet" and obj["metadata"].get("name") == "orbitjob-log-archive":
        templates.append(obj["spec"]["volumeClaimTemplates"])
if len(templates) != 1 or not templates[0]:
    raise SystemExit("Could not identify the existing archive template in the candidate.")
for claim in templates[0]:
    print("Candidate template:", claim["metadata"]["name"], claim["spec"]["resources"]["requests"]["storage"], file=sys.stderr)
json.dump({"spec": {"volumeClaimTemplates": templates[0]}}, sys.stdout)
' > "$patch_file"
  "${kube[@]}" -n "$namespace" patch statefulset orbitjob-log-archive \
    --dry-run=server --type merge --patch-file "$patch_file" -o name
)
```

To check API acceptance of a separate expansion on the bound claim, enter the
proposed request from the storage plan. This server dry run validates the PVC
update without resizing the volume. Use the approved request and actual bound
claim from the inventory above.

```bash
(
  set -euo pipefail
  printf '%s' 'Proposed archive PVC request (for example, 20Gi): ' >&2
  IFS= read -r request
  : "${request:?Enter the proposed storage request}"
  patch=$(python3 -c 'import json, sys; print(json.dumps({"spec": {"resources": {"requests": {"storage": sys.argv[1]}}}}))' "$request")
  kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" \
    patch pvc "${ARCHIVE_CLAIM:-data-orbitjob-log-archive-0}" \
    --dry-run=server --type merge --patch "$patch" -o name
) </dev/tty
```

- If Kubernetes accepts the template check, continue the upgrade review with
  the retained claim. Review capacity and filesystem headroom separately.
- If Kubernetes rejects a change to the template, keep the installed
  `logs.storage` and `logs.storageClass` values for an ordinary upgrade.
  An existing archive that needs more space can use a separate PVC expansion
  if its live StorageClass allows expansion and its volume driver supports it.
  Follow [Kubernetes PVC expansion](https://kubernetes.io/docs/concepts/storage/persistent-volumes/#expanding-persistent-volumes-claims)
  with the storage administrator. Acceptance of a direct PVC resize request
  still requires monitoring the storage driver and the mounted filesystem.
  Keep the installed claim template even when the live PVC grows.
- If expansion is unsupported, the class must change or the archive is being
  replaced, agree on a separate storage migration. Use the coordinated
  [backup and recovery procedure](backup-and-recovery.md) and verify the copy
  against the archive's database directory and collector state before cutover.

Check the new PVC capacity and available filesystem space before increasing
the [archive allocation and reserve settings](../execution-logs.md#installation-and-capacity).
Those settings govern archive admission. The storage backend supplies capacity.

### Verify the candidate hook Secret keys

Before stopping writers or starting the upgrade, compare the candidate's
owner initialization, migration and bootstrap hook references with the
existing release namespace. A rendered hook or successful Job server dry run
can reference a key that the kubelet cannot supply when the Pod starts.

Run the following check in the same Bash session used to render the candidate.
The Kubernetes identity needs permission to read the named Secrets in the
selected namespace. The command checks required `secretKeyRef` keys in the
three hook container environments and prints names and results only.

```bash
(
  set -euo pipefail
  ns=${RELEASE_NAMESPACE:?Select the release namespace first}
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}"
    --namespace "$ns" --request-timeout=10s)
  refs=$(helm template "${RELEASE_NAME:?Select the existing release first}" \
    "${CANDIDATE_CHART:?Select the candidate chart first}" --namespace "$ns" \
    --is-upgrade "${CANDIDATE_HELM_VALUES[@]}" \
    --show-only templates/owner-init-job.yaml \
    --show-only templates/migrate-job.yaml \
    --show-only templates/bootstrap-job.yaml |
    "${kube[@]}" create --dry-run=client --validate=false -f - -o go-template='
{{- $job := .metadata.name -}}
{{- range .spec.template.spec.containers -}}
  {{- range .env -}}
    {{- with .valueFrom -}}{{- with .secretKeyRef -}}
      {{- if not .optional -}}{{printf "%s\t%s\t%s\n" $job .name .key}}{{- end -}}
    {{- end -}}{{- end -}}
  {{- end -}}
{{- end -}}')
  if [[ -z $refs ]]; then
    printf '%s\n' 'No required hook Secret key references could be established.' >&2
    exit 1
  fi
  failed=0
  while IFS=$'\t' read -r job secret key; do
    if ! keys=$("${kube[@]}" get "secret/$secret" --ignore-not-found -o go-template='
{{- range $name, $_ := .data -}}{{printf "%s\n" $name}}{{- end -}}'); then
      printf '[UNVERIFIED] %s needs %s/%s key %s\n' "$job" "$ns" "$secret" "$key"
      failed=1
    elif grep -Fxq -- "$key" <<< "$keys"; then
      printf '[PRESENT] %s needs %s/%s key %s\n' "$job" "$ns" "$secret" "$key"
    else
      printf '[ABSENT] %s needs %s/%s key %s\n' "$job" "$ns" "$secret" "$key"
      failed=1
    fi
  done <<< "$refs"
  exit "$failed"
)
```

For an absent key, confirm the intended Secret and key with the installation
credential owner. Prepare the correct existing credentials for the candidate,
then repeat the check before entering maintenance. An unverified result
requires a maintainer with the necessary read permission. The displayed Job
names come from the local render. Helm assigns the upgrade revision when it
runs the hooks. Key presence establishes the Kubernetes reference only.
Use the database procedure to verify the credentials and migration inputs.

### Validate candidate database migrations

Before pausing submissions, use the existing installation's protected libpq
service and an account with `SELECT` on `public.schema_migrations`. Confirm the
service selects the intended PostgreSQL database and TLS settings. Use a
password-file or service-profile connection as in the
[PostgreSQL backup procedure](backup-and-recovery.md#back-up-postgresql).
Set `PGSERVICE` to the administrator-provided service name in this Bash session.
The migration query below requires that name and selects it explicitly; a
service selected only inside a backup subshell does not remain selected here.
Check its target with `psql --dbname="service=$PGSERVICE" -X -w -c '\conninfo'`
before collecting the ledger.

Use the verified package's `orbitjob-configure` when it provides
`check-migrations`. If the candidate archive predates that command, set
`ORBITJOB_MIGRATION_CHECKER` to the configuration binary from a verified
installation bundle that includes it. Keep the reviewed candidate Chart and
component images selected. Source installations can use the command from a
reviewed checkout.

```bash
unset CANDIDATE_MIGRATION_LEDGER CANDIDATE_MIGRATION_MANIFEST
migration_checker=(go run ./cmd/configure)
if [[ -n ${ORBITJOB_MIGRATION_CHECKER:-${ORBITJOB_CONFIGURE:-}} ]]; then
  migration_checker=("${ORBITJOB_MIGRATION_CHECKER:-$ORBITJOB_CONFIGURE}")
fi
if test -n "${PGSERVICE:?Set the approved installation libpq service name first}" &&
  test -s "${CANDIDATE_MANIFEST:?Render the candidate first}" &&
  CANDIDATE_MIGRATION_LEDGER=$(mktemp "${TMPDIR:-/tmp}/orbitjob-migration-ledger.XXXXXXXX") &&
  CANDIDATE_MIGRATION_MANIFEST=$(mktemp "${TMPDIR:-/tmp}/orbitjob-migrations.XXXXXXXX") &&
  PGOPTIONS="${PGOPTIONS:+$PGOPTIONS }-c default_transaction_read_only=on" \
    psql --dbname="service=$PGSERVICE" -X -w --csv -v ON_ERROR_STOP=1 \
      -c 'SELECT version, name, checksum FROM public.schema_migrations ORDER BY version;' \
      > "$CANDIDATE_MIGRATION_LEDGER" &&
  helm template "${RELEASE_NAME:?Select the existing release first}" "$CANDIDATE_CHART" \
    --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" \
    --is-upgrade "${CANDIDATE_HELM_VALUES[@]}" \
    --show-only templates/migrations-configmap.yaml > "$CANDIDATE_MIGRATION_MANIFEST" &&
  "${migration_checker[@]}" check-migrations --ledger "$CANDIDATE_MIGRATION_LEDGER" \
    --manifest "$CANDIDATE_MIGRATION_MANIFEST"; then
  printf 'Saved verified migration inputs to %s and %s.\n' \
    "$CANDIDATE_MIGRATION_LEDGER" "$CANDIDATE_MIGRATION_MANIFEST"
else
  unset CANDIDATE_MIGRATION_LEDGER CANDIDATE_MIGRATION_MANIFEST
  printf 'Resolve the migration check failure before starting maintenance.\n' >&2
  false
fi
```

The checker compares the applied names and checksums to the candidate's
mounted ConfigMap bytes. It reports how many later migrations are pending.
An omitted or changed applied migration requires a compatible candidate or a
reviewed compatibility plan. Keep the tested files with the upgrade record and
rerun the check if the database target, Chart or candidate values change. A
matching prefix establishes file identity. Test the pending SQL on an isolated
copy of the installation before the maintenance window.

### Validate the candidate CRDs

Before pausing submissions or stopping components, save the candidate chart's
CRDs and ask the target API server to validate them in a server dry run.
This checks the proposed definitions against the installed CRDs, including
their stored versions, without persisting changes. Keep the tested file with
the candidate plan for the later apply. Repeat the check if the candidate chart
changes.

```bash
unset CANDIDATE_CRDS
if verify_upgrade_target &&
  test -s "${CANDIDATE_MANIFEST:?Render the candidate first}" &&
  CANDIDATE_CRDS=$(mktemp "${TMPDIR:-/tmp}/orbitjob-candidate-crds.XXXXXXXX") &&
  helm show crds "${CANDIDATE_CHART:?Select the candidate chart first}" > "$CANDIDATE_CRDS" &&
  test -s "$CANDIDATE_CRDS" &&
  kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    apply --dry-run=server -f "$CANDIDATE_CRDS"; then
  printf 'Validated candidate CRDs: %s\n' "$CANDIDATE_CRDS"
else
  unset CANDIDATE_CRDS
  printf 'Candidate CRDs did not pass preflight. Check the chart and the API server error before starting maintenance.\n' >&2
  false
fi
```

If the API server reports that a stored version is missing, choose a candidate
that retains that version or complete a reviewed storage-version migration
before removing it. Keep the installed stored-version status as the record
of that migration.

Run `verify_upgrade_target` before selecting the backup destination.
Before pausing sources or stopping components, use the
[backup procedure](backup-and-recovery.md) to create a new directory and save
the source reference, live configuration and credentials. Return here to begin
the drain. Keep the same directory for the database and storage copies taken
after the drain.

## Stop submissions and drain

Confirm the recorded upgrade target immediately before pausing any sources or
stopping components. For application writes, check that clients are using the
approved Admin origin for that same installation.

```bash
verify_upgrade_target
```

Stop and block manual trigger, Function invoke, webhook and other submission
clients, including native workload CR submitters. Choose the procedure for the
installed version. v0.2.1 has no `execution-controls` API, `ManageExecution`
permission or source-control pause columns.

### Installations with execution controls

Use this procedure only when the installed version provides
`GET /api/v1/<kind>/<id>/execution-controls`. For every affected Job, Workflow,
Function and Check, use the same tenant scope for reads and writes. Pass the
target tenant as the `tenant_id` query parameter when using platform
credentials. A tenant key can omit it or pass its own tenant ID.

1. Read its `GET /api/v1/<kind>/<id>/execution-controls` response using the
   required resource Get permission. In a private maintenance record, save the
   effective tenant selected for the request alongside the source identity,
   version and both pause values returned in the response.
2. PATCH the controls with the current `version`, `schedule_paused: true` and
   the original `execution_paused` value. The write needs the independent
   `ManageExecution` permission. Preserve an existing execution pause.
3. Wait for accepted work to finish or cancel it through the supported API.
   Include accepted but unpublished runs, workflow steps and retained Pods in
   the inventory. `ExecutionUnknown` and `CancelUnknown` remain unresolved.
4. After the drain, PATCH the acknowledged current `version` with both
   required fields, `schedule_paused: true` and `execution_paused: true`.
   Confirm that no submission was accepted during the final boundary.

A 409 requires a fresh read and comparison with the last acknowledged write.
Do not overwrite an intervening administrator change. A timed-out write has an
unknown outcome; observing equal values later does not prove ownership of it.
Save each successful PATCH response as the maintenance write receipt.
If an existing execution pause prevents a Workflow from draining, stop the
affected procedure and obtain that source owner's decision.

For an older image whose Check loop does not enforce source schedule pause,
also pause each active Check definition with
`POST /api/v1/checks/<id>/pause` and `{"version":N}` from its definition read.
This needs `check:Get` and `check:Pause`. Preserve the original status, tenant,
ID, creation time, definition version and acknowledged pause response. Keep
Check definition versions separate from source-control versions. An already
read batch can still accept a late occurrence, and an older paused Check loop
may not repair an accepted but unpublished run. Observing no activity for
several intervals does not prove that such work is drained.

### Upgrades from v0.2.1

Keep the old Operator available while accepted work drains. Complete the
following steps before stopping all old writers:

1. Save each ScheduledJob and WorkflowJob's original `spec`, UID,
   `resourceVersion`, generation and `spec.suspend` value. Verify the UID and
   set only `spec.suspend: true` with the saved Kubernetes `resourceVersion`
   as a write precondition. Preserve an already suspended CR. Record the
   acknowledged object and confirm its `status.observedGeneration` and actual
   projected definition before treating the suspension as applied.
2. Save Function identities and status. v0.2.1 has read and invoke interfaces
   for Functions, but no pause or resume write API. Keep callers blocked;
   do not change Function status directly in PostgreSQL.
3. Read each Check with `GET /api/v1/checks/<id>` and pause only an active
   definition with `POST /api/v1/checks/<id>/pause` and `{"version":N}`, where
   `N >= 1` is its current definition version. This requires `check:Get` and
   `check:Pause`. Save tenant, ID, `created_at`, original status and version,
   and the successful response's new version. Leave an already paused Check
   paused. A 409 or timed-out write requires review; equal status after a
   timeout does not establish an acknowledged maintenance write.
4. Inventory all accepted receipts against the run ledger, JobRun CRs and
   physical Kubernetes Jobs and Pods. Page through `GET /api/v1/instances`,
   then read each run's `GET /api/v1/instances/<run_id>` and
   `GET /api/v1/instances/<run_id>/attempts`. These reads need `instance:List`
   and `instance:Get`; `POST /api/v1/instances/<run_id>/cancel` needs
   `instance:Cancel`. Function-specific run history contains only terminal
   runs, so an empty history does not prove a drain. Use filters supported by
   v0.2.1; do not send the newer `ExecutionUnknown` phase to its instance API.
5. Check Workflow runs separately with paginated
   `GET /api/v1/workflows/<id>/runs` and
   `GET /api/v1/workflows/<id>/runs/<run_id>`, including each run's steps.
   These reads need `workflow:List` and `workflow:Get`. The v0.2.1 cancel
   endpoint, `POST /api/v1/workflows/<id>/runs/<run_id>/cancel`, needs
   `workflow:Trigger`. Keep the old Operator until existing Workflow runs
   reach confirmed terminal results or cancellation completes: it advances
   existing runs without checking the task Job's `spec.suspend`.

If clients that submit through the Admin API cannot be isolated separately,
save its specification and replica count and stop its entry point after the
preceding API work. Block native CR submitters independently; if that is not
possible, stop the upgrade.
Keep the Operator running for the drain. Once the Admin API is stopped,
repeat and maintain the complete run and Workflow inventory through read-only
database, CR and physical workload inspection; do not depend on its HTTP
interfaces for subsequent observation.

The old ScheduledJob scheduler returns on suspension before `repairOpenRuns`;
the old paused Check loop may also leave accepted but unpublished work
unrepaired. If any accepted but unpublished or otherwise unknown work remains,
stop the upgrade and preserve the receipts, ledger, CRs and physical evidence.
Quiet intervals and suspension alone do not establish a drain. Only after the
complete inventory is drained should all old writers stop, followed by the
final recheck after [stopping the writers](#stop-the-writers).

A JobRun CR can temporarily retain an active phase after v0.2.1's ledger and
bound Attempt become terminal. Keep the old Operator available while checking
its normal status reconciliation against the ledger and physical workloads.
Do not mark a CR terminal manually to satisfy the drain check.

v0.2.1 exposes Workflow `schedule` and `suspend` fields but has no Workflow cron
scheduler. The candidate can schedule these Workflows. Keep their CRs suspended
through candidate verification; enabling a previously ineffective schedule
requires explicit review and is a behavior change.

### Retained execution evidence

Run this block for each execution namespace in the installation's mapping.

```bash
(
  set -e
  printf '%s' 'Mapped execution namespace: ' >&2
  IFS= read -r EXECUTION_NAMESPACE || exit 1
  kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    get pods -n "${EXECUTION_NAMESPACE:?Enter the execution namespace}" \
    -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.metadata.finalizers}{"\n"}{end}'
) </dev/tty
```

Any remaining `orbitjob.io/termination-evidence` obligation requires a compatible
Operator and PostgreSQL until proof is committed and the Operator releases its
own finalizer. Do not force-delete retained Pods, clear finalizers or release a
Forbid slot from the absence of an API object.

## Stop old writers and back up

### Stop the writers

Save actual component specifications and replica counts before stopping them.
Suspend external reconcilers that can recreate or rescale the old workloads.
Settle or record all in-flight checked definition saves, including saves whose
outcome is unknown. The Admission webhook can update a definition operation
after the Admin API has submitted the corresponding Kubernetes request. Leave
the webhook configured to reject writes if its backend is unavailable.

For the standard Deployment names, stop the Admin API, Scheduler, Operator and,
if installed, Admission. Check that none of their old Pods remains.

```bash
(
  set -e
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}"
    -n "${RELEASE_NAMESPACE:?Select the release namespace first}")
  admission=$("${kube[@]}" get deployment orbitjob-admission --ignore-not-found -o name)
  deployments=(deployment/orbitjob-admin-api deployment/orbitjob-scheduler deployment/orbitjob-operator)
  if [[ -n $admission ]]; then
    deployments+=("$admission")
  fi
  verify_upgrade_target || exit 1
  "${kube[@]}" scale "${deployments[@]}" --replicas=0
  selector='app.kubernetes.io/name in (orbitjob-admin-api,orbitjob-scheduler,orbitjob-operator,orbitjob-admission)'
  "${kube[@]}" wait --for=delete pod -l "$selector" --timeout=5m
  remaining=$("${kube[@]}" get pods -l "$selector" -o name)
  [[ -z $remaining ]] || { printf 'Writer Pods remain:\n%s\n' "$remaining" >&2; exit 1; }
)
```

Use the replica counts you recorded when restoring service. After the writers
stop, recheck the Run ledger, physical workloads and recorded definition-save
outcomes. Keep submissions closed and investigate late or unresolved work before
migrating.

If the installed release has a log collector, keep the archive available
until collection has drained. Check offsets, queued chunks and the archive's
output for the last executions. Readiness alone is insufficient evidence of
an empty queue. Record each collector's node and state path. With ephemeral
collector storage, verify that all required output is already in the archive
before removing Pods, since pod-local storage disappears with them.

Suspend any external reconciler that could recreate the collector during
maintenance. If this release owns the standard collector DaemonSet, run the
following block with `jq` after checking the drain. It saves the live manifest
in the existing backup directory and uses foreground deletion with Kubernetes
UID and resource-version preconditions. The procedure removes only the
DaemonSet and its dependent Pods. Keep the archive PVC and node state paths.

```bash
(
  set -e
  set -o pipefail
  umask 077
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}"
    -n "${RELEASE_NAMESPACE:?Select the release namespace first}")
  collector=orbitjob-log-collector
  manifest=$("${kube[@]}" get daemonset "$collector" -o json) || exit 1
  uid=$(jq -er --arg release "${RELEASE_NAME:?Select the release first}" \
    --arg namespace "$RELEASE_NAMESPACE" '
      select(.metadata.annotations["meta.helm.sh/release-name"] == $release and
             .metadata.annotations["meta.helm.sh/release-namespace"] == $namespace)
      | .metadata.uid | strings | select(length > 0)
    ' <<< "$manifest") || exit 1
  version=$(jq -er '.metadata.resourceVersion | strings | select(length > 0)' <<< "$manifest") || exit 1
  printf 'Collector: %s/%s; UID: %s; cluster: %s\n' \
    "$RELEASE_NAMESPACE" "$collector" "$uid" "$KUBE_CONTEXT" >&2
  printf '%s' 'After verifying the flush and storage paths, type "stop collector": ' >&2
  IFS= read -r CONFIRM || exit 1
  [[ $CONFIRM == 'stop collector' ]] || exit 1
  verify_upgrade_target || exit 1
  saved=$(mktemp "${BACKUP_DIR:?Create the backup directory first}/collector-daemonset.XXXXXXXX") || exit 1
  printf '%s\n' "$manifest" > "$saved" || exit 1
  printf 'Saved previous collector manifest to %s\n' "$saved"
  jq -n --arg uid "$uid" --arg version "$version" '{
      apiVersion: "v1", kind: "DeleteOptions", propagationPolicy: "Foreground",
      preconditions: {uid: $uid, resourceVersion: $version}
    }' |
    "${kube[@]}" delete --raw "/apis/apps/v1/namespaces/$RELEASE_NAMESPACE/daemonsets/$collector" -f - >/dev/null || exit 1
  "${kube[@]}" wait --for=delete "daemonset/$collector" --timeout=5m || exit 1
  remaining=$("${kube[@]}" get pods -l "app.kubernetes.io/name=$collector" -o name) || exit 1
  [[ -z $remaining ]] || { printf 'Collector Pods remain:\n%s\n' "$remaining" >&2; exit 1; }
) </dev/tty
```

If the deletion is rejected or times out, inspect live ownership, the
DaemonSet and the remaining Pods before proceeding. Keep the old collector
absent through the pre-upgrade hooks. After the collectors stop, run
`verify_upgrade_target` before stopping the archive. Confirm that its Pods
have exited and keep PostgreSQL available for the coordinated backup. Copy
each host-backed collector directory as a unit to an independent destination
before migration.
For v0.2.1, which ships neither component, or installations that disable either
component, record which components are absent and back up the actual stores.
Review storage and capacity for any collector or archive the candidate adds.

### Back up the drained installation

Use the existing backup directory to [dump PostgreSQL](backup-and-recovery.md#back-up-postgresql),
copy the archive and collector storage where present, and verify the coordinated
backup before any schema changes.

## Apply CRDs and upgrade

Helm does not update CRDs in a chart's `crds/` directory during an ordinary
upgrade. Review the CRD changes before this step. Their compatibility is part
of the maintenance boundary. With old publishers stopped and the backup
verified, apply the saved CRD file from the
[candidate preflight](#validate-the-candidate-crds).

```bash
verify_upgrade_target &&
  test -s "${CANDIDATE_MANIFEST:?Render the candidate first}" &&
  test -s "${CANDIDATE_CRDS:?Validate the candidate CRDs first}" &&
  kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" apply -f "$CANDIDATE_CRDS"
```

After the CRDs apply successfully, run the candidate upgrade with the same
release namespace, Secret, migration input channel and reviewed values file.

```bash
verify_upgrade_target &&
  test -s "${CANDIDATE_MANIFEST:?Render the candidate first}" &&
  test -s "${CANDIDATE_CRDS:?Validate the candidate CRDs first}" &&
  test -s "${CANDIDATE_MIGRATION_LEDGER:?Validate the candidate database migrations first}" &&
  test -s "${CANDIDATE_MIGRATION_MANIFEST:?Validate the candidate database migrations first}" &&
  helm upgrade "${RELEASE_NAME:?Select the existing release first}" "${CANDIDATE_CHART:?Select the candidate chart first}" \
    --kube-context "${KUBE_CONTEXT:?Select the installation context first}" \
    --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" \
    --reset-values "${CANDIDATE_HELM_VALUES[@]}" \
    --wait --wait-for-jobs --timeout 10m
```

After the hooks succeed, Helm applies the candidate manifests. If the
candidate enables collection, it recreates the chart-managed DaemonSet.
Confirm that its UID differs from the saved manifest for a removed collector.
Check rollout status and verify that `desiredNumberScheduled` is greater than
zero and that `numberReady` equals it. Confirm that the Pods use the intended
node paths and that newly collected output reaches the archive. Keep source-control pauses, legacy CR suspension,
Check definition pauses and blocked submission clients in place during this
startup. If manual component-by-component startup is required,
prepare and review a manifest transformation that holds the relevant workloads
before using Helm; the chart has no common replica-hold setting.

On any hook failure, keep submissions paused. Inspect the complete migration
ledger before retrying: earlier migrations can already be committed. Preserve
the original Helm ConfigMap byte representation. Never bypass a checksum
failure by editing the ledger or historical SQL.

### Establish candidate execution controls

For retained Jobs and Workflows, rediscover each current active revision ID
through the candidate's authorized definition interface; Functions and Checks
use their retained definition IDs. Apply the same tenant scope as above. Read
`GET /api/v1/<kind>/<id>/execution-controls` with the corresponding ID. Record
the effective tenant selected for the request. Save `source_mode`, `source_uid`,
`version`, both pause values, `actor` and `updated_at` from the response, including
which audit fields are absent. Migration
`0022` does not backfill controls: an unset row reads as version `0` with both
pause values `false`. These values do not record ownership of a legacy CR or
Check pause.

If this maintenance adds a candidate control hold, PATCH with the actual
current version and both intended pause values using `ManageExecution`.
Preserve the acknowledged response separately from the legacy maintenance
record. Continue to hold legacy CRs, Check definitions and clients while
candidate checks run. Restore a candidate control only against this
maintenance's own acknowledged write, under the rules below.

A Workflow with `executionPolicyVersion: 1` requires each referenced Job's
active revision to have resolved execution policy version 1 settings and an
immutable image digest. Retained execution policy version 0 Jobs do not meet
this requirement automatically. Review and publish compliant Jobs through the
[Job authoring flow](../tasks/manage-jobs.md) before referencing them from
these Workflows.

The API can accept a trigger for a projected Workflow even when a referenced
Job is not ready. Its WorkflowRun can remain `Pending` with
`workflow_reference_not_ready` before a run ledger or steps exist. Preserve the
accepted WorkflowRun receipt and inspect its conditions and referenced Job
versions; trigger acceptance alone does not establish parent-run admission.

### Verify Console after the Admin API rollout

Wait for the Admin API Deployment to finish its rollout. If old and new
replicas serve requests during a rollout, a document from one replica can
reference a module unavailable on the other.

```bash
kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
  --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" \
  rollout status deployment/orbitjob-admin-api --timeout=5m
```

Check the same HTTPS origin users open. In a browser without cached Console
resources, open the Console with the Network panel recording. Confirm the
document, its entry module and its referenced styles and preload modules
return HTTP 200 with the expected content types. Sign in with an authorized
account and open a workspace route that loads another module. Verify the
route displays and its module loads through the same origin.

The Admin API sends `Cache-Control: no-store` on new Console entry documents,
including direct navigation to a workspace route. Preserve that policy
through the reverse proxy. Hashed static resources can still be cached.
If the browser receives HTTP 200 for the document and HTTP 404 for its entry
module, compare the requested module path with the current Admin response.
If a reverse proxy retained older HTML, invalidate or bypass its cached
Console documents and repeat the check at the user-facing origin. A new
cache policy does not remove previously cached responses.

In a tab left open across the upgrade, an older module may be requested
when the user opens an unvisited route. If the tab displays **Page unavailable**,
record any pending or unknown request IDs and receipts from **Activity**.
Use navigation to reopen the editor and preserve changes held only in memory
before reloading. Select **Reload page** and reopen the editor in the same
browser tab, active session and workspace. The editor can recover drafts
that the previous version saved in that tab. Reloading cannot recover input
the previous version kept only in memory.

An older Console may label the ordinary reload **Reload and clear local
state**. Reloading keeps existing tab storage but clears in-memory Activity.
Clearing browser storage is a separate action and can remove drafts and
recovery records.

## Verify and resume

Require all of the following before normal submissions resume:

1. The expected component images are running, rollout checks succeed, database
   migration rows match the candidate inputs and credentials remain consistent.
2. Historical definitions, run and attempt identity, account login and retained
   output remain readable through the authorized interfaces. The
   [Console works through the user-facing origin](#verify-console-after-the-admin-api-rollout).
3. Collector storage and archive budgets match real capacity; collection and
   reads survive their intended restarts. Check internal certificate validity.
4. Execution-isolation inventory is fresh and complete, with no unresolved
   obligation from the drain. Use the observation timestamp and collection
   success alongside counts. Replica snapshots must not be summed.
5. One deliberately enabled test source validates, saves, projects, triggers
   and reaches the expected terminal result with correct identity and logs.
   Check idempotent replay, cancellation and allowed/denied destinations.
6. [Monitoring](monitoring.md) has healthy targets and rules, and any missing
   monitor or evidence source is understood.

Restore source-control pauses only when the source UID, control version and
both pause values still match the last acknowledged maintenance write. Apply
restoration with the verified CAS version and both original pause values. A changed identity/version,
concurrent edit or ambiguous response requires review. Restore an originally
paused source to its original pause state. Do not use a legacy CR or Check
pause record as a candidate control write receipt.

Restore a legacy CR separately through the reviewed checked-definition API or
native writer. Verify the maintenance record, current UID, `resourceVersion`
and relevant `spec` against the acknowledged suspension; account for reviewed
candidate projection changes and stop on concurrent or unexplained edits.
Restore only the original `spec.suspend` value with the current verified
Kubernetes `resourceVersion` precondition. Preserve original suspensions.
For Workflow schedules that v0.2.1 did not execute, obtain the explicit schedule
review before unsuspending them.

Resume a Check definition separately and only if this maintenance changed it
from active to paused. Confirm tenant, ID, creation time, status and exact
acknowledged definition version, then use
`POST /api/v1/checks/<id>/resume` with that version and `check:Resume`.
A cursor timestamp or old audit actor does not prove ownership of a pause.

Record actual candidate, environment, checks and remaining limits in the
installation's maintenance records. Upgrade evidence applies to the recorded
versions and configuration. Production throughput and high availability require
separate qualification.

## Recover from a failed upgrade

Keep submissions paused and retain failed hooks, application logs and data.
Collect the [installation snapshot](troubleshooting.md#collect-an-installation-snapshot)
to record the exact namespace, release, revision and status before deciding how
to recover. If the Helm client disconnected, use the
[release revision check](../setup/installation.md#reopen-the-installation-instructions)
to compare the latest revision with the intended change. For a pending
revision, establish whether its Helm operation is still running before retrying.
Prefer a compatible corrective version when it preserves the recorded schema
and execution facts. Restoring old Deployment specifications is safe only when
the old binaries still honor the new database, resource-address and execution
contracts.

### Review a retained revision before deciding on rollback

Start this review before the maintenance window. Record the current revision,
the proposed upgrade and the exact earlier revision you would consider for
recovery. Compare the earlier revision's stored image references and settings
with the intended recovery point. Identical Chart and application versions can
still identify revisions with different images and migration inputs.

After an attempted change, repeat the review with a fresh read-only export of
the current database ledger. Use the CSV query and connection instructions in
[Validate candidate database migrations](#validate-candidate-database-migrations).
Set `ROLLBACK_LEDGER` to that export. Set `ROLLBACK_TARGET_REVISION` to the
earlier, previously deployed revision chosen from `helm history`. Use the
verified `ORBITJOB_MIGRATION_CHECKER` binary from the candidate migration review,
or set it to a verified tool that provides `check-migrations`.

The migration ConfigMap for an installed OrbitJob revision is stored with its
Helm hooks. The regular stored manifest helps review the deployed resources.
The following read-only check extracts the ConfigMap mounted by the historical
migration Job at `/migrations`, then compares its bytes and names with the
current ledger. Keep the private directory with the maintenance record. The
retained manifests may contain Secrets.

```bash
unset ROLLBACK_REVIEW_DIR
if ROLLBACK_REVIEW_DIR=$(mktemp -d "${TMPDIR:-/tmp}/orbitjob-rollback-review.XXXXXXXX") && (
  set -euo pipefail
  umask 077
  ns=${RELEASE_NAMESPACE:?Select the installed release namespace first}
  name=${RELEASE_NAME:?Select the installed release first}
  ctx=${KUBE_CONTEXT:?Select the installation context first}
  target=${ROLLBACK_TARGET_REVISION:?Select the earlier deployed revision from Helm history}
  [[ $target =~ ^[1-9][0-9]*$ ]] || { printf '%s\n' 'Enter an explicit positive revision.' >&2; exit 1; }
  helm_release=("$name" --kube-context "$ctx" --namespace "$ns")
  kube=(kubectl --context "$ctx" --namespace "$ns" --request-timeout=10s)
  helm get metadata "${helm_release[@]}" -o json > "$ROLLBACK_REVIEW_DIR/current.json"
  helm get metadata "${helm_release[@]}" --revision "$target" -o json > "$ROLLBACK_REVIEW_DIR/target.json"
  python3 - "$ROLLBACK_REVIEW_DIR" "$ns" "$name" "$target" <<'PY'
import json
from pathlib import Path
import sys

directory, namespace, name, revision = sys.argv[1:]
current = json.loads((Path(directory) / "current.json").read_text())
target = json.loads((Path(directory) / "target.json").read_text())
if (any(record.get("name") != name or record.get("namespace") != namespace for record in (current, target))
        or target.get("revision") != int(revision) or target["revision"] >= current["revision"]
        or target.get("status") not in ("deployed", "superseded")):
    raise SystemExit("Cannot verify the selected earlier deployment from retained Helm history.")
for label, record in (("Latest", current), ("Review target", target)):
    print(f"{label} {namespace}/{name} revision {record['revision']}: {record['status']}, chart {record['version']}, app {record['appVersion']}.")
PY
  helm get manifest "${helm_release[@]}" --revision "$target" > "$ROLLBACK_REVIEW_DIR/target-manifest.yaml"
  helm get hooks "${helm_release[@]}" --revision "$target" |
    "${kube[@]}" create --dry-run=client --validate=false -f - -o json |
    python3 -c '
import json
import sys

objects = []
remaining = sys.stdin.read().lstrip()
decoder = json.JSONDecoder()
while remaining:
    obj, end = decoder.raw_decode(remaining)
    objects.append(obj)
    remaining = remaining[end:].lstrip()
jobs = []
for job in objects:
    if job["kind"] != "Job":
        continue
    spec = job["spec"]["template"]["spec"]
    mounts = {mount["name"] for container in spec["containers"] for mount in container.get("volumeMounts", [])
              if mount["mountPath"] == "/migrations" and not (mount.get("subPath") or mount.get("subPathExpr"))}
    for volume in spec.get("volumes", []):
        source = volume.get("configMap", {})
        if volume["name"] in mounts and source.get("name") and not source.get("items"):
            jobs.append((job["metadata"]["name"], source["name"]))
if len(jobs) != 1:
    raise SystemExit("The retained hooks did not identify a single whole migration ConfigMap mount.")
job_name, source_name = jobs[0]
configs = [obj for obj in objects if obj["kind"] == "ConfigMap" and obj["metadata"]["name"] == source_name]
if len(configs) != 1 or not configs[0].get("data"):
    raise SystemExit("The migration ConfigMap mounted by the historical Job is unavailable.")
print(f"Historical migration hook {job_name} mounts {source_name}.", file=sys.stderr)
json.dump(configs[0], sys.stdout)
' > "$ROLLBACK_REVIEW_DIR/target-migrations.json"
  "${ORBITJOB_MIGRATION_CHECKER:?Select the verified checker}" check-migrations \
    --ledger "${ROLLBACK_LEDGER:?Export the current migration ledger first}" \
    --manifest "$ROLLBACK_REVIEW_DIR/target-migrations.json"
); then
  printf 'Read-only revision review: %s\n' "$ROLLBACK_REVIEW_DIR"
else
  printf '%s\n' 'Stop the rollback review until the target revision and the current migration ledger can be verified.' >&2
  false
fi
```

| Evidence | Decision |
|---|---|
| The prior revision or its hook is unavailable, or an applied migration is missing or has different bytes | Stop at read-only review. Keep writers paused after a failed change. Choose a compatible corrective version or review coordinated recovery. |
| The earlier revision matches every applied migration, with zero pending | Record the match as migration file evidence. Check the earlier binaries against the current schema, API versions and execution contracts before authorizing a change. |
| The earlier revision shows pending SQL or the latest Helm operation remains pending | Resolve the recorded state before applying any earlier revision. Keep the history, current ledger and failed hook evidence. |
| A resource change still needs validation | Use a targeted Kubernetes server dry run for that resource after reviewing its ownership and inputs. Treat the result as API admission evidence. |

Helm revision history records releases. It does not reverse previously
committed SQL or reconstruct a missing migration archive. Keep the database,
archive, collector and execution evidence aligned with the chosen recovery
boundary.

### Recover data from the coordinated backup

If data restoration is required, stop all writers and restore the coordinated
backup of the database and any archive or collector state present at the backup
boundary. Validate it in isolation first where possible. Do not pair an old
offset database with newer collector chunks, remove
uncertainty facts or roll accounts back independently of their audit history.
See [backup and recovery](backup-and-recovery.md).

## Renew internal TLS certificates

Renew before the serving or client certificates expire. The chart generates
these certificates with a 365-day validity period. Use the selected
installation and reviewed values from the upgrade preparation. Record the
expiration date of the Admission serving certificate and the archive server,
reader and collector certificates.
With the supplied monitoring stack, `OrbitJobAdmissionCertificateExpiring`
warns when a loaded Admission serving certificate has fewer than 30 days left.

### Inspect the public Admission certificates

Use the verified `KUBE_CONTEXT` and `RELEASE_NAMESPACE`. List the Ready Pods
and target port for the Admission Service. The Chart uses service port 443
and Pod port 8443.

```bash
kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
  -n "${RELEASE_NAMESPACE:?Select the release namespace first}" \
  get endpointslices -l kubernetes.io/service-name=orbitjob-admission \
  -o 'jsonpath={range .items[*]}{.ports[?(@.name=="admission")].port}{"\t"}{range .endpoints[*]}{.targetRef.name}{"="}{.conditions.ready}{" "}{end}{"\n"}{end}'
```

In a separate terminal with the same installation selected, set `ADMISSION_POD`
to one Ready endpoint. Keep this port-forward running while you check that Pod.
Repeat for each Ready endpoint, closing the previous forward before reusing
the local port.

```bash
kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
  -n "${RELEASE_NAMESPACE:?Select the release namespace first}" \
  port-forward --address 127.0.0.1 "pod/${ADMISSION_POD:?Select a Ready admission Pod}" \
  "${ADMISSION_LOCAL_PORT:-18443}:8443"
```

In the inspection terminal, use Bash, Python 3 and OpenSSL with hostname
verification support. The command reads the public CA from the selected
webhook and only the serving certificate from the local TLS stream. Use the
same `ADMISSION_LOCAL_PORT` as the port-forward if you changed it.

```bash
(
  set -euo pipefail
  umask 077
  public_files=$(mktemp -d "${TMPDIR:-/tmp}/orbitjob-admission.XXXXXXXX")
  ca="$public_files/webhook-ca.pem"
  leaf="$public_files/serving.pem"
  trap 'rm -f -- "$ca" "$leaf"; rmdir -- "$public_files"' EXIT
  namespace=${RELEASE_NAMESPACE:?Select the release namespace first}
  hostname="orbitjob-admission.$namespace.svc"
  kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    get validatingwebhookconfiguration "orbitjob-definitions-$namespace" -o json |
    python3 -c '
import base64
import json
import sys

namespace = sys.argv[1]
webhooks = json.load(sys.stdin)["webhooks"]
entries = [item["clientConfig"] for item in webhooks
           if item["name"] == "definitions." + namespace + ".orbitjob.io"]
if len(entries) != 1:
    raise SystemExit("The expected Admission webhook was not found.")
service = entries[0].get("service", {})
if service.get("namespace") != namespace or service.get("name") != "orbitjob-admission" or service.get("port", 443) != 443:
    raise SystemExit("The webhook does not target the expected Admission Service.")
sys.stdout.buffer.write(base64.b64decode(entries[0]["caBundle"], validate=True))
' "$namespace" > "$ca"
  printf 'Webhook trust root\n'
  openssl x509 -in "$ca" -noout -subject -enddate -fingerprint -sha256
  verified=false
  if openssl s_client -connect "127.0.0.1:${ADMISSION_LOCAL_PORT:-18443}" \
    -servername "$hostname" -verify_hostname "$hostname" \
    -verify_return_error -CAfile "$ca" -showcerts </dev/null |
    awk '/-----BEGIN CERTIFICATE-----/ && !found { copy=1 }
         copy { print }
         /-----END CERTIFICATE-----/ && copy { copy=0; found=1 }' > "$leaf"; then
    verified=true
  fi
  if [[ -s $leaf ]]; then
    printf 'Serving certificate for %s\n' "$hostname"
    openssl x509 -in "$leaf" -noout -subject -issuer -enddate -fingerprint -sha256
  fi
  if [[ $verified != true || ! -s $leaf ]]; then
    printf 'Admission TLS was not verified. Review the certificate and connection error.\n' >&2
    exit 1
  fi
  openssl verify -purpose sslserver -verify_hostname "$hostname" -trusted "$ca" "$leaf" >/dev/null
  printf 'Admission TLS verified against the webhook trust root.\n'
)
```

Compare the expiration dates when planning renewal. Older Chart cohorts used
the same subject name for the Admission CA and serving certificate. Some
OpenSSL versions report a self-signed certificate for these cohorts. Use that
result as an unverified diagnostic and check Kubernetes admission through the
authorized operation below. The public certificate check covers identity and
trust to the selected Pod. The Kubernetes check covers the API Server's path
and the admission decision.

### Rotate and verify internal certificates

Use a maintenance window with submissions paused and the backup verified.
For Admission, set `admission.tls.rotation` in the candidate values to a new
identifier for this renewal. The chart reuses the generated cohort when an
upgrade repeats that identifier. The webhook configuration stays fail-closed
while the API Server trust bundle and Admission replicas switch over. Check
that each replica is Ready, repeat the public certificate check for each
endpoint, and verify one authorized definition write through the usual API
before reopening submissions.

For the log archive, drain collectors and stop the archive as described in the
writer cutover. Preserve the archive claim and each collector's state path.
Set `logs.tls.rotate: true` for one Helm upgrade. The chart issues an archive
TLS cohort and rolls the Archive, Admin API and Collector workloads to load it.
Remove the flag or set it to `false` in the saved values before the next upgrade.
Verify that a controlled execution reaches the archive through a Collector and
that an authorized reader can retrieve it through Admin API. Recheck the stored
certificate dates and keep submissions paused if either check fails.

## Uninstall a retained installation

Follow the coordinated [backup procedure](backup-and-recovery.md), beginning
with the live-configuration export. Complete the submission pause, drain and
evidence-finalizer checks, stop the writers and verify the backup before
uninstalling.

Inspect the selected release's stored manifest with `helm get manifest` before
running the command. For every `Namespace` in that manifest, verify the
`helm.sh/resource-policy: keep` annotation in the stored manifest. Earlier
charts could manage an execution namespace without that annotation. If an
annotation is missing, stop and retain the release until an upgrade that keeps
the same named namespace has recorded the policy. Verify that behavior with your
Helm version in a disposable installation before using the retained release.
Adding an annotation only to the live Namespace does not update Helm's stored
manifest.

```bash
helm uninstall --kube-context "${KUBE_CONTEXT:?Select the installation context first}" \
  --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" \
  -- "${RELEASE_NAME:?Select the existing release first}"
```

Inspect remaining PVCs, Secrets, CRDs, workload CRs and collector directories.
Helm uninstall is not a complete data-erasure procedure and does not prove that
all physical workloads stopped. Delete retained data only under the installation
owner's explicit retention decision. Do not remove a shared namespace to clean
up OrbitJob resources.
