# Back up and recover an installation

To recover an installation, you need its database, credentials and Kubernetes
configuration from the same maintenance window. If the installation collects
execution logs, include the archive and every collector's queued chunks and
offsets. Before allowing a restored installation to execute work, account for
Jobs that may still be running in the original cluster.

The chart provides no backup controller. The commands below export configuration
and PostgreSQL data. Choose a snapshot or copy method for the archive and
collector filesystems that preserves contents, ownership and permissions.
Test the copies by restoring into an isolated environment before relying on them.

## Before you begin

The operator needs authorized database maintenance access, Kubernetes read/write
access and access to every archive and collector volume. Establish a destination
outside the cluster/node storage being protected. Use encryption and access
controls appropriate for Secrets, account data and raw workload output.

Define the required recovery point, restoration window and original-workload
reconciliation plan. The project does not establish a recovery point objective
(RPO) or recovery time objective (RTO) for this procedure. A readable archive listing or a successful snapshot request is not
a tested restoration.

Back up the installation in this order:

1. Record the source installation, live configuration and storage locations.
2. Block submissions, drain accepted work and stop the writers.
3. Save workload declarations and execution evidence, then copy PostgreSQL,
   archive contents and each collector's stopped state.
4. Verify the copies, record checksums and retain the complete backup outside
   the source cluster and node storage.
5. Restore into isolation and check the recovered data before switching service.

Run the backup commands in the same Bash session. If you started from the
upgrade guide, keep that session so the backup uses the selected release.
For a standalone backup, start a new Bash session and enter the existing
installation's context, namespace and release name. Enter the absolute path
of an existing, access-controlled directory on separate storage. The block
checks the release and prints the path of a new private directory.

```bash
umask 077
unset BACKUP_DIR
if {
  { [[ -n ${KUBE_CONTEXT:-} && -n ${RELEASE_NAMESPACE:-} && -n ${RELEASE_NAME:-} ]] ||
    { kubectl config get-contexts &&
      printf '%s' 'Installation Kubernetes context: ' >&2 &&
      IFS= read -r KUBE_CONTEXT &&
      printf '%s' 'Release namespace: ' >&2 &&
      IFS= read -r RELEASE_NAMESPACE &&
      printf '%s' 'Helm release name: ' >&2 &&
      IFS= read -r RELEASE_NAME; }; } &&
    [[ -n $KUBE_CONTEXT && -n $RELEASE_NAMESPACE && -n $RELEASE_NAME ]] &&
    printf 'Selected Kubernetes context: %s\n' "$KUBE_CONTEXT" &&
    helm status --kube-context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" -- "$RELEASE_NAME" &&
    printf '%s' 'Absolute path of the protected backup storage directory: ' >&2 &&
    IFS= read -r BACKUP_ROOT &&
    [[ $BACKUP_ROOT == /* && -d $BACKUP_ROOT && -w $BACKUP_ROOT ]] &&
    BACKUP_DIR=$(mktemp -d "$BACKUP_ROOT/orbitjob-backup.XXXXXXXX")
} </dev/tty; then
  export KUBE_CONTEXT RELEASE_NAMESPACE RELEASE_NAME BACKUP_DIR
  printf 'Backup directory: %s\n' "$BACKUP_DIR"
else
  unset BACKUP_DIR KUBE_CONTEXT RELEASE_NAMESPACE RELEASE_NAME
  printf 'Backup preparation failed. Check the selected release and backup storage.\n' >&2
  false
fi
```

Check the printed context, namespace and release before collecting data. If
they do not match the intended installation, stop and select the target again.
The export and dump blocks stop at the first error and refuse to overwrite
existing output. After a failed export, keep any partial files separate from
verified backups. Start a retry with a new directory.
If the installation is already paused or stopped, copy the verified
pre-maintenance configuration and maintenance records into the new directory.
Use those saved replica counts and pause values when resuming service.

## Record the source installation

Record the selected release before exporting it. Use the same Bash session as
the backup preparation. The following command reads the UID of the source
cluster's `kube-system` namespace and the selected Helm release metadata. Use
this reference to distinguish installations that reuse a context alias,
namespace, release name or revision.

