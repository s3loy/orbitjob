# Local development

Use a kind cluster to test the Console, API, Operator and retained logs from
your checkout. The setup commands use `orbitjob-dev` and select
`kind-orbitjob-dev` as your active Kubernetes context. With an existing
installation, check its data and chart version before changing it. Follow
[upgrade preparation](operations/upgrading.md) when preserving that data.

Use one long-lived `orbitjob-dev` cluster per machine. Do not create a separate
kind cluster for each task or worktree; isolate work with namespaces and tenants
inside it. `make kind-clusters` lists clusters and `make kind-clean-stale`
reports stale `orbitjob-*` clusters (add `ARGS=--yes` to delete).

For a cluster managed outside this checkout, follow [installation](setup/installation.md).

## Prerequisites

- Give Docker at least 4 vCPUs and 8 GiB of memory. Keep at least 40 GiB free
  on the disk that holds Docker storage. PostgreSQL requests a 5-GiB claim,
  the log archive requests 10 GiB, and the collector uses space on each node.
- Install Git, Go 1.27.4+, Docker with BuildKit, kind, Helm 4, kubectl matching
  the cluster's Kubernetes minor, Bash, GNU make, netcat, OpenSSL and `shasum`.
  The hosted installation workflow uses kind 0.32.0 and Helm 4.2.4.
- Keep local ports 15432 and 18080 free with the default configuration.

For Console development on the host, install npm and a Node.js version supported
by the toolchain (22.13.0 or later in 22.x, 24.x, or 26.0.0 and later).
Install PostgreSQL client tools for database integration checks and Python 3
for installed Console and network checks. See
[installation prerequisites](setup/prerequisites.md) for storage, networking,
permissions and certificate constraints.

## Obtain the source

```bash
git clone --branch dev https://github.com/s3loy/orbitjob.git
cd orbitjob
```

Run the remaining commands from this directory. Start Docker. For a first
install with the helper, continue to the next section. For a manual install,
check Docker resources first.

```bash
docker info
bash scripts/preflight-local.sh
```

Before the cluster exists, preflight can use a temporary read-only PostgreSQL
container to check space inside Docker. On Docker Desktop it also checks the
host filesystem that holds the virtual disk. If the disk is outside its
default macOS location, set `ORBITJOB_DOCKER_STORAGE_PATH` to an existing path
on that filesystem. Run the check on the Docker host. If it fails, fix the
reported resource shortage before installing.

## Installation shortcut

For a fresh local installation, run the helper to prepare the cluster and
database, build and load the images, and install the chart.

```bash
bash scripts/quickstart.sh
```

