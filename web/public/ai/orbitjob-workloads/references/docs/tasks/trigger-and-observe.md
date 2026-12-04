> Repository source: docs/tasks/trigger-and-observe.md. References marked repository require a source checkout.

# Trigger and observe a run

When you trigger a job, OrbitJob returns a receipt for the selected revision.
Use the receipt's occurrence key to identify that execution when the same job
has concurrent trigger requests.

## Before you begin

You need `job:Get`, `job:List` and `job:Trigger` for the job. Observation needs
independent `instance:List` and `instance:Get` grants. Job and instance routes
require credentials without a resource-group restriction. Logs additionally
require `instance:ReadLogs`. Obtain access before triggering work whose result
you must inspect.

The job must have a projected active revision and must not be suspended.
Confirm its namespace and executable configuration, particularly retry safety
and timeout. See [execution model](../concepts/execution-model.md).

## Use the Console

1. Open **Jobs**, select the job and choose **Trigger**. Review the target
   and choose **Confirm trigger**.
2. Keep the receipt. Open **Request details** and record the resource
   namespace/name, **Occurrence** (`occurrence_key`) and **Intent** (request key).
3. Select **View run** when it appears. If you open a record from the job's
   **Runs** tab, compare **Occurrence key** under **Run identity & trigger**
   with the receipt.