```bash
(
  set -eCuo pipefail
  cd -- "${BACKUP_DIR:?Create a new backup directory first}"
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}")
  release=("${RELEASE_NAME:?Select the release name first}" --kube-context "$KUBE_CONTEXT"
    --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}")
  cluster_uid=$("${kube[@]}" get namespace kube-system -o jsonpath='{.metadata.uid}')
  source_ref=$(helm get metadata "${release[@]}" --output json |
    python3 -c '
import json
import sys

cluster, namespace, name = sys.argv[1:]
metadata = json.load(sys.stdin)
revision = metadata.get("revision")
chart_version = metadata.get("version")
if (not cluster or metadata.get("namespace") != namespace or metadata.get("name") != name
        or type(revision) is not int or revision < 1
        or not isinstance(chart_version, str) or not chart_version):
    raise SystemExit("Kubernetes and Helm did not identify the selected source installation.")
print(f"{cluster} {namespace}/{name} revision={revision} chart={chart_version}")
' "$cluster_uid" "$RELEASE_NAMESPACE" "$RELEASE_NAME")
  printf '%s\n' "$source_ref" > backup-source.txt
  printf 'Backup source reference: %s\n' "$source_ref"
)
```

Keep this reference in the maintenance record. Confirm the same release and
revision when exporting the configuration and keep that release selected
throughout collection.

