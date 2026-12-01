> Repository source: docs/tasks/read-logs.md. References marked repository require a source checkout.

# Read execution logs

Open **Execution logs** on a run to read platform events and container stdout
and stderr across Attempts. Check the collection state and any gap markers
before drawing conclusions from missing output. Check the run phase for the
latest recorded execution outcome.

## Before you begin

Find the execution in its workspace and obtain the corresponding log grant:

- For a Job, open the Run from **Jobs** or **Runs**. Opening the Run requires
  `instance:Get`; reading output requires `instance:ReadLogs`. Use a credential
  that has no resource-group restriction.
- For a Workflow, open its recorded task graph, select a task and follow the
  link to its step Run. That page shows the Run revision and recorded evidence.
  **Open current job** appears when the current source can be looked up in the
  workspace. Opening the parent requires `workflow:Get`. Opening the step and
  reading its logs use the Job-run grants above.
- For a Function, open a completed run under **Invocations**. You need
  `function:Get` for the invocation detail and `function:ReadLogs` for its output. If your credential is restricted to a
  resource group, use the invocation route for a Function in that group.
- For a Check, open the execution Run from the Check result or from **Runs**.
  The Run identifies it as **Check execution**. Its retained probe output uses
  the Job-run grants above. Opening the Check result requires `checkrun:Get`.

If your personal account can read a Run but its retained logs are denied,
choose **Check log permission** in **Execution logs**. Account fills in the
exact Run grant. Select **Check policy grant** to check it, then use
**Return to previous page** to reopen the Run with its selection.

OrbitJob looks up the archive using the run's recorded identity. If the
Function definition is unavailable, its log URL can stop working even while
the files are still on disk.

## Inspect output in the Console

1. Select **Command output** for retained container stdout and stderr. Select
   **Platform events** for execution-stage observations such as admission and
   container startup. Admission in the execution ledger can precede container
   startup. Use **All stages** to read the output and events together, including
   preparation and exit records. **Download filtered logs** applies the selected
   stage, Attempt and search.

2. Select one Attempt or all Attempts, filter by stage, or search the retained
   text. On a Job or Workflow step Run, either Attempt selector updates the
   address. The address also keeps the selected log stage. Reopen or share the
   address to restore those selections. From Attempt details, choose **View
   retained output** to open the corresponding archive filter. Use it when
   **Container logs** can no longer read the original Pod.
3. Check the collection state and any gap markers. If the archive is still
   collecting, follow it for new output. Confirm the execution outcome from
   the Run phase.

For an active Job Run with an Attempt, select **Check Pod scheduling** and
then **Read logs**. **Pod waiting for scheduling** shows the verified Pod
and its reported scheduling condition when a node has yet to be assigned.
Read again to update the snapshot. Use **Scheduling and preparation** in
the retained Execution logs for earlier observations.

For a failed Job Run, a Run with an unknown execution outcome, or a failed
Function invocation, open **Container logs and Job evidence** and select
**Read logs**. A retained Kubernetes Job can supply its final failure
condition even if the container output cannot be read. Check the Run phase
separately for the ledger's current outcome.

Log rows display the recorded date and time in UTC. Hover over the time to
see the archive timestamp at its recorded precision. A time marked
**Observed** comes from archive observation.

Select a line number to read that line by its archive sequence. Use **Copy log
line link** to hand it to another reader in the workspace. The link preserves
the execution, line and any Attempt selected in the Run address. The recipient
needs access to the execution and its logs. The browser reads the reference
again after a reload or sign-in. Search text and log content stay outside the
address. Use **Clear line reference** to return to the rest of the archive
view. When the exact line is unavailable, the panel reports that state.

In **Exit result**, **Container exited** describes the task container. When
the archive observes a verified final failure for a failed Run, a separate
**Kubernetes Job failed** event records the reason under its final Attempt.
Both records can remain available after Kubernetes removes the Job and Pod.

**Pause following** stops checks for new output while collection continues.
After a failed read, the panel clears its cached output and reloads from the
beginning when it reconnects.

