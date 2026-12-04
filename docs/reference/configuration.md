# Configuration reference

For a Helm installation, set chart values and supply the installation Secrets.
Use the environment variables below when running a component directly, or to
check what the chart passes to it. Processes read these settings at startup.
To rotate a database password, update the PostgreSQL role as well as the
credential used by its clients.

## Chart configuration

Use [values.yaml](../../charts/orbitjob/values.yaml) together with
[values.schema.json](../../charts/orbitjob/values.schema.json). The schema checks
structure and conditional requirements; templates add deployment constraints.

| Area | Configuration and prerequisite |
| --- | --- |
| Images | Set one `global.imageTag` for images built from the same revision. Set the pull policy for registry or locally loaded images. |
| Database | Generate credentials with the configuration tool, then create the installation Secret; PostgreSQL runs separately from this chart. See [database configuration](../database-setup.md). |
| Workspaces | `operator.namespaceTenants` maps Kubernetes namespaces to workspace IDs. Follow [the namespace assignment procedure](../setup/installation.md#add-an-execution-namespace-for-another-workspace) to preserve current mappings and check rendered RoleBindings. |
| Console access | `adminapi.service` selects exposure. `adminapi.ingress` uses an existing controller and optionally an existing TLS Secret. Configure the exact external Console origin. |
| Runtime logs | Archive storage, collector spool limits, internal TLS and network policy require installation-specific preparation. See [execution logs](../execution-logs.md). |
| Resources | Component resource requests and limits are separate from the accepted resource profile of workload containers. |

Use Helm 4. Run the following Bash block from the root of the repository
checkout you intend to install, then enter the prepared values file, Helm release
name and release namespace from your installation plan. For an existing
installation, use its recorded names. The [installation prerequisites](../setup/prerequisites.md)
and [installation procedure](../setup/installation.md) describe how to prepare
these inputs. The command saves the rendered manifests to a private file
because they can contain TLS private keys.

```bash
bash -e <<'BASH'
IFS= read -r -p 'Installation values file: ' values_file </dev/tty
if [[ ! -f "$values_file" || ! -r "$values_file" ]]; then
  printf '%s\n' 'Enter the path to a readable values file.' >&2
  exit 1
fi
IFS= read -r -p 'Helm release name: ' release_name </dev/tty
IFS= read -r -p 'Release namespace: ' release_namespace </dev/tty
if [[ ! $release_name =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?$ ||
      ! $release_namespace =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?$ ]]; then
  printf '%s\n' 'Enter a valid release name and namespace.' >&2
  exit 1
fi

helm lint ./charts/orbitjob --namespace "$release_namespace" -f "$values_file"
rendered_manifest=$(mktemp "${TMPDIR:-/tmp}/orbitjob-rendered.XXXXXXXX")
helm template "$release_name" ./charts/orbitjob \
  --namespace "$release_namespace" -f "$values_file" > "$rendered_manifest"
printf 'Rendered manifests: %s\n' "$rendered_manifest"
BASH
```

Rendering does not prove Secret availability, storage allocation, network-policy
enforcement or database connectivity. Follow the [installation procedure](../setup/installation.md)
for those checks.

## Database environment resolution

The first populated variable in each row is used. DSNs must identify the role
for that component; a shared fallback does not make an owner connection suitable
for application use.

| Process | Resolution order |
| --- | --- |
| Admin API | `ADMIN_DSN`, then `DATABASE_DSN` |
| Operator | `OPERATOR_DSN`, then `RUNTIME_DSN`, then `DATABASE_DSN` |
| Scheduler | `RUNTIME_DSN`, then `SCHEDULER_DSN`, then `DATABASE_DSN` |
| Log archive | `RUNTIME_DSN` is required |
| Migrator | `MIGRATION_MODE=owner-init` uses owner initialization inputs; `migrate` requires `MIGRATOR_DSN`. See the database guide for role and checksum-channel constraints. |

For a process running outside Helm, use the [environment variable references](../../deploy/env/).
Local Admin API and Scheduler processes can load `.env` from their working
directory or a parent directory; a file under another name is not loaded
automatically. The log archive reads the environment supplied by Helm or its Pod
and does not load `.env`. Supply generated
installation values through the process environment for direct production use.
The references list variables; they do not create credentials or select database
TLS settings.
The [database configuration resolver](../../internal/platform/config/) applies
the role and DSN selection rules above.

## API and browser settings

| Variable | Behavior |
| --- | --- |
| `PORT` | Admin HTTP port; defaults to `8080` when empty. |
| `CONSOLE_PUBLIC_ORIGIN` | Exact browser origin, including a non-default port; use HTTPS for production sessions. Proxy headers do not redefine it. |
| `CONSOLE_ALLOW_INSECURE_LOCALHOST` | Explicit local-development exception for HTTP loopback sessions; it does not permit public HTTP origins. |
| `CONSOLE_RECOVERY_CONTACT` | Optional public HTTPS support page or single `mailto:` address on the signed-out password recovery screen. Helm sets it from `adminapi.console.recoveryContact`. |
| `OPERATOR_NAMESPACE_TENANTS` | Explicit namespace/tenant mapping used by the Operator and additional Admin routes. |
| `OPERATOR_TASK_SERVICE_ACCOUNT` | ServiceAccount used for new task Pods in each mapped execution namespace. Defaults to `orbitjob-task` when unset; an explicit empty or invalid name prevents Operator startup. Helm sets it from `taskNamespace.serviceAccountName` and creates the account in each mapped namespace. A standalone Operator requires those accounts to exist before it accepts work. Task Pods do not automatically mount an API token. |
| `LOG_ARCHIVE_URL` | Internal archive endpoint. The Admin reader uses the mounted reader certificate, key and CA. |
| `IMAGE_APPROVED_REGISTRIES` | Comma-separated additional OCI registry hosts, optionally including a port. The Admin image resolver already permits Docker Hub and GHCR. Entries use a host, not a URL or repository path; tag resolution uses HTTPS and permits public addresses only. |
| `IMAGE_PRIVATE_REGISTRIES` | Comma-separated OCI registry hosts whose resolved private or shared-network addresses the Admin image resolver may contact. These hosts are also approved for resolution. Loopback, link-local and other non-global-unicast addresses remain blocked. This is an installation setting, not a field accepted from API callers. |

### HTTP rate limits

The chart sets the environment variables from `adminapi.rateLimits`. The process
uses its fallback when the variable is empty or invalid, including values below
one. Each value sets both the refill rate in requests per second and the burst
capacity.

| Request bucket | Helm value | Environment variable | Helm default | Process fallback |
| --- | --- | --- | --- | --- |
| Reads | `readRPS` | `RATELIMIT_READ_RPS` | 100 | 100 |
| General writes, including Function invocations and Workflow mutations | `writeRPS` | `RATELIMIT_WRITE_RPS` | 100 | 10 |
| Job triggers and instance cancellation | `triggerRPS` | `RATELIMIT_TRIGGER_RPS` | 10 | 5 |

Each Admin API process keeps its own buckets, keyed by the authenticated
credential's tenant. Platform keys lack a tenant binding and share the bucket
for unbound callers in each request class. These values govern HTTP requests.
For client handling of `429`, see [calling the API](../tasks/call-api.md#handle-failures).

## Operator and archive settings

The Operator defaults to a five-second schedule interval
(`OPERATOR_SCHEDULE_INTERVAL_SEC`), a five-minute retention interval
(`OPERATOR_RETENTION_INTERVAL_MIN`) and health port `8082`
(`OPERATOR_HEALTH_PORT`). The Scheduler health port defaults to `6060`
(`SCHEDULER_HEALTH_PORT`). These settings do not define a scheduling-latency or
availability guarantee.

The archive stores data under `LOG_DIRECTORY` (default `/data`). Its byte limits
use `LOG_TOTAL_BYTES`, `LOG_RUN_BYTES`, `LOG_HEAD_BYTES`, `LOG_WORKFLOW_BYTES`,
`LOG_TENANT_BYTES`, `LOG_DECLARED_BYTES` and `LOG_RESERVE_BYTES`. Use the
[archive capacity reference](../execution-logs.md) before changing them; lowering
a configured budget does not free filesystem space or permit safe deletion of
protected evidence.

## CLI connection settings

`--api-url` overrides `ORBITJOB_API_URL`, which overrides `ORBITJOB_API`; the
fallback is `http://localhost:8080`. Both environment variables are URLs.
`--api-key` overrides `ORBITJOB_API_KEY`. Use the [CLI reference](../cli.md) for
commands, output and exit behavior. Keep credentials out of source files,
terminal recordings and documentation-site inputs.
