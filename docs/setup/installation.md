# Install OrbitJob

For a new installation, use the packaged chart and images from a published tag,
or build the images from a reviewed source commit. First check the
[installation prerequisites](prerequisites.md). If you already have an OrbitJob
database, workload CRs or a Helm release, follow [the upgrade procedure](../operations/upgrading.md).
For a disposable kind cluster, use [local development](../local-deployment.md).

## Before you begin

Obtain cluster administration access, PostgreSQL and archive storage. Every
node that runs an OrbitJob component must be able to pull its images. Use your
cluster's image-pull mechanism for a private registry. The current chart has
no `imagePullSecrets` value. If nodes need to pull through a registry mirror,
see [registry mirror configuration](../operations/registry-mirrors.md).

Run these commands in Bash. Confirm that the
printed context is the intended cluster and keep it selected when following
the linked database instructions. Keep this shell for the installation steps.
The packaged path supplies the database configuration binary. The source path
uses the Go toolchain from the selected revision.

```bash
unset KUBE_CONTEXT ORBITJOB_CONFIGURE RELEASE_IMAGE_VALUES_FILE
KUBE_CONTEXT=$(kubectl config current-context) &&
  export KUBE_CONTEXT RELEASE_NAMESPACE=orbitjob-system RELEASE_NAME=orbitjob EXECUTION_NAMESPACE=orbitjob-tasks &&
  printf 'Kubernetes context: %s\n' "$KUBE_CONTEXT"
```

Complete the installation in this order:

1. Choose one artifact path below: a verified release package or a source build.
2. Prepare the release and execution namespaces, then configure the database.
3. Choose Console access and review networking and storage values.
4. Render the chart, verify image access and install the release.
5. Verify hooks, database access, sign-in and a complete workload execution.

The capacity and GPU checks are for reviewing a particular workload environment;
use them when those checks are part of your installation plan. The later
workstation and workspace sections apply when handing off or extending an
existing installation.

## Use a packaged release