**Copy loaded output** copies the records currently loaded in the browser.
With a stage, Attempt or search selected, choose **Copy filtered output**
to copy the loaded records in that selection. Wait for the new results
before copying after changing a search. **Download logs** reads retained
output independently of the filters on screen. The downloaded file
records its scope at the top. A filtered export identifies the selected
Attempt and stage and indicates when a text search was applied. Each filtered
record carries its archive sequence, Attempt, stream or event type and
recorded timestamp. Use the sequence to locate the corresponding record
in the Console. The end marker confirms delivery of the retained output
within that scope.

The browser stops the export if it exceeds 40 MiB of formatted output or
cannot finish within 100,000 pages. While collection is active, the download
is a snapshot of retained output. If the browser limit prevents export, use
the authenticated [API download](#read-an-archive-through-the-api).

The log can show the image and arguments, stdout and stderr, and the exit code
or signal if OrbitJob observed it. Shell commands appear only if the workload
prints them or enables tracing. Treat the output as sensitive.

A sealed archive can still be missing output. Node loss, queue eviction, log
rotation and capacity limits can all leave gaps. A gap marker can report
missing output without showing how much was lost. If a search returns no
records, check the archive's collection state and try without the filter.

## Read an archive through the API

Use the authenticated API setup in [call the API](call-api.md). Enter the
matching run's ledger ID as exact decimal text. The tenant ID selects the
workspace when using a platform key.

```bash
(
  set -e
  printf '%s' 'Matching ledger Run ID: ' >&2
  IFS= read -r RUN_ID || exit 1
  [[ $RUN_ID =~ ^[1-9][0-9]{0,18}$ ]] || { printf 'Enter a positive decimal ID.\n' >&2; exit 1; }
  api=(curl --silent --show-error --fail-with-body \
    -H "Authorization: Bearer ${ORBITJOB_API_KEY:?Connect to the API first}" \
    --url-query "tenant_id=${ORBITJOB_TENANT_ID:?Select the workspace first}")
  "${api[@]}" --url-query 'after=0' --url-query 'limit=500' \
    "${ORBITJOB_API_URL:?}/api/v1/instances/$RUN_ID/logs/archive"
) </dev/tty
```

For the next page, pass the response's `next` value as `after`. The cursor
must be nonnegative. Use `limit` from 1 to 1,000 to set the page size. Omit it
or pass `0` for 500 records per page. Use a positive `attempt` to select one
Attempt, or omit it or pass `0` to include all Attempts. The `search` filter
accepts up to 256 Unicode code points and matches only retained output. The Function route is
`/api/v1/functions/{function_id}/runs/{history_uuid}/logs/archive`.

Append `/download` before the query string for a text export. Look for
`# END OF RETAINED LOG EXPORT` at the end and `# OUTPUT GAP` markers within
the file. If the end marker is missing or the file says `# EXPORT INCOMPLETE`,
the download did not finish reading the retained archive.

The separate `/attempts/{attempt}/logs` endpoint reads a bounded snapshot from
retained Kubernetes resources. It has no durable retention guarantee and may be
unavailable after Kubernetes garbage collection. The `attempt` path is the
positive ledger Attempt number, not its row ID.

## Retention and deletion

By default, an archive is protected for 15 days from the later of completion
and collection seal. Late accepted output extends protection; output caps still
apply. The default logical execution budget is 32 MiB, shared across Attempts,
Pods and streams. Over-limit output retains the first 8 MiB and a recent 24-MiB
window with visible omissions. See archive limits (repository: `../execution-logs.md#installation-and-capacity`)
for tenant, workflow and installation budgets.

The Console shows **Delete retained logs** after the archive response confirms
the separate `instance:DeleteLogs` or `function:DeleteLogs` permission for that
execution. Log readers can still copy or download available output. A delete
request covers the entire archive of a completed execution, including every
Attempt, even during the protection period. Selecting an Attempt or searching
the logs does not limit deletion.
The API returns HTTP 202 with `{"state":"requested"}` once it records the
request and audit event. Cleanup runs asynchronously and preserves the
execution summary and source definition.

For archive unavailability or integrity errors, preserve the reported identity
and contact the installation administrator. Do not replace corrupt evidence
with an empty archive. See archive recovery (repository: `../execution-logs.md#integrity-and-recovery`).
