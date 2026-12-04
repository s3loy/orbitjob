# Known issues and verification gaps

Check these limits when planning an installation, interpreting a Run with an
unknown outcome or deciding which recovery scenarios to test. For results from
a particular build or cluster, read the [verification record](verification.md).
The [project status](status.md) describes the capabilities available in source.

## Current implementation gaps

### Monitoring derivative integrity is not fully enforced in the database

The audit append-only defect is fixed, and `orbitjob_admin` has read-only access
to the core execution ledger. However, the single-ID foreign keys from
`sli_snapshots` to `slis`, from `budgets` to `slos`, and from `budget_alerts`
to SLO and budget records do not fully enforce tenant and parent consistency.
`orbitjob_admin` also retains `INSERT`, `UPDATE` and `DELETE` privileges on
`check_runs`, `sli_snapshots`, `budgets` and `budget_alerts`. Direct database
access, SQL injection or a compromised internal writer can therefore alter
these monitoring derivatives or create inconsistent associations. This limit
does not establish a cross-tenant bypass through ordinary HTTP requests. See
[issue #79](https://github.com/s3loy/orbitjob/issues/79).

### CLI get commands do not verify the returned resource ID

The CLI sends the requested ID for `jobs get`, `checks get` and `runs get`,
but regular output and `--json` both accept any positive response `id` without
checking that it matches the requested ID. The HTTP and network error-handling
fixes do not address this identity check. Compare the response `id` with the
intended ID, or use an API client that explicitly checks their equality. See
[issue #83](https://github.com/s3loy/orbitjob/issues/83).

### Admin registry policy has no Helm configuration values

The Admin process accepts `IMAGE_APPROVED_REGISTRIES` and
`IMAGE_PRIVATE_REGISTRIES`, but the current chart exposes neither dedicated
values for them nor a general environment override. Helm `--set` alone cannot
configure these process options. If your workload registry needs a policy
extension, maintain a reviewed Deployment customization and verify Admin's
registry access separately from node image pulls. A node mirror does not
configure the Admin resolver. See [registry mirrors](operations/registry-mirrors.md).

### Check results can lack observed response data

The stored configuration and final Run phase can outlast probe output. Use
the execution link on a Check result when the matching Run is retained and
accessible. Probe error output can help identify transport failures. An
empty result payload or an absent log cannot establish the HTTP status the
endpoint returned. See [Create and observe a Check](tasks/checks-and-slos.md#create-and-observe-a-check).

### Fault qualification requires complete installed recovery evidence

The load harness prepares separate recovery canaries for Operator, Admin API,
PostgreSQL and Scheduler faults. Verification cross-checks tenant-scoped ledger
facts, Kubernetes ownership, a continuous fixture journal and Scheduler budget
evaluation. Ready replicas or a manually supplied recovery claim cannot establish
recovery. Missing preparation, source observations or journal continuity remain
`INCONCLUSIVE`. The fixture keeps its journal in memory; a restart invalidates the
current run's continuity even if later effects are available.

These checks require installed fault scenarios for the actual candidate before
they support qualification. They do not establish arbitrary network-partition or
Lease-loss recovery. See [load testing](loadtest-guide.md) and the scoped
[verification record](verification.md).

### Clean-machine onboarding remains unverified

The quick start has no measured clean-machine completion-time guarantee.
Installation duration depends on downloads, image builds and host resources.
See [verification](verification.md) for installation checks and
[product requirements](prd.md) for onboarding scope.

### Viewers confirm workspace access in the Console

The Console displays the assigned workspace and role for a signed-in Viewer.
Deployment identity, including the Helm release, Chart version and cluster,
is available through the installation maintainer's gateway and release checks.
See [Confirm a team Console handoff](setup/installation.md#confirm-a-team-console-handoff)
for the recipient and maintainer steps.

### Workspaces without an active administrator

Installation-wide account disablement revokes that account's sessions and keeps
its membership records. If the disabled account was the only administrator of
an active workspace, an installation administrator can still see workspace
metadata. Managing its members requires an active administrator membership in
that workspace. Re-enabling the disabled account restores its existing
membership when the account holder signs in again.

For a workspace that already lost its last administrator through a membership
change on an earlier version, the current Console has no membership recovery
action. Use the [workspace handoff](tasks/manage-access.md#hand-off-workspace-administration)
before regular account offboarding.

### Group-filtered browse links cover Checks

The Console can open a group's Checks list from **Administration → Resource
groups**. The other monitoring lists and the Functions list continue to use
their existing workspace or credential scope. A policy limited to a group
can therefore allow an individual record while the ordinary workspace list
is denied. See [the group Check handoff](tasks/manage-access.md#hand-off-a-resource-groups-checks).

### Job creation access depends on the target definition

In a workspace with an execution namespace, the Jobs page offers a draft
editor before the author chooses a namespace and name. The cluster check
evaluates `job:Apply` for the chosen definition. A workspace-wide capability
probe cannot establish access to a particular definition because a policy
can grant access to that definition alone. See
[Job authoring grants](accounts.md#grant-job-authoring-access).

### Job detail links can expire after an update

A Job detail URL identifies the active revision's numeric ID. After a new
revision becomes active, an earlier URL can return HTTP 404 for a Job that
still exists in the workspace. Open **Jobs** in the same workspace, search
for the original Job name, verify the namespace and inspect **Definition →
Definition identity** for the active revision. See [the browser verification](verification.md#reviewing-a-shared-job-update-2026-11-27).

### Execution evidence can remain irrecoverable

When a bound Job disappears without trustworthy stop evidence, the Run can
enter `ExecutionUnknown`. An empty Pod list, a lost node or forced deletion
can leave the original process unaccounted for. Runs in `ExecutionUnknown` or
`CancelUnknown` remain nonterminal, hold their Forbid slot and stay outside
normal history pruning. There is no force-release API; prolonged uncertainty
may require manual isolation and a separately reviewed recovery procedure.

New workload Pods retain container exit evidence until the Operator commits it.
An Operator or database outage can therefore leave exited Pods and their Jobs
present. Restore the compatible Operator and database before removing the
installation; follow [the upgrade checks](operations/upgrading.md).
Historical workloads without this protection do not gain missing evidence
during upgrade.

A terminal Pod without trustworthy container exit status remains unknown even
when Kubernetes reports a Job failure. This includes an unscheduled Pod marked
Failed during cleanup. Its evidence hold remains until a separately reviewed
recovery establishes what can safely be removed. See the
[installed scheduling and deadline check](verification.md#investigating-a-pod-that-could-not-be-scheduled-2026-11-27).

### Schedule adherence has no dedicated SLI derivation

The ledger records `scheduled_for`, but the supported SLI types and run-outcome
criteria do not derive a dedicated schedule-adherence
indicator. Existing status/duration SLIs do not fully measure schedule adherence.
The vocabulary is defined in `internal/core/domain/sli/create_input.go` and
`criteria.go`; `scheduled_for` is not itself an adherence evaluation.

### An absent Job Run has no per-occurrence scheduling decision

The Run history exposes planned times recorded on admitted occurrences.
If an expected time has no Run, the current pause and missed-start policy
offer context for investigation. They do not establish a past skip, pause
or a missed scheduling window. Follow the
[scheduled delivery investigation](tasks/manage-jobs.md#investigate-a-missing-scheduled-delivery)
before starting substitute work.

### Historical Job reproduction requires its reviewed inputs

A manual Job trigger uses an active revision selected in the confirmation.
Run history retains the revision and available execution evidence of earlier
work. To reproduce an old delivery, reconcile the required configuration and
input version through the authoring workflow. See
[the failed delivery procedure](tasks/manage-jobs.md#review-a-new-run-after-a-failed-delivery).

### Job resource requests cover CPU, memory and temporary storage

ScheduledJob definitions accept those three resource types. The form exposes
their requests and limits. YAML import and the workload API reject GPU and
other Kubernetes extended resource requests before an Attempt is created.
Kubernetes checks node capacity during scheduling. See
[configure execution behavior](tasks/manage-jobs.md#configure-execution-behavior).

### Workflow cancellation starts at the ledger

An accepted WorkflowRun can remain pending before the Operator records its
parent run, for example while a referenced Job has no eligible revision. The
receipt can show the Operator's blocking reason before a ledger run exists.
A missing or unavailable observation leaves the outcome unconfirmed.
Console cancellation requires a parent run ID. Use the
[pending Workflow procedure](tasks/functions-and-workflows.md#observe-a-pending-workflow)
to inspect the original request before considering replacement work.

### Function receipt linkage requires retained ledger evidence

The terminal Function invocation lookup requires a retained history row
and a unique ledger association under the same Function. If that association
is missing or ambiguous, the receipt cannot identify a terminal detail or
logs page. On older servers without the exact filter, the Console checks up
to 50 pages of 20 terminal records per observation. See
[Find the invocation](tasks/functions-and-workflows.md#manage-and-invoke-a-function)
for the separate live and terminal reads.

### SLI retirement preserves unresolved history

The Operator retires replay details in bounded pages after the original Run is
gone, all plan members have matching facts, and the plan and latest fact have
passed the minimum 30-day replay horizon. Queryable `unavailable` facts remain
for the longest supported SLO window, currently 8760 hours. Evaluated samples
and their associated plans remain until their five-minute bucket is wholly
outside that window, so precise window edges can still be calculated after
Run-history pruning. These details can remain for roughly a year plus one
bucket; size PostgreSQL for this history rather than only the 30-day minimum.
An unavailable observation without an event time, an incomplete projection or a
retained Run prevents automatic retirement. Aggregate snapshots and observation
state remain.

Source and event-run locks serialize plan creation, fact recording and retirement;
retired plans cannot authorize another counter increment. Maintenance includes
inactive sources and suspended tenants still in the Operator namespace mapping.
Removing a tenant from that mapping also removes it from automatic maintenance.
Preserve its data for explicit review. See
[outcome recovery](database-setup.md#writer-cutover).

## Operational and compatibility constraints

- **Long definition identities require migration 0028.** Older schemas restrict
  the audit `resource_id` to 64 characters and can reject an otherwise valid
  `namespace/name` during checked saves. The current migration widens that
  column across existing partitions without truncating audit identities.
  Follow the [database migration procedure](database-setup.md#migration-execution-and-compatibility)
  before deploying the matching application.

- **Account rollout requires an installation check.** Personal accounts require
  migration 0027, the correct Console origin and the out-of-band setup and
  recovery tool. Direct account provisioning and member assignment require
  migration 0030 and its matching Admin image. Preserve the original API-key
  and migration input channels, stop old writers and verify human sessions,
  existing automation and retained history after the coordinated cutover.
- **Existing installations require their own maintenance verification.** Native
  kind network-policy enforcement and a bounded collector filesystem were
  exercised in a disposable cluster. An installation's verified flags
  must remain unset until its own traffic, mount, capacity and restart checks
  pass. On Docker Desktop, the host backing filesystem also needs 40 GiB free. Follow
  [local maintenance](local-maintenance.md) before scheduling the change.

- **Settling observes the projected JobRun ledger.** The hosted runner now uses
  `loadtest settle`, with transaction-local tenant context and this run's recorded
  revision IDs. Missing observations or query errors remain unknown. A zero count
  does not prove that unprojected CRs have completed, stop active cron definitions,
  or establish fault recovery; the independent verifier remains authoritative.
- **Historical projection cutover.** Migration 0012 preserves old aggregates
  and acknowledges already-terminal rows. It cannot distinguish a previously
  counted historical event from a missed projection. Automatic recovery covers
  later terminal transitions; missing older projections need offline review.
  Stop old operators before applying this migration and start the new version
  afterwards; overlapping old and new writers can invalidate deduplication.
- **Migration checksum channels differ.** The existing Helm ConfigMap `|-`
  projection removes trailing LF bytes; the migrator hashes its actual input.
  Raw-directory and Helm-mounted SQL therefore are not interchangeable checksum
  channels for an existing ledger. Keep its original input channel and preserve
  both source/projected manifests; never rewrite recorded checksums. See
  [database setup](database-setup.md#writer-cutover).
- **Credential rotation is coordinated work.** Changing an installation Secret
  alone does not change PostgreSQL role passwords or the environment of running
  Pods. Follow the owner-init/upgrade workflow in [database setup](database-setup.md)
  and verify both new connections and restarted workloads. A loopback/port-forward
  connection using a trust rule does not prove that the supplied password works.
- **Integration tests require a disposable database.** They can rebuild schema,
  provision roles and change data. A dedicated `TEST_DATABASE_DSN` must never
  point at installation state. The supported command and serialization are in
  [CONTRIBUTING.md](../CONTRIBUTING.md) and the Makefile; there is no mandatory
  machine-specific test port or container name.
- **Namespace onboarding is explicit.** Workload namespaces must be in
  `operator.namespaceTenants` and receive the matching RBAC. A new tenant row
  alone does not provision a namespace or expand operator authority.
- **A deployed image may be available only on its source node.** A bare
  runtime image ID can identify a local image object without a pullable
  repository digest. Verify each image against a registry reference or a
  transferable archive before claiming an installation is reproducible. See
  [deployed image evidence](operations/troubleshooting.md#record-deployed-image-identities).
- **External work can repeat.** Job backoff and platform retries can execute
  workload code again and repeat external effects. Workloads must make repeated
  effects safe through idempotency where needed. Work can also fail before
  application code executes, so retries do not guarantee that a business effect
  occurs. A successful trigger response acknowledges a run resource, not a
  completed workload or a ledger row already visible to queries.

## Live evidence still required

Controlled recovery scenarios do not establish arbitrary network-partition
recovery, production resilience or general Job/Pod garbage-collection timing.
Upgrade, rollback and backup recovery must be verified for the actual source,
database history and deployment configuration involved. See
[verification](verification.md) for completed checks and outstanding scenarios.

The 2026-11-30 local v0.3.0 candidate checks did not start the installation
lifecycle, complete installed Console suite or upgrade from the published
v0.2.1 release because the local host did not meet the documented Docker
resource requirements. These results are still unverified, rather than failed
installation results. See the
[local verification record](verification.md#local-v030-candidate-repair-and-qualification-2026-11-30).

In one local kind Function run, the task container exited 0 before its Job's
configured deadline. The Job later reported `DeadlineExceeded`, and the
invocation recorded the Job's failed outcome. The cause of the delayed Job
condition remains unverified. See the
[Function pause handoff evidence](verification.md#checking-a-function-paused-during-an-invocation-handoff-2026-11-27).

Load profile durations and hosted choices are defined in
[test/load/config/](../test/load/config/) and the
[load workflow](../.github/workflows/loadtest.yml). Read the product verdict in
`result.json`; successful harness completion alone is not qualification.