Use this procedure for published releases beginning with `v0.3.0`. For earlier
releases, use the README from the selected Git tag. If the version you need has
no published tag and successful Release run yet, use the
[source image procedure](#build-and-publish-the-images) with the reviewed commit.

Select the published tag in the [repository tag list](https://github.com/s3loy/orbitjob/tags)
and copy the numeric run ID from the successful
[Release workflow run](https://github.com/s3loy/orbitjob/actions/workflows/release.yml)
for that tag. The artifact `orbitjob-install-<tag>` carries the chart, database
configuration binaries and pinned GHCR image values. Authenticate the GitHub
CLI to retrieve the run and its artifact.

```bash
unset RELEASE_TAG RELEASE_RUN_ID RELEASE_SHA RELEASE_RUN INSTALLATION_PACKAGE_DIR CHART
if IFS= read -r -p 'Published release tag (v0.3.0 or later): ' RELEASE_TAG &&
  [[ $RELEASE_TAG =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ && $RELEASE_TAG != v0.[012].* ]] &&
  IFS= read -r -p 'Successful Release run ID: ' RELEASE_RUN_ID &&
  [[ $RELEASE_RUN_ID =~ ^[0-9]+$ ]] &&
  RELEASE_RUN=$(gh run view "$RELEASE_RUN_ID" --repo s3loy/orbitjob \
    --json workflowName,event,conclusion,headBranch,headSha \
    --jq '[.workflowName,.event,.conclusion,.headBranch,.headSha] | @tsv') &&
  RUN_PREFIX=$'Release\tpush\tsuccess\t'"$RELEASE_TAG"$'\t' &&
  [[ $RELEASE_RUN == "$RUN_PREFIX"* ]] &&
  RELEASE_SHA=${RELEASE_RUN#"$RUN_PREFIX"} &&
  [[ $RELEASE_SHA =~ ^[0-9a-f]{40}$ ]]; then
  printf 'Verified release %s at %s\n' "$RELEASE_TAG" "$RELEASE_SHA"
else
  unset RELEASE_TAG RELEASE_RUN_ID RELEASE_SHA RELEASE_RUN
  printf 'Select a published tag and a successful Release run for its exact commit.\n' >&2
  false
fi
```

The verified run retains the installation artifact for 90 days. Keep a
verified copy of the archive and its SHA-256 file with the installation
records, or use an existing copy from the same run.

```bash
unset INSTALLATION_PACKAGE_DIR CHART
INSTALLATION_PACKAGE_DIR=$(mktemp -d "${TMPDIR:-/tmp}/orbitjob-installation.XXXXXXXX") &&
  gh run download "${RELEASE_RUN_ID:?Verify the release run first}" --repo s3loy/orbitjob \
    --name "orbitjob-install-$RELEASE_TAG" --dir "$INSTALLATION_PACKAGE_DIR"
```

Verify the outer archive before extracting it and confirm the packaged source
revision against the verified run. If you are using a retained copy, place both
files in `$INSTALLATION_PACKAGE_DIR` before running the same checks.

```bash
(
  set -e
  cd -- "${INSTALLATION_PACKAGE_DIR:?Retrieve the installation package first}"
  archive="orbitjob-install-${RELEASE_TAG:?Select the release first}.tar.gz"
  if command -v sha256sum >/dev/null 2>&1; then
    verify=(sha256sum -c)
  else
    verify=(shasum -a 256 -c)
  fi
  test ! -e "${archive%.tar.gz}"
  "${verify[@]}" "$archive.sha256"
  tar -xzf "$archive"
  cd -- "${archive%.tar.gz}"
  "${verify[@]}" SHA256SUMS
  grep -Fx "version=$RELEASE_TAG" RELEASE
  grep -Fx "revision=${RELEASE_SHA:?Verify the release run first}" RELEASE
  grep -Fx "source=clean" RELEASE
)
```

Select the database configuration binary for the **installation machine** and
inspect the chart. Continue only after the verification block succeeds.

```bash
unset CHART ORBITJOB_CONFIGURE RELEASE_IMAGE_VALUES_FILE
case "$(uname -s):$(uname -m)" in
  Linux:x86_64) platform=linux-amd64 ;;
  Linux:aarch64|Linux:arm64) platform=linux-arm64 ;;
  Darwin:x86_64) platform=darwin-amd64 ;;
  Darwin:arm64) platform=darwin-arm64 ;;
  *) platform= ;;
esac
bundle="${INSTALLATION_PACKAGE_DIR:?Verify the installation package first}/orbitjob-install-$RELEASE_TAG"
if [[ -n $platform && -x $bundle/bin/orbitjob-configure-$platform ]] &&
  helm show chart "$bundle/orbitjob-${RELEASE_TAG#v}.tgz"; then
  export ORBITJOB_CONFIGURE="$bundle/bin/orbitjob-configure-$platform"
  CHART="$bundle/orbitjob-${RELEASE_TAG#v}.tgz"
  RELEASE_IMAGE_VALUES_FILE="$bundle/release-images.yaml"
  unset ORBITJOB_REGISTRY ORBITJOB_IMAGE_TAG
else
  printf 'Use a verified package on a supported Linux or macOS installation machine.\n' >&2
  false
fi
```

Check that the chart name is `orbitjob` and that its version and appVersion
both match the tag without its initial v. The bundled image values select
that tag and the OCI digest of each of the seven images from the same run.
If nodes can pull only from internal registries, review
[all image references and pull routes](#verify-image-access) before the
installation. Continue at
[Prepare namespaces and database credentials](#prepare-namespaces-and-database-credentials).

### Use the packaged CLI

The CLI is optional for installation. Use it to inspect an existing release
from another workstation. Use a separate Bash terminal for this subsection;
keep the installation terminal and its variables for the remaining steps.

Verify the archive before extracting it, then check `SHA256SUMS` in the
extracted directory. Use the accompanying README for both checks. Compare
`RELEASE` with the version and source
revision from the delivery record. Select the executable for the machine
on which you run the CLI. The package supplies the executable and requires no
Go toolchain or checkout on this machine. Run the following block from the
verified, unpacked package directory.

```bash
unset ORBITJOB_CLI
case "$(uname -s):$(uname -m)" in
  Linux:x86_64) platform=linux-amd64 ;;
  Linux:aarch64|Linux:arm64) platform=linux-arm64 ;;
  Darwin:x86_64) platform=darwin-amd64 ;;
  Darwin:arm64) platform=darwin-arm64 ;;
  *) platform= ;;
esac
candidate="$PWD/bin/orbitjob-$platform"
if [[ -n $platform && -x $candidate && -s RELEASE ]] &&
  package_version=$(cat RELEASE) &&
  cli_version=$("$candidate" version) &&
  [[ $cli_version == "$package_version" ]]; then
  export ORBITJOB_CLI="$candidate"
  printf '%s\n' "$cli_version"
else
  printf 'Check the verified package, host platform and CLI version before continuing.\n' >&2
  false
fi
```

Select the [existing installation](#continue-operations-from-another-administration-workstation).
Run `status` with a Kubernetes identity authorized to inspect that release.
Use the installation's kubeconfig on the receiving terminal. Pass the confirmed
context, namespace and release together so the status report can be shared with
another maintainer.

```bash
"${ORBITJOB_CLI:?Verify and select the packaged CLI first}" status \
  --context "${KUBE_CONTEXT:?Select the installation context first}" \
  --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" \
  --release "${RELEASE_NAME:?Select the release name first}" --json
```

`status` pins the selected context for every read. Its first JSON record includes
the context, namespace, release and cluster UID under `target`. A `null`
cluster UID means the UID is unverified. If an older packaged CLI lacks
`--context`, check that a dedicated kubeconfig for the installation has the
intended current context before running its `status` command.

The local `version` output identifies the CLI package. Use
[the release revision check](#reopen-the-installation-instructions) to confirm
the deployed Helm revision and status for the same installation.

## Build and publish the images

For a source installation, use a clean checkout and a writable registry. Enter
the full reviewed commit SHA and the registry prefix for the OrbitJob images.
Use the registry hostname, including its port if required, and any repository
namespace. Authenticate Docker to push there. Keep each published tag unique
so it always identifies the selected build.

```bash
git clone https://github.com/s3loy/orbitjob.git &&
  cd orbitjob
```

```bash
unset ORBITJOB_REGISTRY ORBITJOB_IMAGE_TAG CHART ORBITJOB_CONFIGURE RELEASE_IMAGE_VALUES_FILE
if {
  printf '%s' 'Full reviewed commit SHA: ' >&2 &&
  IFS= read -r SOURCE_COMMIT &&
    [[ $SOURCE_COMMIT =~ ^[a-f0-9]{40}$ ]] &&
    printf '%s' 'Writable image registry prefix: ' >&2 &&
    IFS= read -r REGISTRY_PREFIX &&
    [[ $REGISTRY_PREFIX =~ ^[a-z0-9][a-z0-9._:/-]*$ && $REGISTRY_PREFIX != *://* && $REGISTRY_PREFIX != */ ]] &&
    [[ ${REGISTRY_PREFIX%%/*} == *.* || ${REGISTRY_PREFIX%%/*} == *:* || ${REGISTRY_PREFIX%%/*} == localhost ]] &&
    git checkout --detach "$SOURCE_COMMIT" &&
    [[ -f charts/orbitjob/Chart.yaml ]]
} </dev/tty; then
  CHART="$PWD/charts/orbitjob"
  export ORBITJOB_REGISTRY="$REGISTRY_PREFIX" ORBITJOB_IMAGE_TAG="source-$SOURCE_COMMIT"
else
  printf 'Check the reviewed commit and registry prefix before building.\n' >&2
  false
fi
```

Build the seven component images with one tag:

```bash
(
  set -e
  make docker-build REGISTRY="${ORBITJOB_REGISTRY:?Select the registry first}" \
    TAG="${ORBITJOB_IMAGE_TAG:?Select the source revision first}"
  for component in admin-api scheduler operator migrate bootstrap log-archive admission; do
    docker push "$ORBITJOB_REGISTRY/orbitjob-$component:$ORBITJOB_IMAGE_TAG"
  done
)
```

Use images built for the cluster node architecture. The default build command
builds for the selected Docker platform. For a mixed-architecture cluster,
publish images that cover each eligible platform. Nodes also need access to the
Fluent Bit collector image pinned in `logs.collectorImage`. Continue after all
seven OrbitJob pushes succeed. Record each pushed digest
with the selected commit and keep the chart, CRDs, migrations and images together.

## Prepare namespaces and database credentials

### Check execution namespace ownership

Choose which installation will administer the team's workloads before creating
namespaces or database credentials. For another team in an existing
installation, use [another workspace in that release](#add-an-execution-namespace-for-another-workspace).
For a separate release, select its own release namespace and an execution
namespace with no overlapping OrbitJob Operator scope. Use a separate database
credential arrangement as described in [database roles](../database-setup.md#database-roles-and-administrator-access).

An Active namespace can still have resources owned by another release, including
a task service account left from earlier configuration. Check the live Operators
and the candidate execution namespace before continuing. Set the existing
`KUBE_CONTEXT`, `RELEASE_NAMESPACE`, `RELEASE_NAME` and `EXECUTION_NAMESPACE`
for the proposed installation. If the candidate changes
`taskNamespace.serviceAccountName`, set `TASK_SERVICE_ACCOUNT` to that value.
Run this in Bash with Python 3 and permission to list the relevant deployments
and namespace resources. The command prints ownership and scope findings.

```bash
python3 - "${KUBE_CONTEXT:?Select the installation context first}" \
  "${RELEASE_NAMESPACE:?Select the release namespace first}" \
  "${RELEASE_NAME:?Select the release name first}" \
  "${EXECUTION_NAMESPACE:?Select the execution namespace first}" \
  "${TASK_SERVICE_ACCOUNT:-orbitjob-task}" <<'PY'
import json
import subprocess
import sys

context, release_namespace, release_name, execution_namespace, task_account = sys.argv[1:]
expected_owner = (release_namespace, release_name)

def get(*args):
    result = subprocess.run(["kubectl", "--context", context, "--request-timeout=10s",
                             "get", *args, "-o", "json"], capture_output=True, text=True)
    if result.returncode:
        raise SystemExit("Cannot verify execution namespace ownership. Check the context and Kubernetes read permissions.")
    return json.loads(result.stdout) if result.stdout.strip() else None

def helm_owner(obj):
    metadata = obj["metadata"]
    annotations = metadata.get("annotations", {})
    return annotations.get("meta.helm.sh/release-namespace"), annotations.get("meta.helm.sh/release-name")

def describe_owner(owner):
    return "/".join(owner) if all(owner) else "unknown Helm owner"

conflicts = []
for operator in get("deployment", "--all-namespaces", "-l", "app.kubernetes.io/name=orbitjob-operator")["items"]:
    owner = helm_owner(operator)
    if owner == expected_owner:
        continue
    metadata = operator["metadata"]
    containers = operator["spec"]["template"]["spec"]["containers"]
    mappings = [entry.get("value") for container in containers for entry in container.get("env", [])
                if entry.get("name") == "OPERATOR_NAMESPACE_TENANTS"]
    if len(mappings) != 1 or not mappings[0]:
        conflicts.append(f"Cannot verify execution scope for Operator in {metadata['namespace']} ({describe_owner(owner)}).")
    elif execution_namespace in {entry.split("=", 1)[0].strip() for entry in mappings[0].split(",")}:
        conflicts.append(f"Execution namespace {execution_namespace} is already mapped by {describe_owner(owner)}.")
    if metadata["namespace"] == release_namespace:
        conflicts.append(f"Release namespace {release_namespace} already contains an Operator owned by {describe_owner(owner)}.")

namespace = get("namespace", execution_namespace, "--ignore-not-found")
if namespace:
    if namespace["status"]["phase"] != "Active":
        conflicts.append(f"Execution namespace {execution_namespace} is not Active.")
    roles = {"orbitjob-admin-api", "orbitjob-operator", "orbitjob-log-archive"}
    names = {"Role": roles, "RoleBinding": roles,
             "ServiceAccount": {"orbitjob-task", task_account},
             "NetworkPolicy": {"orbitjob-execution-restricted-v1"}}
    objects = get("role,rolebinding,serviceaccount,networkpolicy", "--namespace", execution_namespace)
    for obj in objects["items"]:
        kind, metadata = obj["kind"], obj["metadata"]
        name = metadata["name"]
        if name not in names.get(kind, set()):
            continue
        owner = helm_owner(obj)
        if owner != expected_owner or metadata.get("labels", {}).get("app.kubernetes.io/managed-by") != "Helm":
            conflicts.append(f"{kind} {execution_namespace}/{name} has incompatible ownership ({describe_owner(owner)}).")
        elif kind == "RoleBinding" and any(subject.get("kind") == "ServiceAccount" and
                                           subject.get("namespace") != release_namespace
                                           for subject in obj.get("subjects", [])):
            conflicts.append(f"RoleBinding {execution_namespace}/{name} refers to a different service account namespace.")

if conflicts:
    raise SystemExit("\n".join(conflicts))
print(f"No OrbitJob execution ownership conflicts found for {execution_namespace} and {describe_owner(expected_owner)}.")
PY
```

Stop when another release owns a resource or already maps the namespace.
Choose a different namespace, extend the owning release, or coordinate a
separate handoff with its maintainer. Keep the original Helm ownership and
bindings until that handoff is complete. A result without ownership conflicts
covers this check only. Review the rendered resources and validate the full
candidate before installation or upgrade.

### Create namespaces and prepare the database

Create the release and execution namespaces in the intended context:

```bash
(
  set -eo pipefail
  for namespace in "$RELEASE_NAMESPACE" "$EXECUTION_NAMESPACE"; do
    kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
      create namespace "$namespace" --dry-run=client -o yaml |
      kubectl --context "$KUBE_CONTEXT" apply -f -
  done
)
```

Follow [database configuration](../database-setup.md#external-postgresql) to
create the installation's generated state and the `orbitjob-database` Secret in
`$RELEASE_NAMESPACE`. Do this before Helm: pre-install hooks require that Secret.
The DSNs must resolve from Pods, with any TLS files available in hooks as well
as long-running components. Keep the state and bootstrap credential private.

For this initial mapping, the execution namespace belongs to the bootstrap
Default workspace, whose ID is `00000000000000000000000001`. Additional tenant
mappings require existing workspace identities and namespaces, plus the chart's
corresponding namespaced grants. Do not map a namespace to an invented tenant ID.

## Configure the installation

Create a private configuration directory and write the execution namespace
to `installation-values.yaml`. For a source build, include the selected
registry and tag. Package installs keep image references in the verified
`release-images.yaml`.

```bash
unset INSTALLATION_CONFIG_DIR
INSTALLATION_CONFIG_DIR=$(mktemp -d "${TMPDIR:-/tmp}/orbitjob-config.XXXXXXXX") && (
  set -eC
  umask 077
  {
    if [[ -z ${RELEASE_IMAGE_VALUES_FILE:-} ]]; then
      cat <<EOF
global:
  imageRegistry: "${ORBITJOB_REGISTRY:?Select an image registry first}"
  imageTag: "${ORBITJOB_IMAGE_TAG:?Select an image tag first}"
  imagePullPolicy: IfNotPresent
EOF
    fi
    cat <<EOF
operator:
  namespaceTenants: "${EXECUTION_NAMESPACE:?Select an execution namespace first}=00000000000000000000000001"
taskNamespace:
  create: false
  name: "$EXECUTION_NAMESPACE"
  serviceAccountName: "${TASK_SERVICE_ACCOUNT:-orbitjob-task}"
EOF
  } > "$INSTALLATION_CONFIG_DIR/installation-values.yaml"
  printf 'Installation configuration: %s\n' "$INSTALLATION_CONFIG_DIR"
)
```

`taskNamespace.create: false` uses the execution namespace prepared above and
keeps it outside Helm's ownership.

### HTTPS console access

For access outside the local machine, provision the Ingress controller, DNS
record and TLS Secret in the release namespace. Enter the provisioned hostname,
Ingress class and Secret name to write `console-values.yaml`. The Ingress,
certificate and `publicOrigin` must use the same hostname.

```bash
(
  set -eC
  umask 077
  cd -- "${INSTALLATION_CONFIG_DIR:?Create the installation configuration first}"
  printf '%s' 'Console DNS hostname: ' >&2
  IFS= read -r CONSOLE_HOST
  printf '%s' 'Ingress class name: ' >&2
  IFS= read -r INGRESS_CLASS
  printf '%s' 'TLS Secret name: ' >&2
  IFS= read -r TLS_SECRET
  if [[ ! $CONSOLE_HOST =~ ^[a-z0-9][a-z0-9.-]*$ ||
        ! $INGRESS_CLASS =~ ^[a-z0-9][a-z0-9.-]*$ ||
        ! $TLS_SECRET =~ ^[a-z0-9][a-z0-9.-]*$ ]]; then
    printf 'Enter the DNS hostname, Ingress class and TLS Secret by name.\n' >&2
    exit 1
  fi
  kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    get ingressclass "$INGRESS_CLASS" -o name
  kubectl --context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" get secret "$TLS_SECRET" -o name
  cat > console-values.yaml <<EOF
adminapi:
  console:
    publicOrigin: "https://$CONSOLE_HOST"
    allowInsecureLocalhost: false
  service:
    type: ClusterIP
  ingress:
    enabled: true
    className: "$INGRESS_CLASS"
    host: "$CONSOLE_HOST"
    tls:
      enabled: true
      secretName: "$TLS_SECRET"
EOF
) </dev/tty
```

For a separately managed HTTPS gateway, create `console-values.yaml` in
`$INSTALLATION_CONFIG_DIR` with `adminapi.ingress.enabled: false`,
`adminapi.service.type: ClusterIP` and `adminapi.console.allowInsecureLocalhost: false`.
Route exact matches for `/` and `/openapi.json` and path-prefix matches for
`/console` and `/api/v1` to the same ClusterIP Service. Keep `/healthz`,
`/metrics` and other listener paths internal. Preserve the public `Host`
header. Set `adminapi.console.publicOrigin` to the browser's exact HTTPS
origin, including any non-default port and omitting the path and trailing slash.
For a private network, give users the same reachable HTTPS address. Use an
internal DNS name or the private IP of the HTTPS gateway. A browser that opens
`https://10.20.30.40/console/` needs a trusted certificate with `10.20.30.40`
in its IP subject alternative name, and the installation must set
`adminapi.console.publicOrigin: https://10.20.30.40`. Configure TLS for a literal
IP on the gateway. A Kubernetes Ingress rule's `host` field takes a DNS name.

### Loopback console access

For development with a local port-forward, run this block to create
`console-values.yaml`. The origin and port-forward below use `localhost:18080`.

```bash
(
  set -eC
  umask 077
  cd -- "${INSTALLATION_CONFIG_DIR:?Create the installation configuration first}"
  cat > console-values.yaml <<'EOF'
adminapi:
  console:
    publicOrigin: http://localhost:18080
    allowInsecureLocalhost: true
  service:
    type: ClusterIP
    port: 8080
  ingress:
    enabled: false
EOF
)
```

### Account recovery contact

To direct password reset requests to your support team, set
`adminapi.console.recoveryContact` in `console-values.yaml`. Use a public HTTPS
support URL such as `https://help.example.com/orbitjob` or a `mailto:` address
such as `mailto:help@example.com`. After deployment, check that **Forgot
password? → Contact account support** opens the configured destination.
Support staff verify account holders before an installation administrator issues
a [password reset link](../accounts.md#change-or-reset-a-password).

### Execution networking and storage

Review execution networking and collector storage against the actual cluster.
For a production declaration, add the verified settings to
`installation-values.yaml`.

- Set `executionNetwork.profile` to `production` and list each execution
  namespace and its required destination CIDRs, protocols and ports in
  `executionNetwork.allowedEgress`. Set `executionNetwork.enforcementVerified`
  to `true` only after testing traffic enforcement.
- For hostPath collector storage, set `logs.collectorPersistence.mode` to
  `hostPath` and its `profile` to `production`. Set `hostPathBase` and
  `quotaBytes` to match the actual node storage. Set `quotaVerified` to `true`
  only after checking the real filesystem quota.

Provision the network enforcement and storage before declaring them in the
values. Set `logs.storageClass` if the default StorageClass cannot satisfy the
archive.

### Check execution capacity for a workload

For an existing installation, confirm the workspace's execution namespace
from its [namespace mapping](#check-execution-namespace-ownership). Record the
saved Job revision and the effective CPU, memory and ephemeral-storage requests
for one workload Pod. The Kubernetes scheduler fits each Pod on one node.
Compare the requests with each eligible node separately.

Use the selected installation's context and set `EXECUTION_NAMESPACE` to
the workspace's execution namespace. The following reads require access to
Nodes, the specified namespace, its ResourceQuotas and its LimitRanges.

```bash
(
  set -e
  : "${KUBE_CONTEXT:?Select the installation context first}"
  : "${EXECUTION_NAMESPACE:?Select the workspace execution namespace first}"
  kube=(kubectl --context "$KUBE_CONTEXT" --request-timeout=10s)
  printf 'UTC %s  Context %s  Execution namespace %s\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$KUBE_CONTEXT" "$EXECUTION_NAMESPACE"
  "${kube[@]}" get namespace "$EXECUTION_NAMESPACE" -o name
  "${kube[@]}" -n "$EXECUTION_NAMESPACE" describe resourcequota,limitrange --show-events=false
  "${kube[@]}" get nodes -o 'custom-columns=NODE:.metadata.name,READY:.status.conditions[?(@.type=="Ready")].status,CORDONED:.spec.unschedulable,ARCH:.status.nodeInfo.architecture,TAINTS:.spec.taints,CAPACITY-CPU:.status.capacity.cpu,ALLOCATABLE-CPU:.status.allocatable.cpu,ALLOCATABLE-MEMORY:.status.allocatable.memory,ALLOCATABLE-EPHEMERAL:.status.allocatable.ephemeral-storage'
)
```

Check that the nodes are Ready and uncordoned. Match the workload Pod's
placement constraints, including its architecture, selectors, affinity and
tolerations. A blank cordon field (`<none>` in this table) means the node has
no cordon set.
Check the namespace quotas and limits for defaults, minimum and maximum values,
and remaining quota. A failed read leaves the corresponding part of the check
unverified.

Set `EXECUTION_NODE` to an eligible node and repeat this command for each
eligible node. Reading the allocation summary requires permission to list
the Pods assigned to that node across namespaces.

```bash
(
  set -o pipefail
  : "${EXECUTION_NODE:?Select an eligible execution node first}"
  printf 'UTC %s  Context %s  Node %s\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
    "${KUBE_CONTEXT:?Select the installation context first}" "$EXECUTION_NODE"
  kubectl --context "$KUBE_CONTEXT" --request-timeout=10s \
    describe node "$EXECUTION_NODE" --show-events=false |
    awk '
      /^Allocated resources:/ {show=found=1; print; next}
      show && /^[[:space:]]/ {print; next}
      {show=0}
      END {if (!found) exit 1}
    '
)
```

For each resource, subtract the displayed **Requests** from the node's
allocatable total. For example, `10` allocatable CPU and `600m` already requested
leave `9400m` in this snapshot. A single new Pod requesting `10` CPU exceeds
that remaining amount. Compare values in the same units. The Kubernetes
[effective Pod request](https://kubernetes.io/docs/concepts/resource-management/effective-pod-requests-limits/)
can include runtime overhead or additional containers.

Keep the timestamp, context, execution namespace, saved Job revision and
eligible node observations with the handoff. The values can change as other
Pods are admitted or leave. Confirm scheduling and startup on the exact
run using [the accepted request](../tasks/trigger-and-observe.md#follow-the-accepted-request).

### Check GPU prerequisites for an execution environment

Record the execution namespace and the OrbitJob version before handing a
GPU workload to an author. The current ScheduledJob schema accepts
`cpu`, `memory` and `ephemeral-storage` in resource requests and limits.
It rejects GPU extended-resource keys. Record that limitation for the
selected release before preparing a GPU definition.

To inspect a GPU advertised as a node extended resource, obtain the exact
resource name from the cluster administrator and set `GPU_RESOURCE` to that
name. Run the following read-only check from the selected administration
context.
See [Kubernetes GPU scheduling](https://kubernetes.io/docs/tasks/manage-gpus/scheduling-gpus/).

```bash
(
  set -o pipefail
  : "${GPU_RESOURCE:?Set the resource name supplied by the cluster administrator}"
  kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    --request-timeout=5s get nodes -o json |
    python3 -c '
import json
import sys

resource = sys.argv[1]
for node in json.load(sys.stdin)["items"]:
    name = node["metadata"]["name"]
    status = node["status"]
    ready = any(c["type"] == "Ready" and c["status"] == "True"
                for c in status["conditions"])
    cordoned = node["spec"].get("unschedulable", False)
    count = status["allocatable"].get(resource, "not advertised")
    print(f"{name}\tReady={ready}\tCordoned={cordoned}\t{resource}={count}")
' "$GPU_RESOURCE"
)
```

Give the author the observed node capacity and the selected release's
resource support. For a device-plugin resource, record it as unavailable
when the eligible nodes advertise no allocatable capacity. For other
allocation mechanisms, use the cluster administrator's capacity checks.
A successful GPU workload check requires an eligible node, a compatible
image and an observed device allocation during actual execution.

## Render and install

Render the installation and Console values to a new private file. A packaged
installation includes its verified image values in the render. The manifest
contains generated TLS private keys.

```bash
unset RENDERED_MANIFEST
HELM_VALUES=()
if [[ -n ${RELEASE_IMAGE_VALUES_FILE:-} ]]; then
  HELM_VALUES+=(-f "$RELEASE_IMAGE_VALUES_FILE")
fi
if VALUES_FILE="${INSTALLATION_CONFIG_DIR:?Create the installation configuration first}/installation-values.yaml" &&
  CONSOLE_VALUES_FILE="$INSTALLATION_CONFIG_DIR/console-values.yaml" &&
  HELM_VALUES+=(-f "$VALUES_FILE" -f "$CONSOLE_VALUES_FILE") &&
  helm lint "${CHART:?Select the chart first}" "${HELM_VALUES[@]}" &&
  RENDERED_MANIFEST=$(mktemp "$INSTALLATION_CONFIG_DIR/rendered.XXXXXXXX") &&
  helm template "$RELEASE_NAME" "$CHART" --namespace "$RELEASE_NAMESPACE" \
    "${HELM_VALUES[@]}" > "$RENDERED_MANIFEST"; then
  printf 'Rendered manifest: %s\n' "$RENDERED_MANIFEST"
else
  unset RENDERED_MANIFEST
  false
fi
```

Inspect the image references, namespace mapping, Secrets, PVC requirements,
network destinations and public routing. Stop on a render error or missing
prerequisite. Helm rendering does not establish database connectivity, network
enforcement or registry access.

### Verify image access

On an internal-only cluster, check the complete rendered image inventory. The
published installation bundle's image values pin the seven OrbitJob component
manifests.
`global.imageRegistry` controls the repository prefix for those components.
When collection is enabled, the Fluent Bit DaemonSet uses the complete
`logs.collectorImage` reference, including its independent registry and digest.
Print just the image references and the target node platforms:

```bash
awk '$1 == "image:" { sub(/^"/, "", $2); sub(/"$/, "", $2); print $2 }' \
  "${RENDERED_MANIFEST:?Render the installation first}" | LC_ALL=C sort -u
kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
  get nodes -o 'custom-columns=NAME:.metadata.name,OS:.status.nodeInfo.operatingSystem,ARCH:.status.nodeInfo.architecture'
```

For each reference, confirm the approved registry and full repository path,
the required manifest digest and the eligible node platforms. When requesting
the image from a directly named internal repository, set its exact approved
prefix for the component images and its complete reference for
`logs.collectorImage`. Keep the recorded digest when copying an image to a
different repository. With a node-level mirror, retain the upstream image
references and arrange a mirror route for each upstream host in the render.
Component images and the collector can originate from different hosts.

For an OCI index, confirm that the registry serves its recorded digest and the
manifest selected by each required node platform. Fetch the child manifest
from the same repository by the digest in its platform descriptor. Check a
single-platform image against every eligible node. For a mixed-architecture
installation, verify all required OS and CPU combinations for each component or
workload image. Image configuration IDs and manifest digests identify
different bytes. Check the complete repository path and digest even if the
registry's base endpoint responds. On a workstation with Docker Buildx,
`docker buildx imagetools inspect --raw` can read the index and then each
platform manifest by its repository and digest. See the
[Buildx manifest inspection reference](https://docs.docker.com/reference/cli/docker/buildx/imagetools/inspect/).
Validate the [node pull](../operations/registry-mirrors.md#verify-a-pull-from-an-eligible-node)
with the registry routes and credentials the installation will use. When the
installation relies on preloaded images, [check the local references on every
eligible node](../operations/registry-mirrors.md#check-local-images-before-an-offline-change).
Use a fresh canary pull to verify registry delivery where the installation
depends on it.

Install only after verifying the required image delivery route, digest and
node platform. When changing image values, render again and
repeat the checks for the affected repositories or local references.

### Install the release

Install after that review:

```bash
test -s "${RENDERED_MANIFEST:?Render the installation first}" &&
  helm install "$RELEASE_NAME" "$CHART" --kube-context "${KUBE_CONTEXT:?Select the installation context first}" \
    --namespace "$RELEASE_NAMESPACE" "${HELM_VALUES[@]}" \
    --wait --wait-for-jobs --timeout 10m
```

Before installation, Helm runs owner and role initialization, then the ordered
schema migrations. After installing the workloads, it runs application bootstrap.
Successful hook Jobs may disappear. If a later hook fails, inspect its logs and
the migration ledger before retrying. Earlier migrations can already be committed
and survive a Helm uninstall.

## Verify the installation

If the Helm client disconnected, [check the recorded release revision](#reopen-the-installation-instructions)
before proceeding. Continue with the intended deployed revision and check all
long-running components.

```bash
(
  set -e
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" -n "$RELEASE_NAMESPACE")
  for component in admin-api scheduler operator admission; do
    "${kube[@]}" rollout status "deployment/orbitjob-$component" --timeout=5m
  done
  "${kube[@]}" rollout status statefulset/orbitjob-log-archive --timeout=5m
  "${kube[@]}" rollout status daemonset/orbitjob-log-collector --timeout=5m
  "${kube[@]}" get pods,jobs,pvc
  helm status "$RELEASE_NAME" --kube-context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE"
)
```

### Record the installed revision's hook outcomes

Set `RELEASE_REVISION` to the intended revision from the
[release confirmation](#reopen-the-installation-instructions). Helm normally
removes this Chart's hook Jobs after success. Their results remain available
in the stored release revision even when `kubectl get jobs` is empty.
Use the following command for the current Chart's owner initialization,
schema migration and application bootstrap Jobs. It prints release and Job
status and completion times only. Keep this output with the Chart version
and installation handoff. [Helm hook deletion policies](https://helm.sh/docs/topics/charts_hooks/#hook-deletion-policies)
describe when the live Jobs are removed.

```bash
(
  set -euo pipefail
  release=${RELEASE_NAME:?Select the release first}
  namespace=${RELEASE_NAMESPACE:?Select the release namespace first}
  revision=${RELEASE_REVISION:?Set the confirmed deployed revision first}
  helm status "$release" --kube-context "${KUBE_CONTEXT:?Select the installation context first}" \
    --namespace "$namespace" --revision "$revision" --output json |
    python3 -c '
import json
import sys

name, namespace, revision = sys.argv[1:]
try:
    record = json.load(sys.stdin)
except ValueError:
    raise SystemExit("Helm did not return a readable release receipt.")
if (not isinstance(record, dict) or record.get("name") != name
        or record.get("namespace") != namespace or str(record.get("version")) != revision):
    raise SystemExit("Helm did not return the requested release revision.")
info = record.get("info")
status = (info.get("status") if isinstance(info, dict) else None) or "not recorded"
print(f"Release {namespace}/{name} revision {revision}: {status}")
jobs = {hook.get("name"): hook for hook in (record.get("hooks") or [])
        if isinstance(hook, dict) and hook.get("kind") == "Job"}
complete = status == "deployed"
for action in ("owner-init", "migrate", "bootstrap"):
    job = f"{name}-{action}-{revision}"
    run = jobs.get(job, {}).get("last_run")
    run = run if isinstance(run, dict) else {}
    phase = run.get("phase") or "not recorded"
    finished = run.get("completed_at")
    if not isinstance(finished, str) or not finished or finished.startswith("0001-01-01"):
        finished = "not recorded"
    print(f"{job}: {phase}; completion {finished}")
    complete = complete and phase == "Succeeded" and finished != "not recorded"
if not complete:
    raise SystemExit("The deployed release and all expected hook outcomes could not be confirmed.")
' "$release" "$namespace" "$revision"
)
```

A recorded hook result establishes its outcome for that Helm revision.
Resolve a failed or unrecorded hook through the
[migration hook troubleshooting](../operations/troubleshooting.md#a-migration-hook-fails)
before treating the installation as ready. Verify the migration ledger,
application access and workload execution separately.

### Check database and Console access

Use the database maintenance account to inspect
`SELECT version, name, checksum FROM schema_migrations ORDER BY version;`.
Verify the complete selected migration chain, rather than only its highest
version. Preserve the Helm-mounted SQL input channel for future upgrades.

For loopback access, use the port-forward command printed by Helm. On the
machine running your browser, load the installation kubeconfig and set
`KUBE_CONTEXT` to the installation context. Leave the port-forward running
while you use the Console. Confirm its terminal shows the expected local
listener before opening the URL. For older notes without `--address`, add
`--address 127.0.0.1` for a configured IPv4 loopback URL or `--address ::1`
for an IPv6 loopback URL. For `localhost`,
[kubectl can forward on either loopback address](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_port-forward/).
Check the forwarding output and resolve local port conflicts before signing in.

In the installation terminal, read the configured origin from the Admin API
Deployment and check the Console, the API contract and the anonymous session
route. The session check sends the configured browser Origin to verify the
gateway preserves the expected address. Each public path must return HTTP 200
directly, with HTML for the Console and JSON for the API routes. The JSON
checks verify the OpenAPI session path and an anonymous session response.
Check the gateway host, port and route when a path returns a redirect or an
unexpected response. For a certificate error, verify the certificate name
and trust chain from the user's network before sending the address to users.
The documented loopback profile uses `localhost`.

```bash
unset CONSOLE_ORIGIN
if CONSOLE_ORIGIN=$(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    -n "$RELEASE_NAMESPACE" get deployment/orbitjob-admin-api \
    -o 'jsonpath={.spec.template.spec.containers[?(@.name=="admin-api")].env[?(@.name=="CONSOLE_PUBLIC_ORIGIN")].value}') &&
  [[ -n $CONSOLE_ORIGIN ]] && (
    set -o pipefail
    check_console_route() {
      local path=$1
      shift
      curl --disable --no-location --silent --show-error --connect-timeout 5 --max-time 15 \
        --write-out '\n%{http_code}\t%{content_type}' "$@" "$CONSOLE_ORIGIN$path" |
        python3 -c '
import json
import sys

path = sys.argv[1]
body, separator, result = sys.stdin.buffer.read().rpartition(b"\n")
status, _, raw_type = result.partition(b"\t")
if not separator or len(status) != 3 or not status.isdigit() or status == b"000":
    raise SystemExit(f"Connection check failed at {path}.")
if status != b"200":
    raise SystemExit(f"Expected HTTP 200 at {path}. Received HTTP {status.decode()}.")
media = raw_type.split(b";", 1)[0].strip().lower()
expected = b"text/html" if path == "/console/" else b"application/json"
if media != expected:
    raise SystemExit(f"Unexpected content type at {path}. Expected {expected.decode()}.")
if expected == b"application/json":
    try:
        document = json.loads(body)
    except ValueError:
        raise SystemExit(f"Expected a JSON document at {path}.")
    if not isinstance(document, dict):
        raise SystemExit(f"Expected a JSON object at {path}.")
    if path == "/openapi.json":
        version = document.get("openapi")
        paths = document.get("paths")
        session = paths.get("/api/v1/auth/session") if isinstance(paths, dict) else None
        if (not isinstance(version, str) or not version.startswith("3.")
                or not isinstance(session, dict) or not isinstance(session.get("get"), dict)):
            raise SystemExit(f"Expected the OpenAPI session operation at {path}.")
    elif document.get("authenticated") is not False:
        raise SystemExit(f"Expected an anonymous session response at {path}.")
' "$path"
    }
    check_console_route /console/ &&
      check_console_route /openapi.json &&
      check_console_route /api/v1/auth/session -H "Origin: $CONSOLE_ORIGIN"
  ); then
  printf 'Console origin: %s\n' "$CONSOLE_ORIGIN"
else
  unset CONSOLE_ORIGIN
  printf 'Check the Console origin and public routes.\n' >&2
  false
fi
```

Record a successful loopback check as local access on the machine running
the port-forward. For team access, follow the
[Console handoff check](#confirm-a-team-console-handoff). If the route check
fails, [isolate the Admin backend and public routes](../operations/troubleshooting.md#the-console-or-api-is-unreachable).
Verify workload execution using the checks below before accepting new work.

Open `/console/` on the configured origin. For HTTPS, resolve browser
certificate errors before entering credentials. For a new database, follow
**First sign-in** in the Helm output. In a private terminal using the installation's Kubernetes
context, run its `kubectl` password retrieval command. Sign in as `admin`
and replace the initial password. Sign in again with the new password,
confirm that the Default workspace opens, then remove the initial credential
using the cleanup command in the notes.
The Helm output includes the release namespace in the retrieval and cleanup
commands. For a database with existing accounts, sign in with an existing
account. See [first sign-in and credential cleanup](../accounts.md#fresh-helm-installation).

Before admitting normal work, [run the Shell example](../tutorials/first-job.md#create-a-job-as-an-author)
in the mapped namespace. Wait for the revision to be ready, trigger it and check
that the Run succeeds and the archive contains the expected output. Verify one
denied operation with an appropriately restricted identity. Set up
[monitoring](../operations/monitoring.md) and test
[backup and recovery](../operations/backup-and-recovery.md).
Use the [batch handoff checks](../operations/monitoring.md#hand-off-an-installation-before-a-batch)
for routine operations.
Schedule [internal TLS certificate renewal](../operations/upgrading.md#renew-internal-tls-certificates)
before the Admission and log archive certificates expire.

### Reopen the installation instructions

Use Bash with Helm 4 and Python 3. From another shell, load the kubeconfig
used to install OrbitJob. Use
`kubectl config get-contexts -o name` to identify the installation context.
Set and export `KUBE_CONTEXT` to that name in each terminal used for the
Console port-forward, credentials or recovery. Set `RELEASE_NAME` and
`RELEASE_NAMESPACE` from the installation record. If the client disconnected
during a change, compare the latest revision and Chart version with the
intended change. Set `EXPECTED_RELEASE_REVISION` when the expected revision
is known. The command opens notes only for the latest deployed revision that
matches this check.

```bash
(
  set -e
  release=("${RELEASE_NAME:?Select the release name}"
    --kube-context "${KUBE_CONTEXT:?Select the installation context}"
    --namespace "${RELEASE_NAMESPACE:?Select the release namespace}")
  metadata=$(helm get metadata "${release[@]}" --output json)
  revision=$(printf '%s\n' "$metadata" | python3 -c '
import json
import sys

try:
    release = json.load(sys.stdin)
except json.JSONDecodeError:
    raise SystemExit("Helm did not return readable release metadata.")
if not isinstance(release, dict):
    raise SystemExit("Helm did not return the requested release metadata.")
name, namespace, expected = sys.argv[1:]
revision = release.get("revision")
status = release.get("status")
version = release.get("version")
if (release.get("name") != name or release.get("namespace") != namespace
        or type(revision) is not int or revision < 1):
    raise SystemExit("Helm did not confirm the requested release and revision.")
print(f"Latest Helm revision {revision} for {namespace}/{name}. Chart {version}. Status {status}.", file=sys.stderr)
if status != "deployed":
    raise SystemExit("The latest revision is not deployed. Check its Helm history and hook state before continuing.")
if expected and expected != str(revision):
    raise SystemExit(f"Expected revision {expected}. Check the intended change against Helm history.")
print(revision)
' "$RELEASE_NAME" "$RELEASE_NAMESPACE" "${EXPECTED_RELEASE_REVISION:-}")
  helm get notes "${release[@]}" --revision "$revision"
)
```

After a disconnect, a deployed revision from before the attempted change
confirms the previous deployment. Use the
[installation snapshot](../operations/troubleshooting.md#collect-an-installation-snapshot)
to inspect revision history and hooks when the outcome is uncertain. For a
pending revision, establish whether the original Helm operation is still
running. For a failed revision, preserve its hook and migration evidence and
follow [installation recovery](#if-installation-fails) or
[upgrade recovery](../operations/upgrading.md#recover-from-a-failed-upgrade).
Resolve context, access or connection errors before choosing a recovery action.

For releases whose notes omit `--context`, add `--context "$KUBE_CONTEXT"`
to their kubectl commands before running them.

### Continue operations from another administration workstation

Give the receiving operator the cluster identifier and approved management
endpoint or access route, the Helm release name and namespace, the last
confirmed Helm revision and Chart version, and the Console origin and its
access mode. Keep the verified Chart or installation archive and checksum in
shared installation records. Identify the role that grants cluster access and
the role that grants Console access. Keep kubeconfig credentials, API keys,
database credentials and private files on their approved delivery paths.

Obtain a kubeconfig for the receiving operator and workstation from the
cluster access provider. Use its approved VPN or gateway if required. Set
`ADMIN_KUBECONFIG` to that file. List its contexts and set `KUBE_CONTEXT` to
the local name for this cluster. The context name can differ between the two
workstations. Set `RELEASE_NAME` and `RELEASE_NAMESPACE` from the handoff.

```bash
kubectl --kubeconfig "${ADMIN_KUBECONFIG:?Select the receiving kubeconfig}" \
  config get-contexts -o name
kubectl --kubeconfig "${ADMIN_KUBECONFIG:?Select the receiving kubeconfig}" \
  --context "${KUBE_CONTEXT:?Select the installation context}" config view --minify \
  -o 'jsonpath={.clusters[0].cluster.server}{"\n"}'
```

Confirm the API endpoint with the cluster access provider. A kind API bound
only to the original host's loopback is reachable only from that host. If its
host is unavailable, stop at this check until an authorized management route
exists. Use the verified Chart to confirm the artifact version.

From a workstation with a management route, run the read-only version and
metadata checks.

```bash
kubectl --kubeconfig "${ADMIN_KUBECONFIG:?Select the receiving kubeconfig}" \
  --context "${KUBE_CONTEXT:?Select the installation context}" \
  --request-timeout=5s version &&
helm get metadata "${RELEASE_NAME:?Select the release name}" \
  --kubeconfig "$ADMIN_KUBECONFIG" --kube-context "$KUBE_CONTEXT" \
  -n "${RELEASE_NAMESPACE:?Select the release namespace}"
```

Check the resulting release status, revision and Chart version against the
handoff. Resolve a connection, certificate, permission or release lookup
error before starting maintenance. To reuse the other commands in this guide,
export `KUBECONFIG="$ADMIN_KUBECONFIG"` and keep the same context and release.

Check Console access separately. For team access, follow the
[Console handoff check](#confirm-a-team-console-handoff). For a loopback
Console, start the port-forward on the workstation running the browser after
establishing cluster access. [Reopen the Helm notes](#reopen-the-installation-instructions)
to retrieve the port-forward command.

### Confirm a team Console handoff

Send the receiving team the configured HTTPS Console URL, including any
non-default port and `/console/`, plus the workspace and expected role for
each account. Use the address under **Open the Console and sign in** in the
Helm notes and confirm it against the running Admin origin. Keep Ingress
hostnames, node addresses and load balancer ports in the routing record.
If the site uses an internal certificate issuer, use the organization's
approved trust distribution for the receiving workstation.

From the receiving network, open the supplied URL, check the hostname and
certificate in the browser, and sign in with your own account. Open
**Account** and confirm the assigned workspace. Expand **Workspace access
and environment** to check **Workspace role**. Resolve a certificate warning,
a changed origin or an unexpected workspace with the installation maintainer
before proceeding.

The maintainer confirms the installation by tracing the HTTPS gateway route
to its Admin API backend and checking the running image against the intended
installation. Record the exact HTTPS origin and the release name, namespace,
revision and Chart version from the
[administration workstation check](#continue-operations-from-another-administration-workstation).
Keep this record with the workspace access result. Console users use their
assigned network route and account. The maintainer uses the cluster management
route for deployment checks.

Viewers confirm workspace access and role in the Console. Confirm the Helm
release and cluster identity from the maintainer's gateway and release
record. The version in `/openapi.json` belongs to the API contract.

## Add an execution namespace for another workspace

To assign its first execution namespace, open **Administration → Workspaces →
Execution setup** for the intended workspace and select **Copy workspace ID**.
Use the ID from that row. Have the Kubernetes administrator prepare a dedicated
execution namespace in the installation's cluster and review its labels,
quotas and policies. Keep the namespace name with the workspace record.
Use the [ownership check](#check-execution-namespace-ownership) with that
execution namespace and the intended existing release before adding its
mapping.

Select the existing `KUBE_CONTEXT`, `RELEASE_NAMESPACE` and `RELEASE_NAME`
using [the installation snapshot](../operations/troubleshooting.md#collect-an-installation-snapshot).
Set `CHART` to the verified Chart package matching the installed version. The
following commands show the installed revision and candidate Chart version.
Use this procedure for a deployed release and a matching Chart version.

```bash
helm get metadata "${RELEASE_NAME:?Select the release first}" \
  --kube-context "${KUBE_CONTEXT:?Select the installation context first}" \
  --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" &&
  helm show chart "${CHART:?Select the verified installed Chart first}"
```

The namespace mapping is one Helm value. Adding a values file containing
only the new mapping replaces the existing mapping. Use the following Bash
block to read the values from the selected release, preserve its values and
append a single mapping. The output directory is private.

```bash
unset WORKSPACE_EXPANSION_DIR
if WORKSPACE_EXPANSION_DIR=$(mktemp -d "${TMPDIR:-/tmp}/orbitjob-workspace.XXXXXXXX") && (
  umask 077
  : "${KUBE_CONTEXT:?Select the installation context first}"
  : "${RELEASE_NAMESPACE:?Select the release namespace first}"
  : "${RELEASE_NAME:?Select the release first}"
  : "${CHART:?Select the verified installed Chart first}"
  IFS= read -r -p 'Prepared execution namespace: ' NEW_EXECUTION_NAMESPACE || exit 1
  IFS= read -r -p 'Workspace ID from Execution setup: ' TARGET_WORKSPACE || exit 1
  [[ -n $NEW_EXECUTION_NAMESPACE ]] || exit 1
  phase=$(kubectl --context "$KUBE_CONTEXT" get namespace \
    -o 'jsonpath={.status.phase}' -- "$NEW_EXECUTION_NAMESPACE") || exit 1
  if [[ $phase != Active ]]; then
    printf 'The execution namespace must be Active.\n' >&2
    exit 1
  fi
  if [[ $CHART != /* ]]; then
    CHART="$PWD/$CHART"
  fi
  cd -- "$WORKSPACE_EXPANSION_DIR" || exit 1
  helm get values "$RELEASE_NAME" --kube-context "$KUBE_CONTEXT" \
    --namespace "$RELEASE_NAMESPACE" -o json > installed-values.json || exit 1
  python3 - "$NEW_EXECUTION_NAMESPACE" "$TARGET_WORKSPACE" <<'PY' || exit 1
import json
import re
import sys
from pathlib import Path

namespace, workspace = sys.argv[1:]
if not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", namespace):
    raise SystemExit("The execution namespace name is invalid.")
if not re.fullmatch(r"[0-7][0-9A-HJKMNP-TV-Z]{25}", workspace):
    raise SystemExit("Copy the workspace ID from Execution setup.")
values = json.loads(Path("installed-values.json").read_text())
try:
    operator = values["operator"]
    raw = operator["namespaceTenants"]
except (KeyError, TypeError):
    raise SystemExit("The selected release has no saved execution namespace mapping.")
if not isinstance(raw, str) or not raw:
    raise SystemExit("The selected release has no usable execution namespace mapping.")
if operator.get("enabled") is False:
    raise SystemExit("The selected release has disabled the Operator.")
existing = {}
for entry in raw.split(","):
    parts = [part.strip() for part in entry.split("=")]
    if len(parts) != 2 or not all(re.fullmatch(r"[^\s,=]+", part) for part in parts):
        raise SystemExit("The saved execution namespace mapping is invalid.")
    current_namespace, current_workspace = parts
    if current_namespace in existing:
        raise SystemExit(f"The saved mapping repeats namespace {current_namespace}.")
    existing[current_namespace] = current_workspace
if namespace in existing:
    raise SystemExit(f"Execution namespace {namespace} is already assigned.")
if workspace in existing.values():
    raise SystemExit("This workspace already has an execution mapping. Check the selected workspace ID.")
operator["namespaceTenants"] = f"{raw},{namespace}={workspace}"
Path("pending-values.json").write_text(json.dumps(values, indent=2) + "\n")
print(f"Preserved {len(existing)} existing namespace mappings and added {namespace}={workspace}.")
PY
  helm template "$RELEASE_NAME" "$CHART" --namespace "$RELEASE_NAMESPACE" \
    --is-upgrade -f pending-values.json > candidate-manifest.yaml || exit 1
  mv -- pending-values.json candidate-values.json
); then
  printf 'Candidate values: %s/candidate-values.json\n' "$WORKSPACE_EXPANSION_DIR"
else
  unset WORKSPACE_EXPANSION_DIR
  printf 'Resolve the workspace or release check before continuing.\n' >&2
  false
fi
```

Review the execution mapping, task ServiceAccounts and RoleBindings from the private render.
Confirm that the first workspace retains its original namespace and ID, the
new workspace has its intended namespace, and both namespaces have the
`orbitjob-admin-api` and `orbitjob-operator` RoleBindings. Check
`orbitjob-log-archive` where log archiving is enabled. These RoleBindings
must refer to service accounts in the release namespace.
Each mapped execution namespace must also contain the task account selected by
`taskNamespace.serviceAccountName`, which defaults to `orbitjob-task`. The Chart
creates that account without API grants, including when Namespace creation is
disabled. Configure private-image pull credentials on this task account in each
namespace before starting workloads.

```bash
(
  cd -- "${WORKSPACE_EXPANSION_DIR:?Prepare the workspace change first}" || exit 1
  grep -E -A 1 '^[[:space:]]*- name: OPERATOR_(NAMESPACE_TENANTS|TASK_SERVICE_ACCOUNT)$' candidate-manifest.yaml &&
    awk '/^---$/ { resource = 0 } /^kind: (RoleBinding|ServiceAccount)$/ { resource = 1 } resource' \
      candidate-manifest.yaml
)
```

When the resulting mappings and RoleBindings match the handoff, use
`candidate-values.json` from the private directory in the
[approved upgrade procedure](../operations/upgrading.md#prepare-the-candidate).
Recheck the original and new workspace in **Execution setup** after rollout.
If the release values have changed in the meantime, prepare the candidate
again from the current release.

## If installation fails

Keep the database, installation state, Secrets, archive and failed-hook evidence.
Collect the [installation snapshot](../operations/troubleshooting.md#collect-an-installation-snapshot)
and inspect the failing hook and migration ledger. If you confirm that Helm
never [recorded a release](../operations/troubleshooting.md#a-first-install-failed-before-helm-recorded-a-release),
correct the failure and repeat the install with the same credentials and
artifacts. If the release exists, a second install under that name will
conflict. Review the retained installation and follow
[upgrade and recovery](../operations/upgrading.md) before retrying Helm. Do not regenerate the bootstrap key after it has been committed, rewrite
migration checksums or remove evidence finalizers to make installation succeed.

If a failed initial-admin Job left an initial credential Secret and a new Job
reports that the Secret belongs to another Job, inspect the account state with
the anonymous session endpoint. For an uninitialized database with a ready
Admin Deployment, follow [Manual initialization](../accounts.md#manual-initialization).
For an initialized database with no usable administrator credential, follow
[administrator recovery](../accounts.md#recover-installation-administration).

Remove the private rendered manifest when review is complete. Handle deletion
of database or archive data separately from removing a failed release. For a disposable
cluster, remove the whole isolated environment only after preserving any needed
evidence; for a retained installation, follow backup, drain and recovery
procedures before uninstalling.
