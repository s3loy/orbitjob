> Repository source: docs/tasks/cancel-a-run.md. References marked repository require a source checkout.

# Cancel a run

Request a stop for a Job or Workflow run, then follow the same execution
until its outcome is known. A successful cancellation request acknowledges
the request; the later `Canceled` phase confirms that cancellation completed.
A container can continue running while the Operator checks termination.

## Before you begin

Confirm the workspace, run and Attempts. Cancellation cannot undo external
effects a container has already produced. Both procedures require credentials
without a resource-group restriction.

- For a Job, obtain the numeric instance ID. The request requires
  `instance:Cancel`; reading the result requires `instance:Get`.
- For a Workflow, use `workflow:List` to find the definition and parent run,
  `workflow:Get` to inspect the parent and steps, and `workflow:Trigger` to
  request cancellation.

## Request cancellation

### Job run

1. Open the Job run in the intended workspace and review its Attempts.
2. Select **Request cancel**. Check the run ID in the dialog, then choose
   **Confirm cancel request**.
3. Return to the same Run and refresh its phase. Use
   [Interpret the result](#interpret-the-result) to distinguish a recorded
   request from a confirmed stop or an execution that already completed.

For the CLI, configure and export the API address and tenant API key (repository: `../cli.md#configuration`).
Enter the exact ledger instance ID, obtained by matching the trigger receipt
to the instance list. Review the returned workspace, source and occurrence
before confirming. Compare the ID as decimal text to preserve all its digits.

```bash
(
  set -e
  : "${ORBITJOB_API_KEY:?Set the tenant API key first}" || exit 1
  printf '%s' 'Ledger Run ID: ' >&2
  IFS= read -r RUN_ID || exit 1
  [[ $RUN_ID =~ ^[1-9][0-9]{0,18}$ ]] || { printf 'Enter a positive decimal ID.\n' >&2; exit 1; }
  orbitjob runs get "$RUN_ID" --api-url "${ORBITJOB_API_URL:?Set the API address first}" --json || exit 1
  printf 'If this is the intended execution, type "cancel %s": ' "$RUN_ID" >&2
  IFS= read -r CONFIRM || exit 1
  [[ $CONFIRM == "cancel $RUN_ID" ]] || exit 1
  orbitjob runs cancel "$RUN_ID" --api-url "${ORBITJOB_API_URL:?Set the API address first}" --json || exit 1
  orbitjob runs get "$RUN_ID" --api-url "${ORBITJOB_API_URL:?Set the API address first}" --json || exit 1
) </dev/tty
```

The cancellation response reports the resource reference and the phase at
request time. Continue reading the same instance until its outcome is known.

### Workflow run

Open **Workflows**, select the current definition and open the intended parent
run from its history. Select **Request cancel**, check the parent run ID and
choose **Confirm cancel request**. Return to the same run to check its steps.

For the API, obtain the trusted installation URL and a tenant API key for
the target workspace. To set `ORBITJOB_API_URL`, `ORBITJOB_API_KEY` and
`ORBITJOB_TENANT_ID`, follow
[the API connection instructions](call-api.md#before-you-begin). Obtain the two
numeric IDs for `POST /api/v1/workflows/{id}/runs/{run_id}/cancel`:

1. Find the run in `GET /api/v1/workflows/{id}/runs` using the revision you
   triggered. Page through `items` using `limit` and `offset`. Match the
   trigger receipt's exact `occurrence_key` and record the parent's `id` and
   `workflow_source_uid`. A child Job run ID addresses a different execution.
2. Find the active Workflow in `GET /api/v1/workflows` whose `source_uid`
   matches the parent. Use that definition's `id` in the cancellation URL.
   A retained historical revision can still serve run history and detail, but
   only the active revision of the same source accepts cancellation. A Workflow
   recreated under the same name has a different source UID.

If the WorkflowRun is still pending admission and has no parent ledger ID, keep
the original receipt. Ask an installation administrator to
inspect the pending WorkflowRun (repository: `../operations/troubleshooting.md#a-workflow-stays-pending`) and
stop it before submitting a replacement. If the original source no longer has
an active revision, give the administrator the original run identity as well.

Enter the exact active revision and parent run IDs. Use the history entry's
source UID and the trigger receipt's occurrence key to verify the parent.
The block requires Bash and the API tools described above. It displays the
parent and steps before accepting confirmation and sends an empty-body stop
request.

```bash
(
  set -e
  printf '%s' 'Active Workflow revision ID: ' >&2
  IFS= read -r WORKFLOW_ID || exit 1
  [[ $WORKFLOW_ID =~ ^[1-9][0-9]{0,18}$ ]] || { printf 'Enter a positive decimal ID.\n' >&2; exit 1; }
  printf '%s' 'Parent ledger Run ID: ' >&2
  IFS= read -r PARENT_RUN_ID || exit 1
  [[ $PARENT_RUN_ID =~ ^[1-9][0-9]{0,18}$ ]] || { printf 'Enter a positive decimal ID.\n' >&2; exit 1; }
  printf '%s' 'Workflow source UID from the matching history entry: ' >&2
  IFS= read -r SOURCE_UID || exit 1
  printf '%s' 'Occurrence key from the trigger receipt: ' >&2
  IFS= read -r OCCURRENCE_KEY || exit 1
  [[ -n $SOURCE_UID && -n $OCCURRENCE_KEY ]] || exit 1
  run_url="${ORBITJOB_API_URL:?}/api/v1/workflows/$WORKFLOW_ID/runs/$PARENT_RUN_ID"
  api=(curl --silent --show-error --fail-with-body \
    -H "Authorization: Bearer ${ORBITJOB_API_KEY:?}" \
    --url-query "tenant_id=${ORBITJOB_TENANT_ID:?}")
  detail=$("${api[@]}" "$run_url") || exit 1
  if ! jq -e --arg source "$SOURCE_UID" --arg occurrence "$OCCURRENCE_KEY" \
    '.workflow_source_uid == $source and .occurrence_key == $occurrence' \
    >/dev/null <<< "$detail"; then
    printf 'Workflow source or occurrence does not match.\n' >&2
    exit 1
  fi
  printf '%s\n' "$detail"
  printf 'If the parent and steps match, type "cancel %s": ' "$PARENT_RUN_ID" >&2
  IFS= read -r CONFIRM || exit 1
  [[ $CONFIRM == "cancel $PARENT_RUN_ID" ]] || exit 1
  "${api[@]}" -X POST "$run_url/cancel" || exit 1
  "${api[@]}" "$run_url"
) </dev/tty
```

The response to the stop request includes the phase observed at request time.
Use `GET /api/v1/workflows/{id}/runs/{run_id}` to follow the parent and steps.
The Operator stops admitting new steps, requests a stop for each nonterminal
step and waits for their outcomes.

## Interpret the result

| Phase | Meaning |
|---|---|
| `CancelRequested` | The Operator has recorded the stop request and is checking whether execution has stopped. |
| `Canceled` | The Operator has confirmed cancellation. |
| `Succeeded` or `Failed` | Execution completed with this outcome. A later stop request preserves it. |
| `Rejected` (Workflow) | Admission rejected the parent run. No steps started. |
| `CancelUnknown` | The Operator lacks enough evidence to confirm the stop. Preserve the execution records for recovery. |
| `ExecutionUnknown` | The execution outcome is unknown. A stop request still requires confirmation. |

For a canceled Workflow, review the recorded steps and task decisions before
handing off or repeating work. The final phase and the recorded cancellation
reason are separate fields. When the source is unavailable, report the
confirmed phase and preserve the parent and step Run links. The trigger shown
on a Run identifies how it started. For further investigation, use any
retained cancellation receipt or ask a platform operator to check evidence
for the original execution and request.

For a Job, the Operator checks its identity and version, shortens its deadline
and waits for the Kubernetes controller to acknowledge the stop. It records
termination evidence for the Job's Pods before releasing its evidence
finalizers and starting foreground deletion. A deletion timestamp, empty Pod
list or missing UID cannot establish termination. The five-minute confirmation
window starts at the recorded cancellation time and survives Operator restarts.
The end of that window alone cannot confirm cancellation.

## Recover a lost cancellation response

Read the original instance or Workflow parent. Keep the namespace, resource
name, occurrence key and run ID. If the Operator has recorded the request,
continue observing. If the run has finished, use its recorded outcome. If
the request is still unconfirmed and you need to retry, submit the same stop
request for the same run. A replacement can overlap with the original execution.

For `CancelUnknown`, ask an administrator to inspect the original Job, retained
Pods, execution ledger and Operator errors. Force-deleting Pods, removing
evidence finalizers or deleting ledger rows can destroy the records needed
for recovery. There is no public force-resolution endpoint. See
execution recovery (repository: `../architecture.md#execution-recovery-and-concurrent-admission`).
