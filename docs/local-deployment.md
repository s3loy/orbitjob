# Local development

Run OrbitJob from your checkout in a kind cluster to test the Console, API,
Operator and retained logs. The setup commands use `orbitjob-dev` and select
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
ORBITJOB_ENV=$(make --no-print-directory kind-env) &&
  eval "$ORBITJOB_ENV" &&
  unset ORBITJOB_ENV &&
  curl --fail-with-body -H "Authorization: Bearer $ORBITJOB_API_KEY" \
    http://localhost:18080/api/v1/tenants
```

The tenant list includes the active Default workspace with ID
`00000000000000000000000001`. A request without authentication returns 401.
Keep the key private and issue narrower keys for ordinary scripts.
`kind-env` requires the exact `kind-orbitjob-dev` context and reads Secret
`bootstrap-api-key`, field `api-key`. It exits without exporting credentials
if the Secret cannot be read or the field is empty or invalid. The command
chain stops on that failure. Console sign-in is separate.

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
