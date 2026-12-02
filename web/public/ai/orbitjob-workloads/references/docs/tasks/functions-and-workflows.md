> Repository source: docs/tasks/functions-and-workflows.md. References marked repository require a source checkout.

# Use Functions and Workflows

Use a Function when callers need to invoke one container with a predefined
command. Use a Workflow when a job should start only after its dependencies
finish or a condition passes. Each Function invocation or Workflow task runs
as a container job, with the same Attempt history as a standalone job.

## Manage and invoke a Function

Use an active workspace with a running Operator. Ask the installation operator
to confirm the workspace's execution namespace and that it can pull the approved
image and reach any inputs or targets required by the command. With namespace
mappings, Function invocations use the lexicographically first namespace mapped
to the workspace. Explicit single-tenant fallback uses the Operator Pod's
namespace. If the workspace has no execution namespace, have the installation
operator assign one (repository: `../setup/installation.md#add-an-execution-namespace-for-another-workspace`)
before waiting for a saved Function to become ready.

Creating a Function requires `function:Create`, editing it requires
`function:Update`, and invoking it requires `function:Invoke`. Use
`function:List` to list Functions or their invocation history, `function:Get`
to read definitions or individual invocation details, and `function:ReadLogs`
to read output. A group-scoped credential creates Functions in its own group.
Access to an existing Function and its runs follows the stored Function's group.
An explicit Deny still applies.

### Create and invoke in the Console

1. Open **Functions → Create a function**. Enter a name and review the
   container image, command and arguments, resources, timeout, retry settings
   and active/paused status. Use **Active** under **Invocation state** if you intend to invoke it.
2. Select **Review function**, review the proposed configuration and choose
   **Confirm save**.
3. Wait for **Saved version is ready**. The active execution revision must
   match the saved definition version before you invoke it. If the Function
   is saved as paused, review its state before expecting a new invocation.
4. Select **Invoke**, check the definition version and choose **Confirm invoke**.
   The invocation uses the command and arguments saved for that version.
   **Wait for an outcome (seconds)** controls how long the request waits for
   an execution outcome.
5. Keep the JobRun receipt and use its **Occurrence key** to find the same
   execution under the following instructions. Confirm the recorded terminal
   phase and read **Execution logs** when you have log access.

If the Function changed while the
confirmation was open, select **Read current definition** in the rejected
confirmation. Compare the version, active execution version, image, command
and arguments. When the newly read version is ready, confirm that version
to start a separate invocation. The read itself never starts an invocation.

### Find the invocation

Keep the JobRun receipt. Invocation history contains only terminal executions
and can appear after the Operator records the terminal outcome. A missing entry
alone does not establish that the invocation failed. To find the invocation:

1. In the Console receipt, expand **Request identity and original response**
   and keep its **Occurrence key**. Select **Check execution history again**
   to resume checking. Select **Open live run** to observe the active execution
   with `instance:List` and `instance:Get`. Requesting cancellation requires
   `instance:Cancel`. These ledger operations require credentials without a
   resource-group restriction. With a group-scoped credential, continue through
   the Function's terminal invocation history instead. When the matching
   terminal invocation appears, select
   **Open this execution**. **Open invocation history** opens the Function's
   **Invocations** tab, where you can page through older records.
2. With the API, request `GET /api/v1/functions/{id}/runs?occurrence_key=KEY`.
   Set `id` to the invoked Function ID and `KEY` to the exact key in the
   receipt. The result contains the terminal invocation when the retained
   history and ledger agree. When the installation's OpenAPI document does
   not list this filter, read successive pages with `limit=20` and `offset`.
   Match the returned `function_id` and complete `occurrence_key`.
3. Use the matching row's `run_id` UUID in
   `GET /api/v1/functions/{id}/runs/{run_id}` for the outcome and Attempts.
   Read retained output in **Execution logs** or through
   `GET /api/v1/functions/{id}/runs/{run_id}/logs/archive`. Neither the
   history row's numeric ID nor a numeric instance ID can replace the UUID.

If the retained ledger entry is missing or the association is ambiguous, the
history returns `occurrence_key: null` and the detail response has
`attempts: null`. The exact lookup returns no match in this case. An empty
response also occurs while the terminal invocation is being recorded.
Keep the receipt if the lookup remains empty after the observation period.
The installation operator can inspect the original JobRun by its namespace
and name.

### Inspect and share the recorded outcome

