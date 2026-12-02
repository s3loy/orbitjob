> Repository source: docs/reference/workload-resources.md. References marked repository require a source checkout.

# Workload resource reference

OrbitJob's Kubernetes resources use `workloads.orbitjob.io/v1alpha1`. Use the
Console or typed definition API to create ScheduledJob and WorkflowJob
definitions. To apply them directly through Kubernetes, a writer needs
namespace RBAC and admission authorization. After admission, the Operator
must reconcile the definition before its revision can run.

## Definition creation and legacy resources

When creating a ScheduledJob or WorkflowJob through the default typed API, set
`executionPolicyVersion: 1`. The descriptions of version 0 and omitted versions
below apply to existing definitions and the underlying CRD. Installations can
enable the legacy adapter explicitly.

## ScheduledJob

| Field in `spec` | Meaning |
| --- | --- |
| `schedule` | Empty or omitted means manual only. A configured schedule uses the supported five-field cron grammar. |
| `executionPolicyVersion` | `1` accepts an explicit retry/resource policy; omitted or `0` preserves the legacy policy. |
| `retrySafe` | Required for version 1 when `jobTemplate.backoffLimit > 0` or `retryPolicy.maxAttempts > 1`. Declaring it does not make external effects idempotent. |
| `suspend` | Stops automatic scheduling and rejects manual triggers; it does not cancel an execution already running. |
| `concurrencyPolicy` | `Allow`, `Forbid` or `Replace`. Unknown executions can continue to hold a Forbid slot. |
| `misfirePolicy` | `Skip`, `FireOnce` (default) or `CatchUpBounded`. Selects missed automatic occurrences when the current minute has no matching start. |
| `timeoutSeconds` | Copied to the run and applied as `activeDeadlineSeconds` to each attempt's Kubernetes Job. It is not a total multi-attempt Run budget. |
| `jobTemplate.image` | Required container image; registry access is an installation prerequisite. |
| `jobTemplate.command`, `jobTemplate.args` | Literal argument arrays. A shell is used only when explicitly selected as the command. |
| `jobTemplate.backoffLimit` | Kubernetes Job retry budget within one platform attempt. |
| `jobTemplate.resources` | CPU, memory and ephemeral-storage requests/limits supported by the execution policy. |
| `retryPolicy.maxAttempts` | Maximum platform Attempts, including the first. Omission resolves to one; an explicit CRD value must be at least one. Version 1 can stop earlier on verified task OOM termination; see [retry behavior](../concepts/execution-model.md#retries-and-deadlines). |
| `history.successfulRuns`, `history.failedRuns` | Retained terminal runs by outcome. Zero selects the platform default; it does not request unlimited history. |

The Operator considers ScheduledJob cron matches within a one-hour lookback
window by default. A match in the current UTC minute takes precedence and is
the only candidate for that tick. Otherwise `Skip` selects none, `FireOnce`
selects the latest match, and `CatchUpBounded` selects the most recent matches
up to the limit, in chronological order. The installed Operator defaults to
one catch-up occurrence per ScheduledJob per tick. The scheduler implementation
caps the lookback and catch-up limits at 24 hours and 100 occurrences.
Candidates must belong to the active revision's lifetime and still pass
concurrency and other admission checks. For an example, see
[generate a schedule](../tasks/manage-jobs.md#generate-a-schedule).

Version 1 fills omitted requests and limits from the defaults below, then
validates the resulting CPU, memory and ephemeral-storage values against the
maximum accepted values.

| Resource | Default request | Default limit | Acceptance maximum |
| --- | --- | --- | --- |
| CPU | `100m` | `1` | `16` |
| Memory | `128Mi` | `256Mi` | `64Gi` |
| Ephemeral storage | `100Mi` | `1Gi` | `100Gi` |

Quantities must be positive, CPU uses at most millicore precision and byte
quantities contain whole bytes. Resource requests cannot exceed limits. These are
acceptance bounds, not measured node capacity. Accepted revisions retain their
normalized values. Consult the execution policy implementation (repository: `../../internal/domain/executionpolicy/policy.go`)
and [distributed CRD](../../scheduledjob-crd.yaml)
when configuring native tooling.

The typed template does not accept an arbitrary Kubernetes Pod spec. Configure
only supported fields; arbitrary environment variables, volume mounts and Pod
security settings are not accepted fields in this API. See
[manage jobs](../tasks/manage-jobs.md) for the complete authoring workflow.

## WorkflowJob

| Field in `spec` | Meaning |
| --- | --- |
| `executionPolicyVersion` | Version `1` pins referenced task revisions before accepting execution; omission retains legacy task-by-task selection. |
| `schedule`, `timeZone` | Optional cron schedule and IANA time zone. Empty schedule means manual only; a supplied time zone must still be valid. |
| `suspend` | Stops automatic scheduling while preserving manual starts. |
| `concurrencyPolicy` | `Allow` or `Forbid`; WorkflowJob does not support `Replace`. |
| `timeoutSeconds` | Workflow deadline measured by elapsed time and enforced by the Operator. An Operator outage delays enforcement. |
| `failPolicy` | `FailFast` (the default) stops creating steps after a terminal step failure; `Continue` keeps evaluating remaining tasks by their dependencies and conditions. See the behavior below. |
| `tasks` | Nonempty named task list with same-namespace ScheduledJob references. Dependencies must resolve without cycles. |
| `history` | Terminal workflow history limits by outcome. Zero selects defaults. |

`FailFast` leaves already created steps running. Tasks without a step are marked
skipped with reason `fail_fast` after their dependencies resolve; tasks still
waiting on running dependencies remain undecided. If a task is ready to start
but its referenced ScheduledJob is unavailable, it is skipped and `FailFast`
stops new steps. `Continue` allows a task to run after its dependencies finish,
including failed dependencies, if its declared condition passes. A skipped
dependency causes its dependent tasks to be skipped; without a condition, a
failed dependency alone does not skip the next task.

Without a Workflow cancellation request, either policy yields a failed Workflow
once all tasks have resolved if any step failed or a task was skipped because its
ScheduledJob reference was unavailable. A condition-based skip alone does not make
it fail. Unknown execution or cancellation evidence keeps the Workflow nonterminal.
Workflow cancellation and deadlines stop new work and request cancellation of
in-flight steps independently of `failPolicy`.

Conditions read declared dependencies using phase comparisons (`eq`, `ne`, `in`,
`not_in`) or numeric `attempts`/`duration_ms` comparisons (`lt`, `le`, `gt`, `ge`).
They do not read arbitrary task output or create a general dataflow system.
Preserve integer values exactly. See the
[WorkflowJob CRD](../../workflowjob-crd.yaml)
and [Function and Workflow tasks](../tasks/functions-and-workflows.md).

## JobRun and WorkflowRun

Run resources represent execution intent and observation. Ordinary users trigger
or cancel through the authorized API instead of constructing arbitrary run
resources. A run identifies its source and occurrence, pins execution content
and records the actor supplied by its trusted writer.

`Succeeded`, `Failed` and `Canceled` are terminal JobRun outcomes. WorkflowRun
also has terminal `Rejected` for an execution rejected during admission.
`ExecutionUnknown` and `CancelUnknown` preserve unresolved evidence. A missing
Job, an empty Pod list or an accepted cancel request alone cannot establish
termination. See [execution model](../concepts/execution-model.md).

## Definition acceptance and readiness

The typed API uses a dry-run digest, stable request UUID and expected immutable
Kubernetes identity/resource version for writes. A successful admission response
means the definition was accepted. Check observed generation, active revision
and readiness before triggering the requested version. After an ambiguous
write result, reconcile with the same request identity and live state rather
than submitting a different write. See [manage jobs](../tasks/manage-jobs.md).
