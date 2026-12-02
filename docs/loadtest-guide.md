# Load testing

Run a load test to measure scheduled and manual Jobs on an installed cluster.
Start with `smoke` to exercise the setup and evidence collection. Use
`standard` when you need a qualification verdict for the configured workload.
The verifier writes that verdict to `result.json` for each run.

Use a dedicated installation. Preparation creates tenants and restarts the
Operator, and fault profiles can stop application or database components.
Run one profile at a time and keep its artifacts before cleaning up.

## Profiles and configuration

| Config under `test/load/config/` | `--profile` | Virtual schedule | Qualification requested | In-range faults |
|---|---|---|---|---|
| `smoke.yaml` | `smoke` | 30 minutes | No | None |
| `smoke-faults.yaml` | `smoke` | 30 minutes | No | Operator at 25m, PostgreSQL at 27m |
| `standard.yaml` | `standard` | 4 hours | Yes, at least 10,000 qualified runs | Scheduler at 180m, Operator at 190m, Admin at 210m, PostgreSQL at 220m |
| `standard-dynamic.yaml` | `standard` | 4 hours before pacing extensions | Yes, at least 10,000 qualified runs | Standard plan |
| `long.yaml` | `long` | 8 hours | No | Scheduler at 370m, Operator at 390m, Admin at 400m, PostgreSQL at 410m |

Pass the value of the file's `profile` field to `--profile`. Preflight
checks Docker's configured limits. Smoke requires at least 6 CPUs and 8 GiB.
Standard and long require at least 10 CPUs and 8 GiB. Standard also requires a
clean Git checkout.

The supplied profiles create 1,200 ScheduledJobs across four tenants.
Of those, 360 use cron and 840 are triggered manually, including the 120
webhook cases. The workload includes data processing, SQL, HTTP, operational
checks and expected failures. It measures ScheduledJobs. See the separate
[Functions and Workflows guide](tasks/functions-and-workflows.md) for their
execution procedures.

Keep the generated `tenant-ids.json` with the run. Preparation, execution and
verification use its tenant ULIDs to identify the same workload. A new run ID
generates different tenant and declaration identities.

Static standard schedules cron Jobs every ten minutes. Smoke and long
schedule them hourly. Dynamic standard adjusts pacing from Prometheus.
Set `--prometheus-url` if you forward a port other than the default
`http://localhost:9090`. If Prometheus becomes unavailable, the run logs a
warning and keeps the last pacing settings. Check those warnings before
interpreting a dynamic result.

## Before you begin

Install the current source using [local development](local-deployment.md),
reusing the `orbitjob-dev` kind cluster. Reserve this installation for the full
run: separate workload namespaces do not isolate Operator restarts or database
faults from other users of the same installation. The harness assumes the repository's local PostgreSQL
Deployment named `orbitjob-postgres`, database/user `orbitjob` / `postgres` and
`psql` access inside that Pod. Its prepare/reset/fault paths are not a general
external-database harness.

Obtain cluster administration access and the installation bootstrap API key.
Preparation extends the Operator's namespace map and installs fixtures
directly in the cluster. Apply the trigger publication grants below so that
the Admin API can create run requests in the fixture namespaces. For normal
tenant setup use [workspace administration](accounts.md) and the chart's
namespace mappings.

Install Docker, kind, kubectl, Helm 4, Go 1.27.4 or later, curl, Git, OpenSSL and Bash. Keep the
host awake for the full run. On macOS the engine uses a process-bound
`caffeinate -i -s` assertion, and standard preflight requires AC power. Other
platforms need their own no-suspend arrangement. Suspension stretches schedules
and invalidates latency measurements. Dynamic pacing and fault restoration can
extend wall time beyond the configured virtual schedule.

Run all commands from the selected repository root. Set one configuration and
run identity for the complete sequence:

```bash
export CONFIG=test/load/config/smoke.yaml
export PROFILE=smoke
export RUN_ID="smoke-$(date -u +%Y%m%dT%H%M%SZ)"
export ORBITJOB_NAMESPACE=orbitjob-system
export ORBITJOB_DB_NAMESPACE=orbitjob
export ORBITJOB_API_URL=http://localhost:18080
kubectl config current-context
```

