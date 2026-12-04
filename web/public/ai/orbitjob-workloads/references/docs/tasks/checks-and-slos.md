> Repository source: docs/tasks/checks-and-slos.md. References marked repository require a source checkout.

# Configure Checks and SLOs

To track an endpoint’s availability, schedule an HTTP Check and inspect its
first result. Then create a service-level indicator (SLI) that counts
successful probes and a service-level objective (SLO) that sets a target for
those results. The objective shows the error budget and any burn alerts.

## Before you begin

Open an active workspace. Ask its administrator for the actions you need
to create the resources and inspect their results.

| Task | Actions |
|---|---|
| Create a Check, find it and read its definition | `check:Create`, `check:List`, `check:Get` |
| List and open Check results | `checkrun:List`, `checkrun:Get` |
| Create an SLI, find it and read its definition | `sli:Create`, `sli:List`, `sli:Get` |
| Create an SLO, find it and read its definition | `slo:Create`, `slo:List`, `slo:Get` |
| Read the current budget, budget history and alerts | `slo:GetBudget`, `slo:ListBudgets`, `sloalert:List`, `sloalert:Get` |

OrbitJob checks access to the parent resource and group when authorizing a
result, budget or alert. Ask for the result, budget or alert action you need
as well as access to the definition.

Ask the installation operator which namespace runs probes for your workspace.
With namespace-to-tenant mappings, the Operator uses the lexicographically
first namespace mapped to the tenant. In explicit single-tenant fallback mode,
it uses the Operator Pod's namespace. That namespace must be able to pull the
digest-pinned probe image and reach the target URL under its network policy.

## Create and observe a Check

1. With `check:Create` access, open **Checks → New check**. Enter a **Name** and a reachable **URL**,
   for example your service's health endpoint. Select **GET** or **HEAD**
   and enter the response your endpoint should return under **Expected status**
   (100 to 599). Use `200` if the endpoint returns it when healthy. Keep
   credentials out of the URL, which appears in the saved configuration.
   The probe compares the final HTTP status after any informational (1xx) responses.
   It does not follow redirects, so a redirect is evaluated as the final
   response. For a new Check, a GET fails if the response body exceeds 1 MiB.
   HEAD can also fail if the declared Content-Length exceeds 1 MiB even when
   no body is sent. Choose HEAD if the endpoint supports it and only the
   headers are needed.
2. Set **Timeout (seconds)** to at least 1. For a new Check, the connection
   timeout is the shorter of this value and five seconds. The same setting
   limits the probe Job's active time, including Pod startup. Set **Retry limit**
   to 0 through 10. Under **Schedule**, select **Interval** and enter an
   **Interval (seconds)** of at least 30. For **Cron**, enter a **Cron expression** such as
   `*/5 * * * *`. Open **Time zone** to set **Timezone** if you need a time
   zone other than UTC.
3. Select **Create check**. Open **Configuration** on the new Check and
   confirm the URL, expected status and schedule.
4. Return to **Results**. After the next scheduled execution, select **Refresh**
   and open a result to see its state and timing. Compare **Scheduled**, the
   planned execution time, with **Recorded**, the time the result row was
   written. The displayed timestamps use UTC. Share the result page's address
   to reopen that result, or select **Copy ID** beside **Execution run ID**
   to record the execution's identifier in an incident note.

   Open **Recorded HTTP probe** when available to check the version, method,
   expected status and timeout pinned by that result. The response section
   reports whether any observed payload was retained. When **Open execution
   Run** is available, follow it to review the recorded Attempts and retained
   execution output. The link requires `instance:Get` on that Run with an
   ungrouped credential. Reading retained logs requires separate log access.
   A probe can have empty response data on the result page and still have an
   error in execution output. Use **Review current check settings** to prepare
   future probes and verify reachability from the workload network. If no
   result appears, confirm the Check is active and the Operator can start its
   probes.

The Operator scans active Checks whose `next_run_at` has arrived. Its default
scan interval is five seconds. A due time before the current revision became
active is skipped if that execution was never accepted. A new or resumed
Check may therefore produce its first result after the following interval or
cron time. If publishing an accepted run fails, a later reconciliation can
publish the same run using its recorded identity.
Use `check:Pause` or `check:Resume` to change future scheduling. Pausing leaves
possibly started executions to complete or be handled separately.

## Create an SLI

1. On the Check, choose **Create indicator** and enter a **Name**. You can also
   open **SLOs → SLIs → New SLI**, enter a name and choose the Check under
   **Monitoring source**.
2. For an availability SLI based on successful probes, select **Availability**
   under **SLI type**, **Ratio** under **Aggregation** and **Successful runs**
   under **Good execution rule**. This records the rule `{"status":"success"}`.
3. Select **Create SLI**. On the indicator, verify the monitoring source,
   aggregation and **Good execution rule** before using it for an objective.
   Check **Measurement starts** when the installation shows it, and open
   **Good-event criteria** to see the stored JSON.
   Earlier results stay in the Check's history. For current probes, the
   indicator counts successful and failed outcomes whose event time falls
   within its configuration's effective period. OrbitJob uses the recorded
   container finish time when trusted termination evidence is available and
   the time it observed the outcome otherwise. A probe that finished before
   the indicator took effect can still appear in the history later.