4. Check the matching Run's phase and Attempts. `Succeeded`, `Failed` and
   `Canceled` are terminal outcomes. If the Run is still waiting or its
   outcome is unknown, [follow the accepted request](#follow-the-accepted-request).

Before sending a Job trigger, the Console saves its request key, source UID
and revision in `sessionStorage` for the current login and workspace. Accepted
receipts and unconfirmed requests survive navigation and reloads in the same
browser tab, login session and workspace. Reloading does not send a trigger.
If the Console cannot verify the session or save and read back the recovery
record, it blocks the new trigger.

Closing the tab, clearing browser storage or signing in again can prevent
recovery of these records. Keep an external copy of unresolved request keys
before those actions. Other tabs do not continuously synchronize these records.

On the Run, **Run revision** identifies the definition used for that execution.
For a Job Run, choose **Recorded Job definition** to inspect the saved image,
command, arguments, timeout, schedule and any saved resource requests and
limits. The definition must still be retained, and you need `job:Get` on the
Run's revision.
**Open current job** opens the active Job definition if you have access. Compare
the revision numbers before using its settings to explain an earlier Run.

When handing off a specific execution, compare its **Created** time with
the Job's **Runs** history in UTC. If the evidence concerns a specific
Attempt, select it before choosing **Copy Run link**. The link keeps the
workspace, Run ID and selected Attempt. A recipient working in another
workspace confirms **Open** for the linked workspace before the Console
requests the Run. They need an active membership there and permission to
read that Run.

If the handoff includes a Run number, select the named workspace and go to
**Runs → Open by Run ID**. Enter the number as written in the handoff, such
as `Run #21`. This opens the ledger record outside the current list's phase
and time filters, using `instance:Get` for that Run. Compare its revision,
phase and Attempts with the handoff. Use **Back to Runs** to return to the
same history filters.

**Scheduled for** appears when the ledger records a planned time. The
creation timestamp by itself does not establish when the scheduler planned
to dispatch the work.

For a Run started as a Workflow step, select **Parent Workflow run** when the
link is available. It opens the recorded parent and its pinned revision.
Review the parent's final phase and sibling steps before reporting the batch
outcome. The link requires independent `workflow:Get` on that revision.
When handing off, share the parent Run link and the specific child Run link
with a reader who has both grants.

## Follow the accepted request

1. If no matching Run appears, check the workspace, filters and time range.
   A denied history or detail read requires independent `instance:List` or
   `instance:Get`. Ask the workspace administrator to confirm the intended
   grant. An accepted request remains accepted when a read is denied.
2. Check whether the job uses Forbid and an earlier Run is still active or
   its result is uncertain. The accepted JobRun can wait for admission
   before a Run appears in the ledger. Keep the original receipt and use
   **Refresh observation** if automatic checks pause. Server execution can
   continue while browser checks are paused.
3. When the matching Run appears, open it and check the Run phase and each
   Attempt. Each Attempt dispatches through one Kubernetes Job, which can
   create multiple Pods. Attempt timing includes dispatch and container setup.
   A Running ledger phase can include a Pending Pod. Use **Check Pod
   scheduling** followed by **Read logs** to read a reported scheduling
   condition on the current verified Pod.
   If a run produces no command output, use **Scheduling and preparation**
   and **Exit result** in retained **Execution logs** to check for startup
   or exit evidence. On a failed Run, **Container logs and Job evidence**
   opens the selected Attempt's log panel. Choose **Read logs** to check
   the failure reason while the recorded Kubernetes Job is retained. This
   reason can remain available after the Pod has been removed. Ask the
   installation administrator for additional Job or Pod evidence when
   needed. Confirm completion from a terminal Run phase.
4. If no matching Run appears after the earlier execution has cleared, an
   Attempt cannot start, or the outcome stays unknown, send the workspace,
   namespace/name, `occurrence_key`, request time and any Run/Attempt IDs
   or errors to the installation administrator. Use
   installation troubleshooting (repository: `../operations/troubleshooting.md#a-trigger-was-accepted-but-the-run-is-not-complete`)
   to inspect the same request. Keep observing that request before considering
   a replacement. Return to the original workspace to resume receipt
   observation. Sign-out and session expiry clear the retained receipts.

### Between attempts

When a Run shows **Retry waiting**, a failed Attempt is already recorded.
OrbitJob still has to determine whether to start another Attempt or finish
the Run as **Failed**. The phase carries no retry start time. Keep observing
the same Run and select **Refresh** if automatic observation has paused.

Use **View retained output**, when available, to keep the failed Attempt
selected through a refresh. Once multiple Attempts are recorded, **Inspect
attempt** lets you choose the original one. To stop work, use **Request
cancel** on the Run. The request receipt acknowledges acceptance. A later
**Canceled** phase confirms cancellation.

When an earlier failed Attempt belongs to a Run that succeeded on a later
recorded Attempt, use **Inspect successful Attempt** to check how it ended.
Share the selected Attempt link and the successful Attempt's completion time
with the next shift. Before repeating the work, verify what the successful
Attempt delivered and account for any effects of the earlier Attempt.

## Use the CLI

Set and export the installation API address and dedicated tenant key as
described in CLI configuration (repository: `../cli.md#configuration`). Use Bash and
install `uuidgen` if it is unavailable. List active revisions with the command
below. Advance `--offset` to read more pages. Use its exact decimal ID for the intended
job. Keep the digits as text and compare the returned workspace, namespace,
name, source UID and execution settings before typing the confirmation.

```bash
orbitjob jobs list --api-url "${ORBITJOB_API_URL:?Set the API address first}" --limit 20 --json
```

```bash
(
  set -e
  : "${ORBITJOB_API_KEY:?Set the tenant API key first}" || exit 1
  printf '%s' 'Active Job revision ID from jobs list: ' >&2
  IFS= read -r JOB_ID || exit 1
  [[ $JOB_ID =~ ^[1-9][0-9]{0,18}$ ]] || { printf 'Enter a positive decimal ID.\n' >&2; exit 1; }
  orbitjob jobs get "$JOB_ID" --api-url "${ORBITJOB_API_URL:?Set the API address first}" --json || exit 1
  printf 'If the job and workspace match, type "trigger %s": ' "$JOB_ID" >&2
  IFS= read -r CONFIRM || exit 1
  [[ $CONFIRM == "trigger $JOB_ID" ]] || exit 1
  REQUEST_KEY=$(uuidgen) || exit 1
  [[ -n $REQUEST_KEY ]] || exit 1
  printf 'Save for reconciliation: revision=%s request_key=%s\n' "$JOB_ID" "$REQUEST_KEY" >&2
  orbitjob jobs trigger "$JOB_ID" --api-url "${ORBITJOB_API_URL:?Set the API address first}" --json --idempotency-key "$REQUEST_KEY"
) </dev/tty
```

This block generates a fresh request key for one intended run. Keep the printed
key and revision ID before closing the terminal. Reuse both for reconciliation.
Keep the `source_uid` from the displayed Job revision and the `occurrence_key`
from the trigger receipt. The receipt also includes `namespace`, `name`,
`trigger`, `phase` and `created`. An empty phase is valid before Operator
observation.

Use the same API address and tenant key to look up the two values together.
This read requires `instance:List` and curl 7.87.0 or later. If the response
contains no matches, keep the receipt and repeat the lookup after the Operator
has had time to admit the run.

```bash
(
  printf '%s' 'Source UID from the displayed Job revision: ' >&2
  IFS= read -r SOURCE_UID || exit 1
  printf '%s' 'Occurrence key from the CLI receipt: ' >&2
  IFS= read -r OCCURRENCE_KEY || exit 1
  [[ -n $SOURCE_UID && $OCCURRENCE_KEY =~ ^[0-9a-f]{64}$ ]] || exit 1
  curl --silent --show-error --fail-with-body \
    -H "Authorization: Bearer ${ORBITJOB_API_KEY:?Set the tenant API key first}" \
    --url-query "source_uid=$SOURCE_UID" \
    --url-query "occurrence_key=$OCCURRENCE_KEY" \
    "${ORBITJOB_API_URL:?Set the API address first}/api/v1/instances"
) </dev/tty
```

Enter the exact ledger ID after correlating the receipt.

```bash
(
  set -e
  : "${ORBITJOB_API_KEY:?Set the tenant API key first}" || exit 1
  printf '%s' 'Matching ledger Run ID: ' >&2
  IFS= read -r RUN_ID || exit 1
  [[ $RUN_ID =~ ^[1-9][0-9]{0,18}$ ]] || { printf 'Enter a positive decimal ID.\n' >&2; exit 1; }
  orbitjob runs get "$RUN_ID" --api-url "${ORBITJOB_API_URL:?Set the API address first}" --json || exit 1
) </dev/tty
```

Inspect all Attempts and the Run phase. **Worker nodes** lists distinct Kubernetes
nodes observed in the Attempt's retained Pod termination evidence. Older attempts
and attempts without that evidence may have no recorded placement.
`ExecutionUnknown` and `CancelUnknown`
remain nonterminal. Missing logs or Kubernetes objects are insufficient evidence
of success, failure or cancellation.

## Review the shift in Overview

Open **Overview** in the workspace for the shift. **Last 24 hours** counts
Runs created in the displayed interval using each Run's current phase.
Select **Stop unconfirmed** or **Outcome unknown** when either state appears.
The link opens **Runs** with the same time interval and the selected phase.
Open the specific Run to review its Attempts and the available evidence.
Use [the cancellation result guide](cancel-a-run.md#interpret-the-result)
when the previous shift could not confirm a stop.

To review older unresolved work, open **View all runs** and select the phase
without a created time range. An accepted request may still be waiting for a
Run to enter the ledger. Use its receipt to follow that request.

In **Runs**, use **Started from** to narrow a mixed history to a recorded
trigger. Select **Schedule** for scheduled Job Runs or **Workflow** for
Workflow step Runs. The list and its matching counts use the same trigger,
phase and created-time range. When a shared address specifies a trigger and
the connected installation cannot apply it, choose **Clear trigger filter**
to browse the remaining selection.

For a count of recorded work by waiting state, open **Runs** and select
**All phases**. **Waiting states in the Run ledger** shows separate counts for
**Pending**, **Preparing attempt**, and **Retry waiting**, including zero counts.
Select a count to inspect the specific phase with the same created time range
and execution filters. Zero means no Run in the selected scope currently has
that phase. For an accepted request still awaiting its first Run record, follow
the original request receipt.

## Recover an uncertain trigger

In the Console, open **Activity** or reopen **Trigger** for the original
revision. The unconfirmed request shows **Job revision**, **Source UID** and
**Request key**. Use **Copy request key** to retain it. **Retry same trigger**
requires an explicit action and reuses that key, including after a reload.

To look up a Console request after its original revision changes, stay signed
in as the original user at the same installation. Open the browser's developer
console on that installation and run the following read-only request. Enter
the original workspace ID, **Job revision**, **Source UID** and **Request key**
when prompted. Keep revision IDs as strings.

```javascript
{
  const workspace = prompt('Original workspace ID');
  const revision = prompt('Original Job revision');
  const source = prompt('Original Source UID');
  const key = prompt('Original Request key');
  if (![workspace, revision, source, key].every(value => value?.trim())) {
    throw new Error('All four original request identifiers are required');
  }
  const query = new URLSearchParams({ source_uid: source, tenant_id: workspace });
  const response = await fetch(
    '/api/v1/jobs/' + encodeURIComponent(revision) + '/trigger?' + query,
    {
      method: 'GET',
      credentials: 'same-origin',
      redirect: 'error',
      headers: { 'X-OrbitJob-Idempotency-Key': key },
    },
  );
  console.log(response.status, await response.json());
}
```

A successful lookup returns the retained `source_uid` and `occurrence_key`.
HTTP 404 means no matching evidence is currently available; it does not prove
that no work was started. HTTP 403 requires checking `job:Trigger` access in
the original workspace. This request uses the current login's cookies without
exporting them and does not submit a trigger.

For a request originally sent with an API key, use the same key and
[the API recovery procedure](call-api.md#recover-a-trigger-without-its-receipt).
An API key cannot recover a human user's request by taking over its actor
identity. On an earlier installation, reissue the same trigger
with the original key only while the original revision is active and can
reconcile the retained request. A new key or revision can start separate work.
Configure automatic retries only for requests with a retained identity. If
recovery stays unconfirmed, ask an administrator to reconcile the original
execution evidence before requesting replacement work.

A 401 rejects authentication; sign in again or obtain a valid key. A 403 means
access is denied and does not establish session expiry. A 429 requires delayed,
bounded retry; reuse the original request identity. A transport failure or 5xx
can leave the operation outcome uncertain. Preserve the receipt or request
identity and observe/reconcile before issuing a new request.

Reconcile an existing trigger as the same authenticated principal and workspace.
A human-session request and an API-key request record different actors; reusing
a key across those identities does not transfer ownership of the original request.