Confirm that the context is the reserved installation before running a
command that changes it. Use a fresh `RUN_ID` for each execution. The commands
use smoke below. For qualification, select `standard` and
`test/load/config/standard.yaml`. Run artifacts under `test/load/runs/`
include plaintext fixture keys. Store the files privately and keep them out
of reports and public logs.

## 1. Validate and generate

```bash
go run ./scripts/loadtest preflight --config "$CONFIG" \
  --images test/load/config/images.lock.yaml --profile "$PROFILE" --check-only
go run ./scripts/loadtest generate --config "$CONFIG" \
  --images test/load/config/images.lock.yaml --profile "$PROFILE" --run-id "$RUN_ID"
```

Preflight validates the local tools, Docker capacity, profile and digest
lock. For a static qualification profile it also estimates whether the schedule
can reach the configured minimum. Make sure the nodes can pull the locked
images before continuing. Preflight only checks the lock itself.

Inspect `test/load/runs/$RUN_ID/generated/definitions.json` and the category
summary after generation. The separately generated recovery canaries do not
count toward the workload or the qualification minimum.

## 2. Prepare shared fixtures and access

For default namespaces, the Make target deploys fixture infrastructure:

```bash
make loadtest-prepare
kubectl rollout status -n orbitjob-load deployment/load-fixture --timeout=5m
kubectl rollout status -n orbitjob-load deployment/load-postgres --timeout=5m
```

The target creates the shared load/task namespaces, operations RBAC, HTTP/TLS
fixture and separate fixture PostgreSQL. It does not create the run's tenants.
For a custom control plane namespace, use
`scripts/render-local-manifest.sh load-operations "$ORBITJOB_NAMESPACE"` for
the operations RBAC instead of applying the default binding unchanged. The
Go prepare command also renders that override and applies the infrastructure.

When fixture code or its generated certificate changed between runs, restart
`deployment/load-fixture` and wait before starting the next run. Applying a
ConfigMap/Secret does not restart an existing fixture Pod. Never restart the
fixture during a run: its counters, dedupe set and append-only journal are
process memory. The single-replica fixture's boot identity and journal sequence
are continuity evidence.

Open three additional terminals, one for each forward. Each must use the
kubeconfig of the reserved cluster. If you use a private kubeconfig, set its
absolute path in each terminal. The commands show the local development
context `kind-orbitjob-dev`, the control plane namespace `orbitjob-system`,
the load fixture namespace `orbitjob-load` and the database namespace
`orbitjob`. Substitute the context and namespace names you verified in the
original shell if yours differ. Leave all three commands running.

```bash
kubectl --context kind-orbitjob-dev -n orbitjob-system port-forward svc/orbitjob-admin-api 18080:8080
```

```bash
kubectl --context kind-orbitjob-dev -n orbitjob-load port-forward svc/load-fixture 18081:8080
```

```bash
kubectl --context kind-orbitjob-dev -n orbitjob port-forward deployment/orbitjob-postgres 15432:5432
```

Confirm that each forward bound its port, and stop if a different process is
already listening. Check `http://localhost:18080/healthz` and
`http://localhost:18081/ledger` return HTTP 200. Those checks are prerequisites,
not execution evidence.

Return to the original repository shell, where the run ID, namespaces and API
URL are set. Load credentials there and run the remaining commands in it:

```bash
export ORBITJOB_API_KEY="$(kubectl get secret bootstrap-api-key \
  -n "$ORBITJOB_NAMESPACE" -o jsonpath='{.data.api-key}' | base64 -d)"
ORBITJOB_DSN="$(kubectl get secret orbitjob-database \
  -n "$ORBITJOB_NAMESPACE" -o jsonpath='{.data.admin-dsn}' | base64 -d)"
export ORBITJOB_DSN="${ORBITJOB_DSN/orbitjob-postgres.${ORBITJOB_DB_NAMESPACE}.svc:5432/127.0.0.1:15432}"
```

This endpoint substitution matches the local installation's DSN. Inspect the
actual endpoint privately if customized. The admin login supplies the
revision-scoped evidence reads with transaction-local tenant context; the
bootstrap owner is not an interchangeable read identity.

For dynamic standard, install and check [monitoring](operations/monitoring.md),
then keep its Prometheus forward active on 9090. Static profiles do not use
Prometheus feedback.

## 3. Prepare the run