When creating the SLI through `POST /api/v1/slis`, use `job_run` as the
source type for all three sources. Set `source_config.source_uid` as follows.

| Source | Value to send |
|---|---|
| Check | Prefix the numeric Check ID with `check-`. For Check 42, send `check-42`. |
| Job | Copy the exact `source_uid` from the Job returned by `GET /api/v1/jobs/{id}`. The numeric revision ID in `id` identifies a single revision. |
| Function | Prefix the numeric Function definition ID with `function-`. For Function 7, send `function-7`. |

Criteria can use `status` (`success` or `failed`) and `duration_ms`.
Numeric duration conditions accept `==`, `!=`, `<`, `<=`, `>` and `>=` with
finite, nonnegative thresholds. Latency requires a duration criterion.
Availability and quality require a nonempty good-event criterion.

The system aggregates outcome facts in five-minute buckets. Window evaluation
uses those counters for complete buckets and timestamped facts for partially
covered buckets, including the window start and excluding its end. Schedule
adherence has no dedicated SLI producer. Choose criteria that the selected source
actually produces.

## Create and inspect an SLO

Use an accessible SLI in the same workspace. Group-scoped callers must use
an SLI in the same group. The Scheduler evaluates indicator snapshots into
budgets and burn alerts. The Operator runs the probes.

### Create in the Console

1. On the indicator, choose **Create objective**. You can also open
   **SLOs → Objectives → New SLO** and select the SLI under **Service indicator**.
2. Enter the name and **Target (%)**. Under **Rolling window (hours)**, enter
   a whole number from 1 through 8760. Enter `24` for a one-day rolling window.
   Set **Fast burn threshold** above **Slow burn threshold**.
3. Select **Create SLO**, then verify the target and window under
   **Objective settings** in the **Budget** tab.

### Create with the HTTP API

Send `POST /api/v1/slos` with `name`, `sli_id`, `target` as a fraction and
`window_duration`. Use `window_type` to choose `rolling` (the default),
`calendar` (calendar month) or `quarterly` (calendar quarter). The Console
creation form supports rolling windows in whole hours. Use the API for
calendar or quarterly windows or for rolling durations with finer precision.

The parsed `target` must be from `0.0001` through `1`, with at most four decimal
places. This corresponds to 0.01% through 100%, in increments of 0.01 percentage
points. Each burn threshold accepts at most two decimal places and must be
from `0.1` through `9999.99`; omission or zero selects its default. The effective
fast threshold must exceed the effective slow threshold. Excess precision or
out-of-range values return HTTP 400 instead of being rounded in storage.

Supply `window_duration` for every window type as a Go duration from `1s` to
`8760h`, in whole seconds. Use `24h` for one day or `720h` for 30 days. The API
stores valid durations without rounding. Values below one second or with a
fractional-second remainder return HTTP 400 with field `window_duration`.
Use hours for durations expressed in days. The parser accepts no `d` suffix.
A calendar month or quarter uses calendar boundaries.

### Read the budget and alerts

