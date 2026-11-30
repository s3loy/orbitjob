# Verification

This page records verification scope separately from product behavior.
[Project status](status.md) summarizes the implementation;
[known issues](known-issues.md) lists unresolved limitations.
[CONTRIBUTING](../CONTRIBUTING.md#testing) defines the required quality gates.

## Hosted v0.3.0 candidate checks (2026-11-30)

The [CI Console job](https://github.com/s3loy/orbitjob/actions/runs/46372455035/job/141692202656)
and [pre-release Console job](https://github.com/s3loy/orbitjob/actions/runs/46372455004/job/141692203398)
each passed 504 of 505 HTTP-fixture Chromium tests for commit
`035b41b740c0d4bf58178807b526d93c1d1393c1`. Both failed the assertion that
all four Job editor starting actions appeared on one row. The CI trace
recorded equal button heights and a second row at a 1280-by-720 viewport.

The [pre-release installation job](https://github.com/s3loy/orbitjob/actions/runs/46372455004/job/141699086372)
stopped at its Console prerequisite. The installation lifecycle and
installed Console checks did not start. The run produced no candidate
manifest. The formal release workflow runs the upgrade check with the published
v0.2.1 images.

## Local v0.3.0 candidate repair and qualification (2026-11-30)

These checks cover the `dev` working tree based on commit
`671941dc8beb09f7e6dd1ac9308b94311bddd10f`, including local Console, test and
documentation repairs. They do not represent an immutable released commit.

| Check | Local result |
|---|---|
| Backend quality and coverage | `make check` passed; all 51 gated packages were checked and the coverage gate passed, with the documented declaration-only exception. |
| PostgreSQL | All eight integration packages passed against the CI-pinned PostgreSQL 17 image in a disposable database server. |
| Helm and tooling | `make test-python`, `make helm-check` and the published migration check passed. The chart matches all 33 current migrations, including the six unchanged migrations from v0.2.1. |
| Command builds | All Go commands compiled for Linux amd64 and arm64 with CGO disabled. Component container image builds were not run during this local check. |
| Console | Generated contract, type, lint, unit, build and format checks passed; 530 unit tests and 505 HTTP-fixture Chromium tests passed. |
| Documentation | Both deployment bases passed the site build and link checks (625 current pages, 35 topics per language and 111 operations), the retained benchmark archive check, and 59 Chromium tests each. All 26 site script tests passed. |
| Vulnerability scan | Govulncheck v1.8.0 reported no reachable vulnerabilities for Linux amd64 and arm64. It reported three vulnerabilities in required modules with no detected call path. |

The local Docker resource preflight rejected the available memory (7.82 GiB,
below the 8-GiB minimum). The host filesystem also had about 18 GiB available,
below the documented 40-GiB backing-storage requirement. No pre-existing
cluster was modified to work around these limits. The dedicated current-source
installation lifecycle, installed Console suite, and upgrade from the
published v0.2.1 images were not started. Local compilation, rendered Helm
checks, integration tests and prior installed receipts do not establish
those three results. The exact release commit must pass the release workflow.

## Local kind control-plane timeouts under shared host load (2026-11-27)

Between 06:45 and 07:00 UTC, the LAN and onboarding kind clusters both
logged etcd requests taking longer than 20 seconds. At 06:54:58 UTC,
the clusters logged WAL syncs taking 16.9 and 16.3 seconds, respectively.
The LAN Kubernetes scheduler failed to renew its Lease at 06:59:15 UTC.
The controller manager reported a lost Lease at 07:03:52 UTC. The Console
and Kubernetes API requests timed out during the same investigation.

Eleven kind nodes shared one 10-vCPU OrbStack VM. One snapshot during
the investigation measured about 11 CPU cores of aggregate kind use.
The host backing volume had about 16 GiB free. The simultaneous etcd
and Lease failures show that the control planes were affected. The
observations do not isolate CPU contention from storage latency.

The earlier first-admin node and three desktop-fixes nodes were returned
to their recorded paused state. The desktop-fixes cluster had no Jobs or
active Job-owned Pods when checked. One successful Kubernetes `/readyz`
response was recorded in twelve probes before the pause, and none in
twelve probes with only the first-admin node paused. After pausing all
four retired nodes, LAN and onboarding each returned twelve successful
responses. Their median probe times were 101 ms and 95 ms, respectively.
A later Docker snapshot measured 1.09 CPU cores of aggregate kind use.
The restored local port-forwards returned HTTP 200 from both Console URLs
and both `/healthz` endpoints. The scheduler Leases were still stale at
the first successful readiness check because the static Pods had entered
kubelet restart backoff.

Both Lease queries timed out again in a later sample. The host reported
about 8.4 GiB of swap in use. The completed CLI-free installation was then
paused after confirming that it had no Jobs, no configured schedules, and
no local Console listener. In the next set of probes, both API servers
again returned twelve successful `/readyz` responses, with median probe
times of 77 ms for LAN and 81 ms for onboarding. Both LAN Leases renewed
throughout ten follow-up samples. The onboarding controller-manager Lease
also renewed, while its scheduler had reentered the kubelet's five-minute
restart backoff.

The onboarding scheduler reacquired its Lease at 07:20:44 UTC. In a final
49-second window, all nine queries in each cluster showed fresh scheduler
and controller-manager Leases with unchanged transition counts. Both Console and
health endpoints returned HTTP 200 again. This window verifies recovery of
the local control planes and browser entry paths. It does not establish
behavior under sustained shared-host load.

## Reusing retained log lines after an empty poll (2026-11-27)

An operator signed in to the LAN installation and opened the sealed archive
for Run #21, Attempt 2, with the **Command output** stage selected. Both
versions requested the same three empty continuation pages from the
installed archive. With the previous Console assets, Chromium split the
existing archive records into display lines three more times. With the
candidate assets, it reused the previously computed display lines in all
three cases. **Refresh output** fetched the archive from the beginning
and retained the selected output in both versions.

The candidate continues to apply the cursor and metadata from an empty
page, including changes to collection state or deletion permission. It
keeps the existing request cadence. Focused Chromium cases covered
stage filtering, retained links, lost archive access, reconnect, attempt
pagination and HTTP clipboard behavior. An empty response removed the
delete action while previously loaded records remained readable. TypeScript,
lint, formatting and the production Console build passed. This comparison
used local candidate assets with the installed service and did not change
the installed image.

## Finding scheduled executions in a mixed Run history (2026-11-27)

An operator signed in to the isolated LAN installation and opened **Runs**.
The first 20 rows included Manual, Check, Workflow, Function and Schedule
triggers. The installed summary reported 38 rows. Adding `trigger=Schedule`
to the list request returned HTTP 200 with the same mixed page. The
installed Console offered the phase and created-time filters.

The candidate list and summary repositories used the installed Admin
database role with read-only transactions. Both matched two Schedule
records in that workspace. A PostgreSQL integration test separately
verified that the predicate respects workspace scope and that pagination
applies only to the list. Focused Chromium coverage verified that the
trigger filter applies to both requests and stays in the address. It also
confirmed that a server advertising the filter only on its list cannot
produce an unfiltered view in response to a filtered address.

In the browser, candidate assets used the installed login and supplied the
candidate filter metadata and verified read-only results to the supported
path. Selecting **Started from → Schedule** showed Runs #23 and #22 and
the count of two. With the unmodified installed API contract, reopening
the filtered address displayed **Trigger filter unavailable**.

Earlier observations of the LAN Console and Kubernetes API timed out.
Later requests reached the same port-forward and installation. During the
timeouts, one Docker snapshot showed 11 kind containers consuming about
11 CPU cores in aggregate on a 10-vCPU VM. This records the concurrent
load for the observation window.

## Keeping the selected log stage when reopening a Run (2026-11-27)

An operator opened Run #21 using candidate Console assets backed by the
isolated LAN installation. Attempt 2 and **Command output** displayed one
stdout record. On reload, the Run retained Attempt 2 and reopened **All
stages**, so scheduling and container configuration returned to the output
view. The address contained the Attempt but no log stage.

The revised candidate retained **Command output** after reload. **Copy Run
link** preserved the stage, Attempt and workspace. A separately signed-in
authorized teammate opened the copied address and saw the same one-record
selection from the installed archive. Focused browser checks also verified
that **All stages** clears the stage from the address and preserves a
selected log line. No query text or log content was added to the address.

## Matching filtered log exports to their archive records (2026-11-27)

An operator opened Run #21 in the isolated LAN installation and selected
Attempt 2 and **Command output**. The installed archive returned HTTP 200.
Its stdout record at sequence 31 contained the marker
`isolated-retry-window` and the recorded time
`2026-11-27T00:10:02.274573755Z`. The installed Console's full export
contained the marker without a sequence or timestamp attached to it. The
previous candidate's filtered download identified the Attempt and stage at
the top of the file, and still omitted the record identity.

The updated candidate used the same installed archive. Its filtered file
marked **Record 31**, Attempt 2, stdout and the full timestamp above the
original text. The export ended with the completion marker. Focused
tests checked record boundaries for multiline output and missing terminal
newlines, two records with the same timestamp, the observed time label and
the existing full-download format. The exercise only read the archive.

## Checking the exact archive permission for a readable Run (2026-11-27)

A Viewer opened Run #21 in the isolated LAN installation. The Run returned
HTTP 200 and Failed. Its retained archive request for Attempt 2 returned
HTTP 403. The installed Console displayed a general permission message
without the archive action or the exact Run resource.

Candidate Console assets used the same installed API and showed
`instance:ReadLogs` on Run #21. **Check log permission** opened Account
with that action and the matching Run ARN. It sent no capability probe
until the Viewer selected **Check policy grant**. The installed identity
API returned HTTP 200 with a denied decision. **Return to previous page**
reopened Run #21 with Attempt 2 selected. The Run stayed readable and no
grant changed.

## Comparing one retained log timestamp across browser time zones (2026-11-27)

Two separately signed-in users opened Run #21 in the isolated LAN
installation. They selected Attempt 2 and **Command output**, then checked
the same stdout record at sequence 31. The installed archive returned
`2026-11-27T00:10:02.274573755Z` in both sessions. The browser set to UTC
showed only `00:10:02`. The Shanghai browser showed only `08:10:02`.
Neither row showed the date or time zone.

Candidate Console assets read the same two installed archive responses.
Both rows showed `Nov 27, 00:10:02 UTC`, matching the time basis used by
the recorded Attempt panel. The row retained the original timestamp in its
machine-readable value and tooltip. A focused Chromium test checked the
displayed UTC time and its full-precision timestamp. No Run, archive or
workspace setting changed.

## Copying only the selected Attempt output for a handoff (2026-11-27)

In the isolated LAN installation, an operator opened Run #21, selected
Attempt 2 and chose **Command output**. The installed archive returned HTTP
200. The selected stage displayed one stdout record. **Copy loaded output**
copied that record and text from 13 records in other stages. The operator
read the clipboard locally and did not send its contents.

With candidate Console assets and the same installed archive response,
**Copy filtered output** copied the one selected stdout record. None of the
previously matched non-command records appeared in the clipboard. A targeted
Chromium case also verified that copy is disabled for an empty stage and
while a changed search is waiting for results. After the search completed,
it copied the matching text. The existing unfiltered download still contained
the retained records from all stages. The separate non-localhost HTTP case
verified that the unfiltered copy fallback and refusal notice still work.

## Investigating a Check execution from Runs (2026-11-27)

A Viewer opened Run #28 in the isolated LAN installation. The exact Run
request returned HTTP 200 with trigger Check, phase Failed and revision
#2835. The installed Console treated the revision as a Job definition in a
second request to `/api/v1/jobs/2835`. That request returned HTTP 404.
The previous candidate also queried the current Job collection for the
Check source and displayed **A current Job is unavailable for this run**.
This Check execution has a probe revision and a Kubernetes Job for its
Attempt. It has no authored Job definition in the Jobs collection.

The revised Console displayed **Check execution** and offered **Execution
output** on the same installed Run. It issued neither Job definition
request. The installed API continued to report the original phase and
revision. The targeted browser check also covered an explicit refresh.

## Opening a Run number from a shift note (2026-11-27)

On the isolated LAN installation, an operator recorded **Run #21** in the
Default workspace for a second reviewer. The Viewer signed in separately and
opened **Runs** with phase **Succeeded**. The filtered list returned HTTP
200 and excluded #21. The page offered phase, time and pagination controls
only. The same Viewer could read `GET /api/v1/instances/21`. It returned HTTP
200, Failed and two Attempts.

With candidate Console assets and the same installed API, the Viewer
selected **Open by Run ID** from the filtered list. An invalid pasted value
produced an input error without a Run request. Entering `Run #21` opened
the recorded Run with the same phase and two Attempts. The address included
the active personal workspace. **Back to Runs** restored **Succeeded**.
No write request was sent to the Run or Job APIs. A targeted browser test
also checked the largest signed 64-bit ID and rejected the next value
before navigation.

## Following a failed Check result to its execution output (2026-11-27)

An operator opened **Checks → shift-http-recovery-1127 → Results → Result #7**
in the isolated LAN installation. The installed API returned HTTP 200,
Failed and an empty response payload. A separate authenticated read of
Run #28's sealed Attempt 1 archive returned one stderr line containing
`curl: (28)`. The result page offered no route to that execution. The
retained command output established a timeout for this attempt. The result
did not record an HTTP status.

The candidate repository used the installed Admin PostgreSQL role with
read-only transactions. It resolved Result #7 to Run #28, Check #3 and
projection #2835. A browser using candidate Console assets supplied the
verified reference to the installed result response. The signed-in operator
opened **Open execution Run #28**, selected **Execution output** and
**Attempt 1**, and read the timeout from the installed archive. **Back to
Check result** returned to Result #7, then **Back to Check results**
preserved the Failed filter. Another account using the original response
could still read the result. The link was omitted for that response.

Targeted HTTP tests exposed the reference for the exact Run grant and omitted
it for a missing grant, explicit denial, another Run, another tenant and a
group-bound credential. The installed Run, archive and Check were read
without changes. The browser exercised candidate rendering against the
installed service. The candidate authorization handler was tested separately.

## Reading the probe settings pinned by a failed Check result (2026-11-27)

An operator opened **Checks → shift-http-recovery-1127 → Results → Result #7**
on the isolated LAN installation. The result returned HTTP 200 and Failed.
The installed response contained no recorded HTTP payload or evaluation
details. The operator could read Expected status 200 in the current Check
configuration. The current Check was version 2.

The candidate repository read the real result with a read-only PostgreSQL
connection under the installed Admin role. It matched the result to its
retained Check execution by workspace, Check source, scheduled time and
occurrence identity. The execution pinned projection #2835, Check version 1,
with GET, expected status 200 and a five-second configured timeout.
Only the planned comparison was returned. The probe URL and command were
excluded from the result.

A Viewer opened the same result from the installed history using the
candidate Console. The browser used the installed Check and result API
responses and supplied only the comparison returned by the read-only
candidate lookup. **Recorded HTTP probe** identified version 1 and
revision #2835. **Response and evaluation** continued to report that no
response was recorded. A second session on the original API response showed
that the recorded settings were unavailable. No Check or result was changed.

## Investigating a Pod that could not be scheduled (2026-11-27)

An author prepared one manual-only shard definition through the installed
LAN Console with a 10 CPU request, one Attempt and a 240-second deadline.
An ordinary operator submitted it once and opened Run #38. The installed
Run and Attempt reported Running. The bounded log snapshot returned HTTP 200
and `starting`, with only the container start status. The owned Pending Pod
had `PodScheduled=False` and `Unschedulable`. Kubernetes reported insufficient
CPU on two nodes and an untolerated taint on the third.

The candidate Kubernetes log reader returned that condition from the live
owned Pod, using the recorded workspace, source, revision, Run and Job
identity. The candidate Console added the verified condition to the installed
snapshot response for the same Attempt. The operator opened **Check Pod
scheduling → Read logs** and read the reason and affected Pod. A second
ordinary account opened retained **Scheduling and preparation** on Run #38
and found the same scheduler cause in the unchanged installed archive API.
Focused Go tests covered the pending condition, a Pod already assigned to a
node, ownership rejection, and redaction in platform diagnostics.

After the deadline, Kubernetes recorded Job failure with
`DeadlineExceeded`. The installed ledger reported `ExecutionUnknown` and
`PodIdentityAmbiguous` on the original Attempt. The Pod was marked Failed
without an observed task-container exit. This is the existing evidence-gap
case described under [known issues](known-issues.md). The exercise retained
the original Job and Run evidence and made no replacement submission.

## Reopening a retained log line after a disconnected handoff (2026-11-27)

An operator opened **Run #21 → Execution output** in the isolated LAN
installation. The operator selected Attempt 2, waited for its archive
response and selected **Command output**. Selecting line 31.1 added
`#log-31-0` in the installed Console. On reload the fragment remained,
the stage selection reset and the browser opened the top of the Run.

The candidate Console linked to the same line with the execution,
workspace and Attempt in the address. The archive read used `after=30`,
`limit=1` and `attempt=2`. The unchanged installed Admin API returned
only sequence 31. The first account copied the line link after applying a
temporary local search. The copied address contained neither the search nor
the log text.

A second real account signed in using the copied address and reached the
same Run, Attempt and line. On reload, a controlled connection reset of
the exact-line request displayed its read error. **Try again** read the
same line from the installed archive. Opening a reference to a missing
sequence showed that the line was unavailable even when a later entry was
returned. Clearing the reference kept Attempt 2. Both accounts used the
installed archive responses, and the exercise changed no retained output.

## Reviewing a saved batch Job's resource requests (2026-11-27)

A Viewer opened **Jobs → lan-shard-00 → Definition** on the isolated LAN
installation to check the request for a shard before another batch. The
installed Job detail returned HTTP 200 for revision #2. Its container
projection carried the image, command, arguments and Pod retry limit. The
resource requirements were absent from that page and response.

A private read-only PostgreSQL query matched the active revision and
Succeeded Run #2 by workspace, revision ID and ScheduledJob source UID.
Both referenced the same saved definition. It requested 2 CPU, 96Mi memory
and 64Mi temporary storage. The limits were 2 CPU, 192Mi memory and 192Mi
temporary storage. An independent Kubernetes read confirmed the same
quantities on the installed ScheduledJob.

The candidate uses the normalized resource values in the Job read model
for both the active definition and the recorded definition of a Run.
The Viewer checked all six quantities from those two original entry
points. The browser used the installed APIs and supplied the verified
projection for the added fields. A second account opened the candidate
against the unmodified older Job response. The page reported that saved
quantities were unavailable. The candidate Admin projection was tested
separately using fixtures for distinct current and historical revisions
in private PostgreSQL and a legacy revision with no resources. No Job
was changed or started during the check.

## Handing off a burn alert and its recorded budget window (2026-11-27)

A monitoring operator opened **Alerts → Alert #3** on the isolated refactor
installation. The real alert reported a fast burn for Objective #2 at
11:43:12 UTC on November 26 and retained a reference to Budget window #2.
The installed page displayed the Objective link. That link opened the
current Budget tab, and the window identifier appeared only in the alert's
JSON. A read-only database join confirmed the alert, objective, workspace
and budget IDs, with a window of 10:43:12–11:43:12 UTC and 1 consumed
against 0.01 allowed.

In the candidate Console, the operator copied the alert link in Default.
A second real account opened it while working in another workspace. The
Console made no alert request before confirmation, then read Alert #3 from
the installed API after **Open Default**. The recipient followed **Budget
window #2**, which requested only that ID in the objective's history.
The browser used the installed history response and supplied the verified
record ID to exercise the exact display. It made no current Budget request.
**Back to Alert** preserved the shared workspace address. The installed API
returned HTTP 403 to a third account that lacked alert access.

The same history link against the unmodified older response produced
**Budget window unavailable**. That release omitted record IDs from the
history response. The Console displayed no substitute window. The candidate
Console was exercised against the existing API, and no SLO or alert was
changed.

## Inspecting the saved Job definition for a historical Run (2026-11-27)

An ordinary operator opened **Jobs → shift-delivery-audit-1127 → Runs → Run #15**
on the isolated LAN installation to explain an earlier failed execution. The
Run pinned revision #1331. The installed Console showed the revision number,
and the active Job API returned HTTP 404 for that superseded revision. A
read-only comparison against the installed database matched the Run's
workspace and Job source. Revision #1331 had a timeout of 120 seconds. Active
revision #1821 had a timeout of 121 seconds and different arguments.

The candidate Admin route was tested with Run access alone, a grant on the
current revision, a grant in another workspace, an explicit deny, and a grant
on the exact pinned revision. Only the last grant permitted the recorded
read. A missing definition preserved the Run response. An isolated
PostgreSQL check confirmed the superseded projection returned its own
timeout and arguments for the matching workspace and source. The ordinary
Job detail read continued to require an active revision.

A second real account signed in as a Viewer and opened the same Run from the
Job's history using the candidate Console. The browser read the installed
Job and Run APIs. For the opt-in request only, the browser supplied the
recorded definition from the verified database row to exercise the candidate
display. **Recorded Job definition** showed #1331 and 120 seconds. **Open
current job** showed #1821 and 121 seconds. The operator repeated the flow
using the unmodified installed API response. The dialog explained that a
readable definition was unavailable, and closing it returned to the same
Run. The candidate Admin route was verified separately and has not been
deployed to that installation.

## Checking a saved Job calendar before maintenance (2026-11-27)

An ordinary operator opened **Jobs → shift-maintenance-handoff-1127 →
Definition** on the isolated LAN installation. The installed API returned the
saved calendar `CRON_TZ=Etc/UTC 45,46 0 27 11 *` and the page displayed the
expression. Both source pause controls were off. The **Runs** tab listed the
earlier scheduled Runs #22 and #23, with no future calendar dates.

The candidate Admin read handler calculated the upcoming times for that exact
stored definition using the scheduler parser. After the November 27 occurrences
for 2026 had passed, the first returned time was November 27, 2027 at 00:45 UTC.
A second real account with Viewer access opened the same Definition. The
browser used the installed Job read and supplied only the calendar generated
by the candidate handler. It displayed the 2027 date in UTC in a browser set
to Asia/Shanghai. The Viewer used **Refresh schedule times** and a later
calculation timestamp appeared. The editor remained unavailable to that
account.

Focused API tests covered the opt-in saved calendar, the ordinary detail read,
a manual Job and an interval descriptor. Chromium checks covered the saved
read and the existing authoring preview. The exercise verified calendar
calculation and display. It did not start or wait for the next occurrence.
See [Review Jobs with configured schedules](tasks/manage-jobs.md#review-jobs-with-configured-schedules).

## Finding a Function invocation from a failed ledger Run (2026-11-27)

An ordinary operator opened **Run #33** from **Overview → Recent runs** in
the isolated LAN installation. The ledger identified a failed Function
execution with source `function-2`. The installed Run page had no link to
the invocation. The operator opened the Functions list, then
`shift-invoke-pause-1127` and its retained **Invocations** entry. The installed
invocation detail returned HTTP 200 and matched the full occurrence key
from Run #33 and Function ID 2.

The old installed OpenAPI did not declare the invocation occurrence filter.
A read with a different key returned the same history list, confirming that
the server ignored that parameter. The candidate Console used the existing
bounded receipt lookup for this compatibility path and matched the Function
and full occurrence key before opening a detail address.

A second ordinary account repeated the path from Overview, selected
**Find this invocation**, and reached the same failed invocation through real
history and detail requests to the installed API. Both returned HTTP 200.
**Back to Run** returned to Run #33. With a different key, the same installation
returned its history data but the candidate showed **No matching invocation**
and made no invocation detail request. The test changed no definitions and
submitted no executions. Three focused Chromium cases also covered the older
server and two existing receipt paths. See
[Manage and invoke a Function](tasks/functions-and-workflows.md#manage-and-invoke-a-function).

## Finding the execution Run from a recorded Function invocation (2026-11-27)

An ordinary operator opened the failed invocation `d9dbaa70…e3efa2` from
**Functions → shift-invoke-pause-1127 → Invocations** in the isolated LAN
installation. The invocation exposed its recorded outcome and retained log
controls. The installed Console and the initial candidate did not offer a
link to the corresponding Run and its Attempt in the common execution ledger.
The installed OpenAPI document declared the exact `/api/v1/instances`
filters. Direct reads with a different Function source or different complete
occurrence key returned HTTP 200 and no rows. Reading with the two recorded
values returned only failed Run #33. Its authorized detail showed Attempt 1.

With the updated production Console assets against the same installed API,
the operator selected **Find execution Run**. The request carried both exact
filters and a limit of two. The only returned row matched both identifiers.
**Open execution Run #33** opened the failed Run, and **Back to Invocation**
returned to the same UUID. A second ordinary account started from a copied
workspace-scoped invocation address, opened the same Run and returned with
the workspace query intact. Focused Chromium coverage verified that an
out-of-scope row, duplicate matches, an empty list and denied listing leave
the original invocation available without a Run link. The exercise submitted
no invocation or execution change. See
[Manage and invoke a Function](tasks/functions-and-workflows.md#manage-and-invoke-a-function).

## Finding a Check result from its execution Run (2026-11-27)

An ordinary operator in the isolated LAN installation opened **Run #37**
from **Overview → Recent runs**. The ledger showed a Check execution with
Attempt 1 failed and Attempt 2 succeeded. The installed detail gave no
Check result link. The operator separately opened the Check
`shift-cycle-readback-1127` and found **Result #8**. Its execution UUID matched
the recorder's derivation from Run #37's occurrence key, and both records
belonged to the same tenant. The result showed **Success** and had no
recorded HTTP response.

An independent real Viewer had permission to read Result #8 on the same
installed API. With candidate Console assets, the browser supplied the
verified Check result ID to the older instance response. The Viewer opened
Run #37 through Overview, selected Attempt 1, followed **Open Check result
#8** and received HTTP 200 from the installed results endpoint. **Back to
Run** restored Attempt 1. When the browser used the unchanged older response,
Run #37 and Attempt 1 remained readable.

A focused PostgreSQL test verified the exact tenant, Check and occurrence
match and covered a different Check, a missing result and an unfinished
Run. HTTP tests verified independent result-read authorization, including
an exact grant, another group, another tenant, another result and explicit
denial. The exercised installation supplied the retained records. The
candidate Admin code was tested separately. See
[Hand off evidence of recovery](tasks/checks-and-slos.md#hand-off-evidence-of-recovery).

## Opening one shared Check result from another workspace (2026-11-27)

A workspace administrator and an ordinary collaborator signed in to separate
browser contexts in the retained LAN installation. From the Results tab of
`shift-http-recovery-1127` in **Default**, the administrator opened failed
Result #7. The installed endpoint returned HTTP 200. The plain result address
contained the result ID. Opening it while the collaborator's **Run Evidence
Review 1127** workspace was active returned HTTP 404. Selecting **Default**
in **Account** and reopening the same address returned HTTP 200.

With candidate assets and the same installed API, **Copy Check result link**
retained the original result ID and added the workspace confirmed by the
response. The recipient opened the copied link from **Run Evidence Review
1127**. The page named both workspaces and sent no result request until the
recipient selected **Open Default**. The subsequent request used Default and
returned HTTP 200 for Result #7, with **Failed** and recorded time 01:12:01 UTC.
The existing **Back to Check results** entry remained present. Opening
**Account** and using **Return to previous page** retained the qualified
result address.

A separately signed-in Default-only Viewer opened a test address that named
the other real workspace. The page disclosed no destination name, offered no
workspace switch and sent no result request. A focused browser case verified
preservation of an unrelated query parameter. No workload or permission
changed. See [hand off evidence of
recovery](tasks/checks-and-slos.md#hand-off-evidence-of-recovery).

## Sharing Run evidence across workspaces (2026-11-27)

An ordinary operator in the isolated LAN installation opened the history of
`shift-deadline-handoff-1127` in **Default** and located Failed Run #32.
The installed Console offered a plain Run address without a workspace.
A separate operator also belonged to **Default**. They accepted a Viewer
invitation for the independent **Run Evidence Review 1127** workspace and
selected it in **Account**. Opening the sender's plain address then returned
HTTP 404 and **Run no longer available**, with the request scoped to the
review workspace.

With candidate Console assets and the same installed API, the sender
selected the retained output for Attempt 1 and chose **Copy Run link**. The
clipboard kept the exact Run ID, Attempt and source workspace. The recipient
opened that link in a second tab while reviewing Failed Runs in the review
workspace. The candidate named both workspaces, and no Run request occurred
before the recipient selected **Open Default**. The installed API then
returned HTTP 200 for Run #32 in **Default** and the page opened Attempt 1.
The first tab retained the review workspace and its Failed filter.

A third, Default-only account opened a test link that named the review
workspace. It received **Run link unavailable** without the workspace name
or a Run read. A focused Chromium case verified that a workspace-qualified
link keeps its Attempt and submits the detail request only after confirmation.
The exercise used an existing execution and its recorded evidence. See
[the handoff procedure](tasks/trigger-and-observe.md#use-the-console).

## Surfacing unconfirmed stops during shift handoff (2026-11-27)

An existing operator signed in to the isolated LAN installation to identify
Runs that needed attention at shift change. The installed **Overview**
reported 37 recorded Runs, 26 succeeded, nine failed and zero running for its
displayed 24-hour creation window. The operator opened **View all runs**. Its
summary also showed one **Canceled** and one **Stop unconfirmed** Run, both
created within that window. Selecting **Stop unconfirmed** in **Runs**
returned Run #14, `shift-input-audit-1127`, created on November 26 at
20:56:55 UTC. The installed Overview had omitted both phase counts.

The candidate Console used the same account and installed API. In a new
24-hour window containing the same records, **Stop unconfirmed** appeared with
one recorded Run. Selecting it sent the same inclusive and exclusive time
bounds as the Overview summary, with phase `CancelUnknown`. The list returned
only Run #14. Opening it returned HTTP 200 and still showed **Stop
unconfirmed**. The candidate also displayed a separate count for **Canceled**.
Focused Chromium checks verified the phase, both time bounds and the absence
of zero-count secondary states. The original review used read requests and
did not retry or cancel the recorded Run. See
[Review the shift in Overview](tasks/trigger-and-observe.md#review-the-shift-in-overview).

## Reviewing recorded waiting states in Runs at shift handoff (2026-11-27)

An ordinary operator signed in to the isolated LAN installation to determine
which recorded work was pending, preparing its next Attempt, or waiting to
retry. From **Runs**, the unfiltered summary showed 37 recorded Runs and listed
only the phases with nonzero counts. The operator selected **Pending**,
**Preparing attempt**, and **Retry waiting** separately. Each returned HTTP 200
with no matching records. A production Console build from before the change
omitted the same three counts against the installed API.

With the candidate Console assets and the same installed API, **All phases**
showed a count of zero for each of the three states under **Waiting states in
the Run ledger**. The operator applied the UTC creation window from November 26
18:00 to November 27 03:00 and selected **Preparing attempt: 0**. The list and
summary both sent phase `CreatingAttempt` with the same inclusive start and
exclusive end, returned HTTP 200, and reported zero records. Browser Back and
reload restored the unfiltered phase and the same window. A second ordinary
workspace account reopened the same window and independently read the three
zero counts. The browser used real read responses and made no workload
changes. Zero applies to the ledger in the selected scope. An accepted request
can still await its first ledger record and can be followed from its receipt.
A focused Chromium check also verified that the phase link preserves a source
UID and occurrence key. See
[Review the shift in Overview](tasks/trigger-and-observe.md#review-the-shift-in-overview).

## Returning to a shared Check result after reviewing Account (2026-11-27)

A workspace administrator in the isolated LAN installation opened
`shift-cycle-readback-1127` and selected **Result #8**. A Viewer opened the
shared result address in a fresh browser context. Signing in returned HTTP
200 and opened that same result. The Viewer then opened **Account** to
verify the **Default** workspace and role. The earlier Console offered
**Open workspace** from Account, which led to **Overview** without an
explicit return to the assigned result.

The candidate Console repeated the first sign-in against the same installed
API. From Result #8, the Viewer opened **Account**, confirmed the role and
selected **Return to previous page**. The original result reopened.
Refreshing it returned HTTP 200 and **Success**, recorded on November 27
at 02:41:13 UTC.

The administrator repeated the Account visit, then explicitly selected the
existing **Run Evidence Review 1127** workspace. The Console opened
**Overview** in the selected workspace. It issued no read of the previous
result during that switch. Account in the new workspace and a separately
opened Account bookmark showed no previous-page link. A focused Chromium
check also preserved the original page's search query. There were no
workload or permission writes. See
[Sign in and choose a workspace](accounts.md#sign-in-and-choose-a-workspace).

## Signing out two workspace tabs of the same browser (2026-11-27)

A returning collaborator signed in to the retained LAN installation. The
account had an Operator membership in **Default** and a Viewer membership in
**Run Evidence Review 1127**. In two tabs of the same Chromium context,
the collaborator selected those workspaces separately. Reloading each tab
preserved its workspace. The Default tab opened
`shift-maintenance-handoff-1127`. The other tab opened **Account** in the
review workspace.

On the installed Console and on the prior current-source assets, **Sign out**
returned HTTP 204 in the review tab. A session read returned HTTP 200 with
`authenticated: false`, but the Default tab kept displaying the previous
Job without a new login. The account and workspace grants had not changed.

With the candidate assets and the same installed Admin API, a second run of
the flow observed HTTP 204 for sign-out and a new HTTP 200 unauthenticated
session response in the Default tab. That tab hid the Job and reached
**Sign in to OrbitJob** without a reload. A third tab, in a separate Chromium
context signed in with the same account, refreshed Jobs at HTTP 200 and stayed
signed in. The member signed in again in the cleared tab. The new login and
the original Default Job both returned HTTP 200. No workload or grant was
changed.

Focused browser checks also covered a delayed sign-out notification when
the current session had already been renewed and a 503 while rechecking the
cookie. The latter cleared the old account view and displayed the recovery
error. See [review and end browser
sessions](accounts.md#review-and-end-browser-sessions).

## Handing off a denied Job execution-control permission (2026-11-27)

A workspace Operator and a workspace administrator signed in separately to
the retained LAN installation. Both opened the active
`shift-maintenance-handoff-1127` Job revision #2510 in **Default**. Both
execution-control reads returned HTTP 200 with the schedule unpaused and no
source tombstone. The Operator saw **Read access** and disabled controls.
The administrator had the ability to change controls. The Operator's generic
permission checker opened with a blank resource field.

The two users checked the same `job:ManageExecution` action on the revision's
ARN. Both policy queries returned HTTP 200. The Operator's decision was
denied and the administrator's was allowed. A read-only query of the installed
ledger confirmed that the revision was active and had no resource-group
assignment. The HTTP handler test verified that the new response identifies
the actual grouped ARN when the resolved source belongs to a resource group.

With candidate browser assets, only the new permission reference was added
to the installed service's real controls response for this known revision.
The Operator selected **Check change permission** and found the existing
Account form prefilled. No management permission query was sent until
**Check policy grant**. The original identity endpoint confirmed the denial.
**Copy permission check** returned exactly the workspace ID, action, resource
and decision. **Return to previous page** opened the same Job. The
administrator's controls remained available. The exercise did not write
controls, workloads or permissions, and did not deploy a new Admin service.
See [check a specific permission](accounts.md#check-a-specific-permission).

## Keeping a permission decision tied to the signed-in account (2026-11-27)

Two tabs in one fresh Chromium context opened the retained LAN installation's
sign-in page before either authenticated. The first tab signed in as a
Viewer and checked `workflow:Trigger` for Workflow revision #31. The installed
identity endpoint returned HTTP 200 and denied the action. The second tab
signed in as a workspace administrator. Both sign-ins returned HTTP 200.
With the earlier current-source Console, the first tab retained the Viewer
role in **Account** while a repeat permission check returned **Allowed by
policy** for the administrator. A separate membership directory read from
that same tab changed from HTTP 403 to HTTP 200. The browser session had
changed even though the old page still represented the Viewer.

The candidate Console rechecked the session after the second successful
sign-in. The first tab displayed the confirmed Administrator role and
removed the previous decision and its copy action. It did not check the
permission again until explicitly requested. A new check returned HTTP 200
and **Allowed by policy** for the administrator. The same check in a separate
Chromium context still returned HTTP 200 and **Denied by policy** for the
Viewer. No protected resource changed.

The test also used a candidate first tab and an older second tab without
sign-in notifications. The older tab changed the browser's account. When
the first tab submitted a new check, the installed API returned an allowance
for the administrator. The candidate withheld that result and rechecked
the account. The monitored page never displayed the allowance with the
previous Viewer identity. Focused browser tests covered this guard, an
identity mismatch during workspace verification, and the existing browser
sign-out behavior. See [review and end browser
sessions](accounts.md#review-and-end-browser-sessions).

## Checking a Workflow grant from another workspace (2026-11-27)

A workspace administrator opened the existing `lan-agent-pipeline` Workflow
revision #31 in **Default** on the retained LAN installation. The recipient
held an Operator membership in Default and a Viewer membership in **Run
Evidence Review 1127**. From the review workspace, the recipient entered
`workflow:Get` and the exact Default Workflow ARN in **Account → Check a
permission**. The installed version and the previous current-source build
each returned HTTP 400 for the capability input. The same account submitted
the same action and ARN after selecting Default and received HTTP 200 and
**Allowed by policy**.

With the candidate Console and the unchanged installed API, entering that
ARN identified Default from the recipient's current account memberships.
**Switch to Default** changed the workspace and kept the two fields in
Account. There was no capability request before the switch or from the
switch itself. **Check policy grant** sent the original pair in the correct
workspace and the installed API returned HTTP 200 with **Allowed by policy**.
The user then read the exact Workflow at HTTP 200. No workload or access
policy changed.

A separately signed-in Default-only Viewer entered an ARN for the existing
review workspace. The form provided no destination name, no switch control
and no capability request. A focused browser test also checked input
retention with an immediate workspace response and preserved submission of
explicit management collection probes. See
[check a specific permission](accounts.md#check-a-specific-permission).

## Checking exact permissions during a shift handoff (2026-11-27)

An existing workspace administrator and an ordinary Operator signed in
separately to the isolated LAN installation. The administrator confirmed the
member's active Operator role in **Accounts**, then prepared the existing
`shift-delivery-audit-1127` Job for review. The Operator checked the active
**Default** workspace and ID in **Account**.

On the earlier Console, **Check a permission** returned HTTP 200 and Allow
for `job:Trigger` on the active Job revision. Changing the form to
`job:Apply` and the definition ARN left the previous Allow visible under
the edited inputs. Submitting the new pair returned HTTP 200 and Deny.

With the candidate Console and the same installed API, changing just the
resource cleared the earlier result immediately. Changing the action left
the form ready for a new check. Both later results displayed the exact
checked ARN. An explicit repeat of the Apply probe submitted a new read
and returned the same Deny.

The administrator copied the Job link. The ordinary member opened its
configuration at HTTP 200 and verified **Manual only**. The member could
open **Trigger** and exit using **Keep reviewing**. The edit entry was
absent. The handoff sent no workload or permission writes. In a focused
Chromium check, the old probe completed after a workspace switch and did
not appear in the new workspace. See
[Check a specific permission](accounts.md#check-a-specific-permission).

## Reviewing a workspace API key during offboarding (2026-11-27)

An existing administrator and an existing Operator signed in separately to
the retained LAN installation. The authenticated identity reported both
installation administrator status and an explicit Default workspace
administrator membership for the first account. The administrator found the
active member in **Accounts** and opened **API keys** for **Default**. The
installed endpoint returned one active key and three revoked keys. The old
inventory showed the active key's state without its saved authorization
bindings. The Operator's workspace key and policy list requests both returned
HTTP 403.

A read-only query under the installed PostgreSQL `orbitjob_admin` role
returned the active key's `AdministratorAccess` binding and no permission
boundary or resource group. Executing the same query with another existing
tenant as the transaction scope returned no Default records. The active key
had no retained per-key issuance event. Three revoked keys each had creation
and revocation events. Their persisted `created_by` values held the
workspace ID. These records cannot establish who operates the active caller.

The candidate assets kept the real browser sessions and installed policy
directory. For this check, the key list response was augmented only with the
active row's saved references from the read-only PostgreSQL query. **Review
access** showed the attached policy and both restriction fields. Expanding
`AdministratorAccess` loaded the document from the caller's existing
authorized policy directory. Closing the dialog returned to the same key row.
The Operator still saw the inventory denial. The test did not deploy a new
Admin service or write a key, account or workload. Focused tests also covered
other-group references, denied policy reads and compatibility with absent
access data. See [review workspace keys during
offboarding](tasks/manage-access.md#review-workspace-keys-during-offboarding).

## Tracing a member's saved policies during a Job handoff (2026-11-27)

An existing workspace administrator and an existing Operator signed in
separately to the isolated LAN installation. The Operator opened
`shift-maintenance-handoff-1127` in **Jobs**. The administrator located the
Operator under **Administration → Accounts → Members of Default**. The
member's row showed two policy names. To review the documents, the
administrator opened **Policies** and located the two rows again.

The saved **JobOperator** policy included `job:Trigger`. **LAN named workload
author** included `job:Apply` on two named Job definitions. Neither definition
was the selected maintenance Job. In **Account → Check a permission**, the
Operator checked `job:Trigger` for Job revision #2510. The identity endpoint
returned HTTP 200 and allowed it. A separate `job:Apply` check for the Job's
`lan-batch/shift-maintenance-handoff-1127` definition returned HTTP 200 and
denied it.

The candidate Console used the same installed Admin API. The member directory
and policy directory returned HTTP 200. Selecting either named policy from
the member row displayed the same saved document as **Policies**. Closing the
document returned focus to the corresponding policy on that row. The
Operator repeated both exact checks with the same decisions. Neither session
sent a workload or access write. A focused browser test covered an unavailable
binding and the workspace-scoped directory request. See
[add a Console member](tasks/manage-access.md#add-a-console-member).

## Merging changes from two ordinary Job authors (2026-11-27)

An ordinary author saved `onboarding-work/afternoon-joint-review-1127` in
the isolated onboarding installation. The initial check and save each
returned HTTP 200. A separate temporary author received definition read
and apply access to that Job. It remained **Manual only** throughout the
review.

After the first save, the first author reopened **Edit definition** from
the saved Job within the original browser tab. The editor retained the
receipt's resource version. The second author read a newer resource version
of the same UID and configuration. The original tab received a temporary
authentication error on one check and then HTTP 409 on the next check with
the older precondition. No collaboration write had occurred. The first
author opened the editor in a fresh tab and read the second author's
starting resource version.

Both authors checked their separate changes against that version. The first
author changed the script and saved it at HTTP 200. The other author's
confirmation of the older draft returned HTTP 409. **Merge changes**
preserved the first author's script and the second author's 90-second
timeout. The second author selected **Use merged draft**, checked it at
HTTP 200 and confirmed a save at HTTP 200. An independent definition GET
returned HTTP 200 and read back both fields and the manual mode.

With the candidate Console, the second author reopened the accepted save's
editor in the same browser tab. The definition GET returned HTTP 200, the
same saved configuration and a newer resource version. The first subsequent
dry-run used that version and returned HTTP 200. The earlier author also
reopened their receipt after the other author changed the live spec. That
editor displayed the changed configuration for review and retained the
earlier values. Reloading the original unsubmitted editor preserved its
local script and timeout without reading a replacement definition. The
candidate checks submitted no additional saves or triggers.

The focused projection and acknowledged-receipt Chromium checks passed.
The separate lost-response fixture failed at the same `Name` locator after
following **Create a job** on both pre-change production assets and the
candidate source. See [Update a definition](tasks/manage-jobs.md#update-a-definition).

## Distinguishing manual and scheduled Jobs at handoff (2026-11-27)

Two ordinary workspace members used separate browser sessions in the isolated
LAN installation. Both reached `shift-delivery-audit-1127` from **Jobs** and
opened **Definition**. The recorded definition had an empty schedule and a
121-second timeout. Both opened Run #20 from **Runs**. The installed API
returned HTTP 200 and **Succeeded** for the prior manual run, recorded on
November 26 at 23:52:28 UTC.

The earlier Console displayed the same **Pause schedule** description for
that manual Job and for the scheduled `shift-maintenance-handoff-1127` Job.
The installed controls endpoint returned HTTP 200 for both definitions.
Schedule pause and task pause were both off, with read access to the controls.
The scheduled comparison returned the saved
`CRON_TZ=Etc/UTC 45,46 0 27 11 *` expression.

The candidate Console used the same installation. Both members saw the
manual-only note in **Execution controls** for the first Job. Both could
open its permitted **Trigger** confirmation and return using **Keep
reviewing**. The scheduled comparison retained the scheduled control
description and saved cron expression. The exercise sent no workload write
requests. Two focused Chromium regressions checked existing control-save
recovery and the scheduled-maintenance return path. See
[Pause one Job’s schedule for maintenance](tasks/manage-jobs.md#pause-one-jobs-schedule-for-maintenance).

## Finding scheduled Jobs before maintenance (2026-11-27)

A workspace administrator signed in to the isolated LAN installation and
opened **Jobs** to identify definitions to review before a maintenance window
without changing them. The installed Console showed schedule and run mode in
each row, with filters for name and namespace. The administrator inspected two
pages. The first contained 20 Jobs and one configured schedule. The second
contained one Job without a schedule. **Definition** showed the matching Job's
cron expression. Workflows and Checks exposed their own schedules on their
separate pages. No definitions or Runs changed during the review.

The candidate Console added **Schedule → With schedule** to the same **Jobs**
entry. With the installed account and its authorized Job rows, a controlled
listing response exercised selection from page two. The request retained the
`lan-batch` namespace, reset to offset zero and returned the matching Job.
Reload reapplied the selection. A focused Chromium fixture also covered a
suspended scheduled Job and an older server that omits schedule filtering.

The candidate PostgreSQL repository independently verified that both schedule
predicates apply before pagination, retain suspended definitions with a schedule
and exclude entries from other namespaces and workspaces. The browser replay
used the installed inventory with a controlled list response. The installed
Admin API was left on its existing build. See
[Review Jobs with configured schedules](tasks/manage-jobs.md#review-jobs-with-configured-schedules).

## Handing off reusable Function configuration (2026-11-27)

Two ordinary members signed in separately to the isolated LAN installation.
From **Functions**, both opened the **Configuration** tab of
`shift-function-revision-1127` in **Default**. Each definition read returned
HTTP 200. The saved definition and active execution were both version 2.
Both accounts received `allowed: false` for `function:Create`.

The earlier Console showed the full API record under **Definition fields**.
That record included the Function ID, workspace, resource group, saved and
active version metadata, and timestamps. The page had no action to copy the
editable definition fields as their own payload.

With the candidate Console and the same configured Function, the first
member selected **Copy configuration JSON**. The second browser context read
the same clipboard text and independently opened the saved definition.
The JSON matched the Function's saved command, arguments, image, runtime
limits and retention settings. Its top-level keys belonged to the editable
Function definition request. A controlled browser with clipboard access
disabled received the same JSON in a read-only field. The exercise sent
no creation, update or invocation requests. Focused Chromium checks covered
the copied field set and existing edit access. See
[Manage and invoke a Function](tasks/functions-and-workflows.md#manage-and-invoke-a-function).

## Reviewing a Function with read-only access (2026-11-27)

A temporary workspace member opened the paused
`finance-intake-count-1127` definition in the isolated onboarding installation.
The definition returned HTTP 200. The installed capability endpoint returned
`allowed: false` for `function:Update` on the Function's persisted group and
ID. The earlier Console build still offered **Edit function**. Clicking it
opened the editor and returned HTTP 200 from the underlying definition read.
The reviewer did not submit a write.

The candidate Console connected to the same installed API. The reviewer could
still inspect **Configuration**. The detail omitted **Edit function**. Opening
the editor URL directly showed **Function update access required** and offered
**View saved configuration**. A workspace administrator received Allow for
the same Function and could open the editor. Focused Chromium checks also
covered a server returning no matching capability decision, and verified that
the existing editor remained available under that response. After a confirmed
denial, a refresh that returned HTTP 503 kept **Edit function** unavailable.
See
[Manage and invoke a Function](tasks/functions-and-workflows.md#manage-and-invoke-a-function).

## Sharing a Function with a group-limited reviewer (2026-11-27)

In the isolated onboarding installation, the workspace administrator used
**Administration → Resource groups** to create two independent groups. The
Console offered **Open Checks** in both rows. Neither row offered a
Functions list. Group-scoped provisioning credentials created one paused
Function per group through the installed API. Both writes returned HTTP
201 and both credentials were then revoked.

A separate temporary member received `function:Get` for
`finance-intake-count-1127` and `function:List` within its group. The Intake
definition returned HTTP 200. The ordinary Functions list, a request with the
Intake `resource_group_id` query parameter, and the other group's Reports
definition each returned HTTP 403. This confirms the installed browse
limitation with a real account. No Function was invoked. See
[Group-filtered browse links cover Checks](known-issues.md#group-filtered-browse-links-cover-checks).

## Opening a Workflow Run with parent-only evidence access (2026-11-27)

In the isolated onboarding installation, a regular author saved
`handoff-roster-evidence-1127` through the Console, with automatic starts
suspended. The author submitted one manual request and opened Workflow Run #2
from its receipt. The parent and the recorded `snapshot` step Run #6 each
returned HTTP 200 for that author.

A second person joined through the installation's invitation flow in a separate
browser context. Their custom policy granted `workflow:Get` only for the
tested Workflow. Opening the address with `snapshot` selected returned HTTP
200. The initial Console build displayed links to step Run #6 in the task
and the recorded steps table. Selecting the link returned HTTP 403 from the
installed step Run endpoint.

The candidate Console used the same installation and both accounts. The
reviewer could still read the pinned task, the recorded child number, phase,
and Attempt count. Both step links became **Run read access required** for
the reviewer. Directly reopening the step address still returned HTTP 403.
The regular author retained both links. Between observations the recorded Run
reached **Canceled** and the dependent `verify` task was recorded as skipped.
The verification covered read access and recorded evidence; it did not check
log content or trigger a replacement Run. A focused browser fixture also
verified that a single exact capability probe controlled both appearances of
the denied step while a separate allowed step kept its links. See
[Share recorded Workflow evidence](tasks/functions-and-workflows.md#share-recorded-workflow-evidence).

## Recovering a Check creation after reloading without its response (2026-11-27)

In the isolated LAN installation, an authorized account started from the
paused Checks list with a search for a previous check. It created an independent
annual-schedule Check. The installed server returned HTTP 201 for Check #4.
The test browser dropped that response. The installed drawer showed the
unconfirmed submission until reload. Reopening **New check** after reload
showed an empty, enabled form while Check #4 already existed.

With the candidate Console using the same Admin API, the account submitted a
different annual-schedule Check. The server returned HTTP 201 for Check #5.
The browser reloaded while that response was withheld. **New check** reopened
with the submitted name and confirmation unavailable. **Find submitted name**
searched the same workspace, removed the earlier paused filter and returned
the link for Check #5. Opening it returned HTTP 200 and the expected annual
schedule. The candidate flow sent one creation request. Discarding the local
unconfirmed state after readback re-enabled the form, and Check #5 remained in
the collection. Both checks targeted the existing in-cluster health endpoint.
Their next scheduled probe was January 1, 2027 at 03:00 UTC. This exercise
covered creation readback. See the
[unconfirmed creation procedure](tasks/checks-and-slos.md#recover-an-unconfirmed-creation).

## Retaining a Kubernetes Job failure after its Pod is gone (2026-11-27)

A regular operator reopened the only finished invocation of
`shift-invoke-pause-1127` in the isolated LAN installation. The installed
Function history showed **Failed**. Its retained **Exit result** recorded
container exit code 0. **Read logs** returned HTTP 200 with state `absent`
and reported that the original Job was no longer retained. The Job event
captured during the earlier execution reported `DeadlineExceeded`. A scoped
read of the installed ledger still identified Attempt 1 and its Job binding.

The current archive observer used the final Attempt's ledger binding to read
the original Job while present in a controlled replay. It retained the final
Job condition alongside the container exit and read both from a sealed archive
after simulated Job removal and archive restart. A provisional `FailureTarget`,
a reused Job name with another UID and an absent Job each yielded no new
failure event. The archived event remained bound to the ledger's final Attempt
when the watched JobRun status lagged.

The browser replay combined the candidate's retained event with the same
authorized installed archive page. The installed GET returned HTTP 200. **Exit
result** displayed the original exit code 0 and `Kubernetes Job failed:
DeadlineExceeded` together. The retained installation used its original
archive service throughout. See
[Inspect output in the Console](tasks/read-logs.md#inspect-output-in-the-console).

## Checking a Function paused during an invocation handoff (2026-11-27)

An author saved `shift-invoke-pause-1127` in the isolated LAN installation.
The executable used the cached BusyBox digest and printed two local markers.
One invocation of version 1 was accepted (HTTP 201) at 02:23:39 UTC. A second
account had already opened the confirmation for version 1. The author saved
paused version 2 at 02:23:47 UTC. The stale confirmation returned HTTP 409
with field `status`. The installed dialog showed that the Function was paused
and directed the caller to close the dialog and refresh.

For the current Console retest, the author resumed the disposable Function
to version 3, the second account reviewed it, and the author saved paused
version 4. The stale request again returned HTTP 409. **Read current
definition** returned HTTP 200 with paused version 4. The confirmation
remained unavailable, and closing the dialog showed the updated paused state
on the detail page. The candidate dialog sent one rejected invocation request
and read the definition without submitting a replacement invocation.

The original accepted invocation remained in history as the only terminal
record. Its task container started at 02:23:50 UTC and exited 0 at 02:24:28.
The owned Kubernetes Job had a 120-second active deadline and reported
`Failed/DeadlineExceeded` at 02:25:53 UTC. The Console showed its
terminal outcome as **Failed**. This establishes the readback of the prior
invocation and the separate Job condition. The installed attempt snapshot
returned HTTP 200 with ready container output and an empty reason while
the Pod was retained. The cause of the delayed Job condition remains unverified.

A targeted reader test checked that an authorized ready snapshot carries
both text and the verified final Job failure. The old Job had been removed
by the time the candidate reader queried the original ledger locator. A
controlled browser replay paired the previously captured container output and
the Job event from the same execution after the installed API authorized the
snapshot read. The candidate Function result opened **Container logs and Job
evidence** and showed both the synthetic output markers and `DeadlineExceeded`.
See
[Manage and invoke a Function](tasks/functions-and-workflows.md#manage-and-invoke-a-function).

## Handing off a reused Job after a denied cluster check (2026-11-27)

An ordinary operator in the isolated LAN installation opened **Jobs → Create a
job** and reused `lan-batch/shift-maintenance-handoff-1127`. The resulting
draft had the destination `lan-batch/shift-maintenance-handoff-1127-copy`,
with an empty schedule. **Check against cluster** sent a dry-run request.
The installed API returned HTTP 403. The installed Console reported a
general permission error and gave no route from review to draft export.

With current Console assets against the same Admin API, the denial identified
`job:Apply` and the exact workspace and Job destination. **Open draft YAML**
opened the retained draft, and its downloaded YAML matched the generated
text. Reloading the same tab preserved both the YAML and the selected tab.

A second authorized account signed in separately and imported that file
through **Advanced YAML**. Its cluster check returned HTTP 200 and
`validated`. The admitted configuration kept manual scheduling and the
same command and argument arrays. A scoped Kubernetes read confirmed the
new ScheduledJob had not been created. The exercise ended at the dry run.
See [Reuse a saved Job for manual work](tasks/manage-jobs.md#reuse-a-saved-job-for-manual-work).

## Handing off a filtered retained log export (2026-11-27)

An operator reopened failed Run #21 for `shift-retry-window-1127` in the
isolated LAN installation after both Attempts ended. The installed Console
downloaded the full retained export, which contained records for both
Attempts. The candidate Console, using the same installation's Admin API,
also offered **Download filtered logs**. With Attempt 2 and **Command
output** selected, the candidate file identified the Run and ended with the
export marker. The file gave the recipient neither filter value.

With the updated Console assets, the same download recorded `Export scope:
filtered retained output`, `Attempt: 2` and `Stage: Command output`. The
archive request returned HTTP 200 with `attempt=2`. A separate **Download
logs** request returned HTTP 200 without an Attempt filter. Its file named
the full retained scope and contained 16 event records for Attempt 1 and 14
for Attempt 2. Both downloads ended with the retained export marker. A third
download used a synthetic search term. It recorded that the search was
applied and completed without including the search term in the file. See
[Inspect output in the Console](tasks/read-logs.md#inspect-output-in-the-console).

## Reading when a new indicator starts measuring (2026-11-27)

On the isolated LAN installation, an administrator opened the paused
`shift-http-recovery-1127` Check. Its history still included Success #6 and
the later Failed #7. From **Create indicator**, the administrator created an
availability SLI for `check-3`, then a 99% objective with a 24-hour rolling
window. Both creates returned HTTP 201. The Check remained paused.

The objective initially showed **No budget recorded**. A later read showed
**Coverage not established** and the installed API returned `unevaluated`.
The installed response omitted the evaluation reason and the indicator's
measurement start. The stored configuration began at
`2026-11-27T01:30:08.397983Z`, after the retained Check results. The first
observed budget evaluation recorded `source_inactive` at
`2026-11-27T01:32:32.109959Z`.

The current read models retrieved the indicator and budgets from that same
PostgreSQL installation through the read repositories in a read-only session.
The current Console, checked with those fields paired to the matching real
API responses, showed **Measurement starts**, **Evaluated**, and the inactive
source explanation in **Budget** and **History**. The installed release was
left in place for this check. See
[Read the budget and alerts](tasks/checks-and-slos.md#read-the-budget-and-alerts).

## Reusing a saved Workflow definition as a new draft (2026-11-27)

An ordinary author signed in to the isolated onboarding installation, opened
`reconcile-transaction-rollup` and inspected its task graph. The installed
definition view exposed the projected fields. Its edit view exposed the saved
spec as JSON, while the separate creation page imported a YAML manifest.

Current Console assets loaded over the same Admin API exported the saved
definition through **Advanced spec JSON → Copy saved YAML**. The manifest
retained the two Job references, their dependency and the condition, with the
saved timeout of 120 seconds. The editor's unsaved change to 157 seconds stayed
in the draft. The exported metadata held only the name and namespace. When
clipboard access was withheld in a controlled browser check, the same saved
manifest appeared in selectable text.

A separate workspace administrator imported the manifest under a different
draft name in the same mapped execution namespace. **Check against cluster**
returned HTTP 200. Replacing one reference with an absent Job returned HTTP 400
and named that Job. The original definition was read without a write and the
recipient issued only dry-run definition requests. This exercised the draft
handoff in one authorized namespace. The
[reuse procedure](tasks/functions-and-workflows.md#reuse-a-saved-workflow-definition)
requires the recipient to check the namespace and Job references when adapting
the manifest for another environment.

## Handing an existing Run to read-only automation (2026-11-27)

An installation administrator signed in to the retained LAN installation and
used **Administration → Policies** to create a policy with `instance:Get` and
`instance:ReadLogs` on `instance/15`. The administrator issued a named API key
with that policy. A separate caller used the key without a browser session.

The earlier API guide led the caller through listing and triggering before
it exposed the direct Run read. The actual key read Run #15 and its single
Attempt with HTTP 200 and read the sealed archive with exit code 3. Listing
Jobs, listing Runs, and reading the unrelated Run #20 each returned HTTP 403.
One intervening CLI read of Run #15 returned HTTP 503 `SERVICE_UNAVAILABLE`.
The response identified permission loading as temporarily unavailable.
Repeating the same GET returned **Failed** and one Attempt. The exercise
did not identify the underlying store error or request a workload mutation.
After the administrator revoked the test key, the same GET returned HTTP 401.

The [direct read procedure](tasks/call-api.md#read-a-run-by-id) starts from
the received Console URL and workspace ID and uses the original ledger ID.
It keeps archive access separate from the Run read and covers the bounded
retry of an unavailable read. A middleware test with a valid key and an
unavailable policy loader reproduces the 503. The updated response includes
`Retry-After: 1` while still rejecting the request. The existing installation
was not changed for this controlled check.

## Reviewing a saved Indicator without management grants (2026-11-27)

A workspace administrator followed SLI #1 from
`shift-availability-objective-1127` in the retained LAN installation. A
separately signed-in Viewer in **Default** opened the same Indicator address.
Both detail reads returned HTTP 200. The installed Console and the previous
current-source Console offered **Create objective** and **Delete** to the
Viewer. A read-only database query confirmed SLI #1 was ungrouped and had
not been deleted. The exact live identity probes allowed the Viewer to read
the Indicator and denied its deletion and SLO creation. The administrator's
corresponding probes allowed all three actions.

With the candidate assets and the unchanged installed API, the Viewer could
read **Indicator settings** and neither management action was shown. When
the older Admin response omitted `can_delete`, the administrator could still
read the Indicator and see **Create objective**, but did not see **Delete**.
For the authorized browser check, only the verified deletion capability was
added to that Indicator's real response. The administrator then opened the
existing deletion confirmation and closed it. Neither browser sent a
resource write.

The HTTP tests exercised a grouped Indicator with an exact deletion grant,
a grant for another group or record, and an explicit denial. A focused
browser test verified that creation and deletion were independent and that
the older detail response remained readable. The new Admin code was not
deployed in this exercise. See [change or remove monitoring
resources](tasks/checks-and-slos.md#change-or-remove-monitoring-resources).

## Handing one Objective budget to a headless reader (2026-11-27)

A workspace administrator signed in to the retained LAN installation and
opened `shift-availability-objective-1127` (Objective #1) under **SLOs**.
The Budget page reported **Coverage not established**. In **Administration
→ Policies**, the administrator reviewed a policy with only `slo:GetBudget`
on `orbitjob:self:*:slo/1`. The policy and a temporary API key bound to that
one policy each returned HTTP 201.

A standalone script used the temporary key without a browser session.
Identity and `GET /api/v1/slos/1/budget` each returned HTTP 200. The budget
reported `unevaluated` for the period from 2026-11-26 04:42:30 UTC to
2026-11-27 04:42:30 UTC. The Objective definition, budget history and Objective
list each returned HTTP 403. The administrator revoked the temporary key in
**API keys** (HTTP 200). Identity and the previously allowed budget read then
both returned HTTP 401 with the same key. No Objective or workload changed.

The original key reveal offered to copy or select the key. The API origin and
workspace needed to be collected separately. With the candidate Console
connected to the same installed Admin API, the administrator expanded **API
connection details** and selected **Copy connection details**. The clipboard
contained exactly `api_origin` and `tenant_id`, matching the actual Console
origin and the workspace where the temporary key was issued. Both callers
used the installed API through the same host's port-forward. The candidate
check left the installed service and key list unchanged. A focused Chromium
check also verified the exact clipboard JSON alongside the existing one-time
reveal and revoke flow. The [budget read
procedure](tasks/call-api.md#read-the-current-budget-of-one-objective) and
[key issuance procedure](tasks/manage-access.md#issue-an-automation-key) cover
the two sides of the handoff.

## Creating a separate workspace for a billing team (2026-11-27)

On the received `kind-install1` preview (`preview-20261127-sc2c342190dd7`),
the installation administrator signed in and started at **Overview**. The
administrator opened **Administration → Workspaces → New workspace**, saved
the test workspace `monthly-billing-1127` and found its row by the slug. The
row showed **Active**. **Execution setup** showed **No execution namespace
assigned** for that workspace.

From the new row, **Manage members** opened the matching member list. The
preview build issued a one-time invitation; a second, independent browser
session accepted it as a normal reviewer. That account opened **Overview** in
the billing workspace. Its **Account** selector listed that workspace and its
session reported one workspace membership with the `viewer` role. The
[maintained procedure](tasks/manage-access.md#set-up-a-workspace-for-a-team)
uses the current account and membership controls to reach the same handoff.
The exercise did not assign an execution namespace or start a billing run.

## Reviewing recorded prerequisites for an eleven-task Workflow (2026-11-27)

An ordinary operator opened the retained `lan-transaction-rollup` from
**Workflows → Runs** in the isolated LAN installation. Workflow Run #1 was
**Succeeded** on pinned revision #22. Selecting `merge` showed successful
step Run #10 and eight prerequisite names. The installed Console and the
initial current build listed these names as text in **Dependencies**. The
operator could check their phases in the diagram or step table separately.

With the updated production Console assets and the original installed API,
the `merge` panel showed the recorded **Succeeded** outcome beside each of
the eight shard tasks. Selecting `shard-07` in **Dependencies** navigated to
that task in the same pinned Run. A second authorized ordinary account
opened the resulting address in a separate session, read step Run #9 through
the existing link with HTTP 200 and returned to the same pinned selection.

On the retained Workflow Run #3, the `recover` panel showed the `prepare`
dependency as **Succeeded**. Its pinned rule required `prepare` to fail.
The recorded decision remained **Skipped (condition)**, without a `recover`
step Run. The panel used recorded phases and decisions to explain the two
outcomes. Focused Chromium checks exercised a skipped dependency, a recorded
failed dependency and preservation of independent step read access.
No workload was changed or started in this review.

## Opening a current Job definition from a saved Workflow task (2026-11-27)

An ordinary operator reviewed the saved eleven-task
`lan-transaction-rollup` in the isolated LAN installation. The original
Console showed `lan-verify` as the referenced Job for the `verify` task.
The task panel provided only the Job name. The operator found Job #20
through the separate **Jobs** page and opened **Definition**. From there,
**Back to Jobs** returned to the inventory without restoring the task
selection.

With candidate production Console assets against the same installed API,
**Find current Job definition** read the named `lan-batch/lan-verify` live
definition and queried the active Job projection with the returned source UID
and namespace. Both reads returned HTTP 200. The only matching Job was #20,
with the same UID and generation 1. **Open current Job definition** opened
the **Definition** tab, and **Back to Workflow** restored the `verify` task
and workspace. Reloading the returned address kept the selected task. A
second ordinary account opened the same workspace-scoped address and
completed the round trip.

A focused Chromium case verified that an older Job generation and a
same-name row from a different namespace do not provide a Job link. The
real browser path made no workload writes. The task entry follows the
current Job definition. A historical Workflow Run retains its separate
pinned Job revision. See
[Create and run a Workflow](tasks/functions-and-workflows.md#create-and-run-a-workflow).

## Checking a Workflow task's pinned Job revision before a new trigger (2026-11-27)

An ordinary operator opened `lan-agent-pipeline` from **Workflows → Runs** in
the isolated LAN installation. Workflow Run #2 had finished **Succeeded** on
Workflow revision #29, while the current Workflow was revision #31. The
installed Console and the initial candidate showed the selected task's Job
name and step outcome. To determine its pinned Job revision, the operator
had to open the separate **Task versions** table and find the task by name.
The exact historical API response contained separate version-1 snapshots for
`transform` (Job revision #27) and `audit` (Job revision #25).

With the updated production Console assets and the same installed API,
selecting `transform` showed pinned Job revision #27 beside step Run #11.
Selecting `audit` showed Job revision #25 beside step Run #13. Opening step
Run #13 and returning preserved the `audit` selection. A second ordinary
account opened the same selected-task address and read #25 independently.
In Workflow Run #3 that account also verified that `recover` showed pinned
Job revision #3884, **Skipped (condition)**, and no recorded execution. A
task snapshot records the version selected for that task at admission. The
recorded steps and decisions describe execution.

From Run #2, **Open current workflow → Trigger** previewed a new execution
using Workflow revision #31. The operator closed the confirmation without
submitting. The checks made no workload changes. Focused Chromium coverage
verified a retained pin, a skipped task with a pin, and a task without a
recorded pin. See
[Create and run a Workflow](tasks/functions-and-workflows.md#create-and-run-a-workflow).

## Correcting a Workflow Job reference after the cluster check (2026-11-27)

An ordinary collaborator opened canceled Workflow Run #3 and the current
definition in the isolated LAN installation. The existing **Edit definition**
entry allowed the collaborator to prepare a local draft. The authorized route
still required `workflow:Apply` for a cluster check. A guarded dry-run request
returned HTTP 403 and **Save definition** stayed disabled.

An ordinary author with the required access opened the existing
`onboarding-work/audit-transaction-rollup` Workflow in the separate onboarding
installation. In the unsaved draft, the author gave `check-checksum` a unique
Job reference that was unavailable in the namespace. The original Console's
real check returned HTTP 400 with `VALIDATION_ERROR` on
`spec.tasks[1].jobRef.name`. The global error displayed the indexed field
without naming the task or taking the author to its reference input. The
author could select the other task while the error remained visible.

The candidate reopened the same saved editor with the original installed API
and replayed the observed field error for the same draft. **Edit Job reference
for check-checksum** selected that task from `check-counts` and focused the
**Referenced Job name** input. The author restored the original
`audit-transaction-checksum` reference. The next request went to the real
installation with `dry_run=true` and returned HTTP 200 with `validated`.
The page reported that the changes had not been saved. A fresh read confirmed
the same original reference on the live Workflow. No Workflow definition or
run changed. The successful check can retain its normal server-side check
receipt. A focused Chromium test exercised the action in the new Workflow
builder and verified the corrected dry-run task list. See
[Reuse a saved Workflow definition](tasks/functions-and-workflows.md#reuse-a-saved-workflow-definition).

## Reviewing shared Job references before a Workflow save (2026-11-27)

An ordinary author opened the saved, schedule-paused
`audit-concurrent-review-1127` in the isolated onboarding installation.
In its **Definition** tab, `check-checksum` and `audit-evidence` each
referenced `audit-transaction-checksum`. Both depended on `check-counts`
and required its recorded phase to be **Failed**. The original editor's
**Review configuration** showed the Tasks separately and did not identify
that they selected the same Job.

The runtime behavior was verified independently through an ordinary operator
in the isolated LAN installation. Workflow Run #3 recorded successful step
Runs #34 (`prepare`) and #35 (`audit`). The existing API records had the same
Job source and pinned Job revision, with different task occurrences and Run
IDs. A third task, `recover`, also shared the pinned Job revision. Its recorded
decision was **Skipped (condition)** and it had no step Run. The two completed
step records confirm separate executions for eligible tasks in this run.

The candidate production Console connected to the onboarding installation's
original API. **Jobs referenced by multiple tasks** listed
`audit-transaction-checksum` with `check-checksum` and `audit-evidence`, while
the Tasks review kept both conditional start descriptions. The ordinary
author used the real namespace Job picker to select a different Job for
`audit-evidence` in the unsaved draft. The shared reference disappeared from
review and both dependency descriptions remained. A focused Chromium case
covered the same update. The browser did not save, check against the cluster,
or trigger the draft. See
[Create and run a Workflow](tasks/functions-and-workflows.md#create-and-run-a-workflow).

## Previewing schedule times for a paused Workflow without resuming it (2026-11-27)

An ordinary author opened the saved `audit-transaction-rollup` Workflow in
the isolated onboarding installation. The active definition had its automatic
starts paused and retained `15 4 * * *` in UTC. In the installed editor,
**Preview next starts** called the read-only schedule calculator. HTTP 200
returned five calendar matches, beginning on November 28 at 04:15 UTC. The
preview headed **Upcoming automatic starts** displayed those dates without
identifying the paused configuration.

Candidate production assets against the same installed API displayed the same
five results under **Upcoming schedule times**, with the current pause state
and the treatment of missed automatic starts. The author cleared the pause
checkbox in the local draft. The explanation changed to refer to the saved
schedule and execution controls, with the same calendar matches and no
second calculator request. A separate signed-in session read the original
definition and confirmed it was still paused. No definition or execution
change was submitted.

The focused browser check covered the local pause toggle, expiry at the first
listed time, and clearing prior times when calculation failed. The existing
Operator test verified that a paused Workflow and a missed schedule minute
do not create a new run in the tested scheduler. See
[Create and run a Workflow](tasks/functions-and-workflows.md#create-and-run-a-workflow).

## Returning to a failed Function invocation after checking current configuration (2026-11-27)

An ordinary operator opened **Functions → shift-invoke-pause-1127 →
Invocations** in the isolated LAN installation. The retained invocation
`d9dbaa70-7f86-1bb2-317e-ddb528e3efa2` recorded **Failed** and a finish at
02:25:55 UTC on November 27. Its retained archive included a container exit
code of 0 and the ledger's **Failed** phase. The earlier verification of
this invocation separately confirmed the original Kubernetes Job outcome.

From the retained result, the operator opened the current Function to check
whether another invocation could be considered. The earlier Console opened
the general invocation list and retained only **Back to Functions**. The
current definition was **Paused**, while the historical result remained
**Failed**. Moving between these two recorded facts required finding the
old invocation again.

With the updated production Console against the original installed API,
**Open current function** opened **Configuration**. A fresh read of the
current definition returned HTTP 200 with paused version 4. The **Invoke**
button was disabled. **Back to Invocation** returned to the exact earlier
UUID and its recorded outcome. A second actual ordinary account repeated
the round trip from a copied workspace-scoped invocation address and retained
that scope. No definition, pause state, permission or invocation changed.
A focused Chromium test also verified that the original history page size
survived returning through the selected invocation.

## Handing off a failed Attempt after a successful retry (2026-11-27)

An ordinary operator opened **Jobs → lan-shard-03 → Runs** in the isolated
LAN installation and identified the earlier reported failure as Attempt 1
of Workflow step Run #5. The authorized Run detail confirmed a final phase
of **Succeeded** and a recorded current Attempt of 2. Attempt 1 ended as
**Failed** at 07:28:18 UTC. Attempt 2 ended as **Succeeded** at 07:28:29 UTC.
The earlier Console showed the failed Attempt in the selected detail panel
with the successful Run phase and later Attempt in different regions.

Current production Console assets against the installed API displayed the
Run's successful outcome and its later Attempt completion time in the
earlier Attempt panel. **Inspect successful Attempt** switched to the
recorded Attempt 2. A separate ordinary account opened a copied Run link with
the original workspace and Attempt 1 selected. Both sessions displayed the
same UTC values in the Attempt panel and timeline. The second session also
read the same UTC bounds in the timeline tooltip and checked retained output
for Attempt 2, which included a checksum for the synthetic shard. The Run
status and output establish the result of this shard. Further delivery
verification remains a separate operational step before repeating work.

The history review used the LAN installation after a separate retained
installation denied ordinary sign-in with HTTP 403. No permissions, Job
definitions, schedules or Runs were changed. Targeted Chromium checks
covered the earlier Attempt selection and retained archive path and verified
UTC timeline labels and the absence of a recovery action while a retry was
still pending.

## Comparing recorded Function invocation durations at handoff (2026-11-27)

An ordinary operator used **Functions → shift-function-revision-1127 →
Invocations** to identify the two retained successful invocations around
23:33 and 23:42 UTC. The original history labeled its timing column
**Duration**. The detail page identified it as the latest Attempt duration.
The recorded trigger and finish showed a different elapsed interval. The
more recent detail briefly returned HTTP 503 and succeeded when reopened.
No enduring cause for the transient read failure was established.

A read-only lookup through the installed Admin database role matched the
23:33 invocation to Function definition version 1, execution revision #1542
and ledger Run #18. Its latest Attempt lasted 12,626 ms, and 12,925 ms
elapsed from the recorded trigger to the recorded finish. The 23:42
invocation used version 2, revision #1560 and ledger Run #19. The same
measures were 23,928 ms and 24,129 ms. In these records the finish timestamp
matched the retained Attempt completion.

Current production Console assets displayed the two values separately against
the original installed API. The operator copied the earlier invocation link
with its workspace scope. A separate ordinary account opened that link in
another browser time zone and read the same timing. The installed API did
not return the newer historical revision fields. A controlled detail response
supplied the two exact versions and revisions verified by the database. The
timing fields came from the installed API throughout. Targeted Chromium
checks covered missing finish data, reversed timestamps and correctly paired
timestamps across offsets. No invocation or definition was changed.

## Handing off a retained SLO budget window (2026-11-27)

In the isolated LAN installation, an authorized account opened **SLOs →
shift-availability-objective-1127 → History**. The installed Console listed
budget windows and their recorded counts, but its address identified only
the History tab. A read of the original ledger under the installed Admin
database role identified budget #27 on SLO #1. The retained window starts
November 26 at 03:42:30 UTC and ends November 27 at 03:42:30 UTC as displayed.
Its recorded state is `unevaluated`, so availability for this window remains
unknown. A lookup of the same ID outside its parent SLO returned no record.

Current production Console assets were exercised with two distinct real
accounts that already had history access. The local browser supplied the
precise ID and selected its matching retained row from a successful read
against the older installed API. The sender opened **Budget window #27**
from the History tab. A recipient in a separate browser session using the
America/New_York time zone reopened the address and read the same UTC
boundaries and counts. The recipient returned to the complete History tab.
The same shared address retained the real HTTP 403 for a different operator
without `slo:ListBudgets`, and no budget data was shown. An older response
without the requested record ID showed an unavailable window and retained
access to the general history. No grants, objectives or executions were changed.

Targeted Admin tests exercised the optional exact lookup on the existing
budget history route, including parent group authorization and matching
tenant, SLO and budget predicates on both the count and list reads. The
candidate Admin image was not installed for the browser verification.

## Recovering Check history from an empty status selection (2026-11-27)

An ordinary operator reviewed the retained incident history in the isolated
LAN installation under **Checks → shift-http-recovery-1127 → Results**.
Result #5 was **Failed** and was recorded at 01:11:08 UTC. Result #6 was
**Success** at 01:11:24 UTC, followed by **Failed** #7 at 01:12:01 UTC. The
three details retained their scheduled and recorded times. Each had no
recorded HTTP response. The result sequence did not establish sustained
recovery.

While checking for a pending result before handoff, the operator selected
**Pending**. The retained Check was **Paused**. The original Console showed
**No recorded results** and asked the operator to wait for a scheduled
execution. The status filter selected an empty subset of five retained results.

With current production Console assets and the same installed Admin API, a
second authorized account repeated the path. The real `pending` list read
returned HTTP 200 with no rows. The empty state identified the filter result,
and **Clear status filter** returned to the retained history on the same
Check. A fresh unfiltered read returned all five original records. The
operator opened #5, #6 and #7 from the restored table and checked the same UTC
times. No Check or execution was modified. A focused Chromium case also
confirmed that both UTC date bounds from an alert investigation remained in
the request after clearing status.

## Finding the parent Workflow from a Job step Run (2026-11-27)

An ordinary operator in the retained LAN installation used **Jobs →
lan-agent-transform → Runs** to find Run #11 for the 07:28 UTC batch on
November 26. The child had succeeded and its Attempt recorded its start,
completion and duration. The installed Run page showed **Workflow trigger**,
but did not identify the parent. The operator separately opened
`lan-agent-pipeline` from Workflows and found the same exact child link in its
recorded steps. Parent Run #2 and its recorded `audit` step also succeeded.

The real ledger links child #11 to parent #2 and pinned Workflow revision #29.
The workflow history had been opened through current revision #31. A
read-only query under the installed Admin database role confirmed the join,
and the existing historical API returned HTTP 200 for `/workflows/29/runs/2`
with the exact child. The updated instance API exposes `parent_workflow` only
when the link is recorded and the caller is independently authorized to read
the pinned parent. Targeted HTTP checks covered the matching parent grant,
child access alone, another revision or workspace, an explicit denial and a
group-scoped credential. The existing tenant-scoped store tests covered a
recorded parent, a standalone Run and an unavailable Run.

A second ordinary account repeated the Job history path with production
Console assets against the retained installation. The old instance response
was supplemented in the browser with the two verified ledger identifiers.
The new **Parent Workflow run #2** link then used the real installed parent
API and opened pinned revision #29. In a separate read using the unchanged old
instance response, the child remained readable without the optional link. No
workload or permission changed during the investigation.

## Reviewing cancellation evidence for a Workflow and its child Run (2026-11-27)

An ordinary operator opened retained Workflow Run #3 from the history of
the synthetic `shift-dag-branch-followup-1127` in the isolated LAN installation.
The Workflow and its `deliver` step Run #36 showed **Canceled**. The `prepare`
and `audit` steps showed **Succeeded**, and `recover` had a recorded condition
skip. The Console and the run detail responses supplied no cancellation cause.
The child archive independently recorded container **StartError** with exit
code 128 at 02:26:58 UTC and observed ledger phases `CancelRequested` at
02:28:18 UTC and `Canceled` at 02:28:20 UTC.

Read-only inspection matched the original Workflow revision, parent and child.
The pinned Workflow had a 150-second deadline. The parent resource did not
record stop intent, and the child resource had `cancelRequested: true` but
no status reason. Its managed field identified only a generic HTTP client.
The retained Admin access log for 02:24:50 through 02:29:00 UTC contained the
successful trigger request at 02:25:47 UTC and no `POST` for either exact cancel
route. The matching application audit query found no cancellation entry. The
issuer of the child's stop remains unknown. The ledger confirms the child
outcome independently of its earlier startup error.

With current production Console assets and the same installed API, a second
authorized ordinary account opened the Workflow history, selected `deliver`,
opened child Run #36 and followed **Review the parent Workflow run**. The
link returned to the same task. Both views explained the missing cancellation
source and retained the recorded phases. A single controlled Workflow detail
response with a supplied `reason` verified that the Console shows it when
present. No runs were started or canceled during this investigation.

## Verifying a resumed Check schedule against its next recorded result (2026-11-27)

An ordinary operator opened the paused `shift-cycle-readback-1127` Check
in the isolated LAN kind installation. Its only target was the installation's
internal health endpoint, and its history contained two earlier successful
results. The owner resumed this Check once. The operation returned HTTP 200,
and a separate operator read **Active** and `next_run_at` equal to
`2026-11-27T02:41:01.14124Z`. At that point, the installed Results page still
showed only the two earlier results and exposed no next scheduled time.

The next refresh returned Result #8 as **Success**. Its **Scheduled** time
matched the resumed schedule exactly, and **Recorded** was
`2026-11-27T02:41:13.492775Z`. The Check's next planned time then advanced
to `02:41:46.143355 UTC`. The owner paused the same Check before that slot.
The new result and both original results remained readable.

Current production Console assets initially omitted the scheduled time when
the browser replayed that earlier active Check response with the original
history. The revised Results area displayed the exact scheduled value in
UTC even while the only visible results were older ones. After disabling
the replay, a separate ordinary account read the live **Paused** Check and
opened Result #8 from the retained history. The paused API still held the
saved schedule cursor, and the revised view showed **Paused** in place of a
planned time. The browser comparisons only read data. No additional resume
was submitted to verify the change.

## Reviewing a standalone Job after a mixed Workflow outcome (2026-11-27)

The retained LAN kind installation had two completed Workflow samples;
their observed tasks had succeeded. An author saved and triggered one
additional synthetic Workflow, with two mutually exclusive conditions and
an independent branch. It used the cached image digest and two test Job
definitions. An ordinary operator opened Workflow Run #3 from its history.

The operator first observed no recorded step for `recover`. The final
pinned graph recorded `recover` as **Skipped (condition)**, without a
child Run. Its condition required `prepare` to fail. `prepare` succeeded
in step Run #34, and the independent `audit` succeeded in step Run #35
and retained its local output marker. The `deliver` task created step
Run #36, which changed from **Running** to **Canceled**. A read of the
Workflow ledger and exact Kubernetes resources confirmed the parent and
child phases. The child had recorded cancellation intent. Neither record
identified a cancellation cause. The test did not establish an application
failure for `deliver`.

With current production Console static resources against the same installed
API, the operator selected `deliver`, opened its child Run and followed
**Open current job → Trigger**. The old confirmation described the original
Job revision without identifying the execution boundary. After the change,
two authorized accounts repeated the route. The confirmation identifies
the request as a standalone execution of the current Job and explains
where Workflow dependency and condition rules apply. Both accounts closed
the dialog before confirming. No standalone Run was triggered.

## Handing off a Job that exceeded its execution deadline (2026-11-27)

An author published one manual Job in the isolated LAN kind installation
using a BusyBox image cached by digest. It printed a local start marker,
then waited longer than the 25-second execution deadline. An ordinary
operator opened Run #32 from the Job history. The Run was **Running** and
the command output contained the start marker. The completion marker was
absent from the observed archive.

The recorded Kubernetes Job had `activeDeadlineSeconds: 25` and reported
`FailureTarget/DeadlineExceeded` at `02:01:46 UTC`. Its final
`Failed/DeadlineExceeded` condition appeared at `02:02:45 UTC`, 59 seconds
later. The Run ledger then recorded **Failed**. The retained archive showed
exit code 137 and no deadline reason. The installed **Read logs** action
returned an absent Pod snapshot and the recorded Job's `DeadlineExceeded`
reason. This observation identified the platform deadline independently
of the exit code or the Attempt duration.

With current production Console assets against the same installed API, the
original failure action focused Attempt details and left the live log panel
collapsed. The revised **Container logs and Job evidence** action shows the
Job retention boundary and opens the selected Attempt's evidence directly.
A second ordinary account opened `/console/runs/32?attempt=1` and read the
same verified Job reason after selecting **Read logs**. No additional run
was triggered. A focused Chromium test verified the direct action and the
original Attempt selection with absent live output.

## Handing off a Job that failed before command startup (2026-11-27)

An author in the isolated LAN kind installation published one manual test
Job using a BusyBox digest cached on both schedulable workers. Its executable
was absent from the image. The author triggered it once and an ordinary
operator opened Run #31 through the Job's history. The Run and its single
Attempt were **Failed**. Reading the container log returned HTTP 200 with
no text. Retained scheduling events described the failed startup and
**Exit result** reported `StartError` with exit code 128. The exact
Kubernetes Job's task container reported `started=false` and `StartError`.

The Attempt still showed **Started** and **Duration**. Those values came
from the platform Attempt record, whose start timestamp is set when the
Operator reserves dispatch. The current production Console assets showed
the same ambiguous fields against the installed API. They already placed
the admission event under **Platform events**, and **Command output** was
empty in the current view.

The revised Attempt labels identify the start, end and duration as Attempt
timing. The page describes dispatch and container setup and points to
retained scheduling and exit evidence. The real Run #31 still showed the
same Attempt timestamps and the same startup error. A second ordinary
account reopened `/console/runs/31?attempt=1` and read that exact evidence.
The revised assets were used only in the test browser. No second installed
execution was requested.

## Recovering the second accepted Job trigger at shift handoff (2026-11-27)

An author published one manual Job with **Forbid** concurrency in the isolated
LAN kind installation. Two ordinary accounts triggered the Job once each and
received HTTP 201 with distinct occurrence keys. The first receipt linked
to Run #29 while it was **Running**. The second receipt was accepted and
initially waiting for a matching record. Refreshing the Job history showed
Run #29 to the second account without attaching it to that second receipt.
A page reload removed the second receipt while Run #29 remained in history.

The installed ledger matched the first occurrence to Run #29 and the second
to Run #30. The Attempt on #29 finished at `01:31:43.060643 UTC`. The Attempt
on #30 began at `01:31:45.016752 UTC`. Both Runs reached **Succeeded**.

The same account and tab used current production Console assets with a
controlled redelivery of the original accepted response. The browser
intercepted the trigger request and used the original request identity.
All Run lookups used the real installed API. The original candidate lost the
receipt on reload. The revised candidate recovered the same receipt, linked
only to #30 and offered the original accepted request on reopening Trigger.
Reloading sent no trigger request. A separate browser session opened the
shared Run #30 link and read its terminal state without receiving the receipt.
Neither candidate redelivery created another installed execution.

A focused Chromium regression verified a waiting receipt before any matching
Run exists, recovery after reload, matching the later recorded Run and clearing
the receipt on sign-out.

## Handing off HTTP Check recovery evidence (2026-11-27)

An ordinary operator opened **Checks** in the isolated LAN kind installation.
The page offered **New check**, but submitting the form returned HTTP 403.
An authorized workspace owner created the same synthetic HTTP Check once
and received HTTP 201. The operator could open the Check and its results.
The exact collection capability lookup returned `check:Create=false` for
the operator and `true` for the owner. Both could list and read Checks.

The Check expected HTTP 200 from a local responder. A direct read of that
responder returned HTTP 503 before recovery and HTTP 200 at `01:10:27 UTC`.
The Check recorded earlier failures and then **Success** on Result #6,
scheduled at `01:11:16 UTC` and recorded at `01:11:24 UTC`. A second
account opened `/console/check-results/6` and verified the same result.
The latest Result #7 was **Failed** at `01:12:01 UTC`. It contained no HTTP
response. The corresponding JobRun recorded one failed Attempt and did not
provide a reason that identified an HTTP response. This sequence established
one successful scheduled probe. Sustained recovery remained unconfirmed.
The owner paused the isolated Check, preserving its results, and the
synthetic responder was removed.

Current production Console assets, served locally against the same Admin
API, initially offered the denied create action. After the revision, the
ordinary account could still browse the Check and open Result #6, and the
create action was absent. The authorized account still opened the form.
A focused Chromium test also verified the `check:Create` capability
request for a group-bound credential while Check reads remained available.
The installed release was not upgraded for this verification.

## Handing off a scheduled Job maintenance hold (2026-11-27)

An operator opened **Jobs → shift-maintenance-handoff-1127** in an isolated
LAN kind installation. The synthetic Job had two planned times that day,
`00:45` and `00:46 UTC`. The task wrote a local marker and had no external
side effects. An authorized author selected **Pause schedule** shortly before
`00:46`. The switch showed the selected state immediately. The change did
not persist until **Save controls** completed at `00:46:18.875807 UTC`.

A separate operator opened the same Job and independently read a saved
schedule pause with the task pause off. The Run history showed two accepted
scheduled executions, #22 created at `00:45:16.574844 UTC` and #23 created
at `00:46:01.918888 UTC`. Both were accepted before the saved pause, and #23
was accepted while the edit was still local. Both Runs eventually reached
**Succeeded**. The test had no occurrence due during the saved pause.
Saving the schedule resume at `00:48:42.963411 UTC` cleared the pause on the
same Job. The second account independently observed the cleared control.

With current production Console static resources and the same installed
Admin API, the original panel showed the selected switch and an enabled
save button while the independent reader still saw the schedule pause off.
The revised panel announces the unsaved change and the last confirmed
setting. A second read still returned the saved value, and switching the
local control sent no write. Reopening the Job showed its saved state. A
focused Chromium regression also confirmed that each operator changes the
server state only after saving and separately reads a restored schedule.
The retained installation was not upgraded during these checks.

## Handing off a batch result across a UTC date boundary (2026-11-27)

A separate operator signed in to an isolated LAN kind installation and opened
**Jobs → shift-delivery-audit-1127 → Runs**. The handoff supplied an expected
window around `2026-11-26 21:40 UTC` for this existing test Job. Its history
contained two manual runs. Run #15 matched the handoff window and was **Failed**.
Its creation time was `2026-11-26T21:40:28.261503Z`, and the ledger had no
planned time. The newer **Succeeded** Run #20 belonged to a different
execution. Container logs for Attempt 1 of Run #15 were unavailable, but
**Execution logs → Exit result** retained exit code 3. The other account
opened the shared `/console/runs/15` URL in a new browser session and landed
on Run #15 after signing in. Both accounts used already recorded runs.

The installed Console displayed `Nov 27, 05:40:28` with no zone in both the
history and detail. Current production Console assets, served only to the
test browser over the same real Admin API, displayed `Nov 26, 21:40:28 UTC`
in the Job history and the unlabelled local date in Run detail. This changed
the apparent calendar date when following the correct link. After the change,
the two pages displayed the same **Created** time in UTC. The Run detail's
`datetime` matched the ledger timestamp and persisted after reloading the URL.
**Started** and **Completed** remained separate facts on Attempt 1. The
installed release was used for reads and was not upgraded for this test.

## Observing a Job between attempts at shift handoff (2026-11-27)

On the isolated LAN kind installation, a Console author saved a manual Job
with `retrySafe: true`, two OrbitJob Attempts and zero Kubernetes Job
retries. The command printed a local marker and exited with code 9. The
author triggered it once. A separate operator opened Run #21 from **Runs**.
The ledger recorded Attempt 1 as failed at `00:10:01.407519 UTC`, started
Attempt 2 at `00:10:01.496627 UTC` and finished the Run as **Failed** after
both Attempts. The approximately 89 ms between the recorded timestamps
did not establish an observable **Retry waiting** interval in the installed
Console. No additional Job was triggered to extend it.

A focused Chromium test held the ordinary Run detail response in
`RetryWaiting` with a failed first Attempt. The original Console showed the
phase and the Attempt count without explaining the pending decision or lack
of a retry time. The revised page explains the recorded failure and the
pending decision. **View retained output** selected Attempt 1, and a page
reload kept its identity and phase. When a cancel request was accepted, the
page reported that confirmation was still pending. Only after **Refresh**
read the same Run as **Canceled** did the page report that it had stopped.
That final transition was supplied by the browser fixture. The installed
Run completed with both Attempts failed and was not canceled.

The [operator procedure](tasks/trigger-and-observe.md#between-attempts)
describes which phase confirms the outcome and how to retain the selected
Attempt while checking the Run.

## Selecting host tools and node image platforms from received packages (2026-11-27)

The received release-format archive passed 23 file checks and the separate
`kind-install1` preview passed 25. On the Darwin arm64 administration
workstation, the package instructions selected
`orbitjob-configure-darwin-arm64`. That executable ran its help command.
The operating system rejected the preview's corresponding Linux arm64
executable with an exec format error. The retained preview had a Linux
arm64 execution node.

The preview contained seven OrbitJob image configurations for each of
`linux/arm64` and `linux/amd64`. Each Fluent Bit OCI archive carried the
same upstream index, which described both platforms. Each archive
contained only its selected child manifest. The documented
[archive check](local-deployment.md#select-and-validate-the-preview-image-archives)
followed the matching descriptor and verified the manifest, configuration
and layer digests in both archives. An amd64 check against the arm64
archive failed at the missing child manifest. The public registry served
the pinned collector index and both child manifests at their exact digests.

The received preview loader selected the arm64 runtime archive using
the live node metadata. An isolated amd64 selection input chose the amd64
archive. An isolated input containing both architectures was rejected
before selecting an archive. The probe stopped before each image import.
These checks verified archive contents, platform selection and registry
manifest reachability. They did not run an amd64 or mixed cluster, pull
images on the execution nodes or execute a workload.

## Checking GPU readiness before handing off a first Job (2026-11-27)

The received release-format package verified its 23 file checks. Its
[first Job guide](tutorials/first-job.md#create-a-job-as-an-author) referred
the installer to the mapped execution namespace. The matching retained
`kind-install1` preview recorded `default` as that namespace. It was
Active. The host reported Apple M5 display hardware. The preview's Ready
Linux arm64 node advertised no allocatable extended resource.
The documented [installer check](setup/installation.md#check-gpu-prerequisites-for-an-execution-environment)
also reported that `nvidia.com/gpu` was not advertised.

The received preview Chart's ScheduledJob schema allowed only `cpu`,
`memory` and `ephemeral-storage` in resource requests and limits. The
preview API rejected `spec.jobTemplate.resources.limits.nvidia.com/gpu`
in a server dry-run. The CPU control reached native write admission and
was directed to the checked definition API. Neither candidate was
persisted.

On the separately installed onboarding Console, an ordinary author in
`onboarding-work` submitted a CPU draft to **Check against cluster**.
The checked definition API returned HTTP 200 and `validated`. In the same
authoring flow an import with `spec.jobTemplate.resources.limits.nvidia.com/gpu`
reported that the field was unsupported. The YAML retained the requested
key and **Review and save** stayed disabled. No definition request followed
that GPU import. Both exercises stopped before saving or running a Job.
No GPU device allocation or execution was performed.

## Recipient sign-in and Console installation handoff over private HTTPS (2026-11-27)

The receiving reader followed the installation guide from the verified
release-format archive. The retained preview and older LAN installation
had loopback Console origins. To exercise the
[team handoff](setup/installation.md#confirm-a-team-console-handoff), a
private gateway served `https://orbitjob.handoff.test:18443` with a test
issuer and forwarded to a temporary Admin Pod on the retained preview
cluster. That Pod and the original Deployment's Pod reported the same
immutable image ID. The temporary Pod had a distinct label outside the
active Service selector and used the preview's existing database and
service-account references.

In a separate Linux container, the default trust store rejected the
certificate. The same hostname returned direct HTTP 200 for the Console,
OpenAPI schema and anonymous session after adding the test issuer.
Linux Chromium enrolled the test issuer in its disposable trust store,
verified the hostname and issuer, and signed in with a dedicated synthetic
Viewer. **Account** displayed the `Monthly Billing Export` workspace.
The session response confirmed that workspace and its Viewer role.

The Viewer Account page and its session response supplied workspace
membership and role. The published OpenAPI version identified the API
contract. The maintainer traced the private gateway to the temporary Pod
and confirmed the original `orbitjob` release in `orbitjob-system`,
revision 1, Chart `0.3.0-preview.20261127.sc2c342190dd7`, through the
management route. The recorded release identity came from those separate
deployment checks. The temporary HTTPS origin was reachable in the private
test environment. The test gateway, browser and temporary Admin Pod were
removed after verification. The retained release's Deployment, Service and
Secrets were unchanged.

## Console handoff from a received installation package (2026-11-27)

The received `kind-install1` archive verified its 25 embedded files. The
retained local preview reported Helm revision 1 as deployed, an Admin API
Deployment with one Ready replica, a ClusterIP Service and no Ingress.
The address printed in the Helm notes opened the sign-in page after
starting the local port-forward. An anonymous session reported that the
installation was initialized. That installation supplied local access only.

A separate retained installation whose cluster name included LAN also had
no Ingress. Its older Helm notes listed two loopback origins. Direct Admin
session requests with matching Host and Origin headers returned HTTP 403
for the older port-forward address and HTTP 200 for the configured origin.
The newer received Chart rendered matching port-forward and browser
addresses for the tested nondefault ports. A client-side render showed the
configured HTTPS address for the reviewed DNS name. No team HTTPS route
was opened from a separate network.

The earlier release-format archive passed its outer checksum and lacked an
installation guide. Strict member validation also found macOS metadata
entries. A candidate built by the release packager from the working tree and
the packaging acceptance receipts used ustar and had only the 24 allowed
regular files. Its outer checksum and all 23 entries in the original inner
manifest passed. Linux GNU tar 1.35 accepted the same ustar invocation.
The candidate README linked to the included
[installation](setup/installation.md#verify-the-installation) and
[workstation handoff](setup/installation.md#continue-operations-from-another-administration-workstation)
instructions. Both primary installation guides resolved all their immediate
local links in the extracted directory. The received guide's read-only HTTP
check passed for all three documented paths on the separately installed
preview through its local port-forward. The candidate archive was not
published or installed.

## Preparing an external PostgreSQL database with a restricted installer (2026-11-27)

On a Darwin arm64 workstation, the release-format v0.3.0 receipt passed all
23 packaged checksums. Its matching `orbitjob-configure` binary connected to a
dedicated PostgreSQL 17.12 fixture as the synthetic `restricted_installer`.
With database ownership and `LOGIN`, `setup --mode external --check-only`
reported that the installer lacked `CREATEROLE`. The database administrator
then granted `CREATEROLE` and pre-created `orbitjob_runtime` without granting
its `ADMIN OPTION` to the installer. The packaged check passed. First setup
with the same connection failed setting the runtime password after creating
the other six managed roles. Both local output files remained absent.

The current-source binary returned exit 1 for the same missing grant in the
read-only check and in first setup, with and without the expected-target flags
on first setup. Catalog comparisons showed unchanged managed roles,
memberships, extensions and public schema privileges. The state and runtime
files remained absent. A separately tested inherited administration grant
passed preflight and allowed `ALTER ROLE` inside a rolled-back transaction.

The database administrator applied the direct grant in the
[external database handoff](database-setup.md#prepare-an-external-database-handoff).
The bootstrap account retained `SUPERUSER=false` and successfully ran the
read-only check and setup. It could administer `orbitjob_runtime` with `USAGE`
and `SET` both false. Setup completed its migrator, admin and runtime connection
checks and produced both private files with mode `0600`. After a test revocation
of the runtime administration grant, refreshing the runtime environment from
existing state still succeeded with the database catalog unchanged.

The login-only check also passed when the DBA pre-created only
`orbitjob_table_owner` without giving the installer grant authority. First
setup failed on the membership grant to the migrator. PostgreSQL rolled back
the role transaction, while the `pgcrypto` extension created before the grant
remained present. The final candidate stopped before either change. Native
`GRANT` and the candidate preflight both rejected an indirect administration
path without inheritance and accepted the same path with inheritance enabled.
After a direct DBA grant, first setup completed and the role catalog confirmed
the migrator's `SET ROLE` membership in `orbitjob_table_owner`.

This exercise covers the external setup tool and PostgreSQL role management on
the dedicated fixture. Helm installation and numbered migrations were outside
the exercise.

## Fresh authentication after an external PostgreSQL role change (2026-11-27)

The received `kind-install1` configuration binary prepared a dedicated
PostgreSQL 17.12 instance. After the database administrator changed the
Admin role's password, an established session kept the same backend. A new
connection rejected the old password. The packaged setup refresh nevertheless
reported the saved configuration as valid. The packaged Chart identified
`admin-password` as a separate input to owner-init. Running the current
owner-init command with that older input restored the old password and
invalidated the candidate Admin DSN for new connections.

The candidate [role credential check](database-setup.md#check-a-candidate-role-credential-before-restarting-consumers)
rejected a new DSN paired with the old password before connecting. It
reported PostgreSQL SQLSTATE `28P01` for the consistent but superseded
pair, rejected the wrong expected database and login, and confirmed
the new pair on a fresh connection. Staged files and the managed role catalog
rows remained unchanged during the checks. The old packaged configuration
binary did not provide this command. The experiment used an isolated database
without Helm, a Kubernetes Secret update or an application rollout.

## Console entry and route loads across an Admin upgrade (2026-11-27)

An anonymous HTTP check through a temporary loopback port forward to the
retained `kind-install1` Admin Service found `200 text/html` with
`Cache-Control: no-cache` on the Console and a direct navigation path. An
absent module returned `404 text/plain`.

An isolated instance of the Admin Console handler switched between the
static files from the checksum-verified received arm64 Admin image archive
and a current-source browser build. With the received build open, a
Chromium session with fixture account responses requested a removed
Workflow module after the switch. Its existing page recovery action
reloaded the candidate and reopened the workspace.

When an isolated same-origin proxy replayed the received HTML against
candidate-only assets, a new browser session received HTTP 200 for the
document and HTTP 404 for its entry module. The page stayed blank after
reload. Bypassing the stale document let the same URL open the workspace.
A separate fixture routed candidate HTML and its entry module to different
Admin versions and reproduced an entry module HTTP 404.

The revised handler returned `Cache-Control: no-store` on entry and
deep-link documents, including HEAD. Its entry module, styles and preloads
kept immutable caching. A missing old module still returned HTTP 404.
The [upgrade procedure](operations/upgrading.md#verify-console-after-the-admin-api-rollout)
checks the user-facing origin after rollout and covers existing proxy
cache entries. The browser switch, stale cache and mixed-replica cases ran
in isolation. The retained Helm release was read only, and no Helm upgrade
or production proxy change ran.

## Authoring draft recovery after a Console route failure (2026-11-27)

An isolated browser switched from the received `kind-install1` Admin
assets to a candidate build. The old Workflow editor had stored its
unsubmitted name in the browser tab. Both a browser reload and the old
**Reload and clear local state** action restored that draft after the
failed route recovered. The old Function editor kept its name and
incomplete labels in memory. Neither action recovered those inputs.

The candidate stores the Function name and incomplete labels in the same
tab. Both the prior button wording and the revised **Reload page** action
restored those inputs, as did a browser reload.
When the module remained unavailable, the fallback still offered
**Open workspace** after one requested reload. No automatic reload or
workload write occurred. The focused route-recovery test also verified
that **Activity** remained available before reload, and the saved Job
draft could be reopened afterward.

The [upgrade procedure](operations/upgrading.md#verify-console-after-the-admin-api-rollout)
distinguishes browser-tab drafts, in-memory Activity and older drafts that
never reached browser storage. Browser state and API responses in the
draft cases were isolated fixtures. The retained release was unchanged.

## Reviewing a retained Helm revision against the current database (2026-11-27)

The retained `onboarding-system/onboarding` release had three revisions. Helm
reported revisions `1` and `2` as superseded and revision `3` as deployed.
All three reported Chart and application version `0.3.0`. The earlier revisions
used different component image references. The ordinary revision `2` manifest
contained the deployed resources, while the matching historical hooks held
the `onboarding-migrations` ConfigMap mounted by `onboarding-migrate-2`.

The [retained revision review](operations/upgrading.md#review-a-retained-revision-before-deciding-on-rollback)
checked that historical ConfigMap against a real read-only export of the
onboarding PostgreSQL ledger. All 28 applied migrations matched, with zero
pending. The received packaged candidate reported the same Chart version and
matched the same 28 entries, with five pending migrations (`0029` through
`0033`). The earlier revision therefore requires another comparison if a change
applies any of those migrations. Identical Chart and application versions alone
cannot establish that two revisions can use the same data.

The retained revision check rejected a separate, previously exported preview
ledger with 29 applied items because the historical revision lacked applied
`0029_workspace_access_presets`. This was an independent read-only comparison.
An unavailable revision `4` also stopped the review. The retained onboarding
history stayed at three revisions with revision `3` deployed. Its 28-row ledger
was unchanged. No Helm upgrade or rollback, data import, migration or workload
execution was performed in this exercise.

## Handing off the images an installed release actually runs (2026-11-27)

The received v0.3.0 package's original installation snapshot completed against
the retained LAN release, `orbitjob-system/orbitjob`, deployed revision `1`.
It reported Pod status without recording the actual image IDs. Helm stored
six workload image references and two hook image references. The nine running
container records carried four repository-and-digest IDs and five bare
SHA-256 IDs. For the Operator, the bare ID matched its node's local CRI image
object ID. That object had no repository digests.

The [deployed image report](operations/troubleshooting.md#record-deployed-image-identities)
captured the same revision, both sets of Helm references, and nine Pod records
linked to the release's live controllers. Its six distinct Pod image requests
matched the six stored workload references. A copy of the private JSON was
read in an empty receiver directory without querying Kubernetes or using a
repository checkout.

The receiver compared the report with two received `kind-install1` Linux
arm64 image archives after verifying their checksums. The Fluent Bit OCI
index matched the runtime digest in all three LAN collector records. Its
arm64 manifest, configuration and layer bytes matched their descriptors.
The received preview Operator image differed from the running LAN Operator's
requested tag and local image ID. That archive therefore left the exact LAN
Operator image unverified for recovery. These checks read existing artifacts
and live status. Image loading, registry pulls and deployment were outside the
exercise.

A follow-up found the exact LAN Operator ID and normalized tag in the retained
component receipt. The source node still resolved the exact image through CRI
with an empty repository digest list. The workstation's Docker index did not
resolve the tag or ID, and the received release image list had no matching
reference. The inspected LAN base-image and PostgreSQL helper archives and the
preview Operator archive did not contain a matching handoff artifact.

## Preserving image routes when reviewing a packaged upgrade (2026-11-27)

The received v0.3.0 working-tree package passed 23 checksum checks. Its
chart and image values were rendered against explicit Helm overrides read from
the retained `kind-install1` preview and LAN installations. Both stored
releases were deployed at revision `1`. Their configured registry prefixes
differed from the package prefix. The packaged upgrade guide's original Helm
lint and render succeeded for both installations and sent all seven OrbitJob
image references to the package registry. Each reference carried a candidate
digest and kept the site's local `Never` pull policy.

The [revised candidate preparation](operations/upgrading.md#prepare-the-candidate)
used the package tags and digests with the reviewed registry and repository
settings. All seven references in each render used the corresponding installed
registry. The rendered Console public origins and execution NetworkPolicy
specifications matched the stored installation manifests, and the collector
image reference stayed the same. A separate render added complete custom
Admin and Operator repository paths, old component tags and digests, and an
old global tag. The result used the two reviewed paths with the candidate
tags and digests.

Helm 4.3.2 accepted a server dry run against the retained LAN release using the
reviewed values and `--reset-values`. All seven references matched the local
render. The actual release remained deployed at revision `1`. The exercise
verified manifest selection and merge behavior. Registry availability, image
pulls and upgrade hook execution were outside the exercise.

## Verifying a received backup against its source installation (2026-11-27)

Two retained installations reported the deployed Helm release
`orbitjob-system/orbitjob`, revision `1` and application version `0.3.0`. Read-only
Helm metadata and Kubernetes `kube-system` namespace reads showed different
chart versions and cluster UIDs. The restore-selection block from the received
v0.3.0 installation package accepted an intact ledger-only rehearsal archive
from the preview installation when the recipient had the LAN installation's
kubeconfig selected. It printed a selected database-only source without any
recorded installation identity or writer stop time.

The current [backup handoff procedure](operations/backup-and-recovery.md#hand-off-a-sealed-backup)
recorded real source metadata from each installation. Sealing used a private
fixture with the earlier ledger-only dump, synthetic workload and maintenance
records, and an explicitly supplied rehearsal writer-stop time. Two shell
selection attempts used the same sealed files and manifest digest. The attempt
with the other installation's source reference returned exit `1`. The attempt
with the matching source reference returned exit `0`, displayed both UTC
timestamps and verified the fixture workload inventory. A separate attempt
with another backup's manifest digest returned exit `1` before selection.

The unmodified legacy archive was rejected for full selection and accepted
for an explicit database-only rehearsal with its source and stop time marked
unverified. The checks compared a trusted handoff with the files selected for
review. The exercise read metadata from the retained installations and used
private fixtures for archive checks. Role import, SQL restoration and service
cutover were outside the exercise.

## Workload inventory before full recovery (2026-11-27)

The retained LAN fixture had 15 ScheduledJobs, two WorkflowJobs, 17 JobRuns
and two WorkflowRuns in its mapped execution namespace. The original backup
verification and restore selection accepted an isolated archive with a real
PostgreSQL fixture dump and no saved declarations or pause records.

The revised [recovery procedure](operations/backup-and-recovery.md#restore-in-isolation)
rejected that archive for a full recovery and accepted it for an explicitly
selected database-only rehearsal. With synthetic workload objects, the
documented commands recorded successful empty lists, distinguished failed
and unattempted reads, and rejected a mapping that disagreed with Helm values.
A complete fixture reported declaration schedule and suspension counts and
kept run records as evidence. When a previously collected WorkflowJob file was
removed from a copy, sealing failed before writing a checksum inventory.

The shared fixture was read only for resource counts. The new backup and
selection cases used private synthetic fixtures. No declaration, run, role or
database import ran, and no workload submitted or resumed during verification.

## Admission certificate expiry and trust checks (2026-11-27)

The retained `kind-install1` webhook exposed its public trust anchor for
`orbitjob-admission.orbitjob-system.svc:443`. The serving certificate was due
to expire in November 2027, earlier than the trust anchor in November 2036.
Both Ready EndpointSlice Pods on target port 8443 served the same public
certificate cohort. A standalone Go TLS probe verified each Pod against the
actual webhook CA and service DNS name. No Kubernetes AdmissionRequest was
sent.

OpenSSL 4.1 reported a self-signed certificate for the old Chart's leaf and
CA with identical subject names. The retained preview and freshly rendered
original Chart reproduced the result. A candidate render with the distinct
`orbitjob-admission-ca` name passed the same strict OpenSSL check while
preserving the serving hostname. The change applies to newly generated or
rotated certificates; an existing TLS Secret remains the input to an
upgrade that reuses its cohort.

The [public certificate inspection](operations/upgrading.md#inspect-the-public-admission-certificates)
was exercised against the retained preview and against isolated TLS
fixtures. A valid endpoint succeeded. An expired leaf, an unrelated CA and
a mismatched service name each failed. These checks report public certificate
metadata and the TLS verdict separately from the Kubernetes API Server's
admission path. No existing TLS cohort was rotated.

## Helm release handoff after a client disconnect (2026-11-27)

Helm 4.3.2 read metadata, history and notes from revision 1 of the retained
`kind-install1` preview. A separate read-only fixture supplied states for an
interrupted first install, an interrupted upgrade and a failed upgrade. The
previous notes command succeeded and printed a sign-in marker for each of
those states. The `pending-upgrade` history also contained a previously
deployed revision.

The [reconnect procedure](setup/installation.md#reopen-the-installation-instructions)
used the latest release metadata. It retrieved notes for the confirmed deployed
revision on the live preview and in the matching fixture. It stopped before
requesting notes for pending or failed releases, an earlier deployed revision
when a later revision was expected, and missing or forbidden metadata. All
fixture requests were read-only. The Chart NOTES rendering was verified
separately; the earlier preview bundle retained its original notes.

Helm 4.0.0 provides the [JSON metadata command](https://github.com/helm/helm/blob/v4.0.0/pkg/cmd/get_metadata.go),
the [metadata fields used by this procedure](https://github.com/helm/helm/blob/v4.0.0/pkg/action/get_metadata.go)
and the [revision flag for notes](https://github.com/helm/helm/blob/v4.0.0/pkg/cmd/get_notes.go).
The runtime check in this exercise used Helm 4.3.2.

## Recovering an automation trigger after a revision change (2026-11-27)

A dedicated automation key triggered the isolated Job at revision #1350 on
the preserved LAN installation. The caller saved its workspace, revision,
source and request key first. A one-shot loopback interceptor let the real
Admin API return HTTP 201 and then closed the caller's connection before it
received the reply. The caller retained its request file without a receipt.

The author increased that Job's timeout from 120 to 121 seconds, and revision
#1821 became active. The documented pre-replay Job read and a direct POST
with the original revision, key and credential each returned HTTP 404. An
independent verification derived the original occurrence without printing the
key and read the exact installed ledger entry. The recorded source, revision
and actor matched Run #20 at revision #1350, which had succeeded. One actual
execution was created. The dedicated key was revoked, and another authenticated
identity read with that key returned HTTP 401.

The current Admin API's read-only GET was verified with real authorization,
an isolated PostgreSQL database and an in-memory Kubernetes publisher. It
returned the exact original occurrence after the revision became inactive.
A missing ledger row, a different actor, tenant, key, source or revision
remained unconfirmed. A credential without the trigger grant was denied. The
test recovered the occurrence without publishing a new run, and verified that
the retired-revision POST remained rejected. The documented Bash block
preserved the request on HTTP 404, saved a private receipt on HTTP 200 and
left an existing receipt intact in a local HTTP fixture. The current API was
not deployed to the preserved LAN installation.

## Comparing proposed Function changes to the exact saved version (2026-11-27)

An ordinary teammate opened `shift-function-revision-1127` through the
installed LAN Console. The old editor showed a saved retry limit of zero.
After changing the local draft to one retry, **Review before saving** showed
the proposed number and, separately, expected version 2. It did not identify
the saved retry limit or isolate the difference. No save was submitted.

The candidate enforced the existing edit-access decision for that teammate.
An authorized workspace owner used the candidate production assets against
the original installed API. Opening **Edit function** returned HTTP 200 for
version 2 with a retry limit of zero. In the local draft the author changed
only the retry limit to one. **Configuration changes** showed one row,
**Retries after the first attempt**, with saved value zero and proposed value
one. **Keep editing** kept the proposed value in the editor. In a separate
ordinary teammate session, refreshing the saved Function still returned
HTTP 200 with version 2 and retry limit zero. No workload write or invocation
request was made.

A focused Chromium test returned a different saved version after the draft
had been prepared. The review reported that the draft's original comparison
version was unavailable and did not show a change table against the newer
version. See
[Manage and invoke a Function](tasks/functions-and-workflows.md#manage-and-invoke-a-function).

## Reviewing a Function version change before invoking (2026-11-27)

An author and an operator used separate authenticated sessions on the
preserved LAN installation. An isolated Function's first invocation succeeded
and retained the `function-revision-v1` output. The author saved version 2
while the operator had version 1 open in a confirmation. The save response
still referenced the earlier active revision. A later definition read showed
version 2 ready at revision #1560. The reviewed version 1 request returned
HTTP 409, and opening the old installed confirmation again still offered
version 1. The current source before this change has a separate **Refresh
definition** control on the Function page.

For the revised production Console check, the browser started with a
controlled stale definition read for the same Function. The subsequent
invocation request reached the installed API and was rejected with HTTP 409.
**Read current definition** fetched version 2 and its container settings
from the installed API. The read did not invoke the Function. Confirming
version 2 sent a new request identity and returned HTTP 201. Its ledger
Run #19 completed successfully on revision #1560 and retained the
`function-revision-v2` output. The experiment submitted two successful
invocations total, one per version.

The first invocation's independent URL still showed its terminal outcome and
version 1 output. Its exact occurrence resolved to ledger Run #18 at revision
#1542. PostgreSQL integration verified that the invocation detail's unique
same-tenant, same-Function match returns the older revision after a later
revision is active. A missing or ambiguous match leaves both revision fields
empty. The older installation's API did not expose those fields. Chromium
checked the revised display with controlled metadata, preserving real retained
version 1 output. The Console build and updated Admin API were not deployed.

## Reading the pinned container inputs of a historical Function invocation (2026-11-27)

An ordinary operator opened the earlier successful invocation of
`shift-function-revision-1127` in the isolated LAN installation. The installed
API returned the outcome and its occurrence, and the retained output carried
the existing `function-revision-v1` marker. The linked current definition
displayed `function-revision-v2`. The installed invocation read did not
return the image, command, or arguments for the older execution.

A read-only query of the original installation's PostgreSQL data confirmed
that ledger Run #18 pinned execution revision #1542 and definition version 1,
while Run #19 pinned revision #1560 and definition version 2. The two exact
matched revisions retained the same configured image and command and
different argument entries. The candidate PostgreSQL test verified the
original retained inputs after a newer revision became active, and omitted
the inputs for a missing or ambiguous ledger match. The HTTP test verified the
exact `function:Get` permission, the Function's resource group, and explicit
deny precedence. Ledger or log access alone did not grant the definition read.

The candidate Console displayed **Recorded container configuration** with the
older installed API and showed that its inputs were unavailable. In a separate
browser check, the captured values from the two exact SQL reads were added
to their respective authorized installed invocation responses. Two independent
ordinary sessions confirmed the version 1 and version 2 arguments in their
own recorded configurations. The operator could still open the current
Function, inspect its version 2 argument and return to the older invocation.
The candidate API was verified separately and was not installed. No definition,
invocation, or execution record changed. See
[Manage and invoke a Function](tasks/functions-and-workflows.md#manage-and-invoke-a-function).

## Checking a Job schedule in the team's time zone (2026-11-27)

An authorized author opened **Jobs → Create a job** on the preserved LAN
installation to prepare Monday 08:30 in New York. The installed generator
used UTC. Both the equivalent winter UTC expression and an explicitly zoned
`CRON_TZ=America/New_York 30 8 * * 1` passed the real Kubernetes dry-run.
The installed review showed the checked expression without calendar dates.
No ScheduledJob was saved or triggered.

With current Console assets loaded in the browser against the same installed
API, **Generate schedule** accepted the named zone and local time. The
actual check returned HTTP 200 and preserved the exact named-zone expression.
This older API supplied no calendar preview. The Console explained that
upcoming times were unavailable and kept the checked definition eligible to
save. The browser did not send a save request.

The current authorized Admin handler calculated the optional preview from
the returned checked spec using the Job scheduler parser. Focused Go tests
matched the scheduler's UTC occurrences for a weekly schedule across a DST
change, a skipped spring clock gap and a repeated autumn hour. In focused
Chromium with controlled dry-run replies, Monday 08:30 remained constant in
New York while the corresponding UTC time changed from 13:30 to 12:30.
Editing the expression removed the checked dates until the next check.
The production Console assets and current Admin handler were verified without
deploying them to the LAN installation.

## Finding a Job Run within a handoff window (2026-11-27)

A signed-in operator used the preserved LAN installation to identify the
Run for the `shift-delivery-audit-1127` handoff. The global **Runs** list accepted the
requested created-time range. The Job's **Runs** tab scoped the history to
the named Job across revisions and offered no created-time range.

With the current production Console assets loaded in the browser against the
same installed Admin API, the named Job's **Runs** tab submitted its exact
`source_uid`, an inclusive `2026-11-26T21:40:00Z` bound, an exclusive
`2026-11-26T21:45:00Z` bound and offset zero. The ledger returned only Run #15
from revision #1331 while the current Job revision was #1350. **Back to Job**
and a refresh kept the range. An independent viewer opened the copied Job link,
which retained the workspace and returned the same Run. The test did not
submit or change a workload. The candidate assets were not deployed.

The focused Chromium case started on page two. Applying a range selected
the earlier revision on page one and kept a same-named alternate source and
later runs out of the result. The test also simulated a server that advertises
source correlation without time-window support. The filtered URL showed a
message and issued no ledger request until the reader cleared the range.

## Reopening a scheduled Check result by execution identity (2026-11-27)

The operator and workspace owner opened **Checks** in the isolated LAN
installation. The operator's create request returned HTTP 403. The owner
created an isolated Check with a 45-second interval for the installation's
internal health endpoint without an indicator or alert. The installed Console
and current API expose scheduled execution for Checks. **Refresh** reads
existing records.

One early scheduled time passed and the next scheduled time advanced while
the result list remained empty. A later scheduled JobRun reached **Succeeded**.
The Check's Results tab then showed **Result #1** with status **Success**.
The detail response included the execution `run_id`, while the page exposed
that value through raw result details. A second terminal result appeared before
the owner paused the isolated Check. The pause returned HTTP 200 and both
records remained readable.

The current production Console build was loaded through browser-local asset
replacement against that same installed Admin API. After viewing the list,
opening a direct link and refreshing, **Result #1** retained the exact recorded
execution identifier. **Copy ID** produced that value on the clipboard. The
scheduled time `22:53:29 UTC` and recorded time `22:53:47 UTC` were visible in
a non-UTC browser. **Result #2** kept its own identifier. The checked candidate
assets were not deployed to the installation. A focused Chromium regression
also covered a recorded result whose scheduled time was unavailable.

## Renaming a Workflow task with downstream conditions (2026-11-27)

An authorized author opened **Workflows → Create a workflow** on the isolated
LAN installation. In a local draft referencing two existing test Jobs, a direct
unique rename updated the downstream dependency and condition rule. No
definition was submitted to this installation.

Chromium against the current Console with controlled HTTP reproduced a separate
failure. In a three-task draft, entering the name of a dependent task replaced
the upstream identity before review rejected the duplicate. Correcting it left
two dependencies and one condition rule pointing to the original name. The
older malformed draft recovered after the author explicitly corrected those
references in **Advanced YAML** and imported it into the form. **Check draft**
then passed.

The focused regression kept the committed graph and YAML intact for an empty,
duplicate or overlong name. The unresolved field returned after refresh; the
rejected edit sent no definition request. After correcting the name and
refreshing again, the two downstream dependency lists were intact and the rule
on the other upstream task kept its existing target. **Check against cluster**
and **Confirm save** sent one dry-run and one save `PUT` to the controlled
definition endpoint. The save reused the checked request identity, spec and
digest. The existing-definition path in sample mode also blocked saving a
previously checked configuration while the field had a name error and preserved
a signed 64-bit condition operand when the author corrected the name. The two
focused Chromium cases, Console type checking and focused lint passed. The
controlled replies did not exercise Kubernetes admission or persistence.

## Opening a group-scoped Checks list during a handoff (2026-11-27)

The production Console used the real Admin HTTP service and a disposable
PostgreSQL fixture with Harbor East and Harbor West. Each group contained one
paused Check. A workspace administrator created a policy with `check:Get` and
`check:List` for Harbor East and assigned that policy alone to a separate
collaborator. The create and member update returned HTTP 201 and 204. Before
the change, the collaborator could open the East Check detail (HTTP 200), but
the workspace Checks list and the West detail returned HTTP 403.

The administrator used **Open Checks** in each resource group row and read only
the records in that group. The collaborator opened the East link in a separate
Chromium session and saw the East Check. Their request for the resource group
directory remained forbidden. Opening the Check detail, returning to the list
and refreshing preserved the group. The scoped API returned one East record on
the first page and zero on the next. The West group link and the unqualified
workspace list returned HTTP 403. The Console kept the West scope after the
denial, and a link with an unavailable workspace stopped before a Checks request.

Focused tests also checked that an explicit resource-level denial prevents the
group list from reaching storage and that the Console rejects a response that
fails to confirm its requested group. This exercise covered scoped reads and
role assignment. It did not execute a Check or install a Helm release.

## Handing off the last workspace administrator (2026-11-27)

An installation administrator created `Shipping Control` in the production
Console against the real Admin HTTP service and disposable PostgreSQL. Another
synthetic account initially held **Review runs**. Its separate Chromium session
received HTTP 403 when requesting the workspace member list. Before the change,
the sole administrator downgraded their role to **Review runs** and received
HTTP 204. A second isolated test of **Disable member** also returned HTTP 204
before migration `0033`. Reopening the member link in each case showed that the
installation role alone did not grant member management. The other member's
access remained read-only.

With the guard, **Save access** and **Disable member** both returned HTTP 409 for
the sole administrator. The error directed the operator to grant **Manage
members** to an active successor with a password set. After that grant, the
successor reopened the member page from their own browser session. The former
administrator then changed to **Review runs** successfully. Their member list
request returned HTTP 403. The successor added another reviewer and read back
the intended roles in `Shipping Control`.

The PostgreSQL test excluded pending password setup, a disabled account and a
disabled membership from the available administrator count. A concurrent
downgrade and membership disablement left one active administrator. Only the
committed change created an audit entry.

A separate browser exercise disabled the only administrator's installation
account. The request returned HTTP 204 and ended their session. A remaining
installation administrator received HTTP 403 when reading the workspace members.
Re-enabling the account restored its existing membership after a new sign-in.
This exercise used local services and controlled Kubernetes metadata, without
installing a Helm release or executing a workload.

## Replacing a lost first-password setup link (2026-11-27)

An installation administrator created a synthetic ordinary account in the
production Console against the real Admin HTTP service and a disposable
PostgreSQL database. The create response was HTTP 201. Refreshing the browser
removed the one-time link from view. Before the change, the installation account
row showed **Active** and **Reset password**, with no indication that the holder
had not set a password. The replacement opened a reset form. Submitting the old
link returned HTTP 400, while the replacement accepted the same password.

The corrected account row showed **Password setup pending** after refresh.
**Create new password setup link** issued a new link for the first-password form.
The original returned HTTP 400 and directed the recipient to request a replacement
from the sender. The replacement returned HTTP 204. The holder then opened the
Console in a separate Chromium context, signed in with HTTP 200 and entered the
assigned Default workspace. The holder's request for the installation account
directory returned HTTP 403. The administrator refreshed the directory and read
back **Password set** and the regular **Reset password** action.

A focused PostgreSQL test exercised link expiry and cleanup, an older link after
replacement, a bootstrap account and installation account recovery. It checked
that ordinary accounts could neither list installation accounts nor issue a
password link. A controlled browser test checked the Console display when the
server omits the new setup field. Screenshots show account status or an error
message and contain no one-time link or credential. This exercise did not use
an installed Helm release.

## Selecting a same-name workspace during a member handoff (2026-11-27)

An installation administrator used the production Console and real Admin HTTP
service with a disposable PostgreSQL database. The administrator created two
workspaces named `Nightly Dispatch`, with slugs `dispatch-east` and
`dispatch-west`. Both create requests returned HTTP 201. The Workspaces list
showed both slugs. Before the change, opening **Manage members** from either row
showed the same workspace name above the writable form. A workspace
administrator and a separate ordinary collaborator also saw two identical
workspace options under **Account**.

The corrected selector showed both slugs. The collaborator selected the East
option and checked **Workspace access and environment**, which reported Viewer
and `dispatch-east`. The West option reported Operator and `dispatch-west`.
The third workspace, for which neither collaborator had membership, did not
appear in either selector.

The workspace administrator kept West active and reopened the saved East
members link. The member form showed `dispatch-east` under **Members of**.
Adding the isolated account returned HTTP 201 for East and the confirmation
identified that slug. Reopening the two member links showed the new grant in
East only. The existing role for the same account in Default remained unchanged.
A focused Chromium regression also checked the distinct chooser options,
the member target after refresh and an unavailable member link. This exercise
used controlled Kubernetes metadata and did not run jobs or deploy a release.

## Handing off a shared browser with an unfinished Job (2026-11-27)

Two ordinary Operators signed in separately to the same workspace, using the
same desktop Chromium tab in sequence. The production Console was served by
the Admin HTTP service against a disposable PostgreSQL database. A controlled
Kubernetes namespace mapping enabled the Job editor. No installed Helm release
or Kubernetes execution was part of this exercise.

Before the change, the first Operator edited the name and shell script of a Job
draft. The draft survived opening **Account** and returning to the editor in
the same session. **Sign out** ended the session immediately and cleared the
draft without a confirmation. The second Operator started a separate draft in
a blank editor. When the first Operator signed in again, both earlier drafts
were absent.

The corrected flow displayed the discard confirmation before leaving. **Keep
editing** returned to the same editor and restored the entered name and script.
It made no logout request. **Discard drafts and sign out** then sent one logout
request and received HTTP 204. The second Operator saw a blank form, entered a
separate draft and confirmed sign-out. The first Operator signed in again and
saw a blank form. Signing out after opening that form without edits did not
prompt. Neither Operator sent a definition write. Focused draft-storage checks
also covered workspace and session scope, unchanged definitions, cleared
bindings and a browser that refused storage writes. A stored Function snapshot
remained clean after reload until the author entered a change. Previously
retained Function edits without that marker still prompted. An existing
Chromium check verified local cleanup and clear status after a failed server
logout.

## Confirming installation-wide account disablement (2026-11-27)

An installation administrator and a synthetic collaborator used separate
Chromium contexts against the production Console build, local Admin HTTP and
disposable PostgreSQL 17. Two independent collaborator sessions could read
Jobs in Batch Test and Batch Prod. In the original Console, one click on
**Disable account** submitted the change and returned HTTP 204. Both sessions
then failed session validation, and a fresh sign-in was rejected (HTTP 401).

The revised confirmation named the account and described the installation-wide
effect. Canceling sent no update and both sessions retained their access. A
simulated HTTP 503 displayed the uncertain-state notice and disabled repeat
submission. **Close and check status** re-read the account list, which returned
**Active** because the intercepted request had not reached Admin. The next test
action explicitly confirmed the change. One request reached Admin and returned
HTTP 204. The administrator saw **Disabled** after refreshing and reopening the
installation account list. Both former sessions then received HTTP 401 for a
Jobs request, and a new sign-in was also rejected with HTTP 401.

The scoped PostgreSQL read confirmed the disabled account, zero sessions,
two retained workspace memberships and one disablement audit row attributed to
the installation administrator. A delegated workspace administrator still had
member controls and no installation account controls. A focused Chromium
regression verified that the last installation administrator protection leaves
the confirmation actionable. The exercise used a local Admin fixture without
an installed release.

## Checking the local image cache on eligible nodes before an offline change (2026-11-27)

The received `kind-install1` chart rendered eight image references using its
provided values. The seven OrbitJob component references used preview tags.
The independent Fluent Bit reference included its tag and SHA-256 digest. The
retained preview cluster and LAN cluster reported four Linux arm64 nodes in
total, running containerd 2.3.4 with `crictl` 1.36.0.

The documented fresh-pull check stopped on the collector reference already
present in the preview node's cache and requested an uncached canary. The new
[read-only cache check](operations/registry-mirrors.md#check-local-images-before-an-offline-change)
resolved all eight references on the same preview node and returned exit `0`.
Against the same preview candidate list, each of the three LAN nodes returned
exit `1` with the collector cached and seven preview references missing. This
comparison tested the same exact preview references on both clusters. A change
using the LAN installation's images requires its own rendered list.

The candidate collector DaemonSet selected Linux and tolerated the control-plane
taint. The live LAN collector reported three desired and three ready Pods. The
Admin API Deployment had an empty toleration list. These placement differences
determined which cache rows an installer would require for an actual change.
An attempt to check the LAN worker through the other cluster's kind container
returned exit `2` before a CRI check. Registry connectivity and new Pod startup
were outside this exercise. Output used local CRI reads only, with no image
pull or change to the nodes or releases.

## Registry repository and image digest preflight (2026-11-27)

The received `kind-install1` Chart passed Helm lint and rendered seven
OrbitJob component images under a simulated internal prefix. The Fluent Bit
collector retained its separate `cr.fluentbit.io` reference. This preview
render used tags for the seven component images and an index digest for the
collector. Published installation bundles can pin the component manifests
through their image values. The revised
[image inventory procedure](setup/installation.md#verify-image-access) showed
all eight references. Setting the collector's complete internal reference
changed its repository and preserved the packaged index digest.

A temporary registry protocol fixture served the actual packaged Fluent Bit
index and its Linux arm64 and amd64 manifests. Requests from a separate Linux
network namespace matched all three recorded SHA-256 digests. The fixture
responded at its registry base path and returned HTTP 404 for the wrong
repository or an image configuration digest requested as a manifest.

The retained preview's arm64 node reported the collector Ready with
`IfNotPresent`. CRI already had the expected reference from the earlier image
load. The documented canary check stopped on that local image and issued no
pull. The fixture checked manifest access. Production registry authentication,
TLS, layer delivery and new kubelet pulls were outside this exercise. No
existing release, image or node configuration changed.

## Checking retained archive volume expansion before upgrade (2026-11-27)

The retained `kind-install1` archive used a 10-GiB StatefulSet claim template
and a bound 10-GiB PVC and PV. The live `standard` StorageClass used
`rancher.io/local-path` with `allowVolumeExpansion` unset. The bound PV's
reclaim policy was `Delete`.

The received chart and values passed their package checksums. The original
Helm lint, template and `helm upgrade --dry-run=server --hide-secret` all
succeeded for a candidate changing only `logs.storage` to `20Gi`. An API
server dry-run patch containing the rendered StatefulSet claim template
rejected the immutable `spec.volumeClaimTemplates` change. A separate API
server dry-run request to expand the existing PVC to `20Gi` was refused
because expansion was unavailable for that binding.

The [archive storage preflight](operations/upgrading.md#check-archive-storage-before-upgrade)
read the same live binding and reproduced both rejections using the
documented commands. A separate candidate retaining the `10Gi` template
passed the StatefulSet check. The release revision and status, StatefulSet
template, PVC request and capacity, and PV binding remained unchanged.
An actual resize, backup import and storage migration were outside the exercise.

## Isolated PostgreSQL restore target and transaction (2026-11-27)

Two disposable PostgreSQL 17.12 instances supplied a real custom-format
archive and a separate recovery target. The archive contained two fixture
jobs, three runs and a synthetic ledger. Reviewed roles came from the
source's `pg_dumpall --roles-only` output. The original restore block accepted
an occupied target and restored the expected row counts alongside a fixture
table left by an unrelated rehearsal.

The revised [isolated restore procedure](operations/backup-and-recovery.md#restore-in-isolation)
refused the occupied target before prompting for writes. An empty target with
a pre-provisioned `pgcrypto` extension restored the expected data. Separate
Admin and runtime logins could read their expected rows, and the runtime
remained unable to read the jobs table. An archive with a grant to an absent
role failed during ACL import. The transaction rolled back the destination
tables and data. Role preparation remained separate from the database import.

The verified restore used PostgreSQL 17.12 for both servers, a 17.12 dump
client and a 19.0 restore client. A separate 19.0 dump was readable in a
17.12 archive listing. That listing establishes archive readability only.
The exercise used only the isolated fixture servers and did not change an
installed OrbitJob release.

## Checking execution namespace ownership across releases (2026-11-27)

The retained LAN cluster ran deployed release `orbitjob-system/orbitjob` at
revision `1`. Its ready Operator mapped `lan-batch`, and the Admin, Operator
and archive RoleBindings there named service accounts in `orbitjob-system`.
The live Roles, RoleBindings and the execution NetworkPolicy carried the
original release's Helm ownership. The archive StatefulSet was ready.

The received v0.3.0 Chart rendered a separate candidate named
`orbitjob/orbitjob-team2` against three existing namespaces. For `lan-batch`,
Helm server dry run refused the existing NetworkPolicy ownership and all six
execution Roles and RoleBindings returned `AlreadyExists` in isolated
Kubernetes create dry runs. A distinct namespace, `orbitjob-tasks`, accepted
all six prospective RBAC objects in dry run. Its full Helm dry run still failed
because the task ServiceAccount retained the first release's ownership.
The third target, `default`, passed both dry runs in that cluster. It was used
as an existing fixture for the ownership comparison.

The [namespace ownership check](setup/installation.md#check-execution-namespace-ownership)
now identifies the live mapping, existing RoleBindings and NetworkPolicy for
the first target, and the retained ServiceAccount for the second target. The
third target and an absent namespace passed the ownership check. Checking the
existing namespace under its own release still passed. Existing Role and
RoleBinding identities and subjects stayed unchanged. The checks created no
release, namespace or database object.

## Adding an execution namespace while preserving an existing workspace (2026-11-27)

The retained `kind-install1` release supplied its installed Helm values, and
the original packaged Chart rendered a new-workspace override. Giving the new
override only its own namespace mapping succeeded and removed the old mapping
from the candidate Deployments and its RoleBindings. A candidate carrying both
mappings preserved the old bindings and added the new ones.

The [workspace namespace assignment procedure](setup/installation.md#add-an-execution-namespace-for-another-workspace)
used the same actual release values and packaged Chart. The live check refused
an absent namespace and refused the namespace already assigned to the existing
workspace. A render-only candidate with a simulated prepared namespace rejected
a workspace slug and the existing workspace ID. With a distinct target ID it
preserved every installed value except the appended mapping. It rendered the
Admin, Operator and log archive RoleBindings for both namespaces. A separate
render with a custom release name and namespace checked the generated release
resource name and RoleBinding service account subjects. Live Helm values
remained unchanged. The new workspace, namespace and upgrade were exercised as
a render-only candidate.

## Candidate migration compatibility before upgrade downtime (2026-11-27)

The retained `kind-install1` preview provided a read-only PostgreSQL export
of 29 applied migrations. A private copy of the received Chart omitted
`0029_workspace_access_presets`. A second copy changed the bytes of the same
file by adding a comment. Both candidates passed Helm lint and upgrade
rendering.

The [candidate database migration check](operations/upgrading.md#validate-candidate-database-migrations)
compared the live ledger with the decoded strings in the candidate migration
ConfigMap. It accepted the original package, rejected the missing file and
rejected the changed checksum. It also accepted the applied prefix of a
locally packaged current candidate, reporting migrations `0030` and `0031`
as pending. The PostgreSQL ledger export was byte-for-byte unchanged after
all four checks. The verifier was built locally with the release package
recipe. The exercise ran before submission pauses and applied no migration
or Helm upgrade.

## Preserving external PostgreSQL TLS settings at handoff (2026-11-27)

The checksum-verified v0.3.0 package tested an isolated PostgreSQL 17.12
instance over TLS. The received configuration binary accepted a bare
PostgreSQL URI when the receiving workstation supplied `PGSSLMODE=verify-full`
and `PGSSLROOTCERT`. Its generated external installation settings contained
neither the TLS mode nor the root CA option. With both workstation settings
removed, the generated runtime credential could still connect. The same
tool reported an encrypted session without full certificate verification.

The revised [external database intake](database-setup.md#confirm-the-external-database-before-setup)
checks those two workstation settings against the private URI. The candidate
binary rejected both the read-only check and first setup with inherited-only
values. Blank URI options were rejected when the corresponding workstation
settings were present. The role catalog fingerprint was unchanged across
these rejections and no output state or environment file was created.

Explicit URI values, including an encoded root CA path containing a space,
took precedence over conflicting workstation values. Fresh setup preserved
both explicit options in the generated endpoint. The same generated runtime
DSN connected without workstation variables while its referenced CA file
was readable, failed with that file temporarily unavailable, and connected
after the file was restored. This checks the mode and root CA at the tested
consumer. It does not verify Kubernetes file mounts or client-certificate
distribution. No existing installation or Kubernetes object was changed.

## External PostgreSQL identity preflight (2026-11-27)

The checksum-verified `kind-install1` package supplied the Chart and macOS
configuration binary. In a disposable PostgreSQL 17.12 instance, the same
login owned the intended database and a second database. The packaged tool
accepted the second database over verified TLS, created seven server-wide
OrbitJob roles and generated a configuration for that database.

The candidate [external database preflight](database-setup.md#confirm-the-external-database-before-setup)
used the same server. The read-only check preserved the PostgreSQL role and
password inventory and the local file contents. Guarded setup rejected a
wrong database, a wrong expected login and a matching login without the
required privileges before changing the database or creating output files.
The TLS check reported the PostgreSQL session protocol separately from the
client certificate policy. With `sslmode=require`, it observed TLSv1.3.
With `verify-full` and a mismatched hostname, the client rejected the server.

The new documented setup and Secret assembly ran with the intended database.
The eight populated Secret keys matched the received Chart. A client fixture
inspected the manifest privately. The checks did not contact a Kubernetes API,
run Helm installation or apply numbered migrations. The candidate binary was
built with the release package recipe for this test.

## Reviewing retained logs with read-only access (2026-11-27)

Two ordinary workspace members used separate Chromium sessions against the
production Console build, a local Admin HTTP fixture and disposable PostgreSQL.
The fixture supplied a successful Job Run and a sealed archive on a local test
filesystem. The reviewer used the **Review runs** grant and a separate log-read
policy to open the Job definition, Run and retained output.
The original Console showed **Delete retained logs** and opened its
confirmation even though the exact policy probe allowed `instance:ReadLogs`
and denied `instance:DeleteLogs`. An authenticated deletion request from that
isolated reviewer returned HTTP 403, and the archive stayed sealed.

The corrected Console allowed the reviewer to inspect, copy and download the
same output. Both the browser clipboard and the exported file contained the
expected acceptance record. The deletion menu was absent. A second member with
the same Viewer role and an explicit grant of `instance:DeleteLogs` for that
Run could still open the confirmation and selected **Keep logs**. The second
session sent no deletion request and the archive stayed sealed.

Focused HTTP tests covered exact Instance and Function resources, Function
group matching, and explicit deny precedence. Desktop recovery coverage
confirmed that the menu disappears on an archive read failure and remains
absent when the refreshed response omits the authorization field. The test
exercised archive reads and permissions without running a cluster workload
or completing an archive deletion.

## Sharing a Job across two workspaces (2026-11-27)

Two isolated workspaces contained Jobs named `nightly-reporting`. A member
who operated Jobs in Batch Test and reviewed Jobs in Batch Prod opened a
colleague's Prod Job address in Chromium against a production Console build,
local Admin HTTP and disposable PostgreSQL 17. The original address contained
no workspace. It returned HTTP 404 in the existing Test tab and HTTP 200 in a
new tab initialized to Prod. Selecting Prod in **Account** opened Overview.
Pasting the original address again then opened the intended Job.

The corrected **Copy Job link** action included Prod, the Definition tab and
an independent query parameter. Denied clipboard access exposed the same
URL for manual copying. In the existing Test tab, Console showed both
workspace names and made no request for the Prod Job before the recipient
confirmed **Open Batch Prod**. The request then returned HTTP 200 for the
intended definition. The recipient held only Viewer access there. The policy
probe allowed `job:Get` and denied `job:Trigger`. Opening the same link in a
new tab preserved the original Test Job and its Definition tab.

A recipient limited to Test saw a generic unavailable message and could
continue working in Test. No request targeted Prod and its name was omitted.
The old unqualified link continued to resolve against the active workspace.
The test exercised desktop navigation, actual authorization and the isolated
definition read model. It did not execute workloads or use an installed release.

The Prod Viewer still saw **Trigger** on the Job detail page. The exact
authorization probe for that Job returned `job:Get` allowed and `job:Trigger`
denied.

## Concurrent workspace member edits (2026-11-27)

Two workspace administrators and an ordinary member signed in to three
independent Chromium contexts against a production Console build, local
Admin HTTP and disposable PostgreSQL 17. Both administrators opened the
same member's **Change access** form. The first changed the member to
**Review runs**. The first save returned HTTP 204 and the member's nightly
Job read changed from HTTP 403 to HTTP 200. In the original Console, changing
only the role in the second administrator's old form resubmitted its earlier
policy and returned HTTP 204. The ordinary member's Job read returned to
HTTP 403.

In the corrected Console the second save returned HTTP 409 and the original
draft remained visible. The member kept the Job read (HTTP 200), and **Access
history** contained only the first saved edit. The second administrator
selected **Load current access**, kept the newly saved policy and explicitly
saved the intended role. That request returned HTTP 204 and the member's Job
read stayed at HTTP 200. The same member's manual trigger remained forbidden
(HTTP 403). The history listed the two committed edits with their respective
actors. The test used the deployed Admin database role in the local fixture.
Helm installation and workload execution were outside this verification.

Focused service tests covered differences in role, status, bound policies and
permission boundary, and confirmed that ordering the same policy IDs
differently does not cause a conflict. Rejected drafts caused no write or
audit event.

## Reviewing a member's saved access updates (2026-11-27)

A workspace administrator and a Viewer signed in to separate Chromium contexts
against the production Console build, a local Admin HTTP fixture and disposable
PostgreSQL 17. While the administrator edited access in **Accounts**, the
Viewer's request for the other Job returned HTTP 403. Saving **Review runs**
returned HTTP 204, and the same Viewer session then read the Job (HTTP 200).
The original member list survived reload with the new access but displayed
neither the actor nor the time. A read-only database query confirmed that the
transaction had already saved the workspace, member, actor, time and update.

In the corrected Console, canceling the same draft created no history entry.
After a successful save and reload, **Access history** showed the administrator,
time, recorded access update and event identifier. The browser clipboard
contained the matching member, actor, timestamp, update and event identifier
after **Copy**. The Viewer could exercise the new access but received HTTP 403
when requesting the history directly.

The HTTP/database test ran with the deployed Admin database role. It verified
newest-first ordering, 20-row truncation, an allowlisted response and rejection
of targets outside the selected workspace. It also verified session and
password-confirmation requirements, and denial of direct function execution to
the runtime database role. The official migrator, run as `orbitjob_migrator`
against a separate database, applied `0031` over `0030` with all 30 preceding
checksums unchanged. The browser fixture exercised membership changes and reads
without an installed cluster or scheduled workload execution.

## Rotating a scoped automation key (2026-11-27)

A workspace administrator signed in to production Console builds in Chromium
served by a local Admin HTTP integration fixture backed by disposable
PostgreSQL 17. The account had no installation administrator role. Two Job
definitions represented independent nightly reporting and warehouse callers.
The original Console retained the nightly policy after confirmed issuance.
Filtering for the warehouse policy showed only its checkbox, while **Selected**
listed both policies. The second create request sent both policy IDs, both
bindings persisted in PostgreSQL, and the warehouse caller could read the
nightly Job (HTTP 200).

In the corrected Console, each confirmed issuance cleared its own workspace
form. The same filtered second creation showed, sent and persisted only the
warehouse policy. The warehouse key read its own Job (HTTP 200), was denied a
nightly Job read (HTTP 403), and was denied a trigger of its own read-only Job
(HTTP 403). A replacement for the nightly caller could read and trigger the
nightly Job (HTTP 200 and HTTP 201) while the old key still authenticated.
It could not read the warehouse Job (HTTP 403). After **Confirm revoke**, the
old key returned HTTP 401. The replacement and warehouse keys retained their
respective permissions. PostgreSQL confirmed the old key's revocation and the
independent policy bindings. Focused state tests covered pending and unknown
creation, workspace draft isolation and clearing all fields on success.
Four desktop Chromium regressions covered retained draft restrictions, one-time
copy and reveal, navigation while a request is pending, and unknown outcome
recovery after a disconnect.

The HTTP service published the accepted JobRun to an in-memory Kubernetes
client. This exercise covered the Console, authorization and persistence.
It did not run a scheduler, execute a workload, or change an installed release.

## Intranet Console route preflight (2026-11-27)

The retained `orbitjob-lan-1126` installation had a ready Admin Deployment,
a ClusterIP Service and a loopback Console origin at `http://127.0.0.1:18128`.
It had no Ingress resource. A fresh Chromium context opened this origin and
signed in to `/console/overview` with the lab's existing Viewer account.
The anonymous session route returned HTTP 200 with its configured origin and
HTTP 403 with a different origin port or hostname. The checksum-verified
`kind-install1` Chart rendered an internal DNS Ingress host and retained the
non-default port in the Admin HTTPS origin.

A disposable certificate-verified HTTPS listener returned HTTP 302 for one
public path at a time. The original [installation route check](setup/installation.md#verify-the-installation)
reported success for those redirects. The revised check reported the failing
path and HTTP 302 for each of `/console/`, `/openapi.json` and
`/api/v1/auth/session`. It passed when all three returned HTTP 200 directly
and passed on the retained installation over the original loopback route.
The TLS probe also observed distinct certificate trust, hostname and
unreachable port errors. Only the disposable listener exercised HTTPS.
Cross-machine Console sign-in remains unverified. No release or gateway
configuration changed.

## Administration workstation handoff (2026-11-27)

An isolated Linux receiver with an empty home directory verified the
`kind-install1` archive checksum and extracted the OrbitJob Chart. Its
version matched the live release metadata. The selected kind Kubernetes API
was published at `https://127.0.0.1:55376` on the original management host and
refused connections from the receiver's own network namespace. The receiver
had no original host credentials. Receiving the installation artifacts left
the Kubernetes management route unavailable.

The [workstation handoff procedure](setup/installation.md#continue-operations-from-another-administration-workstation)
lists the context and endpoint locally before querying Kubernetes and Helm.
On the original authorized route, the revised command blocks confirmed
Kubernetes v1.37.0 and `orbitjob` revision 1, deployed in `orbitjob-system`
with Chart `0.3.0-preview.20261127.sc2c342190dd7`. These checks used an explicit
kubeconfig and an empty Helm home. The receiver stopped at the unreachable
Kubernetes API. The retained preview's Helm notes specified a loopback Console
origin. A separate intranet HTTPS origin and a second authorized management
route were outside this verification. No release, account or network
configuration changed.

## Checking unresolved execution evidence during a live batch handoff (2026-11-27)

The retained LAN release `orbitjob-system/orbitjob`, revision `1`, was
deployed. All six component workloads reported their expected ready counts.
The Admin Service's health, OpenAPI and anonymous session routes responded.
Scheduler, Operator, archive and both Admission Pods responded to direct
readiness requests. The live Admission configuration pointed to the release's
Service and selected `lan-batch` for ScheduledJob and WorkflowJob writes.

The healthy archive and Scheduler endpoints exposed the shared isolation
collection and timestamp gauges with initial zero values. The Operator's
collection succeeded and reported one `CancelUnknown` run in the mapped
scope. The [batch handoff check](operations/monitoring.md#verify-unresolved-execution-evidence-from-the-operator)
first encountered an expired live Lease, about 31 seconds old with a
15-second duration, and reported an unverified result. On a later read the
same holder remained fresh across the metrics request. The Operator's complete
observation was 8.4 seconds old, with zero `ExecutionUnknown` and one
`CancelUnknown`.

In isolated replays, a captured archive response and an older captured
Operator response each returned an unverified result. The live exercise only
read existing component, Lease and isolation evidence. Admission writes and
new workload execution were outside the exercise. The `CancelUnknown` count
required review before treating the batch handoff as complete.

## Operator Lease verification at batch handoff (2026-11-27)

The `kind-install1` receiver took over the retained preview installation
using its packaged README, Helm and kubectl. The Operator Deployment
reported one ready replica, but the Lease read timed out during that check.
On a later successful read from the same context and namespace, the Lease
object was 6,819 seconds old and its recorded renewal was about 1.6 seconds
old with a 15-second lease duration.

The captured metadata was replayed after expiry through an isolated kubectl
fixture. The previous `orbitjob doctor` reported `[OK]` based on the holder
identity alone. The revised command reports `[FAIL]` with the expiry and
observation timestamps. Targeted tests cover a current renewal, expiry at
the time boundary, an absent or unreadable Lease, missing or invalid fields
and a renewal ahead of the observation clock.

The kubectl command in the [batch handoff procedure](operations/monitoring.md#hand-off-an-installation-before-a-batch)
read the live Lease and recorded the renewal, duration and observation time.
The diagnostic replay used no live API credentials. The checks did not
change the preview release or submit a workload. They establish the Lease
result at the recorded observation time. Batch readiness was unverified.

## Candidate CRD validation before upgrade downtime (2026-11-27)

A private copy of the checksum-verified `kind-install1` chart replaced the
JobRun CRD's `v1alpha1` version with `v1alpha2`. The original candidate
preparation checks, Helm lint and upgrade rendering, both passed. The
retained preview API server still recorded `v1alpha1` as a stored version.
Applying the fixture in a server dry run failed on `status.storedVersions`.

The new candidate CRD preflight accepted the original chart and saved the
exact CRD output for the later apply. With the previously accepted file
selected, a second check of the incompatible fixture rejected it and cleared
the saved selection. The live four CRDs retained their resource versions,
generations, stored versions and served versions after the checks. The
test used server dry runs and metadata reads, with no persistent apply or
upgrade.

## PostgreSQL archive payload preflight before recovery (2026-11-27)

PostgreSQL 17.12 from the retained `kind-install1` preview supplied a
read-only custom-format export of `public.schema_migrations` data only.
The local test removed 256 bytes from a copy after the table of contents.
Other files in the test inventory were nonsecret placeholders. PostgreSQL 19.0
`pg_restore --list` and the original checksum verification both accepted
the truncated copy. Its checksum file also let the original restore
selection accept that copy as a source.

The revised backup and restore selection blocks were replayed against the
intact and truncated files. The added archive content check rejected the
truncated copy before creating checksums and rejected the previously
checksummed truncated copy before selecting it for restore. The intact copy
passed both blocks. The check generated SQL to `/dev/null` with PostgreSQL
connection settings pointing to an unavailable endpoint. The test imported
no roles, ran no restore and did not change the installation database.

## Granting a scoped batch handoff (2026-11-27)

A workspace administrator used the production Console with real Admin HTTP
handlers and disposable PostgreSQL 17.12. The account had no installation-wide
authority. Starting policy creation from **Accounts → Custom policies**
previously selected 37 workload and monitoring actions. In the revised
builder, the administrator started with zero actions, selected the exact Job
scope, added the two required Job actions and added a separate statement for
the existing Run. Switching templates and returning to an empty selection
preserved the draft scope in a focused browser test.

The recipient signed in with an ordinary account and opened the workspace
and detail links supplied by the administrator. The granted Job and Run
details returned HTTP 200, the Job trigger returned 201 and the Run cancel
request returned 200 with its observed phase still `Running`. Another Job,
another Run and the workspace Job list were denied. Exact permission checks
also denied editing the granted Job and canceling the unrelated Run. A second
ordinary account could read its warehouse Job and Run, but had no trigger or
cancel grant for those resources and could not read the first Job. These checks
used an in-memory Kubernetes client. Actual execution and terminal cancellation
were not verified.

## Publishing and handing off a recurring Job from the desktop (2026-11-27)

An existing ordinary author signed in to the isolated onboarding installation.
From **Overview → Create a job**, the author entered a shell command and used
the assigned `onboarding-work` namespace. In **Schedule**, the author chose
**Scheduled and manual** and used the generator to set a daily time of 01:00
UTC (09:00 China Standard Time). The checked expression was `0 1 * * *`.
The cluster check and confirmed save each returned HTTP 200. The Console
reported **Saved version is ready** and opened the published Job.

The installed Console's active Definition displayed the command and cron
expression. Current Console assets loaded against the same installed Admin API
also showed the schedule time zone. The author used **Copy Job link** from
**Definition**. The link retained the workspace and tab. A separate Viewer
account accepted a scoped invitation in the installed Console and opened the
copied link from its own Chromium session. The Job read returned HTTP 200 and
the recipient saw the command and UTC label in **Definition**. The recipient
then opened **Runs**, which showed **No runs to show** at the observed time.
This established the saved configuration, active Job and reader access before
the first observed scheduled execution.

On a later read of the same Job, the installed Console showed Run #4 with
trigger **Schedule**. The Admin API recorded creation at
`2026-11-27T01:00:02.428336Z`, **Succeeded**, and one Attempt completed at
`2026-11-27T01:00:17.130735Z`. **Execution logs** displayed the expected
`Daily roster refresh checkpoint` marker. The retained ledger did not include
a separate planned-time field for that Run. No one submitted a manual trigger
during this verification.

On the initial candidate, the same Viewer could open **Trigger**, reach an
enabled **Confirm trigger** action and open **Edit definition** with editable
fields. The account's permission checks allowed `job:Get` for the exact
namespace and definition name, denied `job:Apply` on that definition and
denied `job:Trigger` on the active Job revision. The exploratory clicks sent
no workload mutations.

After the Job detail controls were updated, both accounts opened the same
published revision through the same installed API. The Viewer retained **Copy
Job link**, **Definition** and **Runs**. The denied **Edit definition** and
**Trigger** actions were absent. The author's effective permissions allowed
the same three exact actions, and both controls remained available to the
author. The retest sent no workload mutations and the Viewer still saw no
recorded executions.

## Reviewing saved access before enabling a workspace member (2026-11-27)

A returning team handoff used **Invoice Coverage 1127** on the retained
onboarding installation. An existing administrator with an explicit
workspace administrator membership opened **Administration → Accounts**.
The member and policy directories returned HTTP 200. A disabled member
retained the Viewer role and the `invoice-evidence-read-1127` policy, with
no permission boundary. A read-only PostgreSQL query confirmed the role,
status and single binding. A separate ordinary account retained its
independent Default workspace membership.

The previous current-source Console attempted a status-only PATCH as soon
as the administrator selected **Enable member**. The browser intercepted
that request before forwarding it to the installation. It did not contain
an expected access snapshot. With candidate assets and the same installed
API, selecting **Enable member** opened a confirmation showing the workspace,
saved role, attached policy and boundary. The administrator cancelled.
There was no PATCH. Focus returned to the member's action, and a fresh
directory read still showed **Disabled**.

A focused browser fixture exercised confirmation against a concurrently
changed policy. The first request carried the originally reviewed snapshot
and returned HTTP 409. Closing and refreshing exposed the replacement
binding. A second explicit confirmation used that snapshot and the fixture
read back **Active**. Existing Admin service tests covered matching and stale
snapshots and delegation checks for restoring a saved grant. The actual
installation's member status and grants remained unchanged. See
[invite and manage members](accounts.md#invite-and-manage-members).

## Finding the right account in a workspace roster (2026-11-27)

An administrator opened **Administration → Accounts** for Default on the
retained onboarding installation. The installed API returned HTTP 200 with
13 membership records. A read-only database count also returned 13, and
the member listing function has no pagination. The previous Console showed
all 13 rows with no member search. Two pairs of members shared a display
name. One pair had different policy bindings. Their login usernames were
visible in the roster and distinguished the two rows.

With candidate Console assets and the same installed API, **Find member**
matched both rows by display name. The selected login username narrowed
the result to one row. **Change access** opened that username's dialog,
which the administrator cancelled. A search with no match cleared the
result list, and **Clear search** restored all 13 rows and focus to the
search field. Search and cancellation issued no membership requests. No
roles or policies changed. A separate ordinary operator signed in to the
same workspace and opened `daily-roster-refresh-1127` from Jobs. The Job
detail request returned HTTP 200. This independent read used an existing
grant.

A focused browser fixture verified search by display name and login
username, case and whitespace handling, the matching access dialog,
clearing an empty result and zero additional member requests. See
[invite and manage members](accounts.md#invite-and-manage-members).

## Reviewing two member grants at invoice-coverage handoff (2026-11-27)

The isolated `installed-onboarding-1126` Helm deployment received a new
synthetic `Invoice Coverage 1127` workspace. Its lead signed into the current
Console as a workspace administrator. The Account page showed the workspace
role and no installation administrator privilege. The lead opened the
existing per-member **Access history** entry, which returned HTTP 404 from the
older installed API. This checkout used current Console assets and the
installed backend throughout.

The lead created the `invoice-evidence-read-1127` policy with `check:Get` and
`check:List` grants in this workspace. The real policy write returned HTTP
201. Two ordinary accounts accepted separate workspace memberships. The
temporary invoice evidence reviewer received the new policy. The general
viewer received the installed `ReadOnlyAccess` policy. In the previous member
list, both appeared as **Existing access** and **Active**, even though their
assigned policies differed. Each account checked `job:List` for the same
workspace ARN in **Account → Check a permission**. The temporary reviewer was
denied and the general viewer was allowed.

A separately signed-in workspace administrator took over the handoff. With
the updated Console, the **Assigned policies** entries on those two active
member rows showed `invoice-evidence-read-1127` and `ReadOnlyAccess` directly.
The names came from the policy directory for that workspace. The comparison
used the actual permission decisions from the two ordinary accounts. The
older backend's HTTP 404 prevented verification of historical audit readback
on this installation.

The successor selected **Disable member** on the temporary reviewer's row.
The single request returned HTTP 204 and the member list read back that
row as **Disabled**. The general viewer remained **Active** and independently
checked the same `job:List` resource before and after the change. Both checks
returned HTTP 200 with an **Allowed** decision.

## Signing out a shared workstation while keeping the current session (2026-11-27)

The ordinary `batch-collaborator` account signed into the isolated
`installed-onboarding-1126` Helm deployment from two independent desktop
Chromium contexts. The contexts used different desktop user-agent strings
and held two distinct sessions. Both opened the existing
`daily-roster-refresh-1127` Job through the normal Jobs list.

The previous Account UI labeled every other session **Another browser session**
and displayed only its expiration. The actual session response from the
installed API returned `created_at` and `expires_at` for each session. It did
not supply device metadata. The updated Console shows the actual sign-in and
expiration times in UTC and repeats the selected session's times in the
confirmation. The current session remains labeled **This session**.

In a fresh pair of independently signed-in contexts, the selected row's
displayed sign-in time matched the session marked current in the shared
workstation. **Cancel** sent no revocation request. **Confirm sign out** sent
one DELETE for that session and received HTTP 204. The reloaded session list
contained the same current session and all other earlier entries, with the
selected remote session removed. Refreshing Jobs in the remote browser returned
HTTP 401 and opened sign-in. The current browser's real Jobs refresh returned
HTTP 200 and kept the existing `daily-roster` filter and Job result.

## Opening a shared Function invocation from another workspace (2026-11-27)

The isolated `installed-onboarding-1126` Helm deployment contained the
successful invocation of `daily-clearing-variance-1127` in `Default`. An
installation administrator created `Clearing Review 1127` through Workspaces.
The current Add member action returned HTTP 404 against the older installed
API. The administrator used that installation's existing viewer policy and
compatibility invitation flow to grant the ordinary recipient access. The
invitation returned HTTP 201 and the same signed-in account accepted it at
HTTP 200. A fresh login and the Account workspace picker confirmed both
memberships.

The ordinary Function publisher opened the invocation through the real
history list in `Default`. The unchanged invocation address had no workspace
selection. The recipient opened it while `Clearing Review 1127` was active and
the installed API returned HTTP 403. The same recipient explicitly selected
`Default` through Account and read the same address at HTTP 200.

With the updated Console assets and the same installed API, the publisher
selected **Copy invocation link**. The copied address retained the exact Run
UUID and existing query fields and included the verified workspace. The legacy
address still returned HTTP 200 in the correct workspace. The recipient opened
the copied address in a second tab of the same browser. The confirmation named
both workspaces and no invocation request occurred before selection. After
**Open Default**, the detail returned HTTP 200 and its Run UUID matched the
link. The original tab remained in `Clearing Review 1127` with its Jobs search
for `recheck` intact.

An independently signed-in observer with access only to `Clearing Review
1127` received **Invocation link unavailable**. The page did not disclose the
destination name or offer a switch. It sent no invocation request and the
observer returned to Functions in the original workspace. The existing
**Copy Job link** action also retained its workspace and Definition tab on a
real Job read. The browser checks did not create or invoke a new workload.

## Handing off a Function invocation and matching its result (2026-11-27)

An ordinary publisher and an ordinary recipient used independent Chromium
sessions against the isolated `installed-onboarding-1126` Helm deployment.
An administrator granted the publisher Function Create, Get and List access.
The publisher created `daily-clearing-variance-1127` in the Console using an
image pinned by digest and fixed synthetic inputs for the November 27 closing
batch. The definition compares 63 expected and 58 accepted entries. The
creation returned HTTP 201 and the readiness panel confirmed the saved version.
The recipient opened the actual Function address with a separate account granted
Get, List, Invoke and ReadLogs for Function `#1` only. The confirmation's only
numeric input was the wait time. The invocation used the saved inputs.

The recipient's first confirmation produced no HTTP response. Activity retained
the original request, and **Retry same request** sent an idempotency key. The
retry received HTTP 503 with a temporary authentication error. After the
browser automation session restarted, the recipient recovered their isolated
account through a normal password reset and sign-in. The original browser
receipt was unavailable. The installed API then returned an empty terminal
history for this Function, and the test cluster showed no request object for it.
The subsequent deliberate invocation was a new request.

That invocation returned HTTP 201. **Open this execution** opened the matched
terminal record at HTTP 200. Its `occurrence_key` matched the accepted receipt.
The history returned one row with that key and the same Run UUID. The recorded
outcome was **Success**, and filtered container output showed
`close=2026-11-27 expected=63 accepted=58 variance=-5`. The installed server
did not return an execution revision or definition version on this historical
record. Current Console assets used the same installed API throughout.

Separately, the Functions collection initially offered **Create a function**
to an ordinary account whose workspace-scoped `function:Create` decision was
explicitly denied. After the Console change, two ordinary accounts both
received HTTP 403 from the collection. The capability check returned HTTP 200
for each, with opposite Create decisions. The denied account had no create
entry. The authorized Create-only account used the entry to open the editor.
Neither verification attempt saved a new Function.

## Reviewing concurrent Workflow condition changes (2026-11-27)

Two ordinary author accounts used independent Chromium contexts against the
isolated `installed-onboarding-1126` Helm deployment and current Console
assets. The first author created the separately named synthetic Workflow
`onboarding-work/audit-concurrent-review-1127` from an existing saved manifest.
The create check and confirmed save returned HTTP 200. Automatic starts stayed
paused. The second author received Workflow read access and an explicit Apply
grant scoped to this synthetic definition.

In fresh editor tabs, both authors loaded the same UID, resource version and
spec. The first author changed the `check-checksum` condition and the second
changed `audit-evidence`. Each changed its own task's `check-counts.phase` rule
from `Succeeded` to `Failed`. Both cluster dry runs returned HTTP 200 using
the loaded identity. The first author confirmed a save at HTTP 200. The
second author confirmed the stale draft and received HTTP 409. The Console
retained the second author's draft and displayed **Review the changed live
definition**, **Merge changes**, and **Replace draft with live spec**. An
independent read from Workflows returned HTTP 200. The first task's change was
present and the second task still had `Succeeded`.

The second author selected **Merge changes** and **Use merged draft**. In the
local DAG editor, both selected task forms showed `Failed`. A fresh cluster
check returned HTTP 200 and enabled **Save definition**. The author opened the
save confirmation and submitted the merged configuration once at HTTP 200.
An independent read of the saved Definition returned HTTP 200 and showed both
rules as `Failed`, with automatic starts still paused. The test did not invoke
the Workflow. This path used the existing merge and version protection.

An earlier attempt recorded an initial HTTP 409 on a dry run in the tab that
created the synthetic Workflow. That attempt captured the first response only.
The completed acceptance used the fresh editor tabs and compared their actual
loaded values before drawing conclusions about concurrent saves.

## Reviewing an unsaved Workflow draft across two accounts (2026-11-27)

An ordinary author opened `onboarding-work/audit-transaction-rollup` from the
isolated `installed-onboarding-1126` Helm deployment. The installed API read
the saved Workflow at HTTP 200. In the desktop DAG editor the author changed
the `check-checksum` rule from `check-counts.phase = Succeeded` to `Failed`.
The earlier **Copy saved YAML** action continued to copy `Succeeded`. The
editable spec and task form contained `Failed`.

With the updated Console, **Copy draft YAML** copied `Failed` directly from
the current configuration. The separate **Copy saved YAML** action still
copied `Succeeded`. The draft export contained the Workflow API version,
kind, name, namespace, and spec. Introducing a duplicate task name caused the
editor to retain its validation feedback. Selecting **Copy draft YAML** at
that point left a known clipboard sentinel intact.

An independently signed-in ordinary reviewer held `workflow:Get` and
`workflow:List` in the same workspace. The reviewer read the saved Workflow at
HTTP 200, opened **Workflows → Create a workflow → Advanced YAML**, pasted the
author's copied YAML and selected **Import YAML into form**. The local
**Tasks** view showed the `Failed` condition on `check-checksum`. A second
read of the original saved Workflow returned HTTP 200 and showed `Succeeded`.
The browser checks issued no Workflow definition mutations. Both accounts
used current Console assets against the same installed API.

## Handing off a changed task in a recurring Workflow (2026-11-27)

An existing maintainer and an ordinary author signed into the isolated
`installed-onboarding-1126` Helm deployment in independent desktop Chromium
contexts. The Workflows list showed the existing synthetic
`onboarding-work/audit-transaction-rollup` as **Manual only**. The maintainer
used the editor to add a daily schedule of `15 4 * * *` at 04:15 UTC with
automatic starts paused. The check and confirmed save returned HTTP 200.
The installed Console's **Open workflow** address showed a temporary
authentication error and **Definition unavailable**. Selecting **Refresh**
read the same Workflow revision `#242` at HTTP 200, with the paused schedule
and the two original tasks present.

With current Console assets and the same installed Admin API, the ordinary
author opened the saved Workflow and edited `check-checksum`. The editor's
**All rules** setting required the existing dependency `check-counts` to have
result `Succeeded`. The check and confirmed save returned HTTP 200. After
**Saved version is ready**, **Open workflow** returned HTTP 200 and the current
Definition displayed `check-counts.phase = Succeeded`. The schedule remained
paused. The preceding temporary error did not recur on this save-result path.

Before the task-link change, selecting `check-checksum` left the author at the
same Workflow address. The maintainer opened that address in a separately
authenticated session and landed on `check-counts`, then had to find the
changed task manually. With the updated Console assets, selecting
`check-checksum` changed the address to include `task=check-checksum`. The
maintainer used that exact address to read the saved rule immediately from the
same Workspace and revision. The detail request returned HTTP 200.

An address without a task retained the first-task default. An address naming
a missing task showed **Task unavailable** and kept the current graph usable.
Selecting an available task removed the notice. Selection preserved other query
parameters, and switching to **Runs** retained it. No workload mutation occurred
during the sharing checks. The isolated Workflow stayed paused, and this
acceptance did not trigger or observe a new Workflow execution.

## Reviewing a shared Job update (2026-11-27)

Two Chromium sessions used the production Console, real Admin HTTP and
disposable PostgreSQL 17.12. Both accounts had Job authoring permissions in
the same workspace. The original author signed out before the colleague opened
the existing Job. The previous review and save confirmation showed the proposed
argument with the rest of the configuration. The revised pages displayed the
saved and proposed arguments against the Kubernetes resource version loaded
into the editor. Creation retained its configuration review. Browser fixtures
also covered preserving edits after a 409 for a status-only change, a changed
spec and a replacement UID.

The revision and run checks used an in-memory Kubernetes client. The colleague
saved the checked change through Admin HTTP. When the fixture projected the
next revision into the test database, **Jobs** found it by its existing name
at `/console/jobs/2`. The previous address `/console/jobs/1` returned HTTP 404.
The colleague used **Run once** on the
new active revision and received an accepted request. A scheduler and Operator
were absent, so no execution outcome or recorded Run link was verified.

## Retiring a policy assigned to a member (2026-11-27)

Two Chromium sessions used a production Console build, real Admin HTTP and
disposable PostgreSQL 17.12. The administrator tried to delete a workspace
policy assigned to a signed-in member. No API key used that policy. The
original Console showed HTTP 409 as an API-key binding conflict.

The revised response identified the member assignment and the Console directed
the administrator to **Accounts → Change access**. The administrator replaced
the grant with **Review runs**, then returned to **Policies** and deleted the
old policy. The member's existing session could list Jobs before the refused
deletion, after the refusal and after the replacement. The service used an
in-memory Kubernetes client.

Repository checks using the Admin database role confirmed that active and
disabled member assignments and a member's permission boundary all block
deletion. The refused requests recorded no deletion audit events. A simulated
unrecognized foreign key produced a generic conflict without naming the
constraint.

## Password confirmation during member administration (2026-11-27)

Chromium used a production Console build, real Admin HTTP handlers and
disposable PostgreSQL 17.12. The test aged the administrator's password
confirmation in the database while preserving the signed-in session. On
**Administration → Accounts**, the member list returned HTTP 403. In the
original build, the password confirmation returned HTTP 200, but the list
remained blank and the error told the administrator to ask for access.

The revised Accounts panel offered **Confirm password** after canceling the
dialog. A successful confirmation retried the member list once and restored
the existing rows. The test then selected **Run workloads** for a member and
expired confirmation again. The first **Save access** returned HTTP 403.
Canceling, reopening and completing confirmation preserved the selection.
The second, explicit **Save access** returned HTTP 204 and the member row
showed the updated access. The service used an in-memory Kubernetes client.
A browser fixture also verified that confirming the password did not retry
an unrelated permission denial in the installation account list.

## Automation key creation recovery (2026-11-27)

Chromium used a production Console build, real Admin HTTP handlers and
disposable PostgreSQL 17.12. An administrator submitted **Create API key**.
The server returned HTTP 201, and the test withheld that response from the
browser. In the original build, reloading enabled another creation while the
first key remained active in the workspace list.

In the revised build, reloading showed the attempted name and preserved the
creation lock. The administrator refreshed the list, identified and revoked
the key, and selected **I reconciled the key creation**. This cleared the
recovery entry and enabled a new create action. No create request was retried.
When the browser did receive a separate successful response, a reload showed
the confirmed key prefix and omitted the one-time secret. Browser storage
held only the recovery metadata. Another workspace did not inherit the entry.
Returning to the original workspace restored it, and signing out cleared it
before a new sign-in. The service used an in-memory Kubernetes client.

## Handing off a named resource with restricted installation access (2026-11-27)

The received v0.3.0 package's installation snapshot was used against the
retained LAN installation. The Kubernetes API authorized the requests under
its existing archive service identity using impersonation in the disposable
fixture. The identity was used to test a limited read boundary. No service
account token or new RBAC grant was needed.

Helm storage access was forbidden, so the packaged snapshot stopped before
resource inspection. The same identity could get the named archive PVC and
received `Bound` with a `10Gi` request and capacity. Listing PVCs, Pods and
events was forbidden. The [restricted support procedure](operations/troubleshooting.md#collect-evidence-with-restricted-support-access)
recorded the PVC's UID, resource version and status and marked the Helm
revision unverified. A named Pod read reported access denied and left the
object result unverified.

Using existing installation-maintainer access, a second read matched the PVC
UID, verified that the release-owned archive Pod mounted that claim, and
confirmed `orbitjob-system/orbitjob` was deployed at revision `1`. The handoff
demonstrated a usable object observation before the Helm lookup and then a
separate release confirmation. No access grants or release configuration
changed during the exercise.

## Installation snapshot with a wrong release namespace (2026-11-27)

An operator used the installed `kind-install1` preview's context and selected
the existing `orbitjob-preview-db` namespace for the `orbitjob` release. The
original troubleshooting block received `release: not found` from Helm, then
listed PostgreSQL objects and events, left the release coordinates selected,
and exited successfully.

The revised block was executed interactively against the same installation.
The same wrong namespace returned an error and cleared the context, release
and namespace variables before listing any objects in that namespace. With
`orbitjob-system` selected, it returned the deployed release at revision 1,
its Helm history and the control plane objects. The namespace discovery
command independently listed that same release and namespace. The test stopped
at read-only diagnostics and did not change the installation or exercise an
upgrade.

## Console reconnect with a different default context (2026-11-27)

A new receiver directory verified the archive and packaged checksums of the
`kind-install1` preview. Its chart printed a Console port-forward command
without an explicit context. In a shell whose kubeconfig selected an unrelated
test context by default, that command prompted for credentials instead of
opening the installed preview. The unrelated context pointed to a closed local
endpoint, and the test supplied no credentials. Direct requests to retrieve
stored Helm notes timed out during the probe, so the original command was
rendered from the checksum-verified preview chart.

A new package of the maintained chart was rendered with the same preview
values using a Helm client dry run. Its port-forward command required
`KUBE_CONTEXT` and reported the missing variable before invoking Kubernetes.
With that variable set to the preview installation context, the displayed
command opened the actual Admin Service while the unrelated context remained
the default. Both `/console/` and the anonymous session API with the configured
`http://localhost:18080` Origin returned HTTP 200. The test closed its temporary
port-forward. The retained preview release and its stored notes were unchanged.

## Workspace revocation during a browser session (2026-11-27)

Two independent Chromium contexts used the production Console build, real
Admin HTTP handlers and a disposable PostgreSQL 17.12 instance. An installation
administrator disabled the reviewer's membership in Default while the
reviewer was on Jobs. In the original build, clicking **Refresh** produced
HTTP 403 for Default, then the same Jobs route requested records from Research
workspace without a selection by the reviewer.

In the revised build, the same denial cleared the workspace binding and
opened **Account**. The reviewer remained signed in, and reloading kept the
workspace picker open. No workload request for Research workspace or workload
mutation was sent before the reviewer selected and opened it. Re-enabling
Default made it available again in the same account session. These observations
cover the browser and account data paths with an in-memory Kubernetes client.

Focused browser fixtures also covered ordinary permission denial with an
unchanged membership and global workspace administration after losing the last
workspace. The signed-in identity remained valid in both cases.

## Direct account provisioning and workspace assignment (2026-11-27)

The Admin HTTP integration journey ran on a disposable PostgreSQL 17 server
through the deployed database role. An installation administrator created an
ordinary account, and the account holder redeemed the one-time password link.
The account signed in with zero workspaces. A workspace administrator then
assigned two workspaces by username. The original session retained its
identity and gained the assigned memberships without consuming an invitation.
The test checked workspace isolation, recent password confirmation, CSRF
protection, duplicate creation, one-time redemption, reset authority and
membership audit attribution. A workspace administrator with viewer grants
could not delegate broader grants. The existing invitation path still worked.

In a separate database, the production migrator advanced version 0029 to
0030 after the creation of an administrator session and an unused invitation.
The same session remained valid, the existing invitation could be redeemed
and the new provisioning and member operations were available. The new
database function granted execution to the Admin role. The Runtime role
could not execute it, and the Admin role could not select the account table
directly.

The Console account-session and sign-in guidance browser suites passed 27
cases with HTTP fixtures. The cases covered the first-sign-in instructions,
direct member assignment, initial password setup and existing invite links.

A separate Chromium check used the production Console build, real Admin HTTP
handlers and disposable PostgreSQL 17. The browser completed administrator
sign-in, account creation, password setup and direct membership assignment
in two workspaces. The ordinary session confirmed cross-workspace denial
before assignment and saw the second workspace after reloading. The database
had zero invitation rows. The service used an in-memory Kubernetes client for
this check. No Helm installation was involved in the Chromium check.

## Release installation package before publication (2026-11-27)

The installation archive was built locally on arm64 macOS from the working
tree based on `9c5ceac7`. A separate empty receiver directory verified the
archive checksum and all eight listed files. The four packaged configuration
binaries matched their declared operating system and architecture. The
macOS arm64 binary generated installation state and runtime environment files
with mode `0600` in bundled database mode using a PATH without Go.

The packaged chart passed Helm lint. Rendering with its packaged image values
produced all seven expected tag and digest references. These digest receipts
were fixtures. Missing and malformed receipts failed before creating any
archive. The packaged chart provides four CRDs. An upgrade render selected
all seven candidate image references even when the reviewed values contained
a previous repository and tag. The requested namespace mapping and private-IP
HTTPS origin were preserved. These were render checks. GitHub
Actions publication, remote image pulls and installing from a published copy
remain to be verified after a tagged release is available.

Source Quickstart command-trace tests exercised a missing and an empty kind
cluster, an unsupported Helm version, a failed release, prepared credentials,
a PostgreSQL deployment and a retained PostgreSQL volume. The fresh cases
invoked one Helm install and read the release notes in the named kind context. The retained-state
cases exited before invoking Make or Helm install.

## Local preview bundle installation from an empty receiver directory (2026-11-27)

The `kind-install1` revision of local preview `20261127-sc2c342190dd7` was
copied to an empty receiver directory. The receiver verified the archive
SHA-256 and 25 packaged files. The installation used the bundle and standard
administration tools. The receiver ran the bundled image and database scripts
on a new arm64 kind cluster with Kubernetes v1.37.0 and a pinned kind node
image from the local Docker cache. The database script prepared PostgreSQL
17.12 and created the installation Secret. The earlier bundle required a
separately provisioned database and stopped at that prerequisite.

Helm 4.3.2 installed Chart `0.3.0-preview.20261127.sc2c342190dd7` using the
bundled `values/preview-kind.yaml`. The `orbitjob` release in
`orbitjob-system` reached `deployed` at revision 1. All six application
workloads became ready, four workload CRDs were established, and the database
and log archive volumes were bound. The 29 applied migration checksums
matched the installed migration ConfigMap. The Default workspace and initial
administrator were active, with zero account sessions. This exercise ended
at Helm installation and read-only verification.

A later anonymous access check used the retained release and its configured
origin, `http://localhost:18080`. The Console and the session endpoint
returned HTTP 200. The session reported an initialized installation without
an authenticated user. An origin of `http://127.0.0.1:18080` received HTTP 403
from the session endpoint. The check ended before sign-in.

## Offline base-image checks for a received kind preview (2026-11-27)

A new receiver directory verified the original `kind-install1` archive and
25 packaged files. The package carried the OrbitJob and Fluent Bit image
archives for arm64 and amd64. The host tools, pinned kind node image and
PostgreSQL base image were separate prerequisites. The real Docker engine
resolved both exact base-image references for `linux/arm64`. Despite those
cache hits, the original PostgreSQL helper requested a registry pull. The
test intercepted the request before network access.

The separate [cache-first companion](local-deployment.md#prepare-a-received-kind-preview-offline)
passed its checksum and resolved both images from the same Docker engine.
With isolated kind and kubectl discovery, the companion used the real cached
PostgreSQL image and reached the local image-load step without requesting a
pull. A simulated cache miss and a simulated amd64 image on an arm64 target
both stopped before a pull, tag, image load or Kubernetes write. With
offline mode disabled, the simulated cache miss requested the expected
PostgreSQL digest and platform.

A later read-only check from the delivered script and sidecar verified the
checksum again. Its receiver Docker engine found the pinned node image and
reported the exact PostgreSQL reference missing, returning exit status 1.

The test intercepted image tagging, loading and pull operations before any
Docker or Kubernetes write. It did not create a cluster or install the
preview offline.

## Desktop workload continuity and Workflow receipt lookup (2026-11-27)

Chromium tests using HTTP fixtures exercised Job and Function draft restoration
after a tab reload, workspace and account boundaries, and the read-only state
when an editor opens another definition while retaining a Job draft. After a
Function creation response was lost, explicit retry sent the original key and
configuration. Checking a lost update compared the stored version without
sending another write. The desktop workload, run, archive and monitoring
selection passed 59 cases with these changes.

With 1,000 history rows and an occurrence absent from the returned pages,
Chromium issued 50 list requests for one Workflow receipt on the earlier
lookup path. A browser check of the updated Console used one exact
`occurrence_key` request when the installation advertised the filter.
The compatibility check located the same run through paginated reads when
the installation did not advertise the filter. The focused desktop rerun
passed 27 cases. A disposable PostgreSQL integration test reused one pooled
Admin database connection. The same occurrence returned its pinned revision
for the owning workspace, returned no row for another workspace, and
returned no row for an occurrence that had not entered the ledger.

A separate kind installation attempt verified the preview archive and brought
the arm64 Kubernetes v1.37.0 node to Ready. During image import the Docker
information and node execution calls timed out. The Kubernetes API reported
failed etcd readiness and later became unreachable. Scope-checked recovery
stopped the affected test node. This attempt ended before Helm installation
and provided no installed Console result for the new changes.

## On-call Attempt selection and retained output (2026-11-27)

A Chromium run-detail check used HTTP fixtures for a failed Workflow step
with two failed Attempts. The container-log endpoint reported that the first
Attempt's Pod had been removed. In the earlier Console, selecting Attempt 1
in the timeline left the archive set to **All attempts** with output from
both Attempts.

The updated Console requested the retained archive for `attempt=1`, cleared
the previous selection's output while the request was delayed, and opened
the filtered archive from **View retained output**. Reloading the same
address restored Attempt 1. Selecting Attempt 2 in the archive also updated
the timeline. A permission-denial check preserved the selected Attempt
in the address and removed archive output, gaps and retention metadata.
These checks used the desktop Console with controlled HTTP responses.
The local installed Console was unavailable for this verification.

## Job creation without an execution namespace (2026-11-27)

Chromium signed into the production Console build through an Admin HTTP
test server backed by PostgreSQL. The workspace membership was Viewer, and
the identity endpoint returned an empty execution namespace list. The
earlier Jobs page showed two enabled creation links. Opening the editor
from the page header exposed a disabled namespace field.

With the updated build, Jobs loaded for the same role and workspace and
showed the namespace prerequisite in place of both create actions. Opening
the creation address directly showed the same prerequisite and a way back
to Jobs. Neither path sent workload writes. This check used a local Admin
test server and did not install the chart or execute a workload.

## Burn alert and zero-allowance budget review (2026-11-27)

A Chromium check opened a recorded burn alert using HTTP fixtures and
followed it to the objective's current budget and history. The fixture used
the Scheduler's stored reporting limit and three windows with zero allowed
events. Their recorded states were Exhausted, Unevaluated and Healthy.
The earlier Console displayed the cap as an exact multiple, omitted the
current Exhausted state and showed all three historical states as
**Not comparable**.

The updated Console showed **At reporting limit** on the alert, displayed
**Exhausted** on the current zero-allowance budget and kept its consumption
ratio unavailable. History showed each recorded state, and the return link
reopened the original alert. The adjacent browser check passed for ordinary
numeric burn, positive allowance and an absent budget. Targeted Go tests
confirmed the evaluator's cap, budget state and unevaluated-window behavior.
The browser exercised the desktop Console with controlled responses. The
local installed Console was unavailable for this verification.

## Workflow receipt observation before ledger admission (2026-11-27)

A Chromium check triggered a Workflow from its definition page using
controlled HTTP responses. The trigger had been accepted, and an exact
history read returned no ledger row. The earlier receipt showed a generic
wait message even when the request had a recorded reference blocker.

The updated receipt reported the referenced Job blocker, distinguished a
request that could not be read from one that was not observed, and offered
the execution link when the ledger row appeared. The check sent one
trigger. Adjacent browser checks covered one exact history request and
the paging fallback for an older API.

A targeted Go check exercised the Admin HTTP read route, the manual
trigger use case and the Kubernetes reader with a dynamic test client.
It verified that a read could expose the recorded blocker only for the
matching authorized request. A mismatched revision did not appear as
present. Unavailable observations, unauthorized requests and a later
ledger row retained their respective outcomes. Neither the browser
fixture nor the Go check installed the chart or ran a Workflow on a cluster.

## Exact Function receipt lookup for terminal invocation history (2026-11-27)

A Chromium check triggered a Function using controlled HTTP responses and
supplied its matching terminal invocation beyond the first 1,000 history
rows. The earlier receipt read 50 distinct offsets through 980 and failed
to open the matching invocation. Its network trace recorded 51 unfiltered
history reads in total, including a separate first-page read.

The updated receipt made one exact occurrence query and opened the
matching terminal invocation and its retained output. Ordinary history
refreshes stayed on the first page. A separate browser check covered the
time before a terminal row is recorded and the transition from an exact
live Run link to the terminal invocation. Pagination remains available
on servers that do not advertise the exact filter.

Targeted Go checks covered the invocation-time bounds, an occurrence with
the same UUID prefix and a different full key, a missing ledger
association, and other Functions, tenants and groups. The browser used
HTTP fixtures and did not install or run a cluster workload.

## Shift handoff for an unconfirmed Job stop (2026-11-27)

An owner in the isolated Helm-installed LAN workspace published the
manual-only `lan-batch/shift-input-audit-1127` Job and triggered it once
from the Console. An ordinary collaborator independently opened Run #14
from **Runs**. The Console showed **Running** for the run and Attempt 1.
The workload Pod was Pending with no assigned node. **Container logs**
could not read a Kubernetes snapshot. The retained archive counted one
line under **Command output**. Sequence 3, observed at 20:56:59 UTC on
November 26, was a ledger admission event for Attempt 1. Both the
archive payload and the line itself recorded its kind as `event`.

The collaborator reopened the run address after the phase became
`ExecutionUnknown` and submitted one cancellation request. The API accepted
it at 21:01:57 UTC. On the subsequent read at 21:05:12 UTC, the ledger
returned `CancelUnknown` and the Console showed **Stop unconfirmed**.
Attempt 1 still showed **Running**. At 21:05:13 UTC, the same named Pod
had phase `Failed`, no node assignment and no recorded container termination
or exit code. The Pod UID was `fe444d92-4fb1-4252-a4f5-1bd8554ebfa5`.
The shift handoff recorded an unresolved platform stop. No repeat cancel,
retry or release was issued. Container execution, a workload input failure
and recovery remained unverified on this installation.

A separate Chromium check opened the updated Console's Run detail using
controlled HTTP responses reproducing the admission event. **Command output**
showed zero records and **Platform events** showed the admission entry. When
stdout and stderr were added to the fixture, **Command output** showed both.
Filtered downloads followed the stage selection. The full download kept
both streams and the admission event. This check exercised the Console
classification and export only. The installed release was not upgraded for
this check.

## Review a missing scheduled Job delivery (2026-11-27)

An ordinary Operator account signed into the retained local LAN Helm
installation and followed **Overview → Jobs → Definition → Runs**. The
workspace contained only manual-only Jobs. Its delivery verification Job had
a recorded Workflow run from the preceding day and no scheduled occurrences.
These reads were completed on the installed Console without changing a Job or
starting any work.

A separate Chromium exercise used controlled HTTP responses for a scheduled
Job and a browser in `America/Los_Angeles` at `2026-11-27T01:45:00Z`. The
earlier Console showed the `30 1 * * *` expression and **Skip missed starts**
without the cron time basis or guidance after an empty successful history
read. In the updated Console, the same current definition identified the UTC
default, and the empty history linked to the definition and explained what to
check before triggering manually. After a refresh returned a failed run, the
history and Run detail showed the recorded occurrence `01:30:00 UTC` and the
separate creation time `01:30:41 UTC`. An older run without a recorded
occurrence showed its creation time in the same UTC column and omitted the
planned time. The browser sent no workload writes.

Targeted Admin repository tests verified the read projection for a recorded
planned instant and a missing instant on manual and older rows, using the
existing tenant-scoped list and detail queries. The scheduled case did not
exercise the live scheduler. An empty history has no per-occurrence decision
record for a skip, pause or missed window.

## Recheck a Job maintenance pause after opening an accepted Run (2026-11-27)

An ordinary account opened the isolated LAN installation's Job **Execution
controls**. The account could read both switches. This account had no control
write grant, so the switches were disabled and the installation was left
unchanged.

A separate Chromium exercise used controlled responses for a scheduled Job.
An authorized Operator saved **Pause schedule** with **Pause tasks** off and
opened a Run that had already been accepted. Another authorized Operator
restored the schedule. On returning from the Run, the earlier Console showed
the pause as on despite a successful read of version 2 with
`schedule_paused: false` for the same source. A quicker return reused the
cached pause without a read. The updated Console read the source on entry,
applied its current version, kept the accepted Run in the Job history and
made no additional control write. Each browser session submitted one
versioned change.

An integration check against a separate PostgreSQL 17 instance confirmed
that a schedule-only pause refused the next scheduled admission and allowed
an already admitted occurrence to reach the bound Attempt state. The check
used a controlled confirmation callback in place of a Kubernetes worker. It
did not demonstrate a resumed scheduled run on the installation.

## Review the revision before a new run for a failed delivery (2026-11-27)

An author on the isolated LAN Helm installation published the manual-only
`lan-batch/shift-delivery-audit-1127` Job and an ordinary Operator triggered it
once. Revision #1331 ran `python -c` with a bounded delivery check. Run #15
and Attempt 1 reached **Failed**. A worker-bound Pod exited with code 3, and
the original Container logs read `Delivery input incomplete: delivery-receipt`.

The same author removed `delivery-receipt` from the expected input set for
that Job. The author reloaded the live definition after a cluster check
observed a resource-version conflict, reapplied the change and saved it once.
The ordinary Operator opened the failed Run and the current Job from their
respective lists. The Run still pointed to #1331. Its current definition had
the same source UID and active revision #1350. The installation received no
second trigger.

A separate Chromium exercise used controlled responses to follow a failed
Run to **Open current job**. The earlier confirmation showed the Job name
and namespace, while its actual POST targeted the current revision #1332.
The updated confirmation showed the revision it would submit and the previous
Run's revision when the authorized history matched the same Job and workspace.
A direct trigger showed the target revision without a history comparison.
After the fixture made #1333 active, confirming the already reviewed #1332
sent only the #1332 request, which returned 404. A new review of #1333 sent
one request to #1333 and received a receipt. This browser verification did
not publish to the installation. Targeted Admin checks confirmed that the
publisher pins the requested active revision and that the read path requires
an active revision in the caller's tenant.

## Check the GPU resource boundary before scheduling a Job (2026-11-27)

An ordinary user opened **Jobs → Create a job → Resources and repeat safety**
in the isolated Helm-installed LAN environment. The authoring fields covered
CPU, memory and temporary storage. In **Advanced YAML**, adding
`nvidia.com/gpu: "1"` to both requests and limits produced a field error during
import. The Console kept the rejected YAML and did not send a definition
check, create a Job or submit a Run.

Using the same installation, `kubectl create --dry-run=server` rejected a
ScheduledJob with the same extended resource in requests and limits. A native
Pod with the same resource fields passed Kubernetes API admission in server
dry-run mode. Neither object was created. The three nodes exposed no extended
allocatable resource, and the DaemonSet inspection found no GPU device plugin.
These checks established the workload schema and API admission outcomes. They
provided no placement or GPU execution evidence.

The current Console shared one resource explanation across creation and
editing. A Chromium check using controlled HTTP showed the three resource
types, the same rule for YAML, and the distinction between the cluster check
and Kubernetes scheduling. The GPU import still failed before any definition
request. Targeted tests checked the current YAML importer, the execution
policy's rejection of unsupported resources, and the projection of supported
requests and limits to a Pod. The installed release was not changed for these
checks.

## Hand off a selected task from a pinned Workflow Run (2026-11-27)

An ordinary Operator opened the two recorded Workflows in the isolated LAN
Helm installation. Both parent histories contained successful Runs. In the
eleven-task rollup, the Operator opened the recorded `shard-03` step from the
Workflow Run. The step was **Succeeded**, with Attempt 1 **Failed** and
Attempt 2 **Succeeded**. The installed records established the retry outcome.
They contained no terminal upstream failure with a skipped downstream task.

A separate Chromium exercise used controlled responses for Workflow Run #201.
The upstream `validate-batch` step was **Failed**. The pinned rule for
`publish-rollup` required that upstream step's phase to be `Succeeded`.
The run recorded a **Skipped
(condition)** decision and no step for `publish-rollup`. The independent
`build-inventory` step was **Succeeded** and its archive response supplied
retained output. The earlier Console kept the same address after selecting
the skipped task. Reloading reopened the default upstream task.

The updated Console included the selected task in the Run address. An
independent browser session in the same workspace opened the copied address
and recovered `publish-rollup`, its recorded reason and its pinned condition.
Reloading retained the selection. Following `build-inventory` to its logs and
returning restored that task. An address naming a task absent from the pinned
graph kept the default selection. The selection preserved the other query
parameters. These checks read controlled responses and sent no execution or
cancellation requests.

## Trace a historical alert to Check results (2026-11-27)

An existing Viewer signed into the isolated LAN Helm installation and opened
**Alerts**, **Objectives** and **Checks**. The account could read these pages,
and their collections were empty. The installation was left unchanged.

A Chromium exercise with controlled HTTP followed Alert #81, triggered at
`2026-11-26T11:17:00Z`, through SLO #22 and SLI #12 to Check #2. The earlier
Console opened the newest twenty Check results without a time filter. An
older failed result was outside that page. The updated Console verified the
alert's current source chain and showed its recorded trigger time. The reader
chose an inclusive `11:00:00Z` and exclusive `11:16:00Z` range. The Results
table displayed **Recorded (UTC)** and returned the failed Result #711 at
`11:13:01Z`. Its separate detail showed HTTP 503. The alert's trigger was a
reference for the query and did not identify the result that caused the alert.

Returning from Result #711 and reloading retained the chosen range. A fresh
browser session in the same workspace opened the shared Check address and read
the same result and verified alert context. A different source omitted the
alert context while keeping the user's range. An older API without the time
parameters displayed a fallback notice and received neither bound. These
reads changed no check, run or alert. Targeted repository checks verified the
same tenant, group, Check, status and time predicates for listing and counting
before pagination. No live alert evaluation was exercised.

## Following the first Job and archive checks from a received package (2026-11-27)

A new receiver verified and unpacked the retained Darwin arm64 installation
archive. The installation guide linked to the included first Job tutorial.
The tutorial's accepted-run and retained-output links pointed to absent files,
and the packaged troubleshooting guide pointed to an absent archive reference.
An isolated HTTP server bound to localhost returned `404` for those package
paths, the API procedure and the OpenAPI document.

The revised packaging command produced a host-only candidate. A separate empty
receiver verified the outer archive, all 38 files listed in `SHA256SUMS`, the
archive inventory and the packaged CLI's version against `RELEASE`. A local
receiving check resolved 58 relative links and applicable section anchors on the
first-Job, Run receipt, log, API and supporting authoring pages. The same
localhost checks returned `200` for each previously missing path. The original
received archive and its 21-file checksum inventory were preserved.

In the retained LAN and preview installations, the archive Service's
operational endpoint returned HTTP `200` for `/readyz`, both archive claims
were bound, and the collectors reported `3/3` and `1/1` ready respectively.
These reads confirmed the installed components, separately from the packaged
reader path. No workload was submitted, no log body was read and no image or
archive was published.

## Reading a completed first-install hook receipt after Job cleanup (2026-11-27)

The received v0.3.0 package directed the installer to the ordinary Helm
status and workload reads after installation. The retained LAN and preview
releases showed `deployed` at revision `1`. Each namespace had no live
Kubernetes Jobs. `helm get hooks` still listed three Job definitions,
without their run outcomes.

The [hook receipt command](setup/installation.md#record-the-installed-revisions-hook-outcomes)
read the stored `helm status` JSON for the explicit revision of each release.
It reported recorded `Succeeded` outcomes and completion times for owner
initialization, migration and bootstrap on both installations. The output
included only release identity and expected Job results. No private Helm
values, manifests, credentials or notes were written to the receipt.

A local projection of a real response with the bootstrap run record removed
showed that hook as unrecorded and exited with status `1`. The other two
recorded outcomes remained visible. This controlled check did not change the
stored Helm history. The live exercise checked historical hook outcomes.
It did not rerun a hook or verify application sign-in, the current database
ledger or workload execution.

## Preserving the configured Console port in a Helm notes handoff (2026-11-27)

The received v0.3.0 Chart and private LAN values were used in a client-side
Helm render with `https://orbitjob-ops.test:18443` as the configured origin.
The archived NOTES printed that Console URL and a second HTTPS Ingress URL
without the port. A separate NodePort render also printed a direct HTTP
Console URL. The candidate Chart archive retained the complete configured
URL in both cases and reported the Ingress hostname or node port for gateway
routing. Its loopback render kept the original Console URL and the Service
port-forward mapping.

The retained LAN and preview Admin session routes returned HTTP `200` when
the request carried the configured Origin. Repeating each request at the
same working endpoint with the port omitted from the Origin header returned
HTTP `403`. The external HTTPS hostname was a render fixture. No Ingress,
NodePort Service or test TLS listener was deployed. Both retained release
identities and private kubeconfigs were unchanged. The check exercised the
[team Console handoff](setup/installation.md#confirm-a-team-console-handoff)
and anonymous Origin handling. No credentials or session bodies were recorded.

## Rechecking the Helm upgrade target after a kubeconfig change (2026-11-27)

Two private kubeconfig copies assigned `maintenance-target` to different
retained kind clusters. Both resolved `orbitjob-system/orbitjob` to deployed
revision `1`. Their `kube-system` namespace UIDs and Chart versions differed.
The received Chart rendered against private LAN values and its four CRDs
passed a server dry run against the LAN installation.

The original CRD procedure checked that its candidate files were present.
A strictly read-only interception replaced its final apply with a target
read. The original procedure reached that call with both kubeconfig copies,
including when the same alias selected preview with the LAN files still set.

The updated [upgrade target check](operations/upgrading.md#confirm-the-upgrade-target)
confirmed the recorded LAN release and allowed its CRD block to reach the
interception. Under the preview kubeconfig, both the CRD and Helm upgrade
blocks stopped before their write calls. Rerunning the record block preserved
the original LAN reference. An unavailable context failed closed. Returning
to the LAN kubeconfig passed. Candidate file and kubeconfig checksums remained
unchanged. No CRD apply, upgrade or stop operation was executed against either
cluster.

A separate concurrency probe recorded and rechecked the LAN target, then
atomically replaced only a disposable kubeconfig file at the same path and
alias immediately before the intercepted apply. A fresh read at that
interception resolved the preview UID. The unchanged-file control resolved
the LAN UID both times. The guard verifies the target at the time of its
reads. The subsequent client process resolves its kubeconfig again. Keep
maintenance kubeconfig input under the maintenance session's control while
the steps run. No apply was executed in either case.

## Isolating an incorrect Console API response from the Admin Service (2026-11-27)

The retained LAN and preview Helm releases were deployed at revision `1`.
Both Admin Services exposed port `8080` with one Ready and serving Pod in
their EndpointSlices. The
[backend troubleshooting command](operations/troubleshooting.md#the-console-or-api-is-unreachable)
read an anonymous session through each Kubernetes API server's Service proxy.
The Admin Deployments used `/healthz` for readiness and liveness.

A disposable local HTTPS gateway forwarded to each of those actual Services.
Curl trusted the dedicated issuer only for this test. The received package's
route check returned success when the fixture forwarded the session path to
the Console HTML while preserving HTTP `200`. It also returned success for
an API error object and for an OpenAPI document without the session path.

The updated [route check](setup/installation.md#verify-the-installation)
passed with correct responses from both Services. It separately rejected
the HTML session response, the JSON session error and the incomplete OpenAPI
document, each with HTTP `200`. It also rejected a redirect and an untrusted
certificate. Only status, path and response type were recorded. No session
body or Cookie header was retained. The private kubeconfig copies retained
their checksums. The gateway and certificate were local fixtures. Neither
installation, its access routes nor its database were changed.

## Checking required Helm hook Secret keys before upgrade (2026-11-27)

The received v0.3.0 Chart rendered the owner initialization, migration and
bootstrap hooks using private values from the retained LAN and preview
releases. Their installed `orbitjob-system/orbitjob-database` Secrets contained
the expected key names. With only the candidate's migration key overridden
to an absent name, both Helm renders and both server-side Job dry runs
succeeded. No migration Job remained in either namespace after the dry run.

The new [hook Secret check](operations/upgrading.md#verify-the-candidate-hook-secret-keys)
reported all seven references present in each normal render. For the alternate
render, it reported the absent migration key and exited with status `1` in
both contexts. A check made as the LAN release namespace's existing default
ServiceAccount was denied access by the API server and reported the keys as
unverified. The report retained only resource and key names. No Secret values
were persisted or printed. Both private kubeconfig copies retained their
original checksums.

This exercise checked Kubernetes references before any stop or upgrade. It
did not start a hook Pod, verify database authentication or run a migration.

## Mapping archive and collector sources for a recovery handoff (2026-11-27)

The received installation package described the default collector state path.
Its core checksum procedure did not identify how many independent copies of
that path were needed. The updated
[storage inventory procedure](operations/backup-and-recovery.md#record-archive-and-collector-storage-for-the-backup)
was exercised from the receiver directory with two private kubeconfig copies.

The LAN DaemonSet had three desired and ready collectors. Its two workers and
its control-plane node each mounted a separate `state` hostPath at
`/var/lib/orbitjob-collectors/orbitjob-system/orbitjob`. The archive used the
`data-orbitjob-log-archive-0` claim, bound to a hostPath volume pinned to a
LAN worker. The preview release had the same Helm release, release namespace,
archive claim name and collector path. It had one collector on its control
plane, and a different archive volume pinned to that node. Both archive
volumes had reclaim policy `Delete`.

The inventory matched the Pods to the Helm-managed controller UIDs and each
volume to its claim UID. A nonexistent release namespace failed before the
controller and node reads. A nonexistent archive claim failed before the PV
read. The kubeconfig copies retained their original checksums. This check
identified the storage sources to hand off. It did not read volume contents,
create copies or snapshots, or restore either installation.

## Checking execution capacity from a saved Job request (2026-11-27)

The retained LAN Operator mapped execution to `lan-batch`. The installed
`ScheduledJob` `lan-shard-00` had generation `1` and recorded requests of `2`
CPU, `96Mi` memory and `64Mi` ephemeral storage. The retained preview Operator
mapped execution to `default`. Neither confirmed namespace had a
ResourceQuota or LimitRange in this snapshot.

The [execution capacity procedure](setup/installation.md#check-execution-capacity-for-a-workload)
reported Ready nodes with `10` capacity and allocatable CPU in both contexts.
The LAN control-plane node had a `NoSchedule` taint. The two LAN worker nodes
reported `600m` and `530m` CPU requests already assigned, leaving `9400m` and
`9470m` respectively. The preview node reported `1750m` already assigned,
leaving `8250m`. The saved LAN Job's `2`-CPU request was below the observed CPU
remainder on both workers. A separate `10`-CPU request would exceed the
snapshot remainder on every node.

The commands were run from the received package directory using private
kubeconfig copies. A nonexistent execution namespace failed before the node
reads. The copies retained their original checksums. This was a read-only
comparison of placement constraints, existing requests and namespace policy.
No Job was submitted or scheduled by the check.

## Checking the workstation kubectl before an upgrade (2026-11-27)

The received local Darwin arm64 installation package passed the archive and
member checksum checks. Its upgrade guide checked for the intended Helm
release before candidate preparation. The retained LAN and preview
installations both reported revision `1` as deployed. Their Chart versions
were `0.3.0` and `0.3.0-preview.20261127.sc2c342190dd7`, respectively.

The workstation's default `kubectl` was `v1.33.9` and both API servers were
`v1.37.0`. In each context, `kubectl version` warned about the version skew
and returned exit `0`. A read of the JobRun CRD also succeeded.

The new [workstation client check](operations/upgrading.md#verify-kubectl-for-the-selected-installation)
was run from the extracted receiver directory with private copies of the
two kubeconfigs. The same client returned exit `1` with the matching minor
required for each context. A previously obtained Darwin arm64 `v1.37.0`
client placed first in the command's `PATH` passed in both contexts. An
unknown context failed. Both kubeconfig copies retained their original
checksums. These reads established the client requirement for the selected
server. No candidate, upgrade, deployment or cluster modification was tested.

## Identifying the selected release in a CLI status handoff (2026-11-27)

The previous local Darwin arm64 package queried two retained installations
from separate private kubeconfig copies. Both `orbitjob status --json` calls
succeeded and reported `orbitjob-system/orbitjob`, revision `1`, in the same
release record. Their Kubernetes cluster UIDs and Helm Chart versions differed.
The previous CLI rejected an explicit `--context` argument.

The revised host-only package passed its archive and member checksums. With
both copies in one `KUBECONFIG` for the command, the current context remained
the LAN context. The default and explicitly selected LAN runs reported the
LAN cluster UID. Explicitly selecting the preview context reported the preview
cluster UID. Both results retained the `status` and `detail` fields and
reported the selected context, namespace, release and cluster UID in `target`.

An unavailable context, a different existing namespace and a misspelled
release each returned an unsuccessful JSON report that preserved the requested
target. The unavailable context produced a single failure without release
inspection. An isolated UID-denial replay left the otherwise successful release
check intact and marked `cluster_uid` as `null`. Both kubeconfig copies kept
their original checksums. The exercise used the
[packaged status procedure](setup/installation.md#use-the-packaged-cli) and
did not change either installation or a user default context.

## Running the packaged host CLI from an empty receiver (2026-11-27)

The received v0.3.0 package passed the outer SHA-256 and all 23 packaged-file
checks in an empty directory on Darwin arm64. The package supplied four
`orbitjob-configure` binaries. The workstation's PATH and received archive
had no host `orbitjob` executable. The native configure binary rejected the
`status` subcommand.

The current packaging command produced an explicitly local Darwin arm64
candidate, carrying the native configure and `orbitjob` binaries. A separate
empty receiver verified the outer checksum and all 21 inventoried files. It
used a PATH without Go, Git or an installed `orbitjob`. The
[packaged CLI procedure](setup/installation.md#use-the-packaged-cli) selected
the native executable and matched its `version` output to all three fields in
`RELEASE`. The verified record identified v0.3.0 from the working tree based
on `9c5ceac7`. Its `status` command queried the existing LAN release, showing
revision `1`, three ready deployments, the shipped migration configuration
and four CRDs. The missing monitoring release appeared as a warning. Separate
Helm metadata confirmed the same revision was deployed.

A mismatched archive was refused at the checksum step and a mismatched
expected version was refused from the package record. The original delivered
archive still matched its original SHA-256. The local candidate carried the
received image receipts to exercise packaging. The exercise built and ran
only the Darwin arm64 host tools. Release publication, image availability and
installation changes were outside the exercise.

## Helm administrator handoff without the host CLI (2026-11-27)

The local arm64 working tree based on `9c5ceac7` was installed into a new kind
cluster with an uninitialized PostgreSQL 17 database. The Helm release
`clean-admin` used `clean-control` for its components and `clean-jobs` for
workloads. The installation terminal supplied Helm and kubectl on a PATH
without the OrbitJob CLI.

The commands printed by Helm opened the loopback Console and retrieved the
initial password from the Secret in `clean-control`. The generated `admin`
credentials opened the Default workspace in Chromium. The administrator changed
the password in Account. The old password was rejected, a new browser session
accepted the replacement, and the printed cleanup command removed the initial
Secret. The installed First sign-in page directed the operator to the same Helm
instructions.

The printed recovery command used `kubectl exec` and wrote the capability to a
file with mode `0600`. Chromium redeemed the link for the original administrator.
The prior session and password ceased to work, the recovered password opened
Default, and the temporary recovery file was removed. This exercise used cached
component images and the local loopback Console. It did not measure cold-machine
installation time or exercise the manual setup path for an unclaimed installation.

## First sign-in on a fresh Helm installation (2026-11-26)

The local arm64 working tree based on `9c5ceac7` was exercised on isolated kind
clusters with PostgreSQL 17. The installation gate passed fresh installation,
upgrade, migration failure rollback and reinstall against the retained database.
In a separate clean installation, the Console opened its sign-in form and
accepted `admin` with the generated Secret password. Changing the password in
the Console invalidated the initial password. The new password still worked
after Helm upgrade, and the removed initial credential Secret stayed absent.
The administrator used the default workspace to create and run a Job that
checked 1,600,000 previously processed transaction records against their
bucket totals. The installed Console showed success and read the output from
a sealed archive with no gaps.

An invited workspace member created a second Job and ran a two-step Workflow
that combined both checks. The new Workflow used the only mapped execution
namespace. After the saved revision appeared, the Console provided a direct
link and refreshed the collection when the member returned to it. The
administrator opened the same successful Workflow Run in a separate browser
session.

## Desktop workflow and account recovery acceptance (2026-11-26)

An isolated kind installation from the arm64 working tree based on `9c5ceac7`
used a new PostgreSQL 17 database and all migrations through 0029. The
installation exposed one execution namespace in the default workspace. The
`orbitjob account initial-password` command located the release from its
Kubernetes context and Console origin and wrote the generated credential to a
private file. The administrator signed in as `admin` and invited two people
with authoring and review access, respectively.

In a separate browser session, the author created a Workflow from an empty
graph. They configured, checked, and saved two reusable Jobs from the task
editor, then attached the ready definitions. They dragged a task node,
connected the tasks by dragging between ports, configured the downstream task
to require upstream success, and ran the saved Workflow once. Both tasks
succeeded. Their sealed archives recorded a validated count of 1,600,000
transaction records and a checksum of 806,399,674. The reviewer opened the
same Workflow Run from an independent session. Reading an attempt archive
returned HTTP 403 under review access.

The administrator granted the reviewer operation access for a handoff. The
operator started a run with a deliberately incorrect checksum target. The
failed Workflow Run opened on the failed task, and the operator followed the
step to its retained stderr and current Job. The author corrected the Job and
started a separate successful run. The failed run retained its task snapshots.
Returning the operator to review access removed log access while preserving
access to the failed run record.

The author reopened the published Workflow in the shared task editor, changed
the downstream condition to require at least one upstream attempt, and saved
a new revision. The new revision ran successfully. The original run retained
its original condition and task snapshots.

The sign-in recovery page used the configured support URL. The administrator
issued a one-time password reset link for the author. Redeeming the link
preserved the author identity and revoked the previous session. The installation
administrator recovered `admin` using `orbitjob account recover` with no
explicit release namespace. The same administrator identity retained access
to the completed Workflow Run and the previous administrator session was
revoked. After the local Helm upgrade to the final Console image, the
administrator signed in with the recovered credential and read both runs with
their pinned revisions.

## Desktop draft recovery and operator journeys (2026-11-26)

The working-tree Console was upgraded in the preceding local kind installation.
In Chromium, the real workload author refreshed a new Workflow and an edit of
an existing Workflow. The browser restored task placement, selection,
dependencies, conditions, unimported YAML, and the name and script of a Job
drafted from a node. Explicit discard cleared the draft. After sign-out the
draft was absent, including when an independently invited reviewer signed in
using the same tab. These draft checks issued no definition writes.

In a separate save, the installed API accepted the task Job, and the browser
test withheld its response. Reloading recovered the original request identity
and observed the accepted operation. The author attached the ready Job to the
Workflow task. The browser sent one definition write across recovery.

Three independent account journeys exercised the other desktop surfaces:

- An execution operator created and invoked a Function, opened its archived
  output, and paused and resumed the Function. An active invocation receipt
  opened its matching live Run. The live Run accepted cancellation and linked
  to that Function's invocation history for output. The Function Run was still
  in `CancelRequested` at the last observation. A scheduled Job ran successfully,
  and a manual trigger also ran successfully while the schedule was paused.
  A Workflow Run and its child Run both reached `Canceled`.
- A monitoring operator created and ran HTTP health checks, derived SLIs and
  SLOs, and inspected a successful result, a failed result, a healthy budget,
  an exhausted budget and a fast-burn alert. Check and SLO pause/resume were
  exercised. The Overview offered the permitted monitoring entries and skipped
  workload-history queries for that account.
- An installation administrator created a separate workspace, invited a
  reviewer, and managed its scoped API keys. Reloading the member-management
  page preserved the selected workspace. The selected permission boundary
  remained visible with the advanced key controls collapsed. The key could
  read Jobs, received HTTP 403 for an excluded resource and another workspace,
  and received HTTP 401 after revocation. A separate group-scoped key read
  Functions, was denied Jobs, and stopped working after revocation. Disabling
  and restoring the reviewer's membership changed their workspace request
  result from HTTP 403 to HTTP 200.

## Function cancellation follow-up (2026-11-26)

In the same isolated kind installation on Kubernetes v1.37.0, Run #36
committed `CancelRequested` at 11:56:49 UTC. The Kubernetes controller
manager had lost its leadership lease after a renewal timeout at 11:56:11 UTC.
Although the original container had already exited, the Job had no stop
acknowledgement at the prior observation. The Operator also logged a timeout
while reading that Job. The controller manager reacquired leadership at
12:01:35 UTC. The Operator recorded the Job's `FailureTarget` acknowledgement
and the original Pod's termination evidence at 12:01:37 UTC, released the
evidence hold, and committed `Canceled` at 12:01:38 UTC.

The existing personal workspace operator invoked a fresh Function run in the
installed Console. Run #39 was `Running` in the Console and API, and its
original Kubernetes Pod had a running container. The operator requested
cancellation in the Console. The ledger recorded `CancelRequested` and then
`Canceled` approximately 32 seconds later. The Console, API, and original
JobRun all reported `Canceled`. The ledger retained the Pod's termination
evidence and the original Kubernetes Job was gone.

The Console was updated to replace the accepted-request notice with a
confirmation when the run reaches `Canceled`. On the updated installed image,
the same operator invoked and canceled Run #40 while its original Pod was
running. The ledger committed `Canceled` 38 seconds after the request. The
original Job was gone, and the Console displayed the confirmed stop and
removed the cancel action.

## Local kind stability after suspending retired test clusters (2026-11-26)

Five local kind clusters shared the same 10-vCPU OrbStack Linux VM. The
kind nodes used 993 percent aggregate CPU in the snapshot immediately before
the test cluster's Kubernetes controller manager and scheduler logged lease
renewal timeouts. Three earlier test clusters were paused with their data
retained. A subsequent snapshot measured 101 percent aggregate CPU across
the kind nodes. The current test cluster, the LAN test cluster, and OrbStack's
built-in Kubernetes remained available.

After the pause, 106 samples covering 272 seconds recorded no lease-query
or Admin health-request errors. The scheduler, controller manager, and
OrbitJob Operator kept their lease holders throughout that window. The
API server, scheduler, and controller-manager restart counts were unchanged.

During that window, a personal workspace operator made three alternating
pairs of Function and Workflow cancellation requests through the installed
desktop Console. Each request followed observation of a running container in
the original owned Pod. Function Runs #41, #43, and #45 reached `Canceled`
in 30.4 to 31.1 seconds. Workflow Runs #6, #7, and #8 reached `Canceled`
in 37.4 to 38.4 seconds. The corresponding child Runs #42, #44, and #46 also
reached `Canceled`. The original Jobs were gone, and the ledger retained all
six matching Pod stop proofs with completed evidence-hold release.

### Performance attribution follow-up

In the earlier saturation window, etcd logged a 3.43-second WAL sync and
ReadIndex retries immediately before Kubernetes lease renewals timed out.
The follow-up sampled processes in the running kind nodes and briefly resumed
one retired test node before pausing it again. The resumed node used about
29 percent of one CPU in its first 25 seconds and about 14 percent in the
next 30 seconds. The active test cluster kept its lease holders. These samples
describe steady operation and single-node recovery after the earlier incident.

The active node used about 34 percent of one CPU over the 35-second idle
sample. Its API server used 7.5 percent, etcd used 3.2 percent, the log archive
used 2.0 percent, and the OrbitJob Operator used 0.5 percent. The API server
recorded 36 JobRun list requests and 35 ScheduledJob get requests. The archive
lists JobRuns every two seconds in pages of 25, including finished runs. The
Operator checks source liveness and open runs every five seconds, before
skipping definitions without a schedule. In a separate 30-second sample,
PostgreSQL counted 690 index scans of the archive directory and zero updates
to its 46 rows, of which 45 were sealed.

### Idle request reductions and installed regression checks

The existing arm64 kind installation preserved its database and archive PVC
through the Operator and log archive image upgrade. Two approximately
60-second idle samples covered the same five ScheduledJobs, 46 JobRuns and
archive directory with 45 sealed rows and one collecting row. No new Runs or
archive row updates occurred during either sample.

| Observed activity | Before | After |
|---|---:|---:|
| Kubernetes JobRun LIST | 60 | 0 |
| Kubernetes ScheduledJob GET | 60 | 0 |
| Kubernetes Pod LIST | 30 | 0 |
| Kubernetes JobRun status PATCH | 6 | 0 |
| Archive directory index scans | 1,380 | 0 |
| Archive directory sequential scans | 2,839 | 46 |
| PostgreSQL commits in the installation database | 4,692 | 413 |

The upgraded archive ServiceAccount could watch JobRuns and Pods in its
workload namespace. It was denied those watches in the database namespace
and could not patch JobRuns. A separate read-only PostgreSQL comparison under
the Runtime role used a repeatable-read snapshot of retained history. The
archive cleanup query changed from 47 per-Run probes of the Attempt index to
one prefilter scan of the Attempt table. Both plans returned zero eligible
rows. Shared buffer hits during execution fell from 217 to 45.

The matched idle window after the first upgrade included one Lease query
timeout. etcd logged reads taking up to 3.97 seconds during that event. The
sampled Lease holders for the Kubernetes scheduler, controller manager and
OrbitJob Operator stayed the same. CPU use rose in both active kind nodes
between the two windows. The table qualifies request and database activity
reductions in the recorded installation.

A personal workspace operator signed in through the installed desktop Console.
Function Run #48 succeeded and returned its exact stdout from a sealed archive.
Scheduled Run #50 succeeded, and Manual Run #51 succeeded while its schedule
was paused. The revised cleanup query removed all three original Kubernetes
Jobs after the archive protection and delay checks passed. The archive retained
the output after those Jobs were removed.

The same operator started Job Run #57 and read its first line from the
collecting archive. Replacing the archive Pod on the same PVC during execution
preserved collection. The sealed archive returned all 12 expected lines in
order, with unique record IDs and zero reported gaps.

With the final Operator image, the same operator made three further pairs of
Function and Workflow cancellation requests. Function Runs #56, #59, and #61
reached `Canceled` in 31.0 to 31.7 seconds. Workflow Runs #12, #13, and #14
reached `Canceled` in 37.3 to 38.9 seconds, and their child Runs #58, #60, and
#62 also reached `Canceled`. Each request followed observation of a running
container in the original Pod. All six original Jobs were gone, and the
ledger retained all six matching Pod stop proofs with completed hold release.
Over 251 seconds, 98 Lease and Admin health samples recorded zero request
errors and no change to the three sampled Lease holders.

A final 60-second idle sample covered the 62 retained archive rows after the
regression runs. It again recorded zero JobRun list, ScheduledJob get, Pod
list, and JobRun status patch requests. PostgreSQL recorded 376 commits, 84
archive directory index scans, 41 archive directory sequential scans, and
zero archive row updates. All 13 Lease queries succeeded and kept the same
sampled holders.

`make check`, `make test-cover-check`, `make integration`, and `make helm-check`
passed on the final working tree. The integration suite used a separate
PostgreSQL 17 database.

## Installation and upgrade acceptance at 878d13f (2026-11-18)

Seven Linux arm64 component images were rebuilt from the 1,675 tracked files
at `878d13fa830096d7ba6e8298c7f7d6f71d65484a`, using tag
`head-878d13f-20261117`. The isolated single-node kind installations used
Kubernetes and kubectl 1.37.0 with PostgreSQL 17. Untracked working files were
excluded from the build source. The installation gate rebuilt the same snapshot;
its final filesystem layers matched the initial builds. OCI index, platform
manifest, config and layer identities were checked separately and bound to CRI
and the observed Pods. All ten binary locations reported Go 1.27.4, Linux arm64
and CGO disabled; the Admin image contained the installed Console assets.

| Check | Result and scope |
|---|---|
| Fresh installation | The unmodified installation gate passed migration, role and RLS checks, repeated upgrade, an expected failing migration with transaction rollback, and retention of the `retain-marker` tenant through uninstall and reinstall. |
| Complete installed Console | All ten spec files and 40 cases passed with one result per case, zero retries, skips, expected failures or report errors. The first-job tutorial saved a 63-character Shell definition, checked it against the cluster, completed one successful Attempt and read exact stdout from a sealed archive with no gaps and 15-day protection. |
| Installed monitoring corrections | Real API-key and personal-session requests preserved the authenticated actor for Check, SLI and SLO management. Forged actor fields did not enter the audit. Stale writes and invalid durations preserved configuration and audit state. Ten management operations failed under an isolated actor-scoped audit constraint and rolled back; PostgreSQL logged ten matching constraint errors. The constraint was removed and normal writes recovered. |
| Installed SLO precision | Both actor types accepted `1s`, `1.0s`, `1000ms`, `2s` and `8760h` with exact integer seconds in PostgreSQL; `0s`, `1ms`, `1.5s` and `8760h1s` returned HTTP 400. A manually reproduced zero-second row could be paused and deleted with the correct audit. This row was seeded after fresh installation and is not evidence of a historical row crossing the upgrade. |
| Installed Unicode search | A real Function produced 256-code-point ASCII, Chinese and emoji output. All four instance/Function archive read/download routes returned matching retained output and rejected 257-code-point queries. Six browser checks against the installed API verified Chinese and emoji boundaries, intact surrogate pairs, no-match results and clearing the query. No API routes were mocked; the checked desktop viewport had no horizontal page overflow. |
| Published-release upgrade | Five published Linux arm64 v0.2.1 payloads and their running components were checked against recorded immutable manifest, config and filesystem identities. The old installation created real Job, Function, Workflow and Check history. Pausing, natural CR convergence, complete drain and stopping all three old writers preceded backup. An isolated restore verified 21 tables, 14 sequences, six migrations and old-key access to all four histories before forward migration. |
| Candidate after upgrade | Migration advanced from 6 to 28 while retaining the original six migration names, checksums and application times and the old mounted migration bytes. The original key, grants and four workload histories were preserved. Retained legacy Job, Function, Workflow and Check executions succeeded on the candidate; new v1 Job and Workflow execution, durable logs, caller audits and personal-account setup/login also passed. The originally paused Check stayed paused. Normal repeated Helm upgrade reached deployed revision 3. |
| Final state | The old-reader recovery copy still matched its complete table and sequence baseline after candidate verification. Current deployments, archive and collector were ready before retirement. Ledger, CR and workload drain checks passed; both dedicated clusters were removed, fresh-fixture credentials revoked, original container identities and states retained, and the original 71 image identities and five data volumes preserved. |

The first fresh-fixture cleanup returned a generic child-command failure. Its
child stderr was not retained, so the failure cannot be assigned a unique cause.
A separate regression found that the cleanup helper compared a full JobRun name
with a label that the execution code hashes when the name exceeds 63 characters.
All nine recorded 75-character names reproduced that rejection when production
`BuildJob` generated their Job and Pod labels.

The local helper correction uses the same `RunLabel` conversion and retains UID
and revision checks. The same nine cases then passed, together with short-name,
boundary and ownership-rejection cases, scoped race/vet checks and `make check`.
The original helper completed after natural resource retirement; the corrected
helper also completed on that drained cluster. Those replays did not exercise
live Job/Pod label comparison; the recorded-name regression supplies that check.
The correction is outside the frozen image source and is not an image input.

This pass qualifies the recorded local arm64 installation and upgrade paths.
The mixed v1 Workflow to legacy v0 Job reference remained
`Pending/workflow_reference_not_ready` before admission and was canceled through
the supported request; it is not a successful compatibility case. Recovery
covered the pre-upgrade database, roles and configuration, not a post-upgrade
database downgrade or archive recovery. Hosted CI, registry publication,
production load, HA and NetworkPolicy enforcement were not qualified here.
No push, PR, tag or release was performed.

## Monitoring audit, duration and Unicode corrections (2026-11-17)

This pass checks the local working tree after `0da16fd8ed41`. It fixes four
confirmed defects: archive searches used byte counts instead of the public
Unicode character limit; Check management audits identified the scheduler
instead of the caller; SLI and SLO management writes omitted audit records;
and positive subsecond SLO windows were truncated to zero during persistence.

Check, SLI and SLO management now read the authenticated actor from the existing
server context and record their audit in the mutation transaction. Missing or
invalid identities and audit-write failures roll back the mutation. Explicit
system identities remain distinct from personal users and API keys. Audit
summaries retain resource identities and versions without copying probe or
source configuration, credentials, criteria or descriptions.

SLO creation requires a parsed duration from `1s` through `8760h` in whole
seconds. The domain and repository share the check, and the HTTP API rejects
invalid values before persistence. Existing `0s` rows are not rewritten;
the normal pause and delete paths remain available. The English and Chinese
guides explain how to retain an old object and create a reviewed replacement.

Archive reads and the Console count search text as Unicode code points. Valid
Chinese and emoji queries at the 256-code-point boundary succeed. Oversized
public queries and invalid internal queries return client errors. OpenAPI,
the Console schema, packaged workload references and reviewed Chinese inputs
were regenerated from the corrected sources.

| Check | Result and scope |
|---|---|
| Backend | `make check` passed lint, vet, race tests, OpenAPI freshness and module consistency. The 51-package coverage gate passed with its two documented declaration-only exceptions. |
| PostgreSQL | All eight integration packages passed serially without cached results on isolated PostgreSQL 17. New cases exercised ten management actions for user, API-key and explicit system actors, real authenticated HTTP requests, forged JSON actor fields, audit-write failure, missing or invalid identity, and tenant/group/version rejection. Business rows, SLI configuration state and audit state were checked for rollback. |
| SLO persistence | An additional real-repository pass stored and read back `1s`, `2s` and `8760h` exactly. Invalid durations left domain and audit state unchanged. A seeded legacy `0s` row could still be paused and soft-deleted through the normal repository path. |
| Unicode search | Store, internal HTTP and all four public instance/Function read/download routes passed ASCII, Chinese and non-BMP emoji cases at 256 code points and rejected 257. The Console browser regression preserved complete emoji and applied the same code-point limit. |
| Console | Generated references, TypeScript, lint, 515 unit cases, formatting and production build passed. All 402 browser cases passed without retries, skips or expected failures. |
| Documentation | All 18 script cases and 37 browser cases passed at both `/orbitjob` and `/review`. Builds checked 577 current pages, 34 reviewed topic pairs and 106 operations. The retained benchmark files kept their bytes, and the default-base artifact was restored. |
| Vulnerabilities | Govulncheck passed for `linux/amd64` and `linux/arm64`: no vulnerable imported packages or reachable calls were reported. Three module-level advisories remain outside those scopes. |
| Independent review | Two new reviewers checked code and English/Chinese user guidance. Additional read-only probes covered exact-second SQL values, existing zero-window management and invalid internal-query responses. No further confirmed defect was found in their reviewed scope. |

The first backend gate found an unchecked close result in a new test cleanup;
that fixture was corrected before the complete gate passed. The first Unicode
route test omitted the Function identity from its fixture and was rejected by
the existing authorization check. The fixture was corrected without changing
that check, then all four routes passed.

The earlier installed Console, first-job tutorial and published-release upgrade
checks retain their original source and image scope. This pass did not rebuild
or execute a new installed image set, repeat those cluster scenarios, run
hosted CI or publish a release. Normal release verification is still required
at the final revision selected by the maintainer.

## Legacy Check upgrade and release preparation (2026-11-17)

A separate installed pass closes the Check coverage gap recorded in the delivery
candidate section below. It used the five actual published Linux arm64 v0.2.1
payloads at `d12cca01a2e16eba808043dc98358f35ace4709e` and the same candidate
application images as that section. The eight implementation and guide commits
ending at `8f77723b957c` match the accepted source capsule's application,
deployment, workflow, site and bilingual-guide inputs. Release prose and this
verification record are recorded separately.

The dedicated single-node kind cluster used Kubernetes and kubectl 1.37.0,
PostgreSQL 17, a 5-GiB database claim and a new 10-GiB archive with the chart's
default budgets. It used a separate kubeconfig and a namespace-local HTTP probe
target. Old and current executions used the same pinned official probe image.

| Check | Result and scope |
|---|---|
| Old Check interfaces | The actual old API created an active Check and an originally paused control. Create/read/pause/resume and definition-version CAS passed. A stale version returned 409 without changing the definition. The main Check reached an acknowledged paused version 4; the control remained at version 2. |
| Old execution and drain | The old Check produced Run ID 1 / Attempt ID 1 with a successful physical Job and Pod. The run ledger, terminal Check readmodel, Attempt, Job UID, Pod UID and exit code were bound. The old JobRun CR initially lagged those facts and converged through the normal ten-minute informer resynchronization. No manual status, finalizer, cursor or run-ledger write was used to satisfy the drain. |
| Pre-upgrade recovery | After the complete drain and old-writer stop, the backup was restored in an isolated namespace before forward migrations. All 21 table summaries, 14 sequences and six migration rows matched. The old Admin read both Checks and their actual run and attempt history using the original API key; no restored Operator or Scheduler ran. |
| Forward upgrade | Normal Helm upgrade advanced the migration ledger from six to 28 entries. The original six ledger rows and mounted migration ConfigMap bytes remained unchanged. Both Check identities, creation times, versions, cursors and configuration, the old execution history, API-key identity and grants were retained. The candidate reported legacy execution policy version 0. |
| Same-source execution | The candidate API resumed the same Check from version 4 to 5. It automatically produced Run ID 2 / Attempt ID 2 (attempt number 1), which succeeded with a bound new Job and Pod and exit code 0. Its readmodel reported success, one associated good SLI event existed, and the created/completed/good/snapshot metric increments were each 1. |
| Guarded pause and repeat | The Check was paused again at version 6. No new automatic run was accepted during the following 42 seconds. The originally paused control remained unchanged. A normal repeated Helm upgrade reached revision 3 / deployed with 28 unchanged migration rows, both Checks still paused and the original key still valid. |
| Retirement | Components were ready before retirement. Nonterminal runs and Workflows, active workload Pods, accepted-but-unpublished work and termination-evidence obligations were zero before and after stopping writers. The collector stopped before the archive; the old recovery reader stopped. The owned kind cluster was deleted, the default kubeconfig was unchanged and all three original shared-service identities and running states were preserved. The 12 private backup-file checksums were reverified after cleanup. |

Two failed preparation observations were retained: the temporary driver's empty
Job-list assumption did not account for Check projections, and its first drain
window was shorter than the old Operator's normal resynchronization period.
The corrected inventory allowed only the recorded Check projections; the longer
wait preserved the drain assertions and product inputs. No product correction
was needed for this supplementary pass.

Local release preparation also reran the Function, Admin HTTP and script package
tests without cached results, all 12 archive-export unit cases and the complete
site build. The build passed its 18 script cases and checked 577 current pages,
34 reviewed topic pairs and 106 operations; the two retained benchmark files
kept their bytes. The preceding dual-base browser results apply to unchanged
site inputs. Independent review checked each of the eight intermediate commit
trees, all translation-input hashes, logical boundaries and SSH signatures.
Normal local commit hooks remained enabled.

This pass qualifies the recorded legacy Check path on local Linux arm64 kind.
It does not qualify new version 1 Check creation, production throughput, HA,
CNI NetworkPolicy enforcement, a post-upgrade database downgrade or coordinated
archive-store recovery. Hosted CI and publication remain maintainer actions.

## Delivery candidate acceptance (2026-11-17)

This pass checks the local `dev` working tree after `4184f981dbf6`. Installed
checks use frozen application inputs and recorded image IDs. The documentation
was rebuilt after the final English and Chinese upgrade-guide corrections.

Function invocation now retains its last observed phase when waiting ends
without a newer observation. HTTP and Console exports retain an incomplete
result after archive loss on any page and describe missing gap bounds as
unknown. Regression cases distinguish these fixes from the preceding behavior.
Prerelease instructions now include the required installation configuration
and all seven component tags, including overrides of retained component tags.

The installed CI path now authorizes its dedicated native fixture writer after
the installation lifecycle, before fixture preparation. Cluster, context and
administrator identity checks bound that authorization to the disposable kind
environment. Production `admission.nativeWriters` remains empty by default.
The account installer's refusal to reuse a claimed installation was preserved;
the complete run used a new installation rather than resetting account state.

| Check | Result and scope |
|---|---|
| Backend | `make check`, the 51-package coverage gate and Helm checks passed after the Function and export corrections. The two declaration-only coverage exceptions remain documented. |
| PostgreSQL baseline | The eight-package Go 1.27.4 integration result in the toolchain section below covers the unchanged migrations and database code. This pass additionally exercised a published-release database through upgrade and isolated restore. |
| Vulnerabilities | Govulncheck passed for `linux/amd64` and `linux/arm64`; three module-level advisories remain outside imported vulnerable packages and reachable calls. |
| Console | Generated references, TypeScript, lint, 515 unit cases, formatting and production build passed. All 401 browser-fixture cases passed without retries or skips. |
| Documentation | All 18 script cases and 37 browser cases passed at both `/orbitjob` and `/review`, including the final upgrade clarifications. Each build checked 577 current pages, 34 reviewed topic pairs and 106 operations. The two historical benchmark files retained their bytes, and the default-base artifact was restored. |
| Fresh installation | A dedicated Linux arm64 kind cluster with Kubernetes and task-local kubectl 1.37 passed fresh install, repeated upgrade, expected migration failure and rollback, uninstall and reinstall. The exact corrected CI writer step then prepared the fixtures. |
| Complete installed Console | All 10 spec files and 40 cases passed with `completeSuite=true` and `passed=true`, without skips, expected failures or retries. The harness input manifest remained equal before and after the run. |
| First-job tutorial | The installed tutorial passed. A separate interactive pass used the documented 60-second timeout, one platform attempt and zero Kubernetes backoff with a 63-character name. Empty-name review sent no write; cluster checking saved no CR. Confirmed save, readiness, trigger, one successful Attempt, exact stdout, sealed archive, no recorded gaps and the 15-day protection timestamp passed. Screenshots and viewport checks covered review and output. |
| Candidate artifacts | All seven component images built for Linux arm64. A final build produced all 11 Linux amd64 ELF binaries with Go 1.27.4 after the runtime corrections. This does not establish Linux amd64 image execution. |
| Workflow checks | Actionlint passed all changed workflows. Focused workflow tests and independent review covered mandatory documentation, immutable source selection, component tag overrides and the guarded fixture authorization step. The language hook passed against the 42 intended paths without staging. |
| Repeat and recovery recheck | The final normal Helm upgrade reached revision 5 / deployed without force flags. The 28-row migration ledger, retained identities, original API key and personal-account login remained valid. The isolated old database still matched its six migrations, 21 table summaries and 14 sequences. |

The upgrade used the actual five published Linux arm64 images for `v0.2.1`,
with source commit `d12cca01a2e16eba808043dc98358f35ace4709e`. All five published
manifest byte hashes, config descriptors and rootfs diffIDs matched the node
content. The Admin CRI record retained a synthetic alias from the initial image
transfer; the published manifest and exact config/rootfs chain establish the
payload identity rather than that display alias.

The old Operator produced real Job, Function and Workflow history. Maintenance
recorded CR identities, original specifications, Kubernetes version preconditions
and acknowledged suspension writes. JobRun status initially lagged terminal
ledger, Attempt and physical-workload observations; the old Operator's normal
resynchronization reported the terminal CR phases. No status was patched to
complete the drain. Nonterminal runs, active physical workloads and outstanding
termination-evidence obligations were checked before and after stopping the old
writers.

The original Helm ConfigMap migration input channel was preserved. All 28
migrations completed, with the original six ledger checksums and ConfigMap bytes
unchanged. The original API key authenticated and executed the retained Job,
Function and Workflow successfully after upgrade. The old Workflow remained
suspended for automatic scheduling while its manual run succeeded. Historical
run, revision, actor and Attempt identities were checked separately. New version
1 Job and Workflow execution and personal-account setup, logout and login passed.

A new version 1 Workflow referencing the retained version 0 Job stayed
`Pending` with `workflow_reference_not_ready`, before ledger or step creation.
The Operator confirmed cancellation after a UID/version-guarded stop request;
no child run was created. This compatibility observation is separate from the
successful new version 1 path. The upgrade guide now states the resolved-policy
and immutable-image requirements for those references.

Before the schema cutover, the old database backup was restored in an isolated
namespace. All 21 public-table content summaries, 14 sequences and six migration
rows matched the backup boundary. The actual old Admin read the retained
history using the original API key. No restored Operator or Scheduler ran.
The old release has no archive or collector; this establishes restoration of
that backup, not coordinated recovery of new 0.3.0 archive and collector state.

The temporary upgrade values initially requested an unsupported 1-GiB archive,
which the application rejected after migrations. The new archive directory and
archive catalog were verified empty before correcting only that new volume and
its template to the supported 10-GiB/default-budget profile. Database, history,
Secrets and collector state were preserved. A targeted field-ownership handoff
after the temporary rebuild preserved the StatefulSet/PVC identities and
defaulted specification. Normal Helm convergence then passed without force
flags; failed preparation evidence was retained.

Before retirement, all current Deployments, archive and collector were ready.
Nonterminal Job and Workflow runs, active workload Pods and evidence obligations
were zero before and after stopping writers. The collector stopped before the
archive. Fresh-install fixture credentials were revoked. Both disposable kind
environments, including the recovery namespace, were removed. Private backups were retained;
the default kubeconfig and existing shared services were preserved.

These are local source, browser, Linux arm64 installation and published-release
upgrade checks. The old installation fixture contained no Check definitions,
so its Check pause/resume procedure was checked against source but not exercised
through an installed upgrade. Current Check execution and monitoring are covered
by the complete fresh installed suite. Hosted workflows, registry publication,
production load and HA qualification were not performed. No staging, commit,
push or release was part of this pass.

## Toolchain and documentation release gates (2026-11-17)

The local `dev` working tree after `4184f981dbf6` raises the main Go module's
minimum version and Docker builder to Go 1.27.4. This resolves the standard-library
finding [GO-2026-6859](https://pkg.go.dev/vuln/GO-2026-6859) detected during the
release audit. Matching English and Chinese prerequisites were reviewed before
their input hashes were recorded again.

Release and prerelease verification now require a shared, read-only documentation
workflow at the selected full source SHA. The standalone Documentation workflow
uses the same checks and retains ownership of Pages publication. Regression
checks reject mutable or mismatched refs and preserve `.nojekyll` through its
artifact transfer. Independent cross-review exercised failures against the old
release graph and against an artifact upload that omitted hidden files.

The root static-host 404 artifact now contains English and Chinese recovery
links without JavaScript. With JavaScript, the original request pathname selects
the document language, title and recovery order. Recovery targets do not reuse
the unknown path, query or fragment. Same-site absolute links are now checked
alongside relative links, including target files and HTML anchors.

| Check | Result and scope |
|---|---|
| Backend | `make check`, the 51-package coverage gate and Helm checks passed with Go 1.27.4; two declaration-only coverage exceptions remain documented. |
| Vulnerabilities | Govulncheck 1.8.0 passed for `linux/amd64` and `linux/arm64` using the module-selected toolchain, without a version override. Three module-level advisories remain outside imported vulnerable packages and reachable calls. |
| PostgreSQL | All eight integration packages passed serially without cached results on isolated PostgreSQL 17, using an explicit twenty-minute package bound. |
| Documentation | All 18 script tests and 37 browser cases passed at both `/orbitjob` and `/review`. Each build checked 577 current pages, 34 reviewed topic pairs and 106 operations; both historical benchmark files retained their original bytes. The default-base artifact was restored afterwards. |
| Console | Generated inputs, TypeScript, lint, 511 unit cases, formatting and production build passed. Console browser inputs were unchanged, so the preceding 400-case result was not repeated. |
| Images | All seven component targets built locally for Linux arm64 with the pinned builder. Their binaries report Go 1.27.4; the Admin image passed the Console asset check. This does not establish Linux amd64 image or installed execution acceptance. |
| Workflow checks | Actionlint and the workflow regressions passed. Cross-review corrected explicit Bash 3.2 rejection of invalid source refs and verified hidden-file retention during Pages artifact transfer. |

The first database run was rejected because the temporary database name lacked
the required test marker. The verification setup was corrected and the complete
suite passed on a fresh test database; the name guard was preserved. Test-owned
database and browser services were removed. No cluster installation, upgrade,
hosted workflow execution, push or release was performed in this pass.

## Audit corrections (2026-11-17)

The 18 confirmed origin/dev-to-local audit findings and the Workflow reference
ambiguity were corrected on the uncommitted `dev` tree. Verification covered
grant containment and tenant selection, historical invocation replay,
cancellation convergence, Console exports and account state, publication
components, webhook scope, maintenance recovery and fixture retirement.
The English and Chinese guides now distinguish volatile drafts from accepted
operation receipts and definition projection from referenced-job readiness.

| Check | Result and scope |
|---|---|
| Backend | `make check` passed: lint, vet, race tests, OpenAPI freshness and module consistency. |
| Coverage | `make test-cover-check` passed all 51 business-tier packages, including two documented declaration-only exceptions. |
| PostgreSQL | `GOFLAGS=-timeout=20m make integration` passed all eight packages serially without cached results on disposable PostgreSQL 17. The new member regression checks actual saved policies, boundary, audit data and effective grants. The fixture regression uses the production key repository and preserves unrelated credentials. |
| Console | A fresh `npm ci`, generation, `npm run check` and formatting passed on Node 26.12.1. All 50 unit files / 511 cases and all 400 browser cases passed; the complete browser run used two workers. |
| Documentation | The rebuilt site passed checks for 577 current pages, 34 reviewed topic pairs and 106 operations. All 33 site browser cases passed, including localized navigation, search and language switching. |
| Installation | `make kind-verify` passed on a disposable single-node ARM64 kind cluster running Kubernetes 1.37, with a matching task-local kubectl. It checked migration/role/bootstrap behavior, repeated upgrades, failed-migration rollback, uninstall and reinstall. |
| Installed Console | The selected `monitoring.spec.ts`, `roadmap.spec.ts` and `product.spec.ts` suites passed all 13 cases with no skips or retries. They exercised zero-retry Check creation, independent SLO budget observations, authorization and real workload forms. |

The live webhook outage check stopped the admission Deployment, confirmed that
a definition server dry-run remained allowed outside the mapped namespace and
was rejected inside it, then restored both admission replicas. Fail-closed
behavior remains in the installation's managed scope.

Fixture cleanup was also exercised against the installed API and database. An
active Function was placed behind 100 newer paused Functions and confirmed to
appear only on the second page. Cleanup paused it. A newly issued API key was
deliberately omitted from local key journals; cleanup found it through the
transactional audit relationship, revoked it and left its identity request
returning 401. The credential manifest was retired and no owned fixture account
remained active. Historical execution and audit evidence were retained.

The first concurrent integration attempt reached Go's default ten-minute
package timeout while core-store tests were still progressing. The complete
rerun used an explicit twenty-minute package bound and passed; core store took
248 seconds. Browser investigation corrected an obsolete management-guidance
expectation and synchronized a new login recovery test with its stable
post-login page. The final 400-case run passed without changing functional
assertions or their timeouts. Unicode fixture literals remain equivalent and
the existing language hook passed against the complete candidate path list.

These installed results cover the three selected suites, not the complete
installed Console suite. Registry publication and production load or HA
qualification were outside this run.

## Console dependency maintenance (2026-11-17)

A fresh installation of the updated Console lockfile and a full `npm audit`
reported zero findings, down from ten moderate dependency findings. ESLint
10.15.0 adopts minimatch 11; the parser's remaining minimatch dependency is
scoped to an override under `@typescript-eslint/typescript-estree`. The lockfile
uses minimatch 11.0.8 and fast-uri 3.1.9, resolving the
[minimatch advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249) and the
[fast-uri advisories](https://github.com/fastify/fast-uri/security/advisories).
Six changed lockfile package entries belong to development tooling. Direct
browser-runtime dependency versions remain unchanged. Reassess the scoped
override when upgrading typescript-eslint.

The first browser pass completed with 395 passing cases and one failure: an
archive poll could clear a copy-refusal message. A controlled polling response
reproduced that failure before the fix. Read/reconnect progress now has separate
state from copy, download and cleanup results. The regression waits for a new
log record before checking that copy feedback remains, and the reconnect case
checks that recovery still clears the waiting message.

A later pass exposed an HTTP fixture teardown error from an unfinished asset
forwarding request. That fixture now supplies its OpenAPI capability response
and waits for active route handlers before page teardown. UUID generation,
accepted receipts, insecure-origin behavior and copy assertions remain checked.

| Check | Observed result and scope |
| --- | --- |
| Environment | Node.js 26.12.1 and npm 11.20.0 on macOS |
| Install and audit | Fresh `npm ci` passed; full `npm audit` reported zero findings; dependency resolution had no invalid or conflicting peer entries |
| Parser compatibility | The actual TypeScript parser project-service path accepted a matching default-project file and rejected a nonmatching file with the patched minimatch |
| Console checks | Generated references, TypeScript, lint, 500 unit cases, production build and formatting passed after the log-feedback fix |
| Focused browser regression | Copy-feedback retention and reconnect recovery passed three repetitions each, six cases in total; the copy regression failed on the previous implementation |
| HTTP fixture isolation | All six HTTP-origin cases passed three repetitions each, eighteen cases in total, with explicit metadata and awaited route cleanup |
| Full browser regression | All 396 mocked-HTTP cases passed after the product fix and HTTP fixture cleanup |
| Documentation | All 34 translation pairs and review hashes passed; ten site script cases and the production artifact check passed for 577 current pages and the unchanged historical benchmark archive |

The Node engine declaration now matches the existing ESLint/Vitest requirements:
`^22.13.0 || ^24.0.0 || >=26.0.0`. English and Chinese installation and local
Console-development prerequisites match that range. This is declared dependency
compatibility; the execution checks above used Node.js 26.12.1. No installed
cluster, upgrade or recovery qualification was repeated for this maintenance.

## Simplified Chinese documentation maintenance (2026-11-16)

All 34 published English topics now have complete reviewed Chinese counterparts.
The topic review covered permissions, conditions, failure handling, numbers,
commands, examples and actual Console labels. Separate cross-reviews corrected
authorization conditions, timeout enforcement, cancellation receipts, account
capabilities, load profiles and recovery evidence. All 417 current OpenAPI prose
entries were reviewed, including a separate review of the 35 distinct strings
added or changed during the accuracy corrections. Function creation replay,
Check/SLO query authorization and SLI criteria required semantic corrections to
earlier translations.

The accuracy follow-up corrected account request constraints and per-operation
authority at the owning HTTP metadata, the archive page-size default, Workflow
creation guidance, cancellation evidence and Function wait semantics. The local
checkout now precedes repository commands. Small database claims explicitly
require a separate migration plan; no supported in-place storage procedure is
claimed. Workflow failure-policy and repeated-side-effect explanations now state
the actual behavior. A further full Chinese reading corrected 15 groups of
ambiguous or literal translations and aligned the affected English explanations.

The maintained Chinese sources are under `site/i18n/zh-CN/topics/` and
`site/i18n/zh-CN/api/current.json`. Earlier translations and tests are retained
under `site/i18n/zh-CN/legacy/` and do not participate in the build. Reviewed input
hashes cover each topic pair and the original OpenAPI/API dictionary. A changed
source or translation fails the build until it is reviewed and recorded again;
recording hashes does not perform that review.

| Check | Observed result and scope |
| --- | --- |
| Production artifact | 577 current HTML pages, including the shared English 404; 34 topics, 106 operations and 132 HTTP schemas per language, four CRD references and Helm values |
| Literal equivalence | All 34 topic pairs matched heading structure, 116 fenced blocks, 1,132 inline code literals, link targets and explicit anchors; corresponding generated pages retained the same heading IDs |
| HTTP contract | OpenAPI freshness passed; localized changes were restricted to display prose and tag display labels, retaining request examples, fields, enums, defaults, paths, methods, operation IDs and authentication data |
| Command syntax | 208 topic Bash/Shell blocks and 214 generated cURL blocks across both languages passed Bash syntax checks; account examples retain Origin, Cookie and CSRF requirements |
| Script checks | All 10 cases passed, including changed-prose/contract review-baseline refusal and preservation of literal data and heading identities |
| Default-base browser checks | All 33 cases passed, covering English and Chinese navigation, keyboard/full-text/title search, language isolation, copyable requests, same-page query/hash switching, 320-pixel themes/navigation, read-only API viewing, failure recovery, account write labels, required request fields, archive defaults and narrow-screen Schema tables |
| Alternate base | The production build and all 33 browser cases passed with `SITE_BASE=/review` |
| Historical archive | The default production artifact included the existing `origin/gh-pages` benchmark archive; both copied files retained their original bytes, and the historical HTML remained outside current-language assertions |
| Backend regressions | `make check` and `make test-cover-check` passed, including the HTTP metadata/null-PATCH regressions and undersized-PVC preflight cases |
| Generated Console references | Fresh `npm ci`, generation, type checks, lint, 500 unit cases, production build, formatting and all 396 mocked-HTTP browser cases passed; the initial locked development-tool dependency audit reported 10 moderate findings, resolved by the [subsequent dependency maintenance](#console-dependency-maintenance-2026-11-17) |
| Dependencies | Fresh lockfile installation passed with Node.js 26.12.1 and npm 11.20.0; Astro 7.4.12 and its native Markdown processor 0.4.10 built successfully; the site dependency audit reported zero vulnerabilities |

The API language-switching test exposed a small bundled script being inlined
and blocked by the explorer's CSP. Bundled assets now remain external, and the
artifact check rejects executable inline scripts on that page. Both language
directions retain the selected operation. A separate read-only implementation
review found no additional reproducible generation or navigation defect.

Chinese prose received project-style, humanizer and language-appropriate Lieflat
checks, with technical lists and literal material preserved. The short Chinese
maintenance note and English maintenance guide were below the detector's Han
threshold; their prose was reviewed directly. Desktop, mobile, search and API
screenshots were inspected separately from interaction assertions.

This is local documentation and browser verification. Commands were checked
against the maintained English sources and syntax; this localization pass did
not repeat installed-cluster, upgrade or recovery qualification. The installed
tutorial acceptance below retains its own environment scope. No publication or
deployment was performed.

## Installed Console and tutorial acceptance (2026-11-16)

A fresh dedicated `orbitjob-console-e2e` kind installation used source-built
Linux arm64 images tagged `installed-fixes-20261116` and migration 0028. Its
installation lifecycle passed fresh install, repeated upgrade, expected migration
failure, uninstall and reinstall. The kubeconfig and fixture credentials were
kept separate from working installations.

The final candidate refreshes the Admin and Operator images as
`installed-fixes-r2-20261116`. The archive and other components retain their
source-built images. Runtime receipts record the actual image IDs for each run.

The archive PVC's actual btrfs filesystem reported zero total/free inodes while
retaining more than 60 GiB of available bytes. The old unconditional free-inode
guard rejected this unreported count. The corrected guard accepts an unavailable
inode count while retaining finite-inode, available-byte, configured-allocation
and reserve checks. The regression failed with the previous guard and passed
with the fix; the archive package also passed its race suite.

The first-job browser tutorial passed the current Shell form, server-side check,
confirmed save, saved-version readiness, manual trigger, single successful
Attempt and output reading through both the archive API and Console panel. Its
63-character name in the `orbitjob` namespace exceeds the former combined
64-character audit limit. A later read verified `state=sealed`,
`outcome=Succeeded`, no recorded gaps, the expected stdout and a 15-day protection
deadline. Sealing retains the window; it does not independently certify source
coverage beyond the observed output.

The long-identity repository regression reproduced PostgreSQL error 22001 before
migration 0028. The migration expands the audit resource column without
truncation. PostgreSQL integration verified preserved rows in the default and an
existing monthly partition, full 317-character Kubernetes identities and complete
checked/dispatched/accepted operation audit records. All seven required
integration packages, `make check` and the coverage gate passed.

The complete installation exercise also exposed a Check scheduling stall:
`next_run_at` preceded the first revision activation, and admission correctly
rejected that slot on every tick. The scheduler now skips only this unaccepted
stale slot and advances by the existing interval/cron rule. Conditional cursor
writes match the version, old cursor and active state. Real PostgreSQL and race
regressions cover initial/resumed versions, other admission refusals, cursor
failures, replay without duplicate ledger/audit rows and concurrent changes.
The full Go checks, coverage gate and seven PostgreSQL packages passed again.

Console API-key rename and revocation now send the selected management
workspace. Client and dialog regressions check an explicit management target
separately from the workload connection, preserving Cookie, CSRF and server
authorization. Installed tests continue to require successful revocation and
subsequent rejection of the revoked key.

The installed tests now replay an intent through its original human session and
retain the cross-actor conflict check. Current controls, history disclosures and
unknown-save recovery replace obsolete UI assertions while preserving real
requests, identity checks and single-write requirements. Positive typed-definition
fixtures declare version 1 and retry safety; negative legacy, unsafe-retry,
digest and checked-intent conflict cases retain their distinct validation rules.

| Final check | Observed result and scope |
| --- | --- |
| Complete installed Console suite | All 10 spec files and 40 tests passed on the same candidate; no skips, expected failures or retries; `completeSuite=true`, `passed=true` |
| Input consistency | The harness source manifest matched before and after the complete run and at artifact collection; runtime image IDs are retained in its receipt |
| Installed first-job tutorial | Checked and saved a 63-character name, observed one successful Attempt, then verified exact stdout, sealed archive, no recorded gaps and approximately 15 days of protection through the API and actual Console |
| Monitoring | Real success/failure Check executions produced SLI events, healthy/exhausted/zero-allowance budgets and alerts; pause, resume, stale versions and independent grants passed |
| Management and recovery | Actual key revocation rejected the revoked key; target workspace context, typed CAS, exact int64 values, lost-response reconciliation and single-write behavior passed |
| Frontend checks | Fresh `npm ci`, generated inputs, TypeScript, lint, format, build, 500 unit tests and all 396 browser-fixture cases passed; the final browser run used two workers |
| Backend checks | `make check`, the 51-package coverage gate and all seven PostgreSQL integration packages passed after the Check scheduling correction |
| Documentation | Production generation and checks passed for 288 English pages, one preserved historical page, 34 complete topics and 106 HTTP operations |

The final documentation browser suite also passed all 16 cases. During retirement,
the resource-level helper refused an execution-label/recorded-ownership mismatch.
That guard was preserved. The separate owner helper revoked fixture credentials
and descendants, then the identity-verified disposable kind cluster and dedicated
PostgreSQL test container were removed. Verification receipts and tutorial output
were retained outside those environments.

This is local Linux arm64 kind acceptance with loopback Console access and the
recorded configuration. It does not establish a production rollout, an upgrade
from a published older release or independent certification of all log-source
coverage. The earlier failures below describe the initial documentation exercise.

## English documentation maintenance: initial exercise (2026-11-16)

This record describes the initial exercise before the installed tutorial
recovery recorded above.

This maintenance reviewed all 21 existing manually maintained English reader
sources, then organized 42 maintained reader documents into repository entry
points, product topics, contributor procedures and project records. The site
publishes 34 complete topics. Historical ADRs, plans, published changelog entries
and prior verification observations retain their original scope. Chinese sources
remain outside the new English publication until localization is reviewed.

Product and operating explanations were checked against handlers, domain and
Operator logic, command parsers, migrations, chart templates and the Console.
Independent reviews corrected Workflow suspension, WorkflowRun `Rejected`, typed
v1 creation, rate-limit groups, time-zone validation, namespace ownership and
load-fixture Pod patch authority. Generated assistant examples now declare v1;
the package includes the task, client and resource references with source hashes.

| Check | Observed result and scope |
| --- | --- |
| English production artifact | 288 pages, 34 source topics, 106 HTTP operations, complete operation/schema pages, four CRD schemas and Helm values; local and repository targets checked |
| Alternate deployment base | Production build and all 16 documentation browser cases passed with `SITE_BASE=/review` |
| Benchmark archive inclusion | A production build using the existing `origin/gh-pages` archive passed; archived HTML retains its original bytes and is excluded from the current English-page language assertion |
| Maintained-source checks | 42 English reader files: local file/anchor checks and 119 Bash/Shell fences passed syntax checks |
| HTTP request templates | 107 generated curl blocks passed Bash syntax checks; account templates distinguish new and existing invited accounts and protect session writes |
| Generated contracts and assistant | OpenAPI freshness and Console generated-type/manifest/assistant checks passed; the assistant package validates CRD shapes and explicit v1 examples |
| Console source checks | All 497 unit tests passed after the assistant corpus assertions were updated; TypeScript and the changed installed-test/package-test lint and formatting checks passed |
| Targeted Go checks | CLI, HTTP contracts, workload types, execution policy and load-helper tests passed; product documentation review also exercised account, archive, definition, projection, Function, SLI/SLO and admission packages |
| Chart and load generation | Helm checks passed for 27 migrations and chart assertions; all five load profiles generated isolated fixtures. No complete load qualification was run |
| Dedicated kind installation | Source-built Linux arm64 installation passed fresh install, repeated upgrade, expected migration failure, uninstall and reinstall. This is not an old-release upgrade, external PostgreSQL or restore qualification |
| API reader journey | The documented list, trigger and observation commands completed a successful job. Same-principal/key replay returned 200 with one matching occurrence; the archive endpoint returned a readable page without a completeness claim |

The dedicated fixture setup initially failed because native definition writers
were not configured. Repeating in a fresh owned cluster with an explicit native
fixture identity completed preparation. The installed Console's first selected
file passed five cases and failed two: API-key replay of a human-session trigger
returned 409, and an assertion expected an obsolete observation-pause string.
The product authoring selection also waited for obsolete editor controls and
did not pass. These outcomes remain failures; the complete installed suite was
not accepted.

The dedicated cluster was removed after the exercise. The local documentation
preview remains independent of that installation.

A new installed documentation case follows the current Shell editor, checked
save, readiness, trigger, terminal execution and archive steps. Its initial long
fixture identity exposed an audit insertion error: `namespace/name` exceeded the
64-character audit resource column. A service-level reproduction confirmed the
constraint; a shorter identity passed that check. The implementation limitation
is addressed by [migration 0028](database-setup.md#migration-execution-and-compatibility).
The test retains a 200-response assertion rather than accepting the error.

With a shorter identity, the installed tutorial completed the current Shell
form, server check, confirmed save, readiness, manual trigger and successful
single-attempt execution. Its output assertion failed because the archive
returned `state=capacity` with no retained records. Sixteen authorized cleanup
requests for owned terminal fixture archives were accepted, and asynchronous
`deleted` state was observed; a later tutorial run still returned capacity.
The installed tutorial therefore remains failed at the output stage. This
observation does not establish a root cause for the capacity decision, a complete
archive or a failed workload. The guide states the capacity prerequisite and
links the degraded-log behavior; complete installed output acceptance remains
outstanding.

These checks establish the documented source/build boundaries and the exercised
reader paths. They do not establish production availability, HA, current-image
publication, clean-machine onboarding time, old-version upgrade, external
database installation or full archive/database recovery. English prose was
reviewed under the project style and humanizer guidance; the Chinese-oriented
lieflat detector declined these English inputs, so its statistical metrics were
not used as English quality evidence.

## Evidence levels

| Level | What the result establishes |
|---|---|
| Unit and race tests | Domain, application, adapter and concurrency behavior under the supplied test boundaries |
| PostgreSQL integration | Actual migration, transaction, RLS, role, authorization and repository behavior on the recorded database version |
| Helm and schema checks | Migration-copy consistency, rendered configuration, RBAC and generated API/CRD contracts |
| Installed scenarios | Behavior observed with the tested images, Kubernetes topology and controlled failure cases |
| Browser fixtures | Console navigation and interaction against the declared fixture or mocked HTTP profile |
| Documentation checks | Topic/reference generation, example syntax, links, anchors, search and browser navigation; localization is a separate scope |

A passing result applies to its source inputs and test environment. Installation
readiness alone does not establish business recovery. A controlled leader-loss
test does not establish arbitrary network-partition resilience or production HA.

## Backend design checks

| Boundary | Verification approach |
|---|---|
| Management and ledger ownership | Check Admin/Runtime database grants, transaction ownership and real-role denial cases |
| Authorization and tenant isolation | Exercise explicit Deny, delegation boundaries, derived parent scope, RLS and cross-tenant references |
| Source admission | Race distinct requests and exact replays with source lifecycle changes; verify pending admission and pinned execution payloads |
| Execution recovery | Remove owned Job evidence, verify original identity and nonterminal Unknown behavior, and recover retained terminal facts |
| Leadership | Observe actual Lease renewal, lost-term cancellation/drain and successful scheduling after restored authority |
| Cancellation | Confirm owned termination; retain uncertainty when evidence is absent; preserve unrelated Kubernetes objects |
| Outcome projections | Replay terminal facts without duplicate SLI increments; preserve pending projections during retention |
| Execution archive | Verify retained output, ownership checks, separate read/delete permissions, capacity limits and restart persistence |
| Installation and migration | Exercise fresh installation, repeated upgrade, failed migration handling and data retention through uninstall/reinstall |

Tests that rebuild schemas use an independent PostgreSQL instance. Installation
and fault scenarios use a dedicated kind cluster and kubeconfig. Neither suite
may reuse an operator's working database as a disposable fixture.

## Verification record

The v0.3.0 candidate is undergoing final acceptance. The following results apply
to the recorded source and environment; pending gates remain release blockers.

Backend commit qualification on 2026-11-15 uses isolated source snapshots.
The runtime snapshot passed `make check`, Helm checks and all seven PostgreSQL
integration packages. The Admin and migration-0026 snapshots passed their scoped
PostgreSQL checks; the identity-0027 snapshot passed all seven PostgreSQL
packages. The final cumulative snapshot passed `make check`, the coverage gate
for all 51 tier packages with two documented no-statement exceptions, Helm and
OpenAPI checks, and `make build-all` for Linux amd64. The changed load-test
package also passed its PostgreSQL integration suite. Native Linux arm64 Admin
and Admission images were built from the cumulative snapshot; the identity CLI
also started successfully from the account-stage image. These local results do
not establish installed acceptance. The opt-in collector container suite and a
new kind installation were not run during commit preparation. Host free space
remains below the 40-GiB prerequisite, and migration 0027 has not been deployed
to the working installation.

| Date | Scope | Result |
|---|---|---|
| 2026-10-30 | Backend lint, vet, race tests, OpenAPI and module consistency | Passed |
| 2026-10-30 | Coverage gate | Passed all 48 tier packages, with three documented exceptions |
| 2026-10-30 | Helm rendering, migration copies, RBAC assertions and Linux binaries | Passed |
| 2026-10-30 | Console generated contracts, TypeScript, lint, 196 unit tests, production build and formatting | Passed |
| 2026-10-30 | Controller-acknowledged cancellation and retained Pod evidence | Focused unit/race tests and independent implementation review passed |
| 2026-10-30 | Independent PostgreSQL 17.11 integration | All seven packages passed, with 1,312 passing test events and no failed, skipped or incomplete events |
| 2026-11-06 | Linux amd64 and arm64 vulnerability scans | No reachable vulnerabilities; three findings in required modules were outside the code's detected call paths |
| 2026-11-06 | Six Linux arm64 candidate images and a three-node Kubernetes v1.34.3 kind installation | Passed fresh installation, repeated upgrade, expected migration-failure handling, uninstall and reinstall; running image identities matched the recorded builds |
| 2026-11-06 | Native execution and retained-evidence recovery | All nine lifecycle scenarios and both supplemental probes passed; original Deployment replicas, node scheduling state and controller manifest were restored |
| 2026-11-06 | Complete installed Console suite, distributed business recovery and upgrade from released v0.2.1 | Pending |
| 2026-11-15 | Personal-account service, HTTP authentication journey and account database boundaries on disposable PostgreSQL | Passed the scoped cases described below; no account-system rollout to the working kind installation |
| 2026-11-15 | Current backend lint, vet, full race suite, OpenAPI/module consistency and Helm checks | Passed; coverage passed all 51 tier packages with two documented no-statement exceptions |
| 2026-11-15 | Console generated contracts, TypeScript, lint, 232 unit tests, production build and formatting | Passed; complete browser fixtures passed 354 cases, with a later 73-case account/layout rerun on the final affected inputs |
| 2026-11-15 | Console interface refinement across account, administration, authoring, execution and monitoring pages | 235 unit tests passed; 358 browser cases completed, with seven assertion repairs and a nine-case follow-up passing; installed and public-demo builds passed |
| 2026-11-15 | Bilingual documentation and search | Ten script tests, 585 rendered pages, 106 API operations, schemas/local links and all 22 browser cases passed |

The 1,194 recorded build inputs were unchanged when rechecked on 2026-11-06.
The PostgreSQL test driver initially reported a cleanup-check failure after
the database tests passed. A separate inspection confirmed removal of the exact
disposable container and volume; the original failed driver result was retained.

Console browser fixtures passed all 297 cases on 2026-10-29. They establish
navigation and interaction against mocked HTTP responses. The installed suite
contains 39 cases and must pass separately against the candidate's running API,
Operator and database. An installed subset does not establish full acceptance.

### Personal accounts

The account service and HTTP journey were exercised with a disposable PostgreSQL
instance and the `orbitjob_admin` role. The HTTP journey covers setup, session
restoration, exact Origin and CSRF rejection, recent password confirmation,
workspace creation with creator membership, invitations, cross-workspace denial,
password reset and change, account and membership disablement, logout and legacy
Bearer authentication. Its Function invocation uses a Kubernetes dynamic fake;
it does not establish installed workload execution.

Focused database cases also verify single-use setup and invitation races,
session expiry and revocation, last active installation-administrator protection,
database-role privileges, policy Deny and boundary enforcement, and isolation of
global password resets from workspace administration. Final review regressions
verify member reactivation against retained grants, inherited or narrower member
boundaries, and invalidation of earlier reset links and sessions after recovery.

A separate browser used the compiled Console with the actual account HTTP and
PostgreSQL services. It completed first-administrator setup, rejected an incorrect
password, restored a session after reload, created a seven-day remembered cookie
and signed out. The local test explicitly enabled insecure loopback mode;
production cookie attributes were checked by HTTP tests. This browser check
does not establish a production HTTPS deployment or an installed-cluster upgrade.

The final focused browser run passed 51 cases with one worker against mocked
HTTP fixtures. It covers account/session recovery, stale-response isolation,
workspace-management permission probes, and centered login, setup, invitation
and reset forms at widths of 320, 390, 1440 and 3200 pixels. TypeScript, lint,
formatting, unit tests and the installed and Pages builds passed. An earlier
broad fixture run retained failures and was stopped; the focused result does
not establish that the complete browser gate passes.

The full PostgreSQL gate exceeded its ten-minute package deadline in
`internal/core/store/postgres` while running
`TestDeletedSnapshotStepsRemainSubjectToExplicitExecutionPause`. Earlier migration,
bootstrap, Admin HTTP and Admin store packages passed. The remaining load-test
package was stopped to reduce workstation load. A later run against an independent
PostgreSQL instance passed all seven packages, as recorded in the reliability and
account maintenance checks below. An installed account-system rollout remains
outstanding.

### Installation origins and current-source local upgrade

On 2026-11-15, the existing single-node Kubernetes v1.37.0 `orbitjob-dev`
installation was upgraded from its Helm-initialized migration ledger 0001–0014
to 0001–0026. Seven current-source Linux arm64 component images, the current
CRDs and matching RBAC were installed. Coordinated database and archive backups
preceded migration. The original bootstrap credential, resource UIDs and all
historical migration checksums were preserved.

Real API checks completed definition validation, save, admission lookup, manual
trigger and successful Kubernetes execution. Both retained container output and
the execution archive returned the expected output. These checks used the real
Admin API, Operator, Admission service, PostgreSQL and log components.

The Service/Ingress schema, rendered routing and installation notes passed their
focused Go tests and `make helm-check`. Console generation, TypeScript, lint,
220 unit tests, production build and formatting passed. Six browser regressions
used a non-localhost HTTP origin with native `randomUUID` and Clipboard APIs
unavailable; their API responses were fixtures.

The complete browser fixture suite executed 304 cases: 276 passed and 28 failed.
Failures include definition-fixture contract mismatches, outdated navigation
selectors, ambiguous alert locators and timeouts. Not all failures have a
before-change baseline; this result does not establish full Console acceptance.

The compiled installed Console also connected to the real upgraded API from a
non-localhost HTTP browser origin. Transport requests were forwarded to the local
Admin service without replacing API responses. A manual trigger completed with
`Succeeded`, retained output was visible, and reauthentication after reload
returned to the original Run URL. Native `randomUUID` and Clipboard APIs were
absent; the page reported no runtime errors or horizontal overflow at 1440 px.

A separate loopback reverse-proxy probe passed 21 checks across an HTTP hostname,
an HTTPS hostname and an HTTPS IP address with nondefault ports. It preserved
same-origin authentication and rejected public metrics and health paths. TLS
checks verified the probe certificate against its explicit local trust root.
This does not verify an external Ingress controller, public DNS, certificate
issuance or renewal, a fresh-machine install, or a production deployment.

## Reliability and account maintenance checks (2026-11-15)

An independent PostgreSQL 17 instance passed all seven integration packages for
the current reliability and personal-account candidate. Tests recreated isolated
schemas from migrations 0001–0027. They covered migration/schema authority,
Admin/Runtime role restrictions, tenant isolation, source admission and pause,
SLI recording and retirement concurrency, execution-isolation inventory and
recovery-canary verification. Earlier migration bytes and the working
installation's migration ledger were not rewritten.

Account regressions exercised authenticated invitation binding, installation-only
global password reset, recovery invalidation of older reset capabilities and
sessions, and audit emission only for a session actually revoked. Member
reactivation checked the complete saved grant without silently changing it.
Bounded administrators could not restore missing or wider boundaries. An
independent database session verified transaction locking; injected audit failure
verified rollback of membership state and audit history together.

The complete Console fixture run used mocked HTTP responses. Account entry and
styling changed during that run; the later 73-case account/layout rerun checked
those final inputs, which remained unchanged throughout the rerun. These browser
results do not establish the installed Console suite or an account upgrade on the
working cluster. Both documentation languages also passed generation and browser
checks after the affected guide translations and title-search repair.

A subsequent independent review reproduced a same-user session race: an old
account request could return 401 after a new session binding was installed and
clear the valid session's UI state. The account transport now renews its request
lifetime when the CSRF binding changes, discarding old success and failure
responses while preserving requests during an unchanged-binding refresh. The
focused transport suite passed 11 cases, three browser regressions passed, and
the reviewer independently passed four additional lifetime/body-parsing cases.

The broader UI workspace continued changing during that review. Two observed
TypeScript errors and a readiness-copy assertion failure were subsequently
repaired. The final frontend check passed generated-contract checks, type
checking, lint, all 235 unit tests and the production build.

The subsequent interface-refinement run completed all 358 browser-fixture cases
with one worker: 351 passed initially. Seven failures concerned outdated labels,
an unavailable retry control and hard-coded test ports. After repairing those
assertions, all seven cases and two affected Job/Workflow configuration cases
passed in a nine-case follow-up. The earlier full run also exercised the new
regressions for keeping time-range and log controls open during editing.
Generated-contract, TypeScript, lint and formatting checks passed, as did the
installed-profile and public-demo builds. Visual inspection of the compiled
profiles covered login, account, administration, overview, authoring, workflow
and monitoring pages at 1440px and 390px; browser fixtures additionally covered
320px and dark mode. These checks used sample data or mocked HTTP responses.
They do not establish installed account cutover, the complete installed Console
suite or release acceptance on the working cluster.

The Job authoring slice checked on 2026-11-16 passed all 274 frontend unit tests
and all 375 browser-fixture cases with one worker. After the complete browser
run, a correction made the draft explanation distinguish creating a Job from
continuing to edit the saved Job; both affected browser cases passed again.
Final generated-contract, TypeScript, lint and formatting checks passed, along
with installed-profile and public-demo builds. Regressions covered configuration
reuse without source identity, command and argument preservation, explicit shell
selection, actionable draft explanations and version-bound first-run controls.
A mocked HTTP journey connected confirmed save, exact saved-generation readiness,
manual-run confirmation and the receipt's correlated recorded result.

Visual inspection of the compiled installed profile covered empty and example
drafts, command modes and repair links at 1440px, plus the preview navigation at
390px and at 320px in dark mode. The checked views had no horizontal overflow or
page errors. These checks used mocked HTTP responses; they do not establish image
availability, actual execution, installed-cluster acceptance or usability with
real users.
The working cluster was not updated for this slice.

The compiled public demo also completed configuration reuse from a sample Job,
retaining the target namespace and clearing its schedule, without API requests.

A subsequent command-entry refinement passed 87 scoped unit tests and 33 related
browser-fixture cases with one worker. Coverage included combined command parsing,
quoted and empty arguments, explicit scripts, exact imported arrays, unfinished
input across navigation, same-version live reload and direct Check/Apply guards.
An empty explicit executable also blocked review without requiring a raw input
draft. Generated-contract, TypeScript, lint and formatting checks passed, along
with installed-profile and public-demo builds. A later preview-copy correction
was rebuilt and inspected in the compiled demo.

Compiled-demo inspection at 1440px and 320px in dark mode confirmed that a
two-option menu occupied 80px instead of a full viewport. The Runs phase menu
also followed its option count. Exact-token editing scrolled within a 320px
panel, and a 60-line script stayed within its editor. The checked views had no
horizontal overflow or page errors. These checks used sample data or mocked HTTP
responses; no installed-cluster execution was performed.

The subsequent guided authoring update passed 192 scoped unit tests across six
files. Its 86-case browser run passed 80 cases initially. After runtime-component
identity, repair-focus and fixture corrections, the 49 authoring/catalog cases
were covered by a 48-case pass and one affected-case follow-up. The 37 account
and session cases had passed before those Job-form corrections. The final
execution-before-schedule layout passed 14 related cases. Sample naming and
retained-definition checks completed a further 17-case run with one fixture
correction confirmed in a two-case follow-up. All browser runs used one worker.
Final generated-contract, TypeScript, lint, formatting and both Console builds
passed.

Compiled public-demo inspection at 1440px and 320px in dark mode checked aligned
starting actions, namespace selection on first entry and after sample reset,
editable runtime presets, replacement cancellation and the schedule generator.
The checked views had no horizontal overflow, page errors or API requests.
Separate local Docker smoke checks started all three preset images as UID 65532
with a read-only filesystem, no network, dropped capabilities, 128 MiB memory and
0.5 CPU. They ran sequentially and removed their containers. An initial image-pull
EOF was retained; a bounded retry completed all three checks. These results do
not establish cluster image access, installed Console acceptance or production
execution. This update added no namespace-provisioning API or Job time-zone field.
The configured kind API was unreachable during the final read-only cluster check.

The task-template update on 2026-11-16 added message, HTTP status and JSON tasks.
Nineteen related browser-fixture cases passed with one worker; after compacting
the code preview, all five template cases passed again. The final scoped unit
run passed 168 cases. An earlier complete unit run passed 491 of 495 cases; four
workload-assistant package assertions still expected the former nine-file corpus
instead of the current 22-file package. Type, lint, generated-contract and both
Console build checks passed. Formatting passed for affected frontend files;
the complete format check reported an unrelated installed documentation test.

Compiled-demo inspection covered the default entry, HTTP configuration, JSON
field selection, expanded code, cancellation and generated editable code at
1440px and 320px, including dark mode. Checked views had no horizontal overflow,
page errors or API requests. Eleven local script scenarios passed in sequential
non-root, read-only Docker containers with no external network, 128 MiB memory
and 0.5 CPU. HTTP responses came from loopback within the test container. These
checks modeled Kubernetes dollar escaping; they did not execute installed Jobs
or establish cluster acceptance. No deployment was performed.

A disposable single-node Kubernetes v1.37.0 kind cluster passed 16 real network
checks with its native `kindest/kindnetd:v20260820-69b56db7`. The checks used the
chart-rendered policy, verified target health before and after denials, and covered
DNS, default ingress/egress denial, one allowed CIDR/port and a denied second port.
Omitting the policy produced the expected failed egress-denial check. Both runs
removed their probe resources; no extra policy provider was needed.

The same disposable node exercised a dedicated 256-MiB ext4 collector filesystem:
physical exhaustion returned `ENOSPC`, preserved state survived node restart, and
a missing image prevented kubelet startup through the required mount dependency.
Restoring the image recovered the mount and preserved sentinel. These checks used
owned rehearsal paths, not the working collector directory. The temporary cluster
was removed after the experiments.

The [working-cluster maintenance procedure](local-maintenance.md) remains a plan.
Its network and quota flags were not enabled, and the candidate was not deployed
there. The working node was Ready with no pressure conditions at the final
inspection, but several components had restarted during concurrent verification;
events recorded probe timeouts and some exits were 137. The records do not prove
an OOM cause. Host free space remained below the 40-GiB installation
prerequisite. Installed account cutover, full fault scenarios and standard/long
load qualification remain pending.

## Recovery and upgrade scope

Cancellation acceptance requires actual container exits, retained evidence,
PostgreSQL persistence, finalizer release and removal of the original Job.
Controller acknowledgement precedes collection of a complete inventory. Tests
must distinguish a slow confirmed stop from an irreversible evidence gap:
release of an unrelated deletion hold can complete the former, while missing
termination facts remain unknown.

The native acceptance suite covers ordinary success and failure, platform and
Kubernetes retries, configured deadlines, cancellation, Operator and database
outages, controller delay and interrupted finalizer release. An unscheduled
terminal Pod without trustworthy container exits must retain its evidence hold
and unknown state. Preparation of a fault runner is not a passing result.

A 2026-10-29 backup/restore exercise compared 22 database tables, 14 sequences
and 807 archive files, then checked retained records through both restored and
original APIs. It completed after recovery from an initial cleanup-wait failure.
This result applies to the preceding installed candidate; it does not establish
the later cancellation protocol, reconstruction of shared database roles on
another server or production disaster recovery.

Upgrade acceptance must start with the actual released v0.2.1 images and its
original migration input channel. It must verify existing credentials and
history, the migration cutover, repeated upgrade and restore of the pre-upgrade
backup. A fresh installation or a second upgrade of the same candidate cannot
substitute for this compatibility check.

## Returning to the selected Workflow task after editing (2026-11-27)

An ordinary operator on the isolated LAN installation opened
**Workflows → lan-agent-pipeline → Runs → #2** and selected `audit`.
The completed Run used pinned Workflow revision `#29`. The operator opened
the current definition (`#31`), selected `audit` there, and opened
**Edit definition**. The installed editor's **Back to Workflows** returned
to the collection. The unmodified production Console assets reproduced the
same behavior against the installed API, even though the saved task was in
the previous URL as `?task=audit`.

Against the same installed API, the corrected production assets returned
from **Back to Workflow** to `/console/workflows/31?task=audit`.
**Back to Workflow run** then reopened `/console/workflows/31/runs/2?task=audit`
with the recorded task selected. A separate ordinary account opened the saved
task, refreshed after entering its editor, and used **Back to Workflow** to
return to `audit`. Opening the editor address directly returned to the
collection by **Back to Workflows**. Neither account saved, checked or
triggered a definition. The verification used the installed API with local
Console assets. TypeScript and lint for the editor passed.

## Earlier observations

Earlier checks retain their original source and environment scope:

| Date | Observation |
|---|---|
| 2026-10-29 | The preceding candidate passed seven PostgreSQL integration packages, a dedicated three-node kind installation and eight controlled business-recovery scenarios |
| 2026-10-26 | Execution archives retained accepted output after workload deletion and archive restart; bounded-output, rotation, filesystem-pressure and retention-cutoff scenarios passed |
| 2026-10-26 | A disposable 4-vCPU / 8-GiB installation with 5-GiB database and 10-GiB archive claims passed the documented installation smoke profile |

Raw logs, source manifests, screenshots and recovery artifacts remain outside
published documentation. Credentials and raw workload output are excluded from
public reports. Prior results do not replace acceptance of later behavior
changes.

## Qualification boundaries

Current checks do not establish production rollout, published-image availability,
quantified throughput, prolonged fault tolerance, arbitrary network-partition
recovery or exactly-once workload effects. Standard/long load qualification and
independent business-recovery probes remain separate work. Compatibility tests
must identify the actual old/new images and migration input channel before they
can support an upgrade or rollback claim.