```bash
go run ./scripts/loadtest prepare --config "$CONFIG" --profile "$PROFILE" \
  --run-id "$RUN_ID" --api-url "$ORBITJOB_API_URL"
```

Wait for preparation to finish before starting the run. It creates one
`orbitjob-tasks-<tenant-id>` namespace per persisted tenant, extends
`OPERATOR_NAMESPACE_TENANTS` and restarts the Operator if the mapping changes.
It waits for active ScheduledJob revisions and saves them with the fixture
keys used by the trigger and verification steps.

If preparation is interrupted before execution, retry it with the same run ID
so that it can reuse valid keys and unchanged revisions. After execution starts,
the tool requires a new run ID. Keep the generated Operator Role intact.
Its Pod `patch` grant lets the Operator release the finalizer after recording
durable termination evidence.

### Grant fixture trigger publication

The namespaces were created after chart installation. In those tool-owned
namespaces, give the Admin API only the permissions needed to publish fixture CRs:

```bash
for namespace in $(kubectl get namespace \
    -l orbitjob.io/managed-by=orbitjob-loadtest \
    -o jsonpath='{.items[*].metadata.name}'); do
  kubectl apply -n "$namespace" -f - <<MANIFEST
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: orbitjob-admin-api
rules:
  - apiGroups: ["workloads.orbitjob.io"]
    resources: ["jobruns", "workflowruns"]
    verbs: ["create", "get", "patch"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: orbitjob-admin-api
roleRef: {apiGroup: rbac.authorization.k8s.io, kind: Role, name: orbitjob-admin-api}
subjects:
  - kind: ServiceAccount
    name: orbitjob-admin-api
    namespace: ${ORBITJOB_NAMESPACE}
MANIFEST
done
```

Without these grants, manual publication can fail after the API receives a
trigger. This loop is fixture infrastructure restricted by the ownership label;
normal installation namespace changes belong in reviewed Helm values.

## 4. Execute

```bash
go run ./scripts/loadtest run --config "$CONFIG" --profile "$PROFILE" \
  --run-id "$RUN_ID" --api-url "$ORBITJOB_API_URL" \
  --fixture-url http://localhost:18081
```

Fault recovery uses the exported `ORBITJOB_DSN`. Dynamic tuning additionally
uses `--prometheus-url`; `--tune-deployments` explicitly patches the Admin API's
trigger-rate environment and restarts it. That flag requires a dynamic config.
Review `--dry-run-tuning` output before opting into deployment changes.

The run records the source commit, dirty state, configuration hash and each
accepted manual trigger's identity. An HTTP 200 or 201 needs a complete
identity before the harness counts it as accepted. The verifier uses these
receipts to match requests to Runs. For cancellation scenarios the harness
sends a separate API request and checks the terminal outcome afterward.

Faults follow the same virtual phase clock as pacing. The injector performs
bounded restoration before final stats are written. The PostgreSQL fault
observes an in-flight owned canary across the outage and probes fresh work
later. Scheduler recovery requires actual SLI/SLO evaluation evidence, while
Admin and Operator recovery require the independent canary's exact source,
revision, ledger, Kubernetes objects and journal effect. Deployment readiness
alone does not establish business recovery. Lease loss and arbitrary network
partitions are outside these four fault types.

Interrupting a run preserves truncated evidence. Inspect the actual component
state and fault restoration records before cleanup or another run. Do not reuse
the run ID to overwrite an interrupted execution.

## 5. Settle and verify

The last accepted Jobs can still be executing when the schedule ends. Sample
the current run's projected ledger:

```bash
go run ./scripts/loadtest settle --run-id "$RUN_ID"
```

`settle` reports one sample of nonterminal Runs. Repeat it while those Runs
remain nonterminal. A failed sample or a tenant with no matching rows leaves the
count unknown. Even with zero in flight, continue to verification promptly.
It checks missed projections and separately accounts for cron activity.

Run the verifier with the original config:

```bash
go run ./scripts/loadtest verify --run-id "$RUN_ID" --config "$CONFIG" \
  --api-url "$ORBITJOB_API_URL" --fixture-url http://localhost:18081
```