Before stopping a running installation for a standalone backup, complete
[Confirm the upgrade target](upgrading.md#confirm-the-upgrade-target) in this
same Bash session using the release selected above. That step defines
`verify_upgrade_target`, which the linked drain and writer-stop commands use.
Compare its recorded reference with `backup-source.txt`; both must identify
the same cluster, release, revision and Chart version. The target check requires
a deployed revision. For a pending or failed Helm operation, first establish
its outcome through the [installation snapshot](troubleshooting.md#collect-an-installation-snapshot)
and the existing maintenance record before changing writers.

## Save Kubernetes configuration and credentials

Before pausing or stopping components, save Helm state and the live Kubernetes
configuration. Live objects can include changes made outside Helm. The example
exports all Secrets and the listed workload types in the release namespace.
Confirm that it is a dedicated OrbitJob namespace when prompted. In a shared
namespace, select the individual OrbitJob objects by name, including the
database Secret and the admission and log TLS Secrets. Confirm ownership before
exporting credentials.

```bash
(
  set -eC
  cd -- "${BACKUP_DIR:?Create a new backup directory first}"
  printf '%s' "Confirm $KUBE_CONTEXT/$RELEASE_NAMESPACE is dedicated to OrbitJob [y/N]: " >&2
  IFS= read -r DEDICATED_NAMESPACE
  [[ $DEDICATED_NAMESPACE == y ]] || exit 1
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}")
  helm get values "$RELEASE_NAME" --kube-context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" -a -o json > helm-values.yaml
  helm get manifest "$RELEASE_NAME" --kube-context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" > helm-manifest.yaml
  "${kube[@]}" get deployment,statefulset,daemonset,service,configmap,secret \
    -n "$RELEASE_NAMESPACE" -o yaml > control-plane.yaml
  "${kube[@]}" get pvc -n "$RELEASE_NAMESPACE" -o yaml > archive-claims.yaml
  "${kube[@]}" get crd scheduledjobs.workloads.orbitjob.io jobruns.workloads.orbitjob.io \
    workflowjobs.workloads.orbitjob.io workflowruns.workloads.orbitjob.io \
    -o yaml > crds-inventory.yaml
) </dev/tty
```

The values file contains JSON, which Helm also accepts as YAML. Also save the
original migration ConfigMap, relevant PV definitions, release metadata,
namespaces, RBAC and admission webhook. Record actual image
IDs/digests, replica counts, mounted archive PVC/PV and collector node paths.
Copy the private generated database state and runtime environment from the
administrator's protected storage.

The configuration export contains plaintext or base64-encoded secrets; base64
is not encryption. Store the export separately from reports and ordinary source
control. Before applying this export to another cluster, review its
server-assigned fields, stored credentials and resource identities.

### Record archive and collector storage for the backup

Read the storage topology before stopping or removing the archive and
collectors. Run the following commands in the selected backup session. They
read the installed objects without reading files on a volume or on a node.
The operator needs access to read Nodes, PersistentVolumes and the release's
namespaced objects. Keep the results with the
[backup source](#record-the-source-installation).

```bash
(
  set -e
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" --request-timeout=10s)
  ns=${RELEASE_NAMESPACE:?Select the release namespace first}
  printf 'UTC %s  Context %s  Release %s/%s\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$KUBE_CONTEXT" "$ns" \
    "${RELEASE_NAME:?Select the release name first}"
  "${kube[@]}" get namespace "$ns" -o name
  "${kube[@]}" -n "$ns" get statefulset/orbitjob-log-archive daemonset/orbitjob-log-collector \
    --ignore-not-found -o 'custom-columns=KIND:.kind,NAME:.metadata.name,UID:.metadata.uid,HELM-RELEASE:.metadata.annotations.meta\.helm\.sh/release-name,READY-REPLICAS:.status.readyReplicas,DESIRED-NODES:.status.desiredNumberScheduled,READY-NODES:.status.numberReady'
  "${kube[@]}" -n "$ns" get pods -l 'app.kubernetes.io/name in (orbitjob-log-archive,orbitjob-log-collector)' \
    -o 'custom-columns=POD:.metadata.name,OWNER-UID:.metadata.ownerReferences[?(@.controller==true)].uid,NODE:.spec.nodeName,READY:.status.conditions[?(@.type=="Ready")].status,ARCHIVE-CLAIM:.spec.volumes[?(@.name=="data")].persistentVolumeClaim.claimName,COLLECTOR-STATE-PATH:.spec.volumes[?(@.name=="state")].hostPath.path,COLLECTOR-EMPTYDIR:.spec.volumes[?(@.name=="state")].emptyDir'
  "${kube[@]}" get nodes -o 'custom-columns=NODE:.metadata.name,UID:.metadata.uid,READY:.status.conditions[?(@.type=="Ready")].status'
)
```

Match each controller's Helm release and each Pod's owner UID. For every
collector Pod with a `COLLECTOR-STATE-PATH`, record the node UID and path as
one source. The same hostPath on multiple nodes identifies separate copies.
Include control-plane nodes that run collectors. An `emptyDir` indicates
ephemeral collector state. Review its loss boundary before stopping the Pod.
Repeat the reads if an owner or volume binding changes during collection.

Compare the collector Pod rows with the DaemonSet's desired and ready node
counts and with previous storage records. Mark missing or unreachable nodes
and unverified mounts as pending, including previously recorded nodes that no
longer have a collector Pod. If an archive or collector is absent, confirm
its expected absence from the selected release and previous records. Keep an
unresolved storage dependency in the recovery decision.

For each observed `ARCHIVE-CLAIM`, set `ARCHIVE_CLAIM` to its name and confirm
the bound volume. If the archive is already stopped, obtain the claim from the
verified pre-maintenance record and confirm its current binding.

```bash
(
  set -e
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" --request-timeout=10s)
  ns=${RELEASE_NAMESPACE:?Select the release namespace first}
  claim=${ARCHIVE_CLAIM:?Select the archive claim from the storage record first}
  printf 'UTC %s  Context %s  Claim %s/%s\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$KUBE_CONTEXT" "$ns" "$claim"
  "${kube[@]}" -n "$ns" get pvc "$claim" \
    -o 'custom-columns=CLAIM:.metadata.name,UID:.metadata.uid,PHASE:.status.phase,VOLUME:.spec.volumeName,CLASS:.spec.storageClassName'
  volume=$("${kube[@]}" -n "$ns" get pvc "$claim" -o jsonpath='{.spec.volumeName}')
  [[ -n $volume ]]
  "${kube[@]}" get pv "$volume" \
    -o 'custom-columns=VOLUME:.metadata.name,UID:.metadata.uid,CLAIM-UID:.spec.claimRef.uid,CLAIM-NAMESPACE:.spec.claimRef.namespace,RECLAIM:.spec.persistentVolumeReclaimPolicy,LOCAL-PATH:.spec.local.path,HOST-PATH:.spec.hostPath.path,CSI-DRIVER:.spec.csi.driver,CSI-VOLUME:.spec.csi.volumeHandle,PINNED-NODES:.spec.nodeAffinity.required.nodeSelectorTerms[*].matchExpressions[?(@.key=="kubernetes.io/hostname")].values'
)
```

Confirm the claim is `Bound` and its UID and namespace match the volume's
claim reference. Record the volume UID and backing storage identifier or
node and path. A bound claim identifies the source storage. Obtain a verified
copy of the contents outside that source storage.

## Establish a consistent boundary

Use the procedure for your installed version to
[stop submissions and drain](upgrading.md#stop-submissions-and-drain). Then
[stop the writers](upgrading.md#stop-the-writers) and confirm termination. Save
the resulting run inventory, including any unresolved runs, uncertain attempts,
original source/JobRun/Job UIDs, resource versions, retained Pods and evidence
finalizers. Resolve drain failures before proceeding with an upgrade. A backup
taken with unresolved work requires a recovery plan for its physical execution.
Keep PostgreSQL running for the dump.

## Save workload declarations and execution evidence

Keep the source-control record from the drain as `execution-boundary.md` in
the private backup directory. Include the original and acknowledged pause
states, blocked manual, webhook and native callers, and unresolved or still
running work. Record Functions and Checks as well as Jobs and Workflows. For
legacy installations, use the saved `spec.suspend`, Check state and caller
records from the [version-specific drain](upgrading.md#stop-submissions-and-drain).

With writers stopped, save the definitions and run evidence from each
execution namespace in the recorded Helm mapping. Use the same terminal that
created the backup. The command writes private objects and prints only
namespace, resource kind, collection result and count. A successful empty
response counts as a collected result. A failed or interrupted read leaves
the corresponding inventory entry incomplete.

```bash
(
  set -e
  umask 077
  cd -- "${BACKUP_DIR:?Select the backup directory first}"
  : "${KUBE_CONTEXT:?Select the installation context first}"
  mkdir workloads
  python3 - "$KUBE_CONTEXT" <<'PY'
import json
from pathlib import Path
import re
import subprocess
import sys

values = json.loads(Path("helm-values.yaml").read_text())
operator = values["operator"]
mapping = operator.get("namespaceTenants", "")
resources = {"scheduledjobs": "ScheduledJob", "workflowjobs": "WorkflowJob",
             "jobruns": "JobRun", "workflowruns": "WorkflowRun"}
inventory = {}
for pair in mapping.split(",") if mapping else []:
    namespace, separator, workspace = map(str.strip, pair.partition("="))
    if (not separator or not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", namespace)
            or not workspace or namespace in inventory):
        raise SystemExit("Review the saved execution namespace mapping.")
    inventory[namespace] = {"workspace": workspace,
                            "resources": {key: {"state": "not-collected"} for key in resources}}
if not inventory and operator.get("enabled", True):
    raise SystemExit("The enabled Operator requires a recorded execution namespace mapping.")
record = Path("workload-inventory.json")
record.write_text(json.dumps(inventory, indent=2) + "\n")
failed = False
for namespace, entry in inventory.items():
    for resource, kind in resources.items():
        result = subprocess.run(["kubectl", "--context", sys.argv[1], "-n", namespace,
                                 "--request-timeout=15s", "get", resource + ".workloads.orbitjob.io", "-o", "json"],
                                capture_output=True, text=True)
        try:
            items = json.loads(result.stdout)["items"] if result.returncode == 0 else None
        except (json.JSONDecodeError, KeyError, TypeError):
            items = None
        if not isinstance(items, list):
            entry["resources"][resource] = {"state": "read-failed"}
            print(f"{namespace} {kind} read-failed")
            failed = True
        else:
            Path(f"workloads/{namespace}.{resource}.json").write_text(result.stdout)
            entry["resources"][resource] = {"state": "collected", "count": len(items)}
            print(f"{namespace} {kind} collected {len(items)}")
        record.write_text(json.dumps(inventory, indent=2) + "\n")
if failed:
    raise SystemExit("The workload backup is incomplete. Resolve the failed reads and collect a new copy.")
PY
)
```

Store `ScheduledJob` and `WorkflowJob` exports as declaration source material.
Review them for the destination namespace, service accounts, Secret references
and server-assigned fields before preparing an import. Keep `JobRun` and
`WorkflowRun` exports as execution evidence for reconciliation. The recovery
procedure keeps publishers and callers blocked while you review these records.

## Back up PostgreSQL

Use PostgreSQL client tools appropriate for the server version. Select an
existing protected libpq service/password-file configuration; do not put a
password or credential-bearing DSN in argv. The maintenance account must be
able to read all required tables and role definitions. Application RLS logins
are not general backup identities.

For an external server with an administrator-provisioned service named
`orbitjob-backup`:

```bash
(
  set -eC
  cd -- "${BACKUP_DIR:?Create a new backup directory first}"
  export PGSERVICE=orbitjob-backup
  pg_dump --format=custom > database.dump
  pg_restore --list database.dump > database-list.txt
  psql -X -v ON_ERROR_STOP=1 -At -F $'\t' \
    -c 'SELECT version, name, checksum, applied_at FROM schema_migrations ORDER BY version' \
    > schema-migrations.tsv
  pg_dumpall --roles-only > roles.sql
)
```

The libpq service selects the intended database and TLS settings; validate its
target before these commands. Role dumps can contain password hashes and
cluster-wide roles. Restrict them and review which roles belong to this
installation before restoration. If a managed service denies role export,
exclude the partial role dump and obtain an administrator-approved role
reconstruction plan and matching credentials before marking the backup complete.

For the repository's local PostgreSQL Deployment, the container environment
already supplies its development credentials:

```bash
(
  set -eC
  cd -- "${BACKUP_DIR:?Create a new backup directory first}"
  DB_NAMESPACE=orbitjob
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" -n "$DB_NAMESPACE")
  "${kube[@]}" exec deployment/orbitjob-postgres -- \
    sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' \
    > database.dump
  pg_restore --list database.dump > database-list.txt
  "${kube[@]}" exec deployment/orbitjob-postgres -- \
    sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" exec psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"' sh \
    -X -v ON_ERROR_STOP=1 -At -F $'\t' \
    -c 'SELECT version, name, checksum, applied_at FROM schema_migrations ORDER BY version' \
    > schema-migrations.tsv
  "${kube[@]}" exec deployment/orbitjob-postgres -- \
    sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" exec pg_dumpall -U "$POSTGRES_USER" --roles-only' \
    > roles.sql
)
```

These commands are specific to the local manifest; do not substitute its
superuser credential for an external installation's maintenance policy.

## Back up archive and collector storage

Use the [recorded PVC, volume and per-node collector locations](#record-archive-and-collector-storage-for-the-backup).
The default archive claim is `data-orbitjob-log-archive-0`. If the installation
has no archive or collectors, record their absence, as with v0.2.1.

For the archive, use a storage snapshot with the required consistency guarantees
or copy the stopped filesystem. Preserve the entire archive directory and its
metadata. PostgreSQL's execution-log directory and the archive contents must
refer to the same retained identities.

For each eligible collector node, copy its entire stopped state directory,
including offsets, journal files and queued chunks. The default path is
`/var/lib/orbitjob-collectors/<release-namespace>/<release-name>` on the node.
A queue's configured size does not cover the SQLite offset database and
filesystem overhead. Include the physical quota/mount configuration and any
persistent bounded-filesystem image used by the local maintenance procedure.

A kind node's filesystem disappears when the cluster/node container is deleted.
A second copy inside that same node is not an independent backup. Move the
verified backup to the separate destination before cluster removal.

## Verify and retain the backup

Read the dump contents before recording file checksums. The earlier
`pg_restore --list` reads the table of contents, which can still be readable
after data is truncated. This check uses `pg_restore` to read the stored
archive contents and discard the generated SQL in
`/dev/null`. It requires no database connection. An isolated restoration is
still required to test the resulting database and application state.

Record file checksums after all copies finish. Enter the UTC time when the
operator verified the writers had stopped, taken from the maintenance record.
The seal records its own UTC time separately. If role export was denied, save
the approved reconstruction plan and its protected credential reference, then
replace `roles.sql` in the command with the plan's filename. Omit partial
exports from the backup inventory.

```bash
(
  set -eC
  cd -- "${BACKUP_DIR:?Create a new backup directory first}"
  test -s backup-source.txt
  test -s workload-inventory.json
  test -s execution-boundary.md
  python3 -c '
import json
from pathlib import Path

inventory = json.loads(Path("workload-inventory.json").read_text())
for namespace, entry in inventory.items():
    for resource, result in entry["resources"].items():
        if result["state"] != "collected":
            raise SystemExit("The workload inventory contains unfinished collection results.")
        export = Path(f"workloads/{namespace}.{resource}.json")
        if not export.is_file() or not export.stat().st_size:
            raise SystemExit(f"Collected export is missing or empty: {export}")
'
  shopt -s nullglob
  workload_files=(workloads/*.json)
  pg_restore --exit-on-error --file=/dev/null database.dump
  printf '%s' 'Verified writer stop time, UTC (YYYY-MM-DDTHH:MM:SSZ): ' >&2
  IFS= read -r WRITERS_STOPPED_AT
  window=$(python3 - "$WRITERS_STOPPED_AT" <<'PY'
from datetime import datetime, timezone
import sys

timestamp = sys.argv[1]
format = "%Y-%m-%dT%H:%M:%SZ"
now = datetime.now(timezone.utc).replace(microsecond=0)
try:
    stopped = datetime.strptime(timestamp, format).replace(tzinfo=timezone.utc)
except ValueError:
    raise SystemExit("Use the recorded UTC writer stop time in the requested format.")
if stopped.strftime(format) != timestamp or stopped > now:
    raise SystemExit("The recorded writer stop time must be UTC and no later than the seal time.")
print(f"Verified writer stop time: {timestamp}")
print(f"Backup seal time: {now.strftime(format)}")
PY
  )
  printf '%s\n' "$window" > backup-window.txt
  shasum -a 256 database.dump database-list.txt schema-migrations.tsv roles.sql helm-values.yaml helm-manifest.yaml \
    control-plane.yaml archive-claims.yaml crds-inventory.yaml workload-inventory.json execution-boundary.md \
    backup-source.txt backup-window.txt \
    "${workload_files[@]}" > checksums.txt
  shasum -a 256 -c checksums.txt
) </dev/tty
```

Extend the inventory with the other saved configuration and the manifests and
checksums for every archive and collector copy. Match each storage location
recorded before maintenance to its own verified destination copy or snapshot
receipt. Record the provider and snapshot ID for each external snapshot.
Verify ownership, permissions, file counts and copy completion. A missing
volume, unreadable dump, incomplete queue or inconsistent migration input
stops the maintenance operation. Keep the installation paused until the gap
is resolved or a reviewed recovery decision is made.

Perform an isolated restore before relying on the backup. Retain the original
installation and backup until account access, history, permissions and retained
output have been checked in the restored environment.

## Hand off a sealed backup

Transfer the protected backup directory to the authorized recipient. Separately
give the recipient the source installation reference from the trusted
maintenance record and the final SHA-256 of `checksums.txt`. Calculate the
digest after adding all required storage manifests and checksum entries.

```bash
(
  set -e
  cd -- "${BACKUP_DIR:?Select the sealed backup directory first}"
  printf 'Backup source reference: '
  cat backup-source.txt
  cat backup-window.txt
  shasum -a 256 checksums.txt
)
```

Keep that receipt with the agreed recovery point, unresolved work and archive
or collector copy status. Give the recipient the source-to-copy mapping for the
archive and for each collector node. The core checksum block covers the files
listed there. Verify separately supplied storage copies and snapshot receipts
against the completed storage inventory before relying on them. The recipient
compares the reference and digest with the separately trusted handoff, even
when the source cluster is unavailable.
The checksums verify the received files against the recorded manifest. Confirm
the sender, source and expected maintenance window through your normal handoff
channel. The recorded writer stop time is the operator's verification time.
The seal time records when the operator prepared the core checksum manifest.
Use the recovery plan and the isolated restoration results to decide when to
switch service.

## Restore in isolation

Select the verified backup and check its recorded checksums, dump contents
and storage copy manifests before importing anything. Use a new isolated
database/server and storage destination with compatible PostgreSQL and
application versions. Block
ordinary clients and keep scheduling and execution publishers stopped. Keep
the recovery environment disconnected from the original execution namespaces.

In Bash, enter the absolute path of the verified backup directory. Keep this
session for the role import and database restore. For a sealed handoff, enter
the source reference and the lowercase manifest digest from the trusted
maintenance handoff. A mismatched identity or checksum stops the selection.
The default `full` selection also checks the recorded execution namespaces
and workload files before importing anything. Set
`RESTORE_SCOPE=database-only` explicitly to rehearse a legacy backup without
source and timing records in isolated PostgreSQL. Keep workload publishers
and callers blocked until the source, declarations and pause records are
established from separately reviewed evidence.

```bash
unset RESTORE_BACKUP_DIR
RESTORE_SCOPE=${RESTORE_SCOPE:-full}
if {
  [[ $RESTORE_SCOPE == full || $RESTORE_SCOPE == database-only ]] &&
  printf '%s' 'Absolute path of the verified backup directory: ' >&2 &&
  IFS= read -r RESTORE_BACKUP_DIR &&
    [[ $RESTORE_BACKUP_DIR == /* && -r $RESTORE_BACKUP_DIR/database.dump ]] &&
    (
      set -o pipefail
      cd -- "$RESTORE_BACKUP_DIR" || exit 1
      if [[ -e backup-source.txt || -e backup-window.txt ]]; then
        printf '%s' 'SHA-256 of checksums.txt from the trusted handoff: ' >&2
        IFS= read -r EXPECTED_MANIFEST && [[ $EXPECTED_MANIFEST =~ ^[0-9a-f]{64}$ ]] &&
          manifest_digest=$(shasum -a 256 checksums.txt) && [[ ${manifest_digest%% *} == "$EXPECTED_MANIFEST" ]] || {
            printf 'Checksum manifest does not match the trusted handoff.\n' >&2; exit 1;
          }
        awk '$2 == "backup-source.txt" {source = 1} $2 == "backup-window.txt" {window = 1}
             END {exit !(source && window)}' checksums.txt || {
          printf 'The checksum manifest must cover both handoff files.\n' >&2; exit 1;
        }
        printf '%s' 'Backup source reference from the trusted handoff: ' >&2
        IFS= read -r EXPECTED_SOURCE && [[ -n $EXPECTED_SOURCE && $EXPECTED_SOURCE == "$(cat backup-source.txt)" ]] || {
          printf 'Backup source does not match the trusted handoff.\n' >&2; exit 1;
        }
      elif [[ $RESTORE_SCOPE == database-only ]]; then
        printf 'Legacy backup source and stop time are unverified. Isolated database rehearsal only.\n' >&2
      else
        printf 'Full selection requires a sealed backup handoff.\n' >&2
        exit 1
      fi
      shasum -a 256 -c checksums.txt && pg_restore --exit-on-error --file=/dev/null database.dump &&
        { [[ ! -e backup-window.txt ]] || cat backup-window.txt; }
    )
} </dev/tty; then
  if [[ $RESTORE_SCOPE == full ]] && ! (
    cd -- "$RESTORE_BACKUP_DIR" || exit 1
    python3 - <<'PY'
import json
from pathlib import Path

required = {"helm-values.yaml", "workload-inventory.json", "execution-boundary.md"}
checksummed = {line.partition("  ")[2] for line in Path("checksums.txt").read_text().splitlines()}
if not required <= checksummed or not Path("execution-boundary.md").is_file() or not Path("execution-boundary.md").stat().st_size:
    raise SystemExit("A full recovery needs checksummed workload and execution-boundary records.")
try:
    operator = json.loads(Path("helm-values.yaml").read_text())["operator"]
    raw_mapping = operator.get("namespaceTenants", "")
    expected = dict(tuple(part.strip() for part in entry.split("="))
                    for entry in raw_mapping.split(",")) if raw_mapping else {}
    inventory = json.loads(Path("workload-inventory.json").read_text())
    actual = {namespace: entry["workspace"] for namespace, entry in inventory.items()}
except (OSError, ValueError, KeyError, TypeError, AttributeError):
    raise SystemExit("The saved namespace mapping or workload inventory is unreadable.")
if expected != actual or (not actual and operator.get("enabled", True)):
    raise SystemExit("The workload inventory differs from the saved Helm namespace mapping.")
for namespace, entry in inventory.items():
    for resource, kind in {"scheduledjobs": "ScheduledJob", "workflowjobs": "WorkflowJob",
                           "jobruns": "JobRun", "workflowruns": "WorkflowRun"}.items():
        result = entry.get("resources", {}).get(resource, {"state": "not-collected"})
        if result.get("state") != "collected":
            raise SystemExit(f"{namespace} {kind}: {result.get('state')}")
        file = f"workloads/{namespace}.{resource}.json"
        if file not in checksummed:
            raise SystemExit(f"{namespace} {kind}: export has no recorded checksum")
        try:
            items = json.loads(Path(file).read_text())["items"]
        except (OSError, ValueError, KeyError, TypeError):
            raise SystemExit(f"{namespace} {kind}: export is unreadable")
        if (not isinstance(items, list) or len(items) != result.get("count")
                or any(item.get("kind") != kind or item.get("metadata", {}).get("namespace") != namespace for item in items)):
            raise SystemExit(f"{namespace} {kind}: export does not match the inventory")
        summary = f"{namespace} {kind} verified {len(items)}"
        if kind in ("ScheduledJob", "WorkflowJob"):
            scheduled = sum(bool(item.get("spec", {}).get("schedule")) for item in items)
            suspended = sum(item.get("spec", {}).get("suspend") is True for item in items)
            summary += f"; schedule configured {scheduled}; spec.suspend true {suspended}"
        print(summary)
PY
  ); then
    unset RESTORE_BACKUP_DIR
    printf 'Collect the missing workload or pause evidence before a full recovery.\n' >&2
    false
  else
    printf 'Restore source (%s scope): %s\n' "$RESTORE_SCOPE" "$RESTORE_BACKUP_DIR"
  fi
else
  unset RESTORE_BACKUP_DIR
  printf 'Select a backup with matching checksums and readable dump contents before restoring.\n' >&2
  false
fi
```

For a full recovery, review the private declaration files for `spec.schedule`
and legacy `spec.suspend`, and compare them with the saved execution-boundary
record. A configured schedule, its effective pause and the state of a past
Run answer different questions. Reconcile pending or uncertain Runs against
the source ledger and physical workloads, then record which sources and
callers may resume. Use the [controlled resume procedure](upgrading.md#verify-and-resume)
for the actual pause state changes. Treat a database-only selection as an
offline database recovery until the same review is complete.

Have the database administrator prepare a private `roles-reviewed.sql` with
the required installation roles and credentials. Configure a protected libpq
service `orbitjob-recovery-admin` for the new isolated server's maintenance
database. Enter the reviewed file's absolute path. Check the connection
reported by `psql` and confirm that it belongs to the isolated server before
importing roles.

```bash
(
  set -e
  test -s "${RESTORE_BACKUP_DIR:?Verify the backup first}/database.dump"
  printf '%s' 'Absolute path of the reviewed role SQL: ' >&2
  IFS= read -r REVIEWED_ROLES_FILE
  if [[ $REVIEWED_ROLES_FILE != /* || ! -f $REVIEWED_ROLES_FILE || ! -r $REVIEWED_ROLES_FILE || ! -s $REVIEWED_ROLES_FILE ]]; then
    printf 'Enter a readable, nonempty reviewed SQL file.\n' >&2
    exit 1
  fi
  psql --dbname='service=orbitjob-recovery-admin' -X -v ON_ERROR_STOP=1 -c '\conninfo'
  printf '%s' 'Import the reviewed roles on this isolated server [y/N]: ' >&2
  IFS= read -r RESTORE_CONFIRMED
  [[ $RESTORE_CONFIRMED == y ]] || exit 1
  psql --dbname='service=orbitjob-recovery-admin' -X -v ON_ERROR_STOP=1 -f "$REVIEWED_ROLES_FILE"
) </dev/tty
```

After the role import succeeds, provision an empty recovery database with the
required ownership and extension permissions. Configure the protected libpq
service `orbitjob-recovery` to select that database. Keep the target exclusive
to the recovery operator through the check and import. The following block
reports the connection and checks for existing schema-scoped application
objects before asking for write confirmation. PostgreSQL system objects and
objects owned by pre-provisioned extensions can remain in the empty target.

```bash
(
  set -e
  dump="${RESTORE_BACKUP_DIR:?Verify the backup first}/database.dump"
  psql --dbname='service=orbitjob-recovery' -X -v ON_ERROR_STOP=1 -c '\conninfo'
  occupied=$(psql --dbname='service=orbitjob-recovery' -X -qAt -v ON_ERROR_STOP=1 <<'SQL'
BEGIN READ ONLY;
SELECT object.type, count(*)
FROM pg_catalog.pg_depend AS dependency
JOIN pg_catalog.pg_namespace AS namespace ON namespace.oid = dependency.refobjid
CROSS JOIN LATERAL pg_catalog.pg_identify_object(dependency.classid, dependency.objid, 0) AS object
WHERE dependency.refclassid = 'pg_catalog.pg_namespace'::regclass
  AND dependency.deptype = 'n'
  AND dependency.classid <> 'pg_catalog.pg_extension'::regclass
  AND namespace.nspname !~ '^pg_'
  AND namespace.nspname <> 'information_schema'
  AND NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_depend AS extension_member
    WHERE extension_member.classid = dependency.classid
      AND extension_member.objid = dependency.objid
      AND extension_member.refclassid = 'pg_catalog.pg_extension'::regclass
      AND extension_member.deptype = 'e'
  )
GROUP BY object.type ORDER BY object.type;
COMMIT;
SQL
  )
  if [[ -n $occupied ]]; then
    printf 'The recovery database contains application objects. Select an empty isolated database.\n%s\n' \
      "$occupied" >&2
    exit 1
  fi
  printf '%s' 'Restore the dump to this empty isolated database [y/N]: ' >&2
  IFS= read -r RESTORE_CONFIRMED
  [[ $RESTORE_CONFIRMED == y ]] || exit 1
  pg_restore --single-transaction --exit-on-error --dbname='service=orbitjob-recovery' "$dump"
) </dev/tty
```

The database import uses one transaction for schema, data and grants. The
earlier server role import is a separate operation. Review the database error
and the role state before trying the isolated restore again.

Restore the archive and each collector state from the same backup boundary.
Keep offsets and chunks together. Restore Secrets and configuration under
review, preserving the original migration input representation and required
credential identities. Start only the components needed to verify recovered
data. Keep the Scheduler, Operator and collectors stopped. Restrict Admin API
access to maintenance clients and block workload writes through the API and
Kubernetes until validation.

Kubernetes object recreation assigns new UIDs. A YAML reapply does not restore
an original source, JobRun or Job identity. Preserve original cluster state
where its recovery mechanism supports it; otherwise reconcile historical and
possibly still-running workloads explicitly. Do not rewrite historical identity
to make restored objects appear to be the originals, and do not let an isolated
restore execute replacement attempts on uncertain work.

## Validate and switch

Before enabling publishers or users, verify:

- The complete migration ledger and mounted migration checksums match the saved
  installation channel; no new baseline or down migration was introduced.
- Accounts, sessions/capabilities, memberships, policies, keys and audit history
  have the expected state. Use supported operator recovery for lost access.
- Historical definitions, run/attempt facts, uncertain execution and retained
  output remain readable under the correct authorization scope.
- Archive capacity, collector offsets/chunks, certificates and quotas are
  consistent. Missing output remains visible as missing evidence.
- Exactly one intended control plane can publish work to the execution
  namespaces, and original physical execution has been reconciled.

After those checks, enable only the components required to run a controlled
test source. Restore maintenance-owned pause states using the appropriate
[version and ownership checks](upgrading.md#verify-and-resume).
Switch clients and endpoints under the installation's rollout plan. Keep the
old installation stopped and preserved until recovery acceptance is complete.

A failed verification keeps publishers and submissions paused. Preserve the
restored destination and diagnostic evidence; choose a compatible corrective
version or repeat a clean isolated restoration. Restoring an older database to
change a binary alone can discard newer execution or account facts.