When a handoff starts in **Runs**, open the completed Function execution and
select **Find this invocation**. The Console looks for the same Function and
complete occurrence key. It opens the matched invocation with the existing
definition and history permissions. If the exact outcome is unavailable,
select **Open invocation history** to review the recorded outcomes. On the
matched invocation, **Back to Run** returns to the original ledger entry.

When a handoff starts in **Invocations**, open the result and select
**Find execution Run** to locate the same execution in the common **Runs**
ledger. The lookup uses the Function source and complete occurrence key.
Select **Open execution Run #…** to inspect the ledger entry and its Attempts.
**Back to Invocation** returns to the same result. The lookup requires
`instance:List` in the workspace, and opening the Run requires
`instance:Get`. If the association is missing or ambiguous, the Console
leaves the original invocation available for review.

An invocation's **Execution revision** and **Definition version** come from
its uniquely matched retained ledger entry. Use those identifiers with its
output to review a handoff. **Open current function** opens the current
**Configuration** tab. Check the current Function state and definition before
considering a replacement. Select **Back to Invocation** to return to the
same recorded result. The invocation details identify the historical revision
when the mapping remains available. Expand **Recorded container configuration**
to see the image, command, and arguments from that invocation's retained
revision. This read requires `function:Get` on the Function. If the recorded
inputs are unavailable, use the original reviewed definition as evidence for
the older execution.

**Invocations** shows the **Latest attempt duration** stored in the outcome.
**Trigger to recorded finish** measures the interval between the two recorded
timestamps, which the detail page shows in UTC. OrbitJob uses the latest
Attempt's completion as the finish when it is available. If that evidence is
missing, the finish can be the time the outcome was recorded. Measure API
response latency at the caller. If either timestamp is unavailable, the
Console leaves the elapsed value unrecorded.

On an invocation detail page, use **Copy invocation link** to include its
workspace in the address. A recipient who is working in another workspace can
confirm the named workspace before opening the record. The recipient needs
access to that workspace and permission to read the invocation. Open the link
in a separate tab to keep the original workspace and its current view open.

### Edit or pause a Function

For a review handoff, open the Function's **Configuration** tab and share
that page with a colleague who can read the definition in the workspace.
When the Console confirms that the colleague lacks update access, the page
omits **Edit function**. An editor link opened directly shows **Function
update access required** and offers **View saved configuration**.

Select **Copy configuration JSON** to share the saved Function's editable
fields. The JSON matches the definition payload used by the Function API.
When creating a separate Function in the same workspace, choose a new name
and use an account or key with `function:Create`.

Updates replace the complete mutable definition and require `expected_version`.
When editing an existing Function, select **Review function** to compare the
changed inputs with the saved version on which the draft is based. The full
proposed configuration is also available in the review. **Keep editing**
preserves the local draft. If the comparison version is unavailable, use
**Discard edits and reload current version** when ready to start from the
current saved definition. Increasing **Retries after the first attempt** can allow additional
attempts after an eligible failure. Opening the review changes no saved
definition and does not invoke the Function.

If the saved version changes, read and review that version before submitting
another update. Omitted optional settings resolve to creation defaults.

Pausing a Function prevents new invocations. Continue to observe already
accepted invocations from their receipts or **Invocations**. If a confirmation
was open when another author paused the Function, the request is rejected.
Select **Read current definition** in the same dialog. Verify the invocation
state and version. A paused definition keeps confirmation unavailable.
The management API provides no Function delete operation.

### Use the Function API

