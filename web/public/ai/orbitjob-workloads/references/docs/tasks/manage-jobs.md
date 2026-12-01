> Repository source: docs/tasks/manage-jobs.md. References marked repository require a source checkout.

# Create and update jobs

Use **Jobs** to save a container image, its command and the policies that
govern each run. Choose manual execution or add a cron schedule. After a save,
wait for the Operator to publish the revision before triggering it. Runs that
already started keep the revision they used.

## Before you begin

- Use an active workspace and an execution namespace mapped to that workspace.
  Installation administrators configure the mapping and Kubernetes RBAC.
- Use credentials without a resource-group restriction. Ask your workspace
  administrator to grant Job authoring access (repository: `../accounts.md#grant-job-authoring-access`).
  Listing Jobs requires `job:List`, reading a saved definition requires
  `job:Get`, and checking and saving requires `job:Apply` for its destination.
- Choose an approved runtime preset or custom image. Know which commands,
  arguments, resources and network access it needs, and what happens if it
  runs again. Ask the installation administrator about any registry credentials
  or Kubernetes Secrets the workload needs.

## Create a definition

1. Open **Jobs → Create a job**. Give your Job a unique name and choose an
   authorized namespace. Enter your code in the Shell form, or choose a
   different runtime, a task template or a saved Job as a starting point.
2. Choose **Manual only** or **Scheduled and manual**. Job cron schedules use
   five fields and default to UTC. When a schedule uses a named time zone,
   review its generated expression. An empty schedule runs only on request.
3. Review the timeout and run-policy defaults. Open resource and retry settings
   when the task needs overrides. Read the execution preview before saving.
4. Select **Review and save**, then **Check against cluster**. Review the exact
   admitted configuration, including changes made by Kubernetes admission.
5. Select **Save definition**, then **Confirm save**. Keep the receipt and wait for
   **Saved version is ready** before requesting a run.

Cluster checking uses a dry-run request. When you save, the Console submits the digest of the checked configuration
and its request ID. **Saved version is ready** means that the Operator has
published the revision. Trigger it separately to start a manual run. Use
the first-job tutorial (repository: `../tutorials/first-job.md#create-a-job-as-an-author`)
to try the full flow with a small Shell job.

If **Jobs** shows **No execution namespace connected**, open **View workspace
connection** to confirm your workspace. Installation administrators can use
**Review workspace setup** to inspect the mapping. Reconnect after a namespace
has been assigned to the workspace.

Reload the same signed-in tab to resume an unfinished Job draft in its
workspace. The Console retains form changes and unimported YAML. Sign-out
clears the draft. Use **Discard draft** to clear it while remaining signed in.

