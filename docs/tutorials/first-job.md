# Run your first job

Start with a job your team already runs, or [create a manual Shell job](#create-a-job-as-an-author)
that prints `hello from OrbitJob`. In both exercises, the trigger returns a
receipt. Use it to find your run and see how it ended.

## Before you begin

Your installation needs the Console, a running Operator and a workspace
with a configured execution namespace. If you just completed a fresh Helm
installation, [sign in as `admin`](../accounts.md#fresh-helm-installation) and
use the Default workspace. To join an existing installation, obtain its
Console address and a workspace invitation.

Both exercises need `job:List`, `job:Get` and `job:Trigger` to start the
run, and `instance:List` and `instance:Get` to follow it. Ask for
`instance:ReadLogs` to read the output. These actions need access without a
resource-group restriction. The default Operator invitation includes them.
See [workspace access](../tasks/manage-access.md) if your workspace customizes
its roles or policies.

Sign in with your account. If the Console opens a different workspace, use
**Account → Open workspace** to select the intended one.

## Run an existing job

Ask your workspace administrator for the name of a job that is ready and safe
to run.

1. Open **Jobs**, find the job and verify its namespace, image, command,
   timeout and retry settings.
2. If the job shows **Paused**, ask its author to review and resume it.
   Otherwise, select **Trigger**, review the request and choose
   **Confirm trigger**. Keep the receipt. The initial phase can be blank
   until the Operator reports it.
3. Select **View run** when it appears on the receipt. To look it up yourself,
   open a candidate run from the job's **Runs** tab. Compare **Occurrence key**
   under **Run identity & trigger** with **Occurrence** under the receipt's
   **Request details**.
4. Look for `Succeeded`, `Failed` or `Canceled` on the matching run.
   **Attempts and container logs** shows each time OrbitJob tried to run it.
5. If you have access, open **Execution logs** to inspect retained events and
   output. Check collection warnings and gaps before relying on the output.

With Forbid concurrency, the receipt can appear while an earlier run is
still active. If that happens or the run's outcome stays unknown, keep the
receipt and [follow the accepted request](../tasks/trigger-and-observe.md#follow-the-accepted-request).
See [read execution logs](../tasks/read-logs.md) if the archive is unavailable
or reports a gap.

## Create a job as an author

The initial `admin` account has authoring and log access in Default. For
another account, check [`job:Apply` and log access](../accounts.md#grant-job-authoring-access)
in the intended workspace. Use a namespace mapped to that workspace and an
approved BusyBox image. The Admin API resolves image tags during the cluster
check. The node still needs access to pull the image, and the image must run
as a non-root user. Verifying the output requires `instance:ReadLogs` and an
installation that archives execution output.

For a workload that requires a GPU, check the
[execution environment and the installed release](../setup/installation.md#check-gpu-prerequisites-for-an-execution-environment)
before preparing the definition.

1. Open **Jobs → Create a job**. Use the following settings.

   | Setting | Value |
   |---|---|
   | Name | `hello-orbitjob` or another unused name covered by your authoring grant |
   | Namespace | The mapped execution namespace |
   | Trigger mode | **Manual only** |
   | Runtime | **Shell** (`busybox:1.37.0`) |
   | Execution method | **Shell script** |
   | Shell script | `printf 'hello from OrbitJob\n'` |
   | Timeout in seconds | 60 |
   | **Maximum attempts** under **Run policies** | 1 |
   | Kubernetes Job backoff limit | 0 |

   Replace the Hello example in **Shell script** and leave the additional
   arguments empty. Pin an approved digest if you require reproducible image
   content.

2. Select **Review and save**, then **Check against cluster**. Inspect the
   resolved image digest and any Kubernetes admission changes. Verify the resource
   requests, limits and **Kubernetes Job backoff limit**. Keep retries disabled
   for this exercise. Execution policy version 1 requires a retry-safe
   declaration to enable repeated execution.
3. Select **Save definition**, then **Confirm save**. Keep the save receipt
   and wait for **Saved version is ready**. Saving writes the definition.
   Readiness confirms that the Operator has projected the saved revision.
   If checks pause, select **Check readiness again**. If a newer version is
   active, open the job and review that version before triggering it.
4. Select **Run once**, choose **Confirm run** and follow the receipt to
   **View run**. Confirm the `Succeeded` phase on the run.
5. In **Execution logs**, select **Refresh output** as needed and look for
   `hello from OrbitJob`. Use the phase to verify completion and the log to
   verify the message. If the archive reports a gap or capacity rejection,
   use [the log recovery procedure](../tasks/read-logs.md).

If a save response is lost, keep the draft and select **Check save outcome**
before another save. If the cluster check reports an image error, send the
image reference and check error to the installation administrator. If the Run
stalls at startup after saving, keep the receipt and use
[Pod image pull troubleshooting](../operations/troubleshooting.md#pods-cannot-pull-or-start-their-image)
to distinguish pull errors and container startup errors. See
[manage jobs](../tasks/manage-jobs.md) for authoring and save recovery.

## Finish the exercise

Confirm a terminal outcome before retiring the example. **Manual only** leaves
the schedule empty, so you can keep the saved definition for future manual runs.
If you no longer need it, ask the namespace administrator to remove the
definition using the installation's approved native resource procedure. Handle
any active run or log cleanup through its own authorized operation. Keep the
receipt and execution records while an outcome is uncertain.