Connect a local client to the installation using the
[API connection instructions](call-api.md#before-you-begin). Use a key with
Function grants for the target workspace and resource group.

The creation API requires `X-OrbitJob-Idempotency-Key`. The same normalized
payload under the same retained actor/request identity returns the original
creation snapshot, even if the Function was later edited. Changed input under
the same identity conflicts.

For an API request, use
`POST /api/v1/functions/{id}/invoke` with an empty body. Supply a stable
`X-OrbitJob-Idempotency-Key` to make the same invocation retryable, and set
the `expected_version` query parameter to require a particular definition
version. The default `wait_seconds` value of 0 returns immediately. A value
from 1 to 60 waits up to that many seconds and returns the phase observed so
far. Execution can continue after the wait expires.

### Recover a Function save

The current signed-in tab retains the draft and unconfirmed save state for
the selected workspace. Reloading the tab can restore the original creation
request. Select **Retry the same creation request** after a lost response
to send its original input and key. For an unconfirmed update, use
**Check stored definition** to compare the stored version and configuration.
The check does not submit another update.

## Create and run a Workflow

Workflow reads require `workflow:Get` and `workflow:List`. Authoring additionally
requires `workflow:Apply`, an authorized namespace and credentials without a
resource-group restriction. Triggering and cancellation use `workflow:Trigger`.

Choose a namespace mapped to the workspace. For a new version 1 Workflow,
each referenced Job needs a ready active revision with version 1 execution
settings and an immutable image digest. Prepare those Jobs with
[the Job authoring flow](manage-jobs.md), or create them in the task panel
in step 2 below.

1. Open **Workflows → Create a workflow**. Enter a name, choose the execution
   namespace and open **Tasks**. Give each task a unique name and connect the nodes in dependency
   order. A cycle or an unknown task name in `dependsOn` prevents projection.

2. For each task, use **Choose an existing job** to select a ScheduledJob in
   the same namespace, or select **Create job** to configure a reusable Job
   in the task panel. Creating it requires `job:Apply`. Reading its projected
   revision requires `job:List`. Review, check and confirm the Job save. After
   the checked revision is ready, select **Use job in task**. The Job appears
   under **Jobs**, independently of the workflow draft. The workflow itself
   is saved in a separate step.

3. Choose Allow or Forbid concurrency. An optional schedule uses five-field cron
   and an IANA time zone, defaulting to UTC. **Preview schedule times** uses the
   scheduler's parser to show future calendar matches for the current configuration,
   including while automatic starts are paused. Actual automatic runs follow the
   saved definition and execution controls. Missed automatic starts are skipped.
   Daylight-saving gaps are skipped and repeated local times represent separate
   instants. Manual requests remain available while automatic starts are paused.
   Use the separate execution-pause control to pause new admission.

4. Select **Review and save**, then **Check against cluster**. Review the
   checked configuration, select **Save definition** and choose **Confirm save**.
   Wait for **Saved version is ready**.
5. Select **Run once** from the save result or **Trigger** from the Workflow
   page, review the target and confirm. Keep the receipt. Open the matching
   execution to inspect the parent and individual step outcomes.

In the configuration review, **Jobs referenced by multiple tasks** lists each
shared Job and the tasks that select it. The Workflow evaluates each task's
dependencies and conditions separately. When several tasks run the same Job,
each has its own Run and Attempt history. Review each task's rules and the
applicable run controls before starting the Workflow.

A nonempty `jobRef` can name an unavailable ScheduledJob and still project;
an active Workflow revision does not establish that its referenced jobs are ready
for execution. Task conditions can read declared upstream terminal phases,
Attempt counts or terminal-attempt
duration. A condition that does not pass skips the task without a child Run.

Execution policy version 1 pins all task revisions at parent-run admission.
Every referenced ScheduledJob must have an active revision with resolved
version 1 execution settings and an immutable image digest. Legacy version 0
resolves jobs and selects revisions as tasks start. A missing job can skip a
legacy task with `missing_job_reference`. Each task uses its
referenced job's own resources, timeout and retry budget. The Workflow
wall-clock timeout is Operator-enforced, so an Operator outage can delay that
enforcement. It does not replace each Attempt's Kubernetes deadline.

Under FailFast,
a terminal step failure stops new work while already running steps remain
observable. Continue allows dependency and condition rules to decide eligible
work. A step with unknown execution evidence blocks new Workflow work; it cannot
be assumed failed, canceled or safe to replace.

### Edit tasks and resume a draft

To rename an existing task, select it, enter a unique name of 1 to 128
characters and press Enter or leave the field. The Console updates dependencies
and condition rules that reference the previous name in the same edit. If the
field shows an error, correct the new name or re-enter the current one before
checking or saving. The graph and generated YAML keep the current name until
the edit is valid. If an older draft already contains broken references,
compare it with a known-good definition. Correct the affected dependency
lists and **Condition rules**, then check the draft again.

When you reload the same signed-in tab, the Console restores the Workflow
draft, including task placement, dependencies, condition rules, unresolved task
names and pending YAML edits. To recover an unfinished Job in the task editor,
select **Resume job draft**. The browser retains the draft under the current
account and workspace.

If a Job save response is lost, select **Resume job draft** and check the
original save outcome. A pending save also appears in **Activity**, where
**Return to workflow task** opens the originating editor.

### Inspect the Workflow and its recorded tasks

To hand off a saved task for review, wait for **Saved version is ready** and
select **Open workflow**. On the **Definition** tab, select the task and copy
the browser address. A colleague with read access can open the address in the
same workspace and inspect the selected task's Job reference, dependencies and
condition. If the task is unavailable, the definition displays an available task
and identifies that the link's task could not be selected.

To inspect the current Job referenced by a saved task, select **Find current
Job definition**. The lookup requires `job:Get` for the live definition and
`job:List` for the active Job projection. When a matching revision is
available, select **Open current Job definition**. **Back to Workflow** returns
to the same task. In a historical Workflow Run, use **Pinned Job revision** to
review the version selected for that execution.

In the recorded task graph, open a step's logs and attempts to investigate its
outcome. Use **Open current workflow** to return to an available current
definition. Changes to that definition apply to future runs. The history page
shows the revision pinned by the execution.

Select a task to read **Pinned Job revision**. This is the revision of the Job
recorded for that task when the Workflow Run was admitted. Use **Recorded step
runs** to determine whether the task executed. A skipped task can have a
pinned Job revision. When the pinned Job revision is unavailable, the panel
shows **Not recorded**. Open **Task versions** to review the snapshot for all
tasks or the version-selection behavior for older records. Before triggering
a new Workflow, review its current definition and Job references. The request
uses the Workflow revision shown in the confirmation. When that revision pins
task versions at admission, the new run resolves the Job revisions at that
time.

Select a task to read its **Dependencies** alongside their recorded outcomes.
Open a dependency by name to select that task in the same pinned Workflow
Run. A recorded step shows its phase. A skip shows the recorded decision
reason. **No recorded step** identifies a dependency with neither of those
observations. To review an Attempt or its output, open the step Run if you
have the required read access.

When investigating a failed delivery, select the upstream task and check its
recorded step and Attempts. Select a downstream task to read **Recorded decision**
and **Pinned condition rules**. A recorded **Skipped (condition)** decision
identifies a condition that evaluated false for that execution. Check independent
branches by opening their step runs and reading the available output. After
selecting a task, copy the Run address for a colleague with read access to the
same workspace. Reopening the address or returning from step logs restores the
selected task from the pinned graph.

### Share recorded Workflow evidence

Access to an individual Workflow Run requires `workflow:Get` for its
Workflow. The Run page shows the pinned tasks and recorded step summaries.
Opening a step's Run and Attempts requires `instance:Get` for that step Run.
Reading its logs also requires `instance:ReadLogs`. When the Console confirms
that the step Run cannot be opened, the task and the **Recorded steps** table
show the step number, its recorded state and **Run read access required**.
Use the Workflow and step Run IDs to identify the resources when requesting
additional access.

From a historical Run, select **Open current workflow** to review the saved
definition before planning another execution. If you select a task and open
**Edit definition**, **Back to Workflow** returns to the saved definition and
the selected task. From there, **Back to Workflow run** returns to the recorded
Run and its historical task selection. The editor's changes remain in its draft
until you save them. Use the Run to verify what was recorded for that execution.

### Decide whether to trigger an individual Job

When the parent is **Canceled**, check each recorded task and decision
before repeating work. A task may already have succeeded, and a condition
can have skipped another task independently of the parent's final phase.
For a recorded step, **Open current job** leads to its current Job definition.
Choosing **Trigger** there starts a standalone Job run. The Workflow evaluates
its dependency and condition rules for its own tasks. Before confirming,
verify that the current Job has the required inputs and that repeating its
effects is acceptable for this delivery.

Cancellation records stop intent and forwards it to nonterminal steps. The
parent waits for sufficient child termination evidence. See
[cancel a run](cancel-a-run.md#workflow-run) and [execution model](../concepts/execution-model.md).

## Reuse a saved Workflow definition

Open the source Workflow and select **Edit definition → Advanced spec JSON →
Copy saved YAML**. The copied manifest contains the name, namespace and spec
from the saved definition loaded in the editor. The source workspace owner
can share it with a recipient who is authorized to receive that configuration.

In the destination workspace, open **Workflows → Create a workflow →
Advanced YAML**. Paste the manifest, set the intended name and execution
namespace, and select **Import YAML into form**. Review the schedule and task
references before publishing. Each referenced Job must exist in the destination
execution namespace. If a Job has a different name there, update its task's
Job reference. Use **Review and save** and **Check against cluster** to check
the destination configuration before saving.

If the cluster check reports an unavailable Job for a task, select
**Edit Job reference for** that task to return to its **Referenced Job name**.
Choose an existing Job in the Workflow's execution namespace or arrange for
the intended Job to be published there. Check the corrected draft again before
saving. The check verifies the reference at that time. Admission to an
execution can still change if a referenced Job becomes unavailable later.

## Share an unsaved Workflow draft for review

When editing an existing Workflow, select **Advanced spec JSON → Copy draft
YAML** to export the current unsaved configuration. Resolve invalid task names
and conditions before copying. **Copy saved YAML** continues to export the
loaded saved definition. The draft export uses the Workflow name, namespace
and spec. Its contents are configuration intended for an authorized recipient.

The recipient can open **Workflows → Create a workflow → Advanced YAML**,
paste the copy and select **Import YAML into form**. Open **Tasks** to review
the proposed changes. Import prepares a local draft for review. Saving a
definition is a separate operation.

## Review concurrent Workflow changes

If another author saves a newer version while you edit a Workflow, a save
against the previous version can be rejected. In **Review the changed live
definition**, inspect **Current live spec** and select **Merge changes**.
Review **Combined configuration** and choose a value for each conflicting
field that the editor lists. Select **Use merged draft** to open the merged
configuration locally.

Check each affected task and condition in the DAG. Select **Check against
cluster**, review the result, then choose **Save definition** and **Confirm
save**. After **Saved version is ready**, open the Workflow **Definition**
and read the affected task conditions from the saved version.

## Observe a pending Workflow

In the accepted receipt, open **Request identity and original response**.
Record the WorkflowRun's namespace/name, `occurrence_key`, request key and
the Workflow revision you triggered. Select **Check execution history again**
to resume observation and **Open this execution** when the match appears.

Before the execution appears in history, the receipt can show the most
recent observation of the original WorkflowRun. **Waiting for a referenced
Job to become ready** means the Operator could not admit a required Job
revision. It can also report waiting for a concurrent execution. A request
that was not observed or could not be read has an unconfirmed outcome.
Keep the original receipt while checking its status.

For an API lookup, use `GET /api/v1/workflows/{id}/runs?occurrence_key=KEY`
without a time range or page offset.
Set `id` to the Workflow revision ID and `KEY` to the receipt's
`occurrence_key`. Verify the returned `workflow_source_uid` against the
selected Workflow when `items` contains a record. If there is no ledger row,
`request_status` can report `present`, `not_observed` or `unavailable`.
A present request can include a `blocking_reason` such as
`workflow_reference_not_ready`. Older servers can return an empty list
without a request observation. When the installation's OpenAPI document does not list
`occurrence_key` on this route, use `limit` and `offset` to read successive
history pages and compare the keys. A retained historical revision can still
serve this list and run detail. Cancellation requires an active revision of
the same source and the parent run ID. Preserve both numeric IDs as exact
decimal text for the [API cancellation procedure](cancel-a-run.md#workflow-run).
If the read is denied, verify `workflow:List` for history and request
observations or `workflow:Get` for
details in the selected workspace.

For example, a new version 1 Workflow can reference a retained version 0
ScheduledJob after an upgrade. The trigger publishes a WorkflowRun. The
Operator sets it to `Pending` with the condition message
`workflow_reference_not_ready` and creates no parent ledger row or child
Run while that reference is ineligible. A missing active revision or an
image without an immutable digest can produce the same observation.

Keep the original receipt and ask an installation administrator with
Kubernetes read permission to
inspect the WorkflowRun and referenced Jobs (repository: `../operations/troubleshooting.md#a-workflow-stays-pending`).
If the intended referenced Jobs can be made eligible, continue observing
the original request. The Operator retries admission using the pinned
Workflow revision and checks the current active revisions of its references.
Editing the Workflow changes the definition for future triggers. If the
original request should no longer run, ask the installation administrator
to stop the pending WorkflowRun before requesting replacement work. Use the
[Workflow cancellation procedure](cancel-a-run.md#workflow-run) once the parent has a
ledger run ID.

## Recover uncertain mutations

Keep request keys, target versions and accepted resource references. Reconcile
a lost Function create with the exact original creation request. For a lost
Function update response, read the stored version and review it before another
write. Workflow typed saves retain durable operation identity and require
UID/resourceVersion checks. Reusing an accepted request reconciles that
operation; changing its content conflicts.

A successful trigger/invocation response confirms publication rather than
execution. A denied history read does not reject the original request. On an
unknown trigger result, preserve the original request identity and observe or
reconcile it before starting replacement work.