The helper runs local preflight before making changes and loads the `:dev`
images into `kind-orbitjob-dev`. When it reports
`[quickstart] [OK] quickstart complete`, skip to
[Access the API and Console](#access-the-api-and-console).

If the cluster already contains Helm state, installation credentials or
PostgreSQL, the helper stops before creating or updating cluster resources.
For a prepared database without a Helm release, review the database and
resume the manual installation steps below with the existing credentials.
For a failed release, keep the hooks, database and archive and follow
[installation recovery](setup/installation.md#if-installation-fails). For an
existing installation, follow [upgrading](operations/upgrading.md).

## Create the cluster and database

```bash
make kind-up
make kind-db
bash scripts/preflight-local.sh --cluster
```

After `kind-up`, check that the node is ready and the context is
`kind-orbitjob-dev`. The next command starts PostgreSQL 17 in `orbitjob` when
its Deployment is absent and configures the bootstrap database account.
It saves credentials under `.runtime/kind/` and writes the
`orbitjob-database` Secret in the release namespace, `orbitjob-system`.
It reuses existing setup state and the bootstrap API key on subsequent runs.

Cluster preflight verifies that kubectl matches the server's minor version
and that the claim mounted by PostgreSQL requests at least 5 GiB. If an
older database uses a smaller claim, stop before installing. For data you
need to keep, [back up the installation and test a separate restore](operations/backup-and-recovery.md#before-you-begin)
before planning the storage migration.

## Build and load images

```bash
make docker-build TAG=dev
make kind-load TAG=dev
```

These targets build/load Admin API, Scheduler, Operator, migrator, bootstrap,
archive and admission images. The Admin image includes the Console and
`orbitjob-identity`. `kind-load` also imports the pinned Fluent Bit collector.
Every kind node must have the exact image reference selected by the chart.
Host Node.js is not required for this Docker build.

## Install the development chart

For a new installation:

```bash
helm install orbitjob ./charts/orbitjob \
  --kube-context kind-orbitjob-dev \
  --namespace orbitjob-system \
  -f deploy/kind/values-dev.yaml \
  --wait --wait-for-jobs --timeout 10m
```

These values use the `:dev` images already loaded into kind, with pull
policy `Never`. They map the `default` Kubernetes namespace to the Default
workspace, `00000000000000000000000001`, and enable HTTP Console sessions on
loopback. Choose other namespace mappings, network rules and log storage
only after reviewing the [installation requirements](setup/prerequisites.md).

Wait for the Deployments, archive StatefulSet and log collector DaemonSet:

```bash
kubectl --context kind-orbitjob-dev -n orbitjob-system rollout status deployment/orbitjob-admin-api --timeout=5m
kubectl --context kind-orbitjob-dev -n orbitjob-system rollout status deployment/orbitjob-scheduler --timeout=5m
kubectl --context kind-orbitjob-dev -n orbitjob-system rollout status deployment/orbitjob-operator --timeout=5m
kubectl --context kind-orbitjob-dev -n orbitjob-system rollout status deployment/orbitjob-admission --timeout=5m
kubectl --context kind-orbitjob-dev -n orbitjob-system rollout status statefulset/orbitjob-log-archive --timeout=5m
kubectl --context kind-orbitjob-dev -n orbitjob-system rollout status daemonset/orbitjob-log-collector --timeout=5m
kubectl --context kind-orbitjob-dev -n orbitjob-system get pods,jobs,pvc
```

Each rollout command should complete successfully. Confirm the archive PVC is
`Bound` and the component Pods are Ready before continuing. If a command times
out, inspect that component's events and logs before starting the Console.

## Access the API and Console

In a second terminal using the installation kubeconfig, start the port-forward
to the development cluster. Leave it running while you use the Console. If
an upgrade replaces the selected Admin Pod, restart the port-forward.

```bash
kubectl --context kind-orbitjob-dev -n orbitjob-system port-forward svc/orbitjob-admin-api 18080:8080
```

Open `http://localhost:18080/console/`. On a new database, the Helm notes show
how to read the generated password for `admin`. In the terminal where you use
the notes, set `KUBE_CONTEXT=kind-orbitjob-dev`. An installation with existing
accounts uses its existing username and password. See
[first sign-in and credential cleanup](accounts.md#fresh-helm-installation).

To separately check the API, use the original terminal in the repository root.
Load the bootstrap integration key and query the API:

```bash
source <(make kind-env)
curl --fail-with-body -H "Authorization: Bearer $ORBITJOB_API_KEY" \
  http://localhost:18080/api/v1/tenants
```

The tenant list includes the active Default workspace with ID
`00000000000000000000000001`. A request without authentication returns 401.
Keep the key private and issue narrower keys for ordinary scripts.
`kind-env` reads Secret `bootstrap-api-key`, field `api-key`; it does not sign
in to the Console.

Follow [Run your first job](tutorials/first-job.md#create-a-job-as-an-author)
to save a definition, wait for its revision, trigger it and read the output.
Use `/healthz` to check whether the Admin process is responding. The job
exercise checks the database, Operator and execution path together.

## Change, check and redeploy

Run the applicable quality checks from [contributing](../CONTRIBUTING.md).
The ordinary Go checks are:

```bash
make check
make test-cover-check
```

Frontend changes use `npm ci` and `npm run check` from `web/`; browser suites
have their own setup. Run database integration checks against a separate server
as described below.

When the installed schema and running writers already satisfy the compatibility
requirements, rebuild and reload the seven images, then upgrade:

```bash
make docker-build TAG=dev
make kind-load TAG=dev
helm upgrade orbitjob ./charts/orbitjob \
  --kube-context kind-orbitjob-dev \
  --namespace orbitjob-system -f deploy/kind/values-dev.yaml \
  --wait --wait-for-jobs --timeout 10m
kubectl --context kind-orbitjob-dev -n orbitjob-system rollout restart \
  deployment/orbitjob-admin-api deployment/orbitjob-scheduler \
  deployment/orbitjob-operator deployment/orbitjob-admission \
  statefulset/orbitjob-log-archive daemonset/orbitjob-log-collector
```

Repeat the rollout checks under **Install the development chart** before testing
your change. Keep the initial Helm and rollout errors if either step fails.

Reusing `:dev` does not change a Pod template. A Helm upgrade alone can retain
old image content. Restart the admission Deployment as well as other image
consumers after rebuilding it. Check a real affected user flow after rollout.
Use the maintenance procedure when schema, CRDs, identity or writer contracts
change.

## Isolated PostgreSQL checks

`make integration` requires `TEST_DATABASE_DSN` and runs its packages serially,
uncached. Tests can rebuild schemas, truncate rows and change cluster-wide role
passwords. A different database name on the installation's server does not
isolate those role changes. Use a dedicated disposable PostgreSQL server.

Run this block in Bash from the repository root against a local Docker daemon.
Docker assigns a free loopback port. The block uses only the container it starts
and stops before provisioning roles if the database is unavailable.

```bash
(
  set -e
  TEST_PG_IMAGE="$(sed -n 's/^        image: //p' .github/workflows/integration.yml)"
  TEST_PG_ID=$(docker run -d --rm -p 127.0.0.1::5432 \
    -e POSTGRES_DB=orbitjob_test -e POSTGRES_PASSWORD=postgres "${TEST_PG_IMAGE:?}")
  printf 'Test PostgreSQL container ID: %s\n' "$TEST_PG_ID"
  TEST_PG_ADDRESS=$(docker port "$TEST_PG_ID" 5432/tcp)
  for attempt in {1..30}; do
    if docker exec "$TEST_PG_ID" pg_isready -q -h 127.0.0.1 -U postgres -d orbitjob_test; then
      break
    fi
    sleep 1
  done
  docker exec "$TEST_PG_ID" pg_isready -h 127.0.0.1 -U postgres -d orbitjob_test
  export TEST_DATABASE_DSN="postgres://postgres:postgres@${TEST_PG_ADDRESS:?}/orbitjob_test?sslmode=disable"
  go run ./scripts/provision-test-roles
  make integration
)
```

An empty DSN makes the Make target fail before tests start. A direct tagged Go
command may skip database tests without that variable; skipped tests are not
database evidence. After inspecting the results or diagnosing a failure, pass
the printed container ID to `docker stop`. Docker then removes that container.

## Isolated installation and Console checks

`make kind-verify TAG=dev` runs `deploy/kind/verify-install.sh`. It creates or
reuses the selected verification cluster, builds the images rendered by the
chart, installs PostgreSQL and checks migration/role/bootstrap behavior,
repeat upgrades and failure handling. It can change the active context and
retains a newly created cluster on failure. It changes database and Helm
installation state. Use the private kubeconfig and fixed acceptance environment
below; do not run it against the retained development installation. This
environment is for lifecycle acceptance, while routine task and worktree
isolation stays inside the shared development cluster.

Open a separate terminal in the repository root for this section. Keep the
original development shell on `kind-orbitjob-dev`. Use the cluster name
`orbitjob-console-e2e` for installed browser tests.
Create it with a private kubeconfig before running `kind-verify` so that the
verification script leaves the installation in place. If that cluster name
already exists, confirm you own it and are using its kubeconfig before running
the lifecycle check.

```bash
export KUBECONFIG="$PWD/.runtime/console-kind/kubeconfig"
umask 077
mkdir -p "$(dirname "$KUBECONFIG")"
kind create cluster --name orbitjob-console-e2e --kubeconfig "$KUBECONFIG" --wait 5m
KIND_CLUSTER_NAME=orbitjob-console-e2e make kind-verify TAG=dev
```

The fixture writes definition CRs directly. Add the dedicated cluster's
administrator to the admission allowlist before preparing fixtures. Check
`kubectl auth whoami` and use the reported username in the values, typically
`kubernetes-admin` in kind.

```bash
helm upgrade orbitjob ./charts/orbitjob -n orbitjob --reuse-values \
  --set-json 'admission.nativeWriters=["kubernetes-admin"]' \
  --wait --wait-for-jobs --timeout 8m
```

Install the Console's locked test dependencies and Chromium before preparing
the private fixture accounts and workloads:

```bash
npm --prefix web ci
npm --prefix web exec -- playwright install chromium
python3 scripts/console-installed.py prepare \
  --kubeconfig "$KUBECONFIG" --state-dir "$PWD/.runtime/console-kind/fixtures" --port 0
python3 scripts/console-installed.py run \
  --kubeconfig "$KUBECONFIG" --state-dir "$PWD/.runtime/console-kind/fixtures" --port 0
```

Use `python3 scripts/console-installed.py run --help` to list values for
`--spec` when checking one behavior. Allow time for the monitoring suite to
observe a five-minute SLO evaluation interval and for cancellation tests that
wait for the stop-confirmation deadline. Read the receipt to see which tests
ran. Failed, skipped, retried or missing tests fail the receipt. For complete
installed coverage, run without `--spec`.

Read the private results before cleanup. If interrupted while a test finalizer
is held, inspect its recorded ownership and release only that test's finalizer
after verifying its recovery conditions. Retire the owned definitions and revoke
fixture credentials before removing the dedicated cluster. If cleanup fails,
keep the cluster and the fixture records while you resolve the error.

```bash
python3 scripts/console-installed.py cleanup \
  --kubeconfig "$KUBECONFIG" --state-dir "$PWD/.runtime/console-kind/fixtures" --port 0 &&
  kind delete cluster --name orbitjob-console-e2e
```

Cleanup retains historical execution evidence and validates fixture identities.
Keep installed evidence separate from browser fixture and Demo results.

Large installed selections and repeated runs retain protected archives and can
exhaust the test tenant's logical log budget. Start a fresh owned installation,
review capacity for the selected workload, or use the independently authorized
log-cleanup API for completed fixture archives. A `capacity` archive is explicit
missing evidence, even when the workload succeeds; do not count an output
assertion as passed. Keep unresolved execution evidence until the owned test
installation is retired.

## Inspect, monitor and clean up

Return to the original development shell. Confirm that the context is
`kind-orbitjob-dev`, then read component logs in the development release namespace:

```bash
kubectl config current-context
kubectl --context kind-orbitjob-dev logs -n orbitjob-system deployment/orbitjob-operator --tail=100
kubectl --context kind-orbitjob-dev logs -n orbitjob-system deployment/orbitjob-admin-api --tail=100
```

Use [monitoring](operations/monitoring.md) for the separate Prometheus/Grafana
stack, [load testing](loadtest-guide.md) for workload profiles and
[troubleshooting](operations/troubleshooting.md) for failure symptoms.

A kind node stores database, archive and collector data inside its storage.
Before removing a retained environment, drain execution evidence and create a
verified [coordinated backup](operations/backup-and-recovery.md). For a disposable
environment whose evidence is no longer needed, `make kind-down` asks for
`delete-kind` before deleting `orbitjob-dev`. Do not delete the shared `default`
namespace to remove test tasks. Do not delete PVCs or remove evidence finalizers
to bypass a failed drain.

Use `make kind-clean-stale` to list stale per-task `orbitjob-*` clusters; it is
dry-run unless you pass `ARGS=--yes`.

## Work offline with a received preview

### Prepare a received kind preview offline

The local `20261127-sc2c342190dd7-kind-install1` preview includes the OrbitJob
and Fluent Bit images and database configuration binaries. Obtain Docker,
kind, Helm 4, Bash, OpenSSL, Python 3 and a kubectl matching Kubernetes v1.37
before disconnecting. Prepare the pinned kind node and PostgreSQL 17.12
images on the Docker engine that kind will use. Both images must resolve
locally by the original full reference and match the selected platform.
If you transfer the images or obtain them through a mirror, verify the
references again on the receiving engine.

Obtain `prepare-kind-db-cache-first.sh` and its separate `.sha256` file from
the preview delivery. Verify the original archive and its contents using
the bundled README, then place both companion files next to that README in
the unpacked directory. Compare the checksum sidecar with the delivery record
and run this read-only check in Bash. Use `linux/amd64` for an amd64 node.

```bash
(
  set -e
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum -c prepare-kind-db-cache-first.sh.sha256
  else
    shasum -a 256 -c prepare-kind-db-cache-first.sh.sha256
  fi
  bash prepare-kind-db-cache-first.sh --check-images linux/arm64
)
```

If either exact image is missing, obtain it before creating the cluster.
After both checks pass, follow the bundle README to create the new kind
cluster using that pinned node image and a private kubeconfig. From the same
directory and shell, run the packaged OrbitJob and Fluent Bit image loader.
Then use the companion for the database preparation step.

```bash
bash load-kind-images.sh "${KIND_CLUSTER_NAME:?Create the kind cluster from the bundle README first}" &&
  ORBITJOB_OFFLINE=1 bash prepare-kind-db-cache-first.sh "$KIND_CLUSTER_NAME" \
    orbitjob-system orbitjob-preview-db
```

The companion selects PostgreSQL using the detected kind node platform.
With `ORBITJOB_OFFLINE=1`, it stops on a missing or mismatched image before
loading PostgreSQL or creating Kubernetes resources. Continue with the
bundle README after the helper succeeds.

### Select and validate the preview image archives

Select the configuration utility for the operating system and CPU of the
[administration workstation](setup/installation.md#use-a-packaged-release).
Then read the [execution node platforms](setup/installation.md#verify-image-access)
from the selected kind context. The preview provides separate OrbitJob
and Fluent Bit archives for `linux/arm64` and `linux/amd64`. Match both
archives to the node platform. The preview loader requires one node
architecture. For mixed node architectures, use the release image indexes
and verify coverage for every required node platform.

A received Fluent Bit archive preserves the upstream index and carries the
payload for its selected platform. To check what it contains, first verify
the bundle checksums. Set `COLLECTOR_ARCHIVE` to the path recorded for the
target platform in `BUNDLE.json` and `TARGET_PLATFORM` to the node's
`linux/arm64` or `linux/amd64`. Run this check from the unpacked preview
directory before loading images.

```bash
python3 - "${COLLECTOR_ARCHIVE:?Set the received collector archive path}" \
  "${TARGET_PLATFORM:?Select the Linux node platform}" <<'PY'
import hashlib
import json
import re
import sys
import tarfile

path, target = sys.argv[1:]
if target not in {"linux/arm64", "linux/amd64"}:
    sys.exit("Select a platform provided by this preview.")

with tarfile.open(path, mode="r:*") as archive:
    def blob(descriptor, kind):
        digest = descriptor["digest"]
        if not re.fullmatch(r"sha256:[a-f0-9]{64}", digest):
            sys.exit(f"{kind} has an invalid digest.")
        try:
            member = archive.getmember("blobs/" + digest.replace(":", "/", 1))
        except KeyError:
            sys.exit(f"{target}: missing {kind} blob {digest}.")
        if not member.isfile():
            sys.exit(f"{target}: {kind} blob must be a regular file.")
        with archive.extractfile(member) as stream:
            payload = stream.read()
        observed = "sha256:" + hashlib.sha256(payload).hexdigest()
        if len(payload) != descriptor["size"] or observed != digest:
            sys.exit(f"{target}: {kind} blob does not match its descriptor.")
        return payload

    with archive.extractfile("index.json") as stream:
        layout = json.load(stream)
    index = json.loads(blob(layout["manifests"][0], "upstream index"))
    matches = [entry for entry in index["manifests"]
               if "/".join(entry.get("platform", {}).get(part, "")
                           for part in ("os", "architecture")) == target]
    if len(matches) != 1:
        sys.exit(f"{target}: no unique image manifest in this index.")
    manifest = json.loads(blob(matches[0], "platform manifest"))
    config = json.loads(blob(manifest["config"], "image configuration"))
    if "/".join((config["os"], config["architecture"])) != target:
        sys.exit(f"{target}: image configuration declares a different platform.")
    for layer in manifest["layers"]:
        blob(layer, "image layer")
    print(f"{target}: collector manifest, configuration and all layer blobs verified.")
PY
```

This check confirms the selected archive contains the required image bytes.
Confirm the actual target nodes before loading the two matching archives.
