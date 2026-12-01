# Run your first job

Run a job your team already uses, or [create a manual Shell job](#create-a-job-as-an-author)
that prints `hello from OrbitJob`. In either exercise, you use the trigger
receipt to open the matching Run and check its result.

## Before you begin

Use an installation with the Console, a running Operator and a workspace with
a mapped execution namespace.

- After a fresh Helm installation, [sign in as `admin`](../accounts.md#fresh-helm-installation)
  and use the Default workspace. For an existing installation, use its Console
  address and your workspace invitation or account.
- Both exercises require `job:List`, `job:Get` and `job:Trigger` to find and
  start the job, and `instance:List` and `instance:Get` to follow the Run. Ask
  for `instance:ReadLogs` to read output. Use credentials without a resource-group
  restriction. The **Run workloads** access preset includes these grants. For a
  custom role, see [workspace access](../tasks/manage-access.md).

Sign in with your account. If the Console opens a different workspace, use
**Account → Open workspace** to select the intended one.

## Run an existing job

Ask your workspace administrator for the name of a job that is ready and safe
to run.

1. Open **Jobs**, find the job and verify its namespace, image, command,
   timeout and retry settings.
2. If the job shows **Paused**, ask its author to review and resume it. When
   the job is ready, select **Trigger**, review the request and choose
   **Confirm trigger**. Keep the receipt. The initial phase can be blank
   until the Operator reports it.
3. Select **View run** when it appears on the receipt. To find the Run in
   **Runs** yourself, match **Occurrence key** under **Run identity & trigger**
   to **Occurrence** in the receipt's **Request details**.
4. Look for `Succeeded`, `Failed` or `Canceled` on the matching run.
   Review the Attempt details for each time OrbitJob tried to run it.
5. If you have access, open **Execution logs** to inspect retained events and
   output. Check collection warnings and gaps before relying on the output.

With Forbid concurrency, an accepted Run can wait for an earlier Run to finish.
If the Run is waiting or its outcome stays unknown, keep the receipt and
[follow the accepted request](../tasks/trigger-and-observe.md#follow-the-accepted-request).
If the archive is unavailable or reports a gap, see
[read execution logs](../tasks/read-logs.md).

## Create a job as an author

Use the initial `admin` account in Default or confirm that your account has
[`job:Apply` and log access](../accounts.md#grant-job-authoring-access) in the
target workspace. Confirm that the default BusyBox image is approved and
that the node can pull it and run it as a non-root user. If your installation
requires another approved image, use that image instead. The cluster check
resolves its tag. For the output
check, the installation must archive execution logs and your account needs
`instance:ReadLogs`.

1. Open **Jobs → Create a job**. Enter `hello-orbitjob` or another unused
   name you have permission to use. Choose the mapped namespace. In
   **Shell script**, enter `printf 'hello from OrbitJob\n'` and leave the
   additional arguments empty.

   Keep these defaults for the exercise.

   | Setting | Default |
   |---|---|
   | Trigger mode | **Manual only** |
   | Runtime | **Shell** (`busybox:1.37.0`) |
   | Execution method | **Shell script** |
   | Timeout in seconds | 120 |
   | **Maximum attempts** under **Run policies** | 1 |
   | Kubernetes Job backoff limit | 0 |

   **Manual only** keeps the example unscheduled. One Attempt and a backoff
   limit of zero keep both retry layers disabled. Use an approved image
   digest if you need reproducible image content.

2. Select **Review and save**, then **Check against cluster**. Inspect the
   resolved image digest and any Kubernetes admission changes. Verify the resource
   requests, limits and **Kubernetes Job backoff limit** in the checked definition.
3. Select **Save definition**, then **Confirm save**. Keep the receipt and
   wait for **Saved version is ready**. At that point, the Console has found
   the revision that the Operator created from your saved definition.
4. Select **Run once**, choose **Confirm run** and follow the receipt to
   **View run**. Confirm the `Succeeded` phase on the run.
5. In **Execution logs**, select **Refresh output** as needed. The expected
   output is `hello from OrbitJob` and the Run has one successful Attempt.

If readiness checks pause, select **Check readiness again**. If a newer
version is active, open the job and review that version before triggering it.
Execution policy version 1 requires a retry-safe declaration when you enable
repeated execution for another job. For a GPU workload, check the
[execution environment and the installed release](../setup/installation.md#check-gpu-prerequisites-for-an-execution-environment)
before preparing its definition.

If a save response is lost, keep the draft and select **Check save outcome**
before another save. For a cluster-check image error, send the image reference
and error to the installation administrator. If the Run stalls at startup, keep
the receipt and use
[Pod image pull troubleshooting](../operations/troubleshooting.md#pods-cannot-pull-or-start-their-image)
to check image pull and container startup separately. If the archive reports a
gap or capacity rejection, use [the log recovery procedure](../tasks/read-logs.md).
See [manage jobs](../tasks/manage-jobs.md) for authoring and save recovery.

## Finish the exercise

Confirm a terminal outcome before retiring the example. **Manual only** leaves
the schedule empty, so you can keep the saved definition for future manual runs.
If you no longer need it, ask the namespace administrator to remove the
definition using the installation's approved native resource procedure. Handle
any active run or log cleanup through its own authorized operation. Keep the
receipt and execution records while an outcome is uncertain.