The verifier checks that the inputs belong to the same run. It then matches
each accepted manual receipt to exactly one manual ledger row and the original
JobRun, and compares actual terminal phases with the scenario's expected
phases. It checks duplicate successful Attempts, duplicate effects, terminal
regression and tenant isolation. Keep the tenant mappings, Kubernetes
resources and fixture journal available until verification finishes.

The fixture journal is independent of its dedupe set. Its boot identity and
complete sequence interval must remain intact; a restart loses evidence rather
than proving no duplicate effect. Fault checkpoints bind injection,
restoration, readiness, submission and observation to the same run, fault and
canary. Independent database clock samples bound timing uncertainty. Unsupported or
missing sources cannot produce a PASS.

## 6. Read and retain the result

```bash
go run ./scripts/loadtest report --run-id "$RUN_ID"
```

The command writes `report.md` and `checksums.txt` alongside `result.json`,
`run-record.json` and `run-stats.json`. It rejects missing, corrupt or
inconsistent artifact identity. Nonqualification reports begin with
`NON-STANDARD RUN - NOT A RELEASE QUALIFICATION`.

| Verdict | Meaning |
|---|---|
| `PASS` | Required checks passed for this recorded run and scope; smoke/long remain nonqualification runs |
| `FAIL` | A checked correctness/recovery condition failed, or a qualification run did not meet its minimum qualified-run count |
| `INCONCLUSIVE` | Missing/incomplete evidence, rejected/skipped workload, truncation, in-flight runs, coverage gaps or unsupported recovery observations prevent the requested conclusion |

Qualification also requires every created definition to have observed runs and
at least 10,000 qualified terminal runs with their required CR evidence. Smoke
can leave some corpus definitions untriggered without failing its coverage
rule; empty attempts, transitions, tenant probes or journal evidence still
prevent a complete verdict.

Read the totals with the scenario results. Scheduled occurrences add Runs
beyond the manual triggers, and an expected failure should reach `Failed`.
The verdict applies to the source and configuration recorded for this run.

The corpus includes JSON hashing, SQL success/invalid SQL, DNS, token absence,
HTTP pagination/downloads, webhooks, retries, timeouts, TLS handshakes and
explicit failure/cancellation. Rendered workload Pods disable projected
ServiceAccount tokens. The HTTPS fixture uses a generated self-signed
certificate and clients use `--insecure`; those cases test a handshake, not
certificate-chain validation. Keep these limits with reported results.

## Convenience commands

The convenience script also requires netcat (`nc`) with support for `-z`
port probes.

`scripts/loadtest-ci.sh smoke` or `standard` automates the local fixture,
forwarding, reset, generation, prepare, trigger grants, run, settle, verify and
report sequence. It resets all prior load tenants confirmed as tool-owned before
starting, so use it only in the dedicated installation after preserving needed
evidence. It accepts only those two profiles, not arbitrary config variants.
Its settle loop samples up to 60 times at 15-second intervals, then still runs
the independent verifier when the wait expires. An unknown settle count does not
count as success.

`make loadtest-smoke` and `make loadtest-long` run preflight only.
`make loadtest-full` runs standard preflight and generation, then requires
manual review; it does not execute four-hour qualification.

## Reset and cleanup

Save the report and any private evidence you still need. The next command
resets all tool-owned load tenants and namespaces in the selected
installation. Confirm the context and that no other run is using it:

```bash
go run ./scripts/loadtest reset --confirm
```

Reset discovers labelled load namespaces, deletes them and waits for their
workloads to stop before purging owned database state transactionally. Tenant
ownership requires both the `load-` slug and the metadata marker
`orbitjob.io/managed-by=orbitjob-loadtest`; names alone do not authorize deletion.
Unmarked historical fixtures require manual review. Any namespace deletion or
SQL failure stops the reset; do not force evidence finalizers to finish it.

Reset does not remove shared fixtures, monitoring or local artifacts. It leaves
Operator mapping entries for deleted namespaces; they no longer resolve live
work there. A new run adds its own persisted tenants. Keep that fixture behavior
separate from maintained production values.

Remove one run's local artifacts only when no longer needed:

```bash
go run ./scripts/loadtest clean --run-id "$RUN_ID" --confirm
```

`clean` removes that run directory only. Stop only the forwards started for
this run. Remove shared fixture manifests separately after reviewing ownership
and preserving any needed execution evidence. Retain the shared `orbitjob-dev`
cluster for subsequent local work.
