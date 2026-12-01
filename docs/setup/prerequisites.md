# Installation prerequisites

Before installing OrbitJob, decide who will provide PostgreSQL, archive storage
and access to a container registry. Workloads run as Kubernetes Jobs. The
OrbitJob chart installs the control plane and requests storage for retained
output. You supply the database and any Ingress controller, public certificate
issuer or monitoring stack your installation needs.

If you administer the cluster, check the requirements below and continue to
[installation](installation.md). Contributors setting up a disposable kind
cluster can follow [local development](../local-deployment.md).

## Choose the installation artifact

Keep the chart, CustomResourceDefinitions (CRDs), migrations and images at
one revision. The current source declares chart and application version 0.3.0;
that version is a source candidate until its release has been published.
For a published version beginning with v0.3.0, select its tag in
[the repository tag list](https://github.com/s3loy/orbitjob/tags) and verify the tag
and commit on the successful
[Release workflow run](../ci.md#installation-and-image-publication). Follow the
selected tag's README for earlier releases.

- With published images, download the installation artifact from the matching
  run. It contains the chart, the database configuration binaries for Linux
  and macOS, and values that pin the seven component image digests. Actions
  retains it for 90 days. Keep the verified archive and SHA-256 file in the
  installation records. See [the packaged release procedure](installation.md#use-a-packaged-release).
- For a source build, select a reviewed commit, use its chart and publish its
  seven component images under a unique tag. The Admin API image in the current
  source includes the Console and `orbitjob-identity`. See
  [the source image procedure](installation.md#build-and-publish-the-images).

## Cluster access

The installation administrator needs permission to:

- Install and update the `workloads.orbitjob.io` CRDs and validating webhook.
- Create the release namespace and execution namespaces, ServiceAccounts,
  namespaced roles, ClusterRoles and bindings required by the rendered chart.
- Create Secrets, a PersistentVolumeClaim, Deployments, a StatefulSet, a
  DaemonSet, Services and NetworkPolicies.
- Inspect Pod events, logs, Jobs, workload CRs, PVCs and rollout status.
- Read the `orbitjob-initial-admin` Secret in the release namespace for the
  first Console sign-in and remove it after replacing the initial password.
- Port-forward to the Admin Service when using loopback access.

Use a dedicated kubeconfig or explicit kubectl context. Check the context before
any write. The chart uses fixed component names, so use one OrbitJob release
per release namespace. Separate release names alone do not isolate those names.

Manual account setup and installation-administrator recovery use `kubectl exec`
in the installed Admin Pod. See [administrator recovery](../accounts.md#recover-installation-administration)
for this separate access requirement.

The repository does not define a supported Kubernetes version range. The local
installation preflight requires kubectl's major and minor versions to match its
cluster. Use the matching kubectl minor for these procedures and qualify other
cluster versions in an isolated environment before adoption.

## Tools

Run source build commands from the selected checkout. A packaged release uses
the configuration binary matching the installation machine. Use the tool
versions documented by an older tag when installing that version.

| Tool | Requirement | Used for |
|---|---|---|
| Git | Clone and check out a specific commit | Source installation |
| Go | 1.27.4+ | Database configuration from a source checkout |
| GitHub CLI | Supports `gh run view` and `gh run download` | Retrieve the installation package and verify the release run |
| Archive tools | `tar` and either `sha256sum` or `shasum` | Verify and unpack a packaged release |
| Docker | BuildKit and registry push support | Building current-source images |
| kubectl | Same major/minor as the target cluster for these procedures | Installation and diagnosis |
| Helm | Helm 4; repository CI uses 4.2.4 | Rendering and release hooks |
| Bash and GNU make | Compatible with the repository shell scripts and Makefile | Local helper commands |
| OpenSSL | `rand -hex` and certificate commands | Credentials and local fixture certificates |
| Python | Python 3 | Secret manifests and diagnostic tools |
| curl | Supports `--fail-with-body` | API checks and load tools |
| PostgreSQL client | `psql`, `pg_dump`, `pg_restore`, `pg_dumpall` compatible with the server | Database checks and backups |

Host Console development requires npm and a Node.js version supported by the
toolchain: 22.13.0 or later in 22.x, 24.x, or 26.0.0 and later. Docker builds
provide their own Node runtime. kind is needed only for the local cluster and
isolated installation checks; the hosted workflow pins kind 0.32.0. These CI
pins are reproducibility inputs, not tested compatibility ranges.

## PostgreSQL

Provide an existing PostgreSQL database reachable both by the configuration
machine and by cluster Pods. The repository's local manifest and integration
workflow use PostgreSQL 17; qualify any other server version and managed-service
policy before using it.

The bootstrap account needs `LOGIN`, `CREATEROLE`, database ownership and
permission to install `pgcrypto` in `public`. It also needs `ADMIN OPTION` on
pre-existing OrbitJob roles created by another account. Application components
receive separate restricted role credentials.

Managed role names are fixed and PostgreSQL roles are server-wide. Separate
databases do not isolate independently generated role passwords. Reserve a
server or arrange shared-role credentials under database administration before
creating multiple installations on that server.

Choose one database arrangement:

- For local kind development, `make kind-db` deploys the repository's
  PostgreSQL 17 manifest with a 5-GiB claim and prepares the installation Secret.
  Its fixed local credentials and single replica are development settings.
- For an externally managed server, provision the database, bootstrap account,
  connectivity, TLS and backups before running database setup.
- `configure setup --mode bundled` generates credentials for an already
  provisioned server. It does not create a PostgreSQL server or connect to it.

Follow [database configuration](../database-setup.md) for exact role, Secret,
TLS and migration requirements. The chart cannot currently add arbitrary
PostgreSQL CA/client certificate mounts to its Pods. DSNs that refer to such
files require a separately maintained deployment customization available to
every database consumer, including hooks.

## Storage and execution evidence

Provide a StorageClass or pre-provisioned storage that satisfies the archive's
ReadWriteOnce claim. Defaults request a separate 10-GiB PVC. The archive checks
its declared capacity and allocation budgets; a bound claim alone does not
prove usable capacity. Database storage is separate from this archive.

The Fluent Bit DaemonSet reads node CRI logs and persists offsets and queued
chunks in a node `hostPath`. The default development profile has a 128-MiB queue
and declares a 256-MiB directory capacity. That declaration does not create a
filesystem quota. Production collector settings require an administrator-verified
physical directory quota at least the configured queue plus 64 MiB on every
eligible node. Include offsets and chunks in backup and node-replacement plans.
An ephemeral collector profile loses pending collection state on restart.

Plan for three storage locations when backing up logs. PostgreSQL holds the
log directory, the archive PVC holds retained output, and the collector nodes
hold offsets and output awaiting shipment.
See [backup and recovery](../operations/backup-and-recovery.md).

## Networking and certificates

The CNI must enforce the intended NetworkPolicies. The chart can require an
administrator declaration, but cannot test enforcement. Test allowed and denied
traffic before setting `executionNetwork.enforcementVerified: true`. Declare
each business destination's CIDRs and ports; DNS permission alone does not
permit application traffic. Existing historical workload policies may differ
from the current restricted profile.

The Admin Service defaults to `ClusterIP`. For browser use outside loopback,
provide an HTTPS origin. Ingress requires an existing controller and, when TLS
is enabled, a `kubernetes.io/tls` Secret in the release namespace. The configured
Ingress host and `adminapi.console.publicOrigin` must describe the same public
origin. The chart does not issue public certificates. NodePort and LoadBalancer
expose the complete HTTP listener, including operational routes. For a
separately managed gateway, match `/` and `/openapi.json` exactly and
`/console` and `/api/v1` by path prefix. Keep `/healthz`, `/metrics` and
other paths internal.

The chart separately creates internal admission and execution-log TLS Secrets.
They do not secure public Console traffic. Keep the complete log certificate
cohort for recovery; coordinate any rotation with its consumers. Admission and
log serving certificates are generated with a one-year lifetime, and existing
Secrets are reused on upgrade. Plan certificate inspection and replacement
before expiry; an ordinary upgrade is not an automatic renewal procedure.

## Capacity and availability

The local combined profile requires at least 4 vCPU, 8 GiB memory and 40 GiB
initially free backing storage. Docker Desktop's guest filesystem and the host
filesystem containing its virtual disk must both meet the free-space check.
These are local prerequisites, not production sizing or throughput guarantees.
Load testing has separate CPU requirements in the [load testing guide](../loadtest-guide.md).

Before installing, you should have the selected artifact or source commit,
cluster access, a reachable database, archive storage and a plan for Console
access. Record the namespace, storage and network choices with the installation.

The default installation runs one replica each of the Admin API, Scheduler,
Operator and archive, and two admission replicas. Before adopting an
availability target, test Scheduler leadership and failover for your database,
storage and network. Review
[known limitations](../known-issues.md) for the limits of the default configuration.
