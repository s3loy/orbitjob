# The orbitjob CLI

`orbitjob` lets you list jobs, trigger a revision, view Run progress and inspect
Checks through the Admin API. Installation diagnostics also use `kubectl`. Neither path requires database credentials. Use the Console or
Admin API to edit definitions and manage access.

## Install

For a packaged installation, [choose the CLI from its verified package](setup/installation.md#use-the-packaged-cli).
`orbitjob version` prints the package version, source revision and source
state recorded by the builder.

For a source build, use Go 1.27.4 or later from a repository checkout. The
following commands install the binary in the Go workspace's `bin` directory.

```sh
mkdir -p "$(go env GOPATH)/bin"
go build -o "$(go env GOPATH)/bin/orbitjob" ./cmd/orbitjob
```

Add that directory to `PATH`, or invoke the binary by its absolute path.
API commands require the installation's API address and a named key with the
relevant grants. For job and Run commands, use a tenant-bound key. With a
platform key, use the [HTTP API](tasks/call-api.md) so you can specify the
target `tenant_id`. The CLI has no tenant selector.

`status` and the cluster portion of `doctor` also need kubectl
and a kubeconfig identity allowed to inspect that installation.

## Configuration

Connection flags belong to each leaf command. Place them after the subcommand,
for example `orbitjob jobs list --api-url https://orbitjob.example.com`.
There is no configuration file or global-flag prefix.

| Setting | Precedence |
|---|---|
| API base URL | Nonempty `--api-url`, then trimmed `ORBITJOB_API_URL`, then trimmed `ORBITJOB_API`, then `http://localhost:8080` |
| API key | Nonempty `--api-key`, then `ORBITJOB_API_KEY`; absent credentials fail API commands |
| doctor key fallback | After its flag/environment lookup, read `bootstrap-api-key` in the release namespace |

The URL variables contain a base URL only; `ORBITJOB_API_KEY` contains the key.
Use environment variables or your normal secret mechanism to keep key literals
out of shared shell history.

Cluster diagnostics default to the current kubeconfig context, namespace
`orbitjob-system`, release `orbitjob` and monitoring namespace `monitoring`.
`status --context NAME` selects a context for the command and pins it across
the checks. Omit the flag to pin the current context at startup. Select the
release with `--namespace` and `--release`, and the monitoring installation with
`--monitoring-namespace`. `status` uses the Kubernetes identity from kubeconfig
for its checks. `doctor` pins the current context at startup for all Kubernetes
reads, including the bootstrap credential. If context selection fails, it stops
before reading that credential or contacting the API. Run it only with
installation authority or provide the intended dedicated key explicitly.

The Operator Lease line in `doctor` checks the recorded renewal and expiry
against the observation clock. For a shift handoff, use the
[batch handoff checks](operations/monitoring.md#hand-off-an-installation-before-a-batch)
to record cluster and workload evidence separately.

For a source-development kind installation, open an interactive Bash terminal
and enter the context and release namespace. This command forwards the Admin
Service on loopback.

```bash
(
  set -e
  kubectl config get-contexts -o name || exit 1
  printf '%s' 'Local kind Kubernetes context: ' >&2
  IFS= read -r LOCAL_CONTEXT || exit 1
  printf '%s' 'Local OrbitJob release namespace: ' >&2
  IFS= read -r LOCAL_NAMESPACE || exit 1
  [[ -n $LOCAL_CONTEXT && $LOCAL_NAMESPACE =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?$ ]] || exit 1
  kubectl --context "$LOCAL_CONTEXT" -n "$LOCAL_NAMESPACE" \
    port-forward svc/orbitjob-admin-api 18080:8080
) </dev/tty
```

Keep the port-forward running. In another shell, set the API base URL to
`http://localhost:18080` and supply the issued tenant-bound key through
`ORBITJOB_API_KEY`. The CLI uses the key's tenant; you do not need a separate
tenant selector. [Local deployment](local-deployment.md) describes the
source-development installation and its prerequisites.

## Commands

| Command | Operation |
|---|---|
| `status` | Inspect installation objects through kubectl |
| `doctor` | Run installation checks plus API authentication, Lease and RBAC checks |
| `account initial-password` | Read the generated `admin` credential from a fresh Helm installation and save it to a private file |
| `account setup` | Find the Admin deployment and issue a manual setup link for an unclaimed account database |
| `account recover` | Find the Admin deployment and create an installation-administrator recovery link |
| `jobs list` | `GET /api/v1/jobs` |
| `jobs get ID` | `GET /api/v1/jobs/{id}` |
| `jobs trigger ID` | `POST /api/v1/jobs/{id}/trigger` |
| `runs list` | `GET /api/v1/instances` |
| `runs get ID` | `GET /api/v1/instances/{id}`, including Attempts |
| `runs cancel ID` | `POST /api/v1/instances/{id}/cancel` |
| `checks list` | `GET /api/v1/checks` |
| `checks get ID` | `GET /api/v1/checks/{id}` |

Account commands use the current kubeconfig context and discover the
installation namespace from its Admin deployment. An explicit Console
`--origin` can identify one of several installations. If Kubernetes denies
cluster-wide listing, the CLI tries the namespace selected in that context.
Use `--namespace` from the Helm output if discovery remains unavailable or is
ambiguous. `initial-password` requires permission to read the named Secret.
`setup` and `recover` require permission to execute commands in the Admin Pod.
The CLI writes the result to a private file and prints its path. See
[Console accounts](accounts.md#create-the-first-administrator) for the
first sign-in and recovery procedures.

Job IDs are active revision IDs. Run IDs are numeric ledger instance IDs.
Check IDs identify stored Check definitions. Use IDs from the corresponding
list response. A trigger returns a JobRun reference and occurrence key, without
a ledger run ID; Operator admission creates that row asynchronously.

List commands accept `--limit` and `--offset`; the API defaults to 50 items and
permits 1–100. `runs list` also accepts `--phase`; `checks list` accepts
`--status active|paused`. The CLI exposes fewer filters than the HTTP API.
For example:

```sh
orbitjob jobs list --limit 20
orbitjob runs list --phase Running --limit 20 --offset 0
orbitjob checks list --status active
```

## Trigger and cancel

Use [trigger and observe](tasks/trigger-and-observe.md#use-the-cli) to inspect
the active revision before triggering and record a unique request key. Repeating
the same retained target/request identity reconciles that occurrence. Requests
without the flag create independent identities. An explicitly empty or
whitespace-only `--idempotency-key` is rejected before sending a request.
A lost response requires
reconciliation with the original identity before requesting replacement work.

Follow [cancel a run](tasks/cancel-a-run.md#job-run) to verify the ledger ID,
request a stop and read the same execution. Only a confirmed `Canceled` phase
establishes the requested stop. `CancelUnknown` and `ExecutionUnknown` remain
nonterminal. The command reports the phase observed at request time.

## Output and help

API commands print tables or detail fields. `--json` prints the API response
body plus a final newline, without a byte-for-byte transport guarantee.
`status` and `doctor` print diagnostic lines or JSON arrays of `{status, detail}`
records. JSON does not change their failure exit code.

Use help on a supported leaf command:

```sh
orbitjob status -h
orbitjob doctor -h
orbitjob runs list -h
orbitjob jobs trigger -h
```

Leaf `-h` prints flags and exits successfully without contacting the API.
Top-level `orbitjob -h` and group-only `orbitjob jobs -h` are not supported help
commands. ID commands accept the ID before or after their flags. For list
commands, place flags before positional arguments; Go flag parsing stops at the
first positional argument.

## Interpret installation diagnostics

`status` reads the highest visible Helm release Secret revision, the three
Admin/Operator/scheduler deployments, observed Pod restart counts, shipped
migration filenames from `<release>-migrations`, four CRDs and the
`kube-prometheus-stack` release. The first `status --json` record keeps its
`status` and `detail` values and adds a `target` object with `context`,
`namespace`, `release` and `cluster_uid`. A `null` UID marks unavailable cluster
identity evidence, even when the other checks succeed. The release line
reports a visible Secret revision. Both `status` and `doctor` can report that line as `[OK]` for a failed upgrade whose previous
Deployments are still healthy. Check the release's status with `helm status`
for the same context, namespace and release. Require the expected revision
and a deployed status. Verify hook outcomes and applied `schema_migrations`
separately during upgrades.

Restart inspection requires a readable nonempty Pod list with valid container
status counters. Missing or malformed evidence fails; it is not reported as
zero restarts. Missing Workflow CRDs and monitoring are warnings in this CLI.
The chart still ships all four CRDs; tolerated warnings do not establish a
valid current installation.

`doctor` includes those checks and:

- Reports the credential source, without printing the credential.
- Checks `GET /api/v1/tenants` for a successful tenant-list response. Invalid
  JSON, a missing or malformed `items` collection, or a tenant without an ID
  fails the check. An empty list is valid. A dedicated workload key can fail
  this check if it lacks tenant-list permission while other tasks work.
- Checks that `orbitjob-operator-singleton` has a holder, a renewal timestamp
  and a positive lease duration. Missing, expired or future-dated renewal
  evidence fails the check. A valid Lease does not establish execution progress.
- Runs `kubectl auth can-i` as the current kubeconfig identity for JobRun and,
  when installed, Workflow resources. `--namespaces` selects workload namespaces;
  otherwise it reads the deployed Operator's namespace mapping. This does not
  test the workload ServiceAccount's authority.

A passing diagnostic bundle describes visible configuration and access. It does
not execute a workload, verify failure recovery or qualify an installation.

## Exit codes and scope

| Code | Meaning |
|---|---|
| 0 | Successful command; diagnostics have no `[FAIL]` lines |
| 1 | Usage, transport, server, decoding or other untyped error; diagnostic failure |
| 3 | API 404 |
| 4 | API 401 or 403 |

API errors retain the server's error code/message. The client omits its
Authorization header from error output. A connection failure directs you to
check the selected URL, network, TLS configuration and any required port-forward.
Warnings alone do not fail `status` or `doctor`.

The CLI provides no watching, log tailing, shell completion, daemon or direct
SQL. Workload writes are limited to trigger and cancel; account setup and
recovery use the installation commands described above. Use the API or Console for
[logs](tasks/read-logs.md), [authoring](tasks/manage-jobs.md),
[Functions and Workflows](tasks/functions-and-workflows.md) and access management.
