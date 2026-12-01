# Database configuration

Prepare the database before [installing the chart](setup/installation.md).
One PostgreSQL database holds definitions, execution metadata, accounts,
authorization and audit history. Schema maintenance, the Admin API and runtime
components use separate credentials. The log archive keeps execution output
and lifecycle event bodies on its own PVC.

For the contributor kind environment, `make kind-db` prepares the database and
its Kubernetes Secret. Its fixed credentials are for that local environment.
For an external server, provision the roles and credentials below.

## Database roles and administrator access

Provision an existing database and a bootstrap account with `LOGIN`,
`CREATEROLE`, database ownership and permission to install `pgcrypto` in
`public`. The local PostgreSQL 17 image allows its database owner to install
that trusted extension without superuser access. External services may impose
additional extension or schema restrictions; verify those before setup.

For pre-existing OrbitJob roles, review the
[external database handoff](#prepare-an-external-database-handoff). A database
administrator must repair unexpected `SUPERUSER`, `BYPASSRLS`, `CREATEROLE`,
`INHERIT` or `LOGIN` attributes before role initialization can continue.

Owner initialization creates these identities:

| Role | Login | Purpose |
|---|---|---|
| `orbitjob_table_owner` | No | Owns schema objects; assumed by the migrator |
| `orbitjob_migrator` | Yes | Runs ordered migrations after `SET ROLE orbitjob_table_owner` |
| `orbitjob_admin` | Yes | Admin application storage and permitted identity functions |
| `orbitjob_runtime` | Yes | Operator, Scheduler, admission and archive storage |
| `orbitjob_operator` | No | Existing schema privilege identity; not a connection user |
| `orbitjob_owner` | No | Existing schema identity; not a maintenance login |
| `orbitjob_reader` | No | Existing schema identity; not an issued read-only login |

Managed roles have no superuser, RLS bypass, role-creation or inherited-role
privilege. Only the migrator receives membership in the table-owner role.
Application processes do not receive the bootstrap DSN. Kubernetes hook Jobs
use the bootstrap account for role setup and the migrator for schema changes.
Keep the bootstrap account available for later owner-init hooks, with its
credential restricted to installation administration.

PostgreSQL roles are server-wide and these role names are fixed. Independently
generated installation passwords on two databases of the same server can
change credentials used by the other installation. Use a dedicated server or
an administrator-reviewed shared-role credential arrangement; a different
database name alone does not isolate role setup or rotation.

Tenant queries use transaction-local `app.tenant_id` and row level security
(RLS). A plain SELECT under an application login without tenant context may
return no rows. Do not interpret that empty result as an empty installation.
Cross-tenant maintenance requires an explicitly authorized maintenance identity.

## Choose a database mode

The `bundled` and `external` options configure credentials; neither installs a
PostgreSQL server through Helm.

| Mode | Initial setup behavior | Server provisioning |
|---|---|---|
| `bundled` | Generates installation state without contacting PostgreSQL | Administrator provides the server separately |
| `external` | Creates or validates roles, applies generated passwords and checks each login | Administrator or external service provides the server |

Both modes write `.runtime/database.json` and `.runtime/database.env` by
default. The files contain credentials, are created with mode `0600` and are
ignored by Git. Their directory is created privately. Keep a protected backup
of both files with the installation records.

For a packaged installation, keep the verified `ORBITJOB_CONFIGURE` binary
selected in the [installation guide](setup/installation.md#use-a-packaged-release).
For a source installation, run the setup commands from the selected source
root with `ORBITJOB_CONFIGURE` unset.

An existing state file takes precedence over new connection options. Repeated
setup loads that file and refreshes the environment file without rotating
credentials. With the expected database and login options, external setup
checks the stored connection before refreshing the environment. Other setup
calls refresh the file using the stored configuration alone.

`--reconfigure` replaces bundled state and generates new role passwords; it
does not change live database passwords by itself. External mode rejects it.
Deleting state or rerunning setup against a new endpoint is not a database
migration or a coordinated rotation.

## Bundled PostgreSQL

Provision the server and database before using these generated values. The
default endpoint is `postgres://pg:5432/orbitjob?sslmode=disable` and the default
bootstrap username is `orbitjob`. Supply an endpoint appropriate to the actual
network and use verified TLS settings where required.

Paste the complete block into an interactive Bash terminal. Enter the actual
in-cluster endpoint and the existing server owner password when prompted.
The terminal does not echo the password.

```bash
(
  set -e
  printf '%s' 'In-cluster PostgreSQL endpoint without credentials: ' >&2
  IFS= read -r BUNDLED_ENDPOINT || exit 1
  printf '%s' 'Existing PostgreSQL owner password: ' >&2
  IFS= read -r -s PG_PASSWORD || exit 1
  printf '\n' >&2
  [[ -n $BUNDLED_ENDPOINT && -n $PG_PASSWORD ]] || exit 1
  export PG_PASSWORD
  configure=(go run ./cmd/configure)
  if [[ -n ${ORBITJOB_CONFIGURE:-} ]]; then
    configure=("$ORBITJOB_CONFIGURE")
  fi
  "${configure[@]}" setup --mode bundled --bundled-endpoint "$BUNDLED_ENDPOINT"
) </dev/tty
```

This command does not test connectivity, create roles or apply migrations. The
chart hooks perform those operations after the installation Secret exists.
Do not continue if the server, bootstrap account or in-cluster endpoint is
unavailable.

## External PostgreSQL

Use a PostgreSQL URI with a database name, username and nonempty password.
Percent-encode reserved characters in a manually written URI. `configure`
preserves connection/TLS query parameters when deriving role DSNs, and removes
query login overrides `user`, `password`, `passfile`, `service` and `servicefile`.
Generated usernames and passwords are encoded with URL rules.

In Bash, create a new private DSN file. Keep this shell open through setup
and cleanup. Create the file only once for this installation attempt.

```bash
umask 077
BOOTSTRAP_DSN_FILE="$(mktemp "${TMPDIR:-/tmp}/orbitjob-bootstrap-dsn.XXXXXXXX")"
```

Prepare the real URI using the following format:

```text
postgres://dbadmin:PERCENT_ENCODED_PASSWORD@db.example.com:5432/orbitjob?sslmode=verify-full
```

Paste the whole block. Enter the URI at the hidden prompt. The shell writes
it to the private file.

```bash
(
  set -e
  umask 077
  [[ -f "${BOOTSTRAP_DSN_FILE:?Create the private DSN file first}" && ! -L "$BOOTSTRAP_DSN_FILE" ]] || exit 1
  printf '%s' 'Bootstrap PostgreSQL URI: ' >&2
  IFS= read -r -s BOOTSTRAP_URI || exit 1
  printf '\n' >&2
  [[ -n $BOOTSTRAP_URI ]] || exit 1
  printf '%s\n' "$BOOTSTRAP_URI" > "$BOOTSTRAP_DSN_FILE"
) </dev/tty
```

### Prepare an external database handoff

The database administrator supplies the service address, database name and
bootstrap login separately from the private connection URI. Give the bootstrap
login `LOGIN`, `CREATEROLE` and the required database ownership and extension
privileges. The installer can then run configuration as that login without a
superuser credential. Keep the bootstrap login distinct from the managed logins
issued by setup.

Before reusing a server with existing OrbitJob roles, confirm that they belong
to this installation. A bootstrap login with `CREATEROLE` also needs effective
`ADMIN OPTION` to set the passwords of the existing `orbitjob_migrator`,
`orbitjob_admin` and `orbitjob_runtime` roles. When `orbitjob_table_owner`
exists, the bootstrap login must also be able to grant its membership to
`orbitjob_migrator`. That authority requires `ADMIN OPTION` held directly or
through inherited membership.

On PostgreSQL 17, the DBA can grant the needed authority for a specific managed
role. Replace `orbitjob_installer` with the installation's bootstrap login.
Apply only the grant for a role identified by the preflight and confirmed to
belong to this installation.

```sql
GRANT orbitjob_runtime TO orbitjob_installer
  WITH ADMIN TRUE, INHERIT FALSE, SET FALSE;
GRANT orbitjob_table_owner TO orbitjob_installer
  WITH ADMIN TRUE, INHERIT FALSE, SET FALSE;
```

These grants enable administration with `INHERIT` and `SET` disabled for the
bootstrap login's memberships. Review any other existing memberships. Fresh
installations can let the bootstrap login create the managed roles in a
dedicated PostgreSQL server.

### Confirm the external database before setup

Obtain the expected PostgreSQL service address, database name and bootstrap
login from the database administrator's handoff. Compare the address in the
URI with that record. Enter the expected database and login from the handoff
as separate inputs to the read-only check. Keep this shell for setup.

```bash
configure=(go run ./cmd/configure)
if [[ -n ${ORBITJOB_CONFIGURE:-} ]]; then
  configure=("$ORBITJOB_CONFIGURE")
fi
unset EXPECTED_DATABASE EXPECTED_DATABASE_USER
IFS= read -r -p 'Database name from the handoff: ' EXPECTED_DATABASE &&
  IFS= read -r -p 'Bootstrap login from the handoff: ' EXPECTED_DATABASE_USER &&
  "${configure[@]}" setup --mode external --check-only \
    --database-dsn-file "${BOOTSTRAP_DSN_FILE:?Create the private DSN file first}" \
    --expect-database "${EXPECTED_DATABASE:?Enter the expected database}" \
    --expect-user "${EXPECTED_DATABASE_USER:?Enter the expected login}"
```

The check compares the connected database and active login against the
handoff and verifies `CREATEROLE` and database-owner rights. The message
`PostgreSQL checked administration of existing OrbitJob login roles and table owner.`
confirms the check covered authority to set passwords for existing managed
login roles and to grant membership in an existing table-owner role. If that
line is absent, have the database administrator confirm both permissions
before running first setup. The check also reports the server session's TLS
and the client's certificate policy separately.
Use `sslmode=verify-full` to require certificate chain and host name
verification on TCP connections. Resolve discrepancies with the database
administrator before running setup. The check leaves roles and local output
files untouched. Role attributes, other role grants, extension policy and
migration execution still require separate verification.

If the workstation uses `PGSSLMODE` or `PGSSLROOTCERT`, put the required
nonempty `sslmode` and `sslrootcert` values in the private URI. Role DSNs
preserve URI options. The workstation's environment stays local. The tool
rejects inherited values that would be lost from the generated settings
before first setup or during the read-only check. Clear inherited overrides
when the approved URI uses its own defaults. A connection with verified TLS
on the workstation still requires the same trust configuration for its
[runtime consumers](#tls-files).

After the read-only check succeeds, run setup with the same expected values.
First setup repeats the connection and role administration checks
before modifying PostgreSQL when using a tool that supports both checks.

```bash
"${configure[@]}" setup --mode external \
  --database-dsn-file "${BOOTSTRAP_DSN_FILE:?Create the private DSN file first}" \
  --expect-database "${EXPECTED_DATABASE:?Enter the expected database}" \
  --expect-user "${EXPECTED_DATABASE_USER:?Enter the expected login}" \
  --state .runtime/database.json \
  --runtime-env .runtime/database.env
```

The input must be a private regular file with no permissions for group or other
users. Initial external setup checks the connection with a five-second timeout,
initializes roles and passwords, then checks login connectivity as migrator,
admin and runtime. It does not apply numbered migrations or create the Default
workspace.
If setup fails, keep the file and check the error before retrying. If the
state file was written, rerun the setup command with the same paths to refresh
the environment file. If no state was written, ask the database administrator
to check which roles or passwords changed. A fresh attempt generates new role
passwords. Confirm that those roles belong to this installation and correct
the error before repeating setup with the original input file.

A port-forward address on the setup machine is not reachable from cluster Pods.
Configure a DNS endpoint reachable by all consumers or derive a separate
in-cluster Secret with reviewed endpoint replacement, as the kind helper does. Replacing an address
must preserve the intended database, TLS identity and credential mapping.

### TLS files

A DSN can contain `sslrootcert`, `sslcert` or `sslkey`. Each referenced path
must be readable in every consumer's environment. Host files do not appear
in Pods. The current chart has no general database TLS volume-mount settings.
Provide a maintained customization for owner-init, migrate, bootstrap and all
application consumers when private CA or client-certificate files are needed.
Verify that rendered Pods receive those files before installation. Do not
weaken `sslmode` to bypass a missing trust configuration.

### Create the installation Secret

For a first installation, create the release namespace using
[the installation procedure](setup/installation.md#prepare-namespaces-and-database-credentials).
Then select that context and namespace and enter the Secret name configured in
the chart values. The default Secret name is `orbitjob-database`.

```bash
unset DATABASE_CONTEXT DATABASE_NAMESPACE DATABASE_SECRET_NAME
if {
  kubectl config get-contexts -o name &&
  printf '%s' 'Intended Kubernetes context: ' >&2 &&
  IFS= read -r DATABASE_CONTEXT &&
    [[ -n $DATABASE_CONTEXT ]] &&
  printf '%s' 'Release namespace: ' >&2 &&
  IFS= read -r DATABASE_NAMESPACE &&
    [[ $DATABASE_NAMESPACE =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?$ ]] &&
  printf '%s' 'Database Secret name from the reviewed chart values: ' >&2 &&
  IFS= read -r DATABASE_SECRET_NAME &&
    [[ $DATABASE_SECRET_NAME =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]] &&
  kubectl --context "$DATABASE_CONTEXT" get namespace "$DATABASE_NAMESPACE"
} </dev/tty; then
  export DATABASE_CONTEXT DATABASE_NAMESPACE DATABASE_SECRET_NAME
else
  unset DATABASE_CONTEXT DATABASE_NAMESPACE DATABASE_SECRET_NAME
  printf 'Select a reachable context and an existing release namespace first.\n' >&2
  false
fi
```

The following command creates a private temporary manifest and does not place
credentials in command arguments. It requires Bash, Python 3, OpenSSL and
kubectl. It refuses to overwrite an existing Secret:

```bash
(
  set -euo pipefail
  umask 077
  set -a
  . .runtime/database.env
  set +a
  : "${DATABASE_CONTEXT:?Select the release context first}"
  : "${DATABASE_NAMESPACE:?Select the release namespace first}"
  : "${DATABASE_SECRET_NAME:?Set the Secret name first}"
  INSTALL_BOOTSTRAP_KEY="otj_$(openssl rand -hex 24)"
  export INSTALL_BOOTSTRAP_KEY
  manifest="$(mktemp "${TMPDIR:-/tmp}/orbitjob-database-secret.XXXXXX")"
  trap 'rm -f "$manifest"' EXIT
  python3 >"$manifest" <<'PY'
import json
import os
import sys

fields = {
    "bootstrap-owner-dsn": "BOOTSTRAP_OWNER_DSN",
    "migrator-dsn": "MIGRATOR_DSN",
    "admin-dsn": "ADMIN_DSN",
    "runtime-dsn": "RUNTIME_DSN",
    "migrator-password": "MIGRATOR_PASSWORD",
    "admin-password": "ADMIN_PASSWORD",
    "runtime-password": "RUNTIME_PASSWORD",
    "bootstrap-api-key": "INSTALL_BOOTSTRAP_KEY",
}
values = {key: os.environ[variable] for key, variable in fields.items()}
if not all(values.values()):
    raise SystemExit("a required database Secret value is empty")
json.dump({
    "apiVersion": "v1",
    "kind": "Secret",
    "metadata": {
        "name": os.environ["DATABASE_SECRET_NAME"],
        "namespace": os.environ["DATABASE_NAMESPACE"],
    },
    "type": "Opaque",
    "stringData": values,
}, sys.stdout)
PY
  kubectl --context "$DATABASE_CONTEXT" create -f "$manifest"
)
```

The Secret contains four role DSNs, three role passwords and the initial API
key. `database.secretName` and `database.keys` customize the mapping; update
all fields together when customizing it. Replicas share this installation
configuration, but that fact does not establish high availability.

This is a first-installation procedure. Do not generate a new bootstrap key
for an initialized database. Bootstrap commits the key identity in PostgreSQL
and delivers it to a separate fixed Secret named `bootstrap-api-key`, key
`api-key`. A conflicting existing delivery Secret is an error, not a reason to
replace the database key. `bootstrap.secretName` is deprecated and ignored.

After checking the installation state and protecting its backup, remove the
temporary DSN file in the shell where you created it.

```bash
rm -f -- "${BOOTSTRAP_DSN_FILE:?}"
unset BOOTSTRAP_DSN_FILE
```

Keep generated state, the live Secret and PostgreSQL role passwords consistent.

## Migration execution and compatibility

The chart runs owner-init at hook weight `-30`, then migrate at `-20`, before
install or upgrade. Application bootstrap runs after install/upgrade at weight
`-10`. Hook completion is separate from workload readiness.

The migrator requires `MIGRATION_MODE=migrate`, `MIGRATOR_DSN` and the migration
directory. It takes an installation advisory lock, validates recorded file
checksums and applies each unapplied `.up.sql` in its own transaction. Earlier
successful migrations remain committed if a later one fails. SQL files ending
in `.down.sql` exist for some historical changes, but the deployment migrator
has no down operation. `MIGRATIONS_BASELINE_VERSION` is rejected.

Inspect the complete ledger with an authorized maintenance connection:

```sql
SELECT version, name, checksum, applied_at
FROM schema_migrations ORDER BY version;
```

The current source migration chain is `0001_baseline` through
`0033_workspace_administrator_handoff`. Verify file identity and ordering as
well as the maximum version. Published migration bytes, including comments,
and recorded checksums must remain unchanged.

Before an upgrade, use the [candidate migration check](operations/upgrading.md#validate-candidate-database-migrations)
to compare this ledger with the SQL bytes that the candidate Chart mounts.

### Preserve the migration input channel

The chart packages SQL in a ConfigMap with YAML `|-`, which removes trailing
line-feed bytes. The migrator hashes the bytes read from its mounted files.
Consequently, a Helm-initialized database and a raw-filesystem initialization
can record different checksums for identical SQL statements.

Keep an installation on the channel that initialized its ledger. For a chart
installation, preserve and verify the Helm-mounted ConfigMap representation.
For a raw-filesystem installation, keep its original raw inputs. Do not run
`make migrate-up` against a Helm-initialized installation without a separately
reviewed compatibility procedure. Restoring trailing newlines, editing
`schema_migrations` or changing historical SQL to make a checksum match discards
the compatibility check.

<a id="consolidated-local-development-lineage"></a>

### Existing development lineages

A database recording version 7 as `storage_integrity` belongs to an older
backend-only development chain. The current version 7 is
`platform_key_documents`; checksum validation must reject that mismatch.
Preserve its data and receipts. Recreate only a disposable database; retained
data requires a reviewed export/restore or migration plan. Do not apply two
version-7 files or clear the ledger to make it appear current.

### Writer cutover

For a retained installation, [stop submissions and drain](operations/upgrading.md#stop-submissions-and-drain)
before applying new CRDs and migrations. Stop older Admin API publishers,
Operators and other incompatible writers, verify their termination, migrate,
then start only compatible images. Helm pre-upgrade hooks do not stop the old
Deployments.

Preserve these compatibility constraints:

- Migration 0012 acknowledges existing terminal outcomes at cutover to preserve
  their statistics. Automatic recovery applies to later terminal outcomes.
  Per-run SLI deduplication facts survive run-history pruning; explicit SLI or
  tenant maintenance must remove their dependent facts in the required order.
- Migration 0013 and subsequent execution handling retain original JobRun/Job
  identity, execution uncertainty and durable stop evidence. `ExecutionUnknown`
  and `CancelUnknown` are unresolved states. Missing API objects or elapsed
  time do not authorize a retry, a terminal result or release of concurrency.
- Full-digest run addresses require compatible publishers. Existing matching
  historical resources remain readable without a bulk rename. Use the returned
  Kubernetes address instead of reconstructing a shortened suffix.
- Retained Pod evidence and pending release progress must be committed before
  attempt progression or pruning. Keep PostgreSQL and a compatible Operator
  available until evidence finalizers have been safely released. Follow the
  [upgrade and uninstall drain](operations/upgrading.md#stop-submissions-and-drain).

Before migration 0012, check for cross-tenant SLO references with the maintenance
identity:

```sql
SELECT s.id AS slo_id, s.tenant_id AS slo_tenant, i.tenant_id AS sli_tenant
FROM slos s JOIN slis i ON i.id = s.sli_id
WHERE s.tenant_id <> i.tenant_id;
```

Resolve any returned ownership inconsistency before migration. The new foreign
key rejects it; migration does not reassign or delete those rows.

## Schema privileges and account changes

Migration 0012 revokes application `UPDATE`, `DELETE` and `TRUNCATE` on the audit
parent and existing partitions. New partitions must preserve that append-only
application boundary. Offline audit retention uses an authorized table-owner
maintenance identity.

Migration 0014 adds an RLS-protected execution-log directory. Runtime can manage
its records; Admin can read records and update only `cleanup_requested_at` for
audited cleanup. Output remains on the separate archive PVC. Directory storage
and identity admission have independent capacity limits; see
[execution logs](execution-logs.md).

Bounded SECURITY DEFINER functions grant Admin only the required read and identity
operations while retaining tenant table RLS:

| Migration | Behavior |
|---|---|
| 0007 | Platform-key preset documents and permitted preset boundary for an already authenticated key; does not authenticate a caller or return tenant policies |
| 0011 | Workspace metadata directory using the application's authorized tenant scope and literal search before pagination |
| 0027 | Fixed identity operation set for accounts, memberships, sessions, capabilities and installation audit |

These functions are owned by `orbitjob_table_owner`, pin `search_path` and do
not grant runtime, operator or PUBLIC access to those privileged interfaces.
The platform policy reader preserves explicit Deny and boundary intersection;
a selected tenant does not resolve a platform preset's `self` scope.

Migrations 0008 and 0009 add Function creation receipts and Workflow schedule
metadata. Apply them before deploying their readers/writers. Existing custom
policy documents are not expanded merely because named built-in presets gain
actions. Historical planned Workflow times remain NULL; rejected rows require
a reason and recorded source UIDs retain their uniqueness.

Migration 0027 adds personal Console accounts without converting API keys into
users or memberships. Existing API keys keep their bcrypt authentication and
serve scripts; they cannot sign in to the Console. Deploy the matching Admin
image, configure HTTPS or explicit loopback development mode and follow
[manual initialization](accounts.md#manual-initialization) if the upgraded
database has no personal accounts.
The active Default workspace is required. Setup atomically consumes a one-time
capability and records the administrator, explicit workspace ownership and
permanent claim marker. Lost administration uses
[operator recovery](accounts.md#recover-installation-administration), not
account deletion or clearing that marker.

Migration 0028 widens `audit_events.resource_id` to `TEXT` on the partitioned
parent and its existing partitions. Checked-definition audit events retain the
complete `namespace/name`; valid Kubernetes identities can exceed the former
64-character column. Existing rows, resource indexes, tenant policies and
application privileges are preserved. Apply this migration with the table-owning
migrator before deploying the matching application. Existing audit partitions
must retain that ownership. Follow the writer cutover and input-channel rules
above; older installations can still reject a long identity until migrated.
Reverting to a 64-character column requires separately reviewed data handling
once longer identifiers have been recorded.

Migration 0029 adds three built-in workspace policies for reviewing runs,
operating workloads and authoring workloads. Workspace invitations and
member access changes can select these policies. Existing policy documents
and membership grants retain their identifiers and contents.

## Process configuration

A controlled launcher can load the generated file:

```bash
set -a
. .runtime/database.env
set +a
```

| Consumer | DSN selection |
|---|---|
| Admin API | `ADMIN_DSN`, then legacy `DATABASE_DSN` |
| Scheduler | `RUNTIME_DSN`, then legacy `SCHEDULER_DSN`, then `DATABASE_DSN` |
| Operator | `OPERATOR_DSN`, then `RUNTIME_DSN`, then legacy `DATABASE_DSN` |
| Log archive and admission | `RUNTIME_DSN` |
| Bootstrap | `ADMIN_DSN`, then legacy `DATABASE_DSN`; positional DSN also accepted |
| Owner-init | `BOOTSTRAP_OWNER_DSN` and the three role password variables |
| Migrate | `MIGRATOR_DSN` |

Use the primary variables for new deployments. Dispatcher and worker DSN
variables no longer configure any component. The generated JSON is not loaded
by application entrypoints as a replacement for environment configuration.
Admin, Operator and archive need in-cluster Kubernetes configuration; a native
binary and a host kubeconfig do not provide that environment automatically.

## Rotation, endpoint changes and recovery

A Secret update does not restart consumers, and a Pod restart does not rotate a
PostgreSQL password. A rotation must coordinate live role changes, DSNs,
password fields, local installation state, hooks and workload restarts. The
chart does not implement that protocol. `make kind-db` can restart local
Deployments after its Secret changes; it is a development helper rather than
a general rotation workflow.

### Check a candidate role credential before restarting consumers

Use a coordinated maintenance window. A connection established before
PostgreSQL changes a role password can keep working after the old password
stops authenticating new connections. Check with a new connection before
restarting a consumer that will use the proposed Secret.

Confirm the intended server, database, login role and Secret key mapping from
the installation's reviewed values. For example, with the default mapping
the Admin API reads `admin-dsn`, while the owner-init hook reads
`admin-password`. Use both values from the same candidate. The equivalent
pairs are `migrator-dsn` with `migrator-password`, and `runtime-dsn` with
`runtime-password`. Owner-init can reset a PostgreSQL role to the password
in its Secret, including when the paired DSN already contains a newer
password.

Put the exact candidate DSN and the paired password in separate private
regular files with mode `0600`. The password file must contain the raw Secret
value without an added newline. Keep both files out of terminal output and
maintenance records. Use a package binary that exposes
`check-role-credential --help`. This command is available in builds that
include the credential check. Earlier packages require a matching reviewed
configuration tool with the command before following this procedure.

After the database administrator makes the coordinated password change,
run the check before changing the live Secret, restarting consumers or
running Helm hooks. Run it from an environment that can reach the intended
database using the candidate DSN's TLS settings.

```bash
configure=(go run ./cmd/configure)
if [[ -n ${ORBITJOB_CONFIGURE:-} ]]; then
  configure=("$ORBITJOB_CONFIGURE")
fi
"${configure[@]}" check-role-credential \
  --database-dsn-file "${CANDIDATE_ROLE_DSN_FILE:?Set the private candidate DSN file}" \
  --password-file "${CANDIDATE_ROLE_PASSWORD_FILE:?Set the private paired password file}" \
  --expect-database "${EXPECTED_DATABASE:?Enter the expected database}" \
  --expect-user "${EXPECTED_DATABASE_USER:?Enter the expected login role}"
```

The check compares the pair and confirms the database, login and active role
using a fresh connection. Stop at a mismatch or connection failure. Do not
apply the candidate or run owner-init until the database administrator and
installation maintainer reconcile the staged values. The check does not
change roles, local state or the Secret. It observes only the new connection
it opened.

Before restarting any component, confirm its deployed Secret name and key
references match the reviewed candidate. After the coordinated change,
verify that the intended workloads have restarted, reached readiness and can
serve an authorized request through the normal application entry point.
Record which role, database, release and components were verified.

### Endpoint changes and recovery

Changing endpoints changes the installation's data source. Stop writers, back
up, restore or migrate data and validate the new server before switching
credentials. Keep the old database and volumes until the new installation's
history, accounts, policies, execution evidence and archive reads have been
verified. See [backup and recovery](operations/backup-and-recovery.md).

Application rollback must preserve schema additions, accounts, audit records,
deduplication and uncertainty evidence. An older binary that lacks those
contracts is not a compatible recovery version. Restore a coordinated backup
when a schema rollback is required. Do not run historical down files or edit
the migration ledger as an operational rollback procedure.

For permission, connectivity and migration failures, follow
[troubleshooting](operations/troubleshooting.md).
