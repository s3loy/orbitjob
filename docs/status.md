# Project status

Implementation inventory checked against the current source on 2026-11-16. This page describes the repository's
current capabilities. Release availability is recorded in the
[Changelog](../CHANGELOG.md); test results and their scope are maintained in
[verification](verification.md).

## Current capabilities

| Area | Implemented behavior |
|---|---|
| Execution | ScheduledJob cron and manual execution, immutable definition revisions, retries, deadlines, cancellation, run and attempt history |
| Workflows | WorkflowJob DAGs, automatic and manual starts, dependency conditions, failure policies and cancellation fan-out |
| Functions | Versioned definition management, invocation, active revision synchronization and invocation history |
| Reliability | Container-based HTTP Checks with retained execution links for authorized readers, supported status/duration SLI criteria, SLO windows, error budgets and burn alerts |
| Administration | Direct membership assignment to existing accounts, optional invitations, built-in permissions for review, operation and authoring, custom grants, active workspace administrator handoff, recent member access history, API keys and resource groups |
| Personal accounts | An initial `admin` account on fresh Helm installs, administrator-provisioned accounts with one-time password setup, password authentication, revocable sessions, an optional recovery contact and installation-administrator recovery |
| Console | Same-origin management UI with shared Job and Workflow authoring, Job schedule filtering, saved Workflow YAML for reuse, creation of reusable Jobs from a Workflow task, execution receipts, Run history filtering by trigger, exact Run ID lookup, versioned run history, retained logs and Function management |
| Execution logs | Bounded stdout/stderr and lifecycle evidence retained independently of Job, Pod and run-resource cleanup; authorized reading and audited deletion |
| Execution policy | Version 1 pins accepted CPU/memory/ephemeral-storage resources and requires retry-safety declaration before repeated execution |
| Interfaces | Admin HTTP API, generated OpenAPI, Kubernetes CRDs and CLI |
| Delivery | Installation packages with version-matched Chart, image references, database configuration tools, offline instructions and checksums, Helm with configurable Service exposure and optional same-origin Ingress, source builds and development-cluster tooling |
| Maintenance | Bounded tenant-scoped SLI replay-detail retirement, ledger-based execution-isolation inventory, and fault-recovery canaries with independent evidence checks |

The [architecture](architecture.md) defines component responsibilities and
trust boundaries. [Usage](../USAGE.md) describes supported operations;
[execution logs](execution-logs.md) defines retention and capacity behavior.

The [account guide](accounts.md) defines first-administrator setup, account
provisioning, member assignment, passwords and sessions. An installation
administrator manages passwords. Workspace administrators manage memberships
and grants in their own workspaces.
Installation-administrator status does not imply workspace workload access.
The [workspace handoff procedure](tasks/manage-access.md#set-up-a-workspace-for-a-team)
covers creation, member access and the execution namespace check.

## Execution and isolation guarantees

Kubernetes runs containers; PostgreSQL records execution facts. The Admin API
writes management state and publishes Kubernetes intent. The Operator owns
execution-ledger updates. The Runtime database identity is trusted; application
policy, database RLS and namespace RBAC enforce separate access boundaries.

Durable creation intent and immutable Job identities protect recovery after
ambiguous external operations. Missing execution evidence remains nonterminal
`ExecutionUnknown`; it neither permits a replacement attempt nor frees a
`Forbid` admission slot. Cancellation completes only with sufficient owned
termination evidence. Terminal projections retry idempotently, and unacknowledged
outcomes remain protected from retention.

New workload Pods retain container exit evidence until it is persisted. The
Operator requires controller stop acknowledgement before accepting a complete
inventory, releases only its own evidence finalizer, then deletes the original
Job. Recovery and retention preserve unfinished evidence obligations, including
historical attempts. A deletion delay may recover after trustworthy proof;
a definite evidence gap remains isolated.

Operator singleton work uses client-go Lease sessions. Source admission uses
transaction-scoped PostgreSQL locks shared with revision and lifecycle updates.
Leadership coordinates work; it does not provide universal fencing across
PostgreSQL and Kubernetes. Job backoff and platform retries can repeat external
workload effects; workloads must provide idempotency where repeated effects are
unsafe. Execution can fail before application code runs, so the platform does
not guarantee that a business effect occurs.

## Compatibility and operations

Use the chart and environment examples for configuration, the migration files
for database schema, and OpenAPI for HTTP contracts. The
[installation guide](setup/installation.md) and [database guide](database-setup.md)
define installation, credentials and migration procedures.

Personal Console accounts require migration 0027 and its matching Admin image.
Migration 0030 adds direct provisioning and member assignment with the matching
Admin image. Migration 0031 adds recent member access history with the matching
Admin image. Installation administrators create accounts. Workspace
administrators grant existing accounts access to their workspace. Operators
can issue single-use installation setup or recovery links. Remembered sessions
expire after seven days. Existing API keys retain their automation semantics and
do not become personal accounts. See [account setup and access](accounts.md).

The installed Console follows the installation's IP or domain and port. Optional
Ingress routes the Console, API and schema through one origin and can reference
an existing TLS Secret. The chart does not install an ingress controller or
provision certificates. See [installation access](setup/installation.md)
for external access and the [verification record](verification.md) for tested
origin and upgrade scenarios.

Older execution writers must stop before the recovery and resource-identity
migration cutover. Preserve recorded migration checksums and the installation's
migration input channel. The database and log archive require durable storage;
resource cleanup must preserve their data unless deletion is explicitly intended.
Migration 0027 introduces personal accounts. A working installation's account,
network-policy and storage changes require its own maintenance and verification;
this source inventory does not establish deployment of those changes. Follow the
[maintenance procedure](local-maintenance.md).

## Remaining limitations

The v0.3.0 candidate still requires installed release qualification on its
exact source revision. See the
[2026-11-30 local verification](verification.md#local-v030-candidate-repair-and-qualification-2026-11-30)
for the completed source checks and the installation evidence still required.

Unknown execution can retain a concurrency slot indefinitely when termination
cannot be proven. SLI retirement preserves incomplete plans and queryable missing
evidence; it covers tenants still assigned to the Operator. Missing timestamps can
prevent automatic retirement.
Schedule-adherence SLI derivation, general workflow dataflow and cross-cluster
scheduling are outside the implemented scope.

The documented installation profile and controlled recovery tests do not define
production throughput or HA qualification. See [known issues](known-issues.md)
for operational constraints and [verification](verification.md) for the tested
behaviors, environments and outstanding evidence.