Open **Budget** after another scheduled probe and the Scheduler's next
evaluation. Check the allowed, consumed and remaining error counts alongside
the budget state.
Use **History** for earlier evaluations and **Alerts** for burn alerts.
Each read requires the corresponding grant from [Before you begin](#before-you-begin).
A Deny or permission boundary can block a collection read for the requested
scope.

**No budget recorded** means the installation has yet to return an evaluation
for the objective. An evaluation can report **Coverage not established**
when the source is inactive or the window lacks eligible observations. Check
**Evaluated** and the recorded explanation, then open the linked SLI to
verify the source and its measurement start. **History** retains the state and
recorded explanation for each returned window. Compare the displayed UTC
window and evaluation timestamps. Older responses may omit the
evaluation time or explanation.

If a partially covered historical bucket lacks a complete timestamped event
inventory, the budget is `unevaluated` with reason `dependency_unavailable`.
The Scheduler preserves existing alerts for that evaluation. It does not
estimate the missing portion from the whole bucket's counters.

To hand off one retained evaluation, open its window from **History** and
share the resulting address. Ask the recipient to open it in the same
workspace with `slo:Get` and `slo:ListBudgets` access to the objective.
Reopening the link reads the currently retained evaluation for that window.
The link continues to identify the same window when newer evaluations appear. Select **Back to
budget history** to review other windows. If the window is unavailable,
confirm the workspace and check the retained history.

API clients can read the same record through `GET /api/v1/slos/{id}/budgets`
with `budget_id` set to the ID returned in its history item. Earlier versions
that omit the history item's ID provide only the paginated view.

A 100% target allows zero errors. A recorded error exhausts that budget.
**Budget** and **History** show the stored evaluation state even when the
allowance is zero. The consumption ratio is unavailable in that case.

An alert that shows **At reporting limit** has a stored burn value of
`999999`. The Scheduler uses this value for burn at or above its reporting
limit and for recorded failures against zero allowed events. Open the
objective and use **History** to compare the recorded counts and states of
earlier windows. **Budget** shows the current window.

Pausing the SLO stops normal evaluation and keeps its definition and history.

### Trace a burn alert to Check results

Open **Alerts** and select the recorded alert. Use **Copy Alert link** to
share it with a reader who has access in its workspace. A reader in another
workspace confirms the switch before the Console requests the alert.

Open **Budget window #…** on the alert to read the budget record associated
with that alert. The reader needs `slo:Get` and `slo:ListBudgets` on the
objective. The window shows its retained evaluation, including any later
evaluation for the same window. **Burn at trigger** on the alert keeps the
recorded trigger value. Use **Back to Alert** to return to the alert.

To inspect probe outcomes, follow the alert's **Objective** link, open the
SLI and select its current Check source. When you have read access to
each related record, the Check's **Results** page shows the alert's exact
trigger time. Use it as a reference for choosing nearby results. Burn alerts
describe aggregate evaluations, and each Check result has its own evidence.

Open **Recorded time range**, enter the bounds with a timezone and select
**Apply range**. The lower bound includes its timestamp and the upper bound
excludes it. The range uses the result's **Recorded (UTC)** time. Use **Result
status** to narrow the list to failures, then open a result to compare its
scheduled, started and finished times and inspect response evidence. Copy the
filtered Results address for a reviewer with access to the same workspace.

API clients can use `created_from` and `created_before` with `check_id` and
`status` on `GET /api/v1/check-runs` when the installation advertises those
bounds in its OpenAPI document. Earlier installations provide the Check,
status and pagination filters.

### Replace a legacy SLO with a zero window

Creation validates durations and leaves existing definitions as stored. If an
existing SLO reports `0s`, that value does not contain the original duration
that was truncated. Use `slo:Pause` with the current version to stop normal
evaluation and keep the definition and history. Create a replacement only
after reviewing its intended window and confirming it meets the creation
requirements.

## Verify the schedule after resuming

After resuming, open **Results** and select **Refresh** to read the current
Check state. **Next scheduled** shows the time in UTC from the Check's
schedule. Use the recorded **Scheduled** time on a new result to verify
which probe ran. Earlier results remain in the history with their original
timestamps. Check the execution controls if a planned probe has not started.

## Hand off evidence of recovery

When a handoff starts in **Runs**, open the Check execution and select
**Open Check result** if the link is available. This requires
`checkrun:Get` for the retained result. The result represents the
occurrence, while the Run shows individual Attempts. Use **Back to Run**
to return to the Attempt you were inspecting.

Open **Results** on the Check for the affected endpoint. After the next
scheduled probe, select **Refresh**. Open a recent **Success** and compare its
**Scheduled** and **Recorded** times with the incident window. Open the earlier
**Failed** result separately and note which evidence it includes. Then check
for results recorded after the success. If a newer result failed, include its
link and report that sustained recovery is unconfirmed. Select **Copy Check
result link** from each result and share those links, the Check name and the
expected status with the next shift. A recipient working in another workspace
confirms the named workspace before loading the result. The recipient needs
an active membership and `checkrun:Get` for that result.

When a status or recorded-time filter yields **No matching results**, adjust
the selected filters to review other history. **Clear status filter** keeps
the recorded-time range and returns to the first page. On a paused Check,
an empty selection describes the chosen filter. Check the schedule separately
before expecting a new result.

## Change or remove monitoring resources

For a versioned Check, SLI or SLO mutation, read the current version before
submitting the request. Pausing an SLO requires `slo:Pause`. Resuming one requires
`slo:Resume`.
Deleting a Check, SLI or SLO requires `check:Delete`, `sli:Delete` or
`slo:Delete`, respectively. For DELETE, send the version in the request body
as specified in [OpenAPI](../../openapi.yaml).

On an indicator's detail page, `sli:Get` permits viewing its settings.
**Create objective** requires the separate `slo:Create` grant. **Delete**
requires `sli:Delete` on that indicator's workspace and resource group.
An older Admin API that does not report this deletion permission can still
serve indicator details in the Console.

### Recover an unconfirmed creation

Reopen the creation form in the same tab, account session and workspace. An
unconfirmed submission retains its name and keeps **Create** unavailable,
including after reload. Select **Find submitted name** to search the current
collection. Open any matching record and compare its saved configuration
with the intended submission. The search can return more than one item.

When you have checked the outcome, reopen the form and use **Discard draft**
to clear the unconfirmed submission. This clears the local creation state.
Leave the submission open while the outcome remains uncertain, since another
creation request can duplicate an accepted resource.

See architecture (repository: `../architecture.md#terminal-recovery-and-slos`) for outcome
projection and deduplication, and security (repository: `../../SECURITY.md#monitoring-evidence`)
for parent and collection authorization.