When editing a workflow, you can also
[create a Job from a task](functions-and-workflows.md#create-and-run-a-workflow).
That Job appears in **Jobs** once its revision is ready.

## Start from a task template

Select **Choose a task template** to prepare a message, an HTTP status check or
a JSON task. Each template supplies editable defaults and explains its inputs.
The execution preview updates as those inputs change. It shows the image,
program, script and separate argument values that will be copied into the Job.
Invalid inputs block application and show an error beside the affected field.

**Use this template** prepares a normal Job draft. It does not contact the HTTP
target, execute code, save a definition or start a run. Replacing an existing
draft requires confirmation and preserves its target namespace. Templates start
in manual mode with one attempt and no Pod retries. Review the generated name,
execution content and policies before saving; generated code remains editable.

The message template prints its text to logs. The HTTP template makes one GET
request without following redirects, compares the response status with the
expected status, and fails on a mismatch or network error. It requires the
execution container to reach the target. The JSON template formats inline JSON
or selects one top-level field and writes its JSON representation to logs.
These templates do not create persistent files. Input values become part of the
Job definition, so do not enter credentials or confidential data in them.

## Reuse a saved Job for manual work

In **Jobs → Create a job**, choose the destination execution namespace. Select
**Reuse a Job**, find the saved source and select **Reuse Job** on its row.
This requires permission to list Jobs and read the source definition. The
draft keeps the destination namespace, proposes a new name and starts in
**Manual only** mode with suspension cleared. Check the copied execution
settings before using **Review and save**.

The cluster check requires `job:Apply` for the exact workspace, namespace
and Job name. If access is denied, the Console keeps the draft in the tab.
Select **Open draft YAML**, then **Copy YAML** or **Download YAML**. Give the
reviewed draft to a teammate who can apply that Job. The teammate opens
**Jobs → Create a job → Advanced YAML**, pastes the draft and selects
**Import YAML into form**. They verify the destination and run **Check
against cluster** before deciding whether to save. The check performs
admission without saving the definition or starting a run.

## Choose a runtime and execution content

New drafts start with a manual Shell example and `busybox:1.37.0`.
**Runtime** also offers Python with `python:3.14-slim` and Node.js with
`node:24-bookworm-slim`, each with editable Hello code. Switching untouched
examples needs no confirmation; replacing modified code or a custom image does.
**Custom image** preserves the current configuration. Additional dependencies
must be available in that image; selecting a runtime does not install packages.
Images still pass through the existing cluster checks and image policy.

**Command** accepts a program and its arguments in one field. Quotes group an
argument, including an empty value; a backslash escapes the next character
outside single quotes. This field does not execute shell syntax or expand
variables. Script modes pass multiline code to the corresponding interpreter.
Unfinished quotes and empty scripts block review and save. Imported definitions
with extra command entries retain their arrays in **Exact command and arguments**.
Kubernetes variable expansion and the image's startup configuration still apply.

## Review saved execution resources

Open a saved Job's **Definition** and find **Container resources**. Read the
CPU, memory and temporary storage requests and limits from the saved
revision. This read uses `job:Get` on that revision. A teammate can check the
resource requirements before agreeing to run the Job or asking to change it.

For an existing Run, open **Recorded Job definition** to inspect the resource
quantities from its own revision if retained and readable. When resource
quantities are unavailable, confirm them at the saved source before estimating
the request. Use the execution capacity check (repository: `../setup/installation.md#check-execution-capacity-for-a-workload`)
for current node and namespace constraints. Actual usage and placement are
properties of an individual Attempt.

## Generate a schedule

After selecting **Scheduled and manual**, choose **Generate schedule** for common
minute intervals, hourly, daily or weekly settings. Only **Use this schedule**
writes the expression. Cancel keeps the existing expression, including custom
patterns that the generator cannot represent. The default time zone is UTC.
For a recurring local business time, enter an IANA zone under **Schedule time
zone**, such as `America/New_York`, and then enter the local time. The generator
preserves the named zone in the expression. For example,
`CRON_TZ=America/New_York 30 8 * * 1` means Mondays at 08:30 in New York.
The corresponding UTC time changes when the zone's offset changes.

Select **Review and save**, then **Check against cluster**. The checked Job
can show the upcoming calendar times in its configured zone and UTC, with
the calculation time. Compare them with the expected shift before selecting
**Save definition**. Refresh the check after editing the schedule or when
the displayed times have passed. Actual starts depend on the active
definition, execution controls and admission. Some checks return no calendar
preview. You can still save a validated configuration after confirming the
expression and its time zone. Workflow authoring uses its own configured zone.

If a ScheduledJob's automatic start was missed, its `misfirePolicy` governs
which scheduled time the Operator considers at a later tick. For example,
for `0,15,30,45 * * * *` at 10:35 UTC, the default `FireOnce` considers
10:30 UTC, and `Skip` discards the missed times. With the current default
catch-up limit of one, `CatchUpBounded` also considers only 10:30 UTC.
If the Operator checks at 10:30:20 UTC, all three policies consider the
on-time 10:30 occurrence alone. See the
[ScheduledJob reference](../reference/workload-resources.md#scheduledjob) for
lookback and admission limits.

## Review Jobs with configured schedules

Before a maintenance window, open **Jobs** in the workspace you are reviewing.
Set **Namespace** to the execution namespace and select **Schedule → With
schedule**. The filter applies across the list before pagination and includes
suspended Jobs that have a configured schedule. The **Run mode** column
reflects the Job definition. To review Jobs without configured schedules,
select **Without schedule**.

Open **Definition** on each Job that may affect the window. **Upcoming calendar
times** shows the next dates from its saved cron expression, with the scheduler
time zone and a UTC reference. Select **Refresh schedule times** to calculate
from the current server time. A workspace member with Job read access can
inspect these dates from the saved definition.

Compare them with the planned maintenance times and check **Execution controls**
for a schedule or task pause on the source. Calendar dates guide planning.
Admission and execution controls govern whether work starts. Use **Runs**
to check what the ledger recorded for a past occurrence. Review Workflow
and Check schedules in their own lists.

## Investigate a missing scheduled delivery

Open **Jobs**, select the Job and check **Definition** for its current
schedule and missed-start policy. Compare the expected occurrence with the
cron time zone. Console-generated Job schedules default to UTC. Check the execution
controls for a current pause. These settings describe the current definition
and controls, regardless of how an earlier occurrence was handled.

Open **Runs** on that Job and select **Refresh runs**. The history table shows
**Created** in UTC. If the ledger recorded a planned occurrence, its row and
Run detail show **Scheduled for** alongside the creation time. Both use UTC.
Use the Run phase and execution evidence to review an occurrence you can
identify. Older rows and manual starts can omit the planned time.

For a past occurrence with no matching Run, preserve the Job name, namespace
and expected UTC time. Check Operator leadership and execution health (repository: `../operations/monitoring.md#hand-off-an-installation-before-a-batch`).
An empty history provides no outcome for an individual scheduling decision.
Before starting manually, check for accepted work and confirm that repeating
the delivery is safe.

## Find a Run by Job and time range

To find an earlier delivery during handoff, open the correct workspace and
search **Jobs** by name. Confirm the Job's namespace, open **Runs** on that
Job and expand **Created time range**. Enter the inclusive start and exclusive
end in RFC3339 with a time zone, then select **Apply range**. The result includes
runs of that Job across revisions and starts at the first matching page. Use
the **Created** time to compare results with the filter. When the ledger has a
planned occurrence, the row also displays **Scheduled for**.

Use **Copy Job link** to share the filtered history and its workspace with a
colleague who has access. After inspecting a Run, select **Back to Job** to
restore the saved range and page.

## Review a new run after a failed delivery

Open the failed execution in **Runs**. Record its Run number and Job revision.
Review the retained output for the failed step, its command and its recorded
inputs. The archive can contain only part of the execution's evidence.

Use **Open current job** to review **Definition**. Compare its image, command,
arguments and input sources with the failed execution. An unchanged revision
can still read different data from an external input source. Confirm that both
the input version and repeating the delivery are acceptable before starting
more work.

**Trigger** requests a separate manual run using the Job revision displayed
in the confirmation. For an earlier execution, the original Run retains its
history and evidence. If your work requires a previous configuration, recover
the reviewed definition and input version through the authoring workflow first.
If a new definition becomes active before your trigger reaches the server,
reopen the current Job and review its definition before confirming again.

## Update a definition

Open the Job and choose **Edit definition** to load its saved configuration.
Reopening the editor after a confirmed save reads the current resource
version. If the configuration changed since that save, review the live
definition before making another change.

**Review changes** compares the changed Job fields with that resource version.
After **Check against cluster**, the proposed values reflect the configuration
returned by the check. Review the saved and proposed values again in **Save
changes?** before confirming.

Writes compare the loaded Kubernetes UID and resource version. A concurrent
change produces a conflict. In **Review the changed live definition**, choose
**Merge changes** to combine your proposal with the saved configuration. Inspect
**Combined configuration**, select **Use merged draft**, then check and review
the merged draft before saving it. The resource version used for editing and
the active Job revision shown in **Definition identity** describe different
stages of the save. Wait for the new revision to be ready before
triggering it.

If another definition has an unfinished draft, opening the editor for a
different definition shows the retained draft read-only. Choose **Review
retained draft** to return to its target. Discard that draft to open the
requested definition. To use another name or namespace, start a new Job draft.

Changing a definition does not alter an existing Run's pinned image, command,
resources or retry budget. If the projected generation is newer than your save
receipt, review that newer definition before triggering it.

When handing the Job back to a colleague, share its workspace, namespace and
Job name. In that workspace, open **Jobs**, search for the original name and
check the namespace. Open **Definition → Definition identity** to confirm
the active revision. A saved Job detail URL identifies the currently active
revision and can stop resolving after a subsequent update.

## Configure execution behavior

In **Resources and repeat safety**, set requests and limits for CPU, memory or
temporary storage (`ephemeral-storage`). The Job form, YAML and submitted
ScheduledJob share this resource list. A request for an extended resource such
as `nvidia.com/gpu` is rejected during definition validation. **Check against
cluster** validates the resource settings and policy. Kubernetes evaluates
available node capacity when it schedules an Attempt.

`maxAttempts` includes the initial platform Attempt. Use a positive value in
ScheduledJob YAML, or omit the field to use one Attempt. The CRD rejects an
explicit zero. For execution policy version 1, the typed definition API
normalizes zero to one before checking or storing the definition. Kubernetes `backoffLimit`
controls Pod replacement inside each Attempt. Version 1 requires `retrySafe`
when either setting enables repeated execution. `timeoutSeconds` applies to
each Attempt, so it is not a total wall-clock budget across retries. Confirm
that the container supports the non-root policy. See
[execution model](../concepts/execution-model.md#retries-and-deadlines).

Suspension prevents scheduled and manual starts. Separate source execution
controls require `job:ManageExecution`: schedule pause blocks new automatic
occurrences, while execution pause also blocks new runs and not-yet-started
dispatch. Observation and cancellation remain available for executions that
may already have started.
Pausing a source does not stop those executions. Identity deletion is a separate,
irreversible control; use it only when retiring that source identity.

## Pause one Job’s schedule for maintenance

Open the Job in **Jobs** and verify its name, namespace and **Schedule** in
**Definition**. A **Manual only** Job has no automatic start time. Its pause
setting takes effect when the Job has a schedule.

If the controls show **Read access**, use **Check change permission** when
available to verify the required grant (repository: `../accounts.md#check-a-specific-permission`)
for the current revision before requesting access.

In **Execution controls**, turn on **Pause schedule** for the scheduled Job.
**Unsaved changes** shows the last
confirmed control setting while your edit is pending. Select **Save controls**
and wait for **Controls saved**, or refresh the controls to verify the pause.
Leave **Pause tasks** at its current setting when the maintenance window covers
only automatic scheduling.

Use **Runs** on the same Job to inspect work accepted before the pause. Such
work remains eligible for execution while **Pause tasks** is off. Its run
phase and attempt evidence show whether it progressed. The schedule pause
allows manual starts.

Return to the Job and check the current controls before resuming. The controls
can change while another operator has the Job open. If **Pause schedule** is
still on, turn it off and save. If the returned controls already show it off,
there is no change to save. Use **Refresh runs** to verify a new occurrence
after the next expected time.

## Recover a save with no response

Keep the draft, target, request UUID, digest and original UID/resourceVersion.
Choose **Check save outcome** in the Console to look up the original request.
Do not infer acceptance from an unrelated later definition that happens to match.
An unknown outcome requires investigation before another write. Durable operation
history is scoped to its actor and target; a request reference grants no access.

Writes to **Execution controls** use a compare-and-set version. After a lost control-write
response, read current controls before deciding on another write. Equal current
state is not an independent historical operation receipt.

For a 403, ask the workspace administrator to check your authoring grant for
the target. For a 409, reload the definition and compare it with your draft.
An unavailable Kubernetes API can prevent checking, saving or readiness even
while the Console remains reachable.

An installation upgraded from an older schema must apply migration 0028 before
checking definitions with a `namespace/name` longer than 64 characters. The
current schema retains the full identifier. See the
database migration procedure (repository: `../database-setup.md#migration-execution-and-compatibility`).
