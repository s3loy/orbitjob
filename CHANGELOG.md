# Changelog

All notable changes to OrbitJob are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [Unreleased]

## [0.3.0] - 2026-12-03

### Upgrade requirements

- Follow the [v0.2.1 drain procedure](docs/operations/upgrading.md#upgrades-from-v021)
  before upgrading an existing installation. Stop submissions, drain execution,
  and verify that older writers have stopped before applying forward migrations.
  Preserve the [original migration input channel](docs/database-setup.md#preserve-the-migration-input-channel)
  and recorded checksums. The v0.3.0 migration chain ends at
  `0033_workspace_administrator_handoff`.
- Keep PostgreSQL and the [execution log archive](docs/execution-logs.md) on
  separate durable volumes. Preserve database, archive, collector state and
  credentials in the [coordinated backup and recovery plan](docs/operations/backup-and-recovery.md).
- Review v0.2.1 Workflow schedules before unsuspending them. v0.3.0 can execute
  schedules that v0.2.1 stored without running. A Workflow with
  `executionPolicyVersion: 1` requires each referenced Job's active revision to
  use resolved version 1 settings and an immutable image digest. See
  [Upgrade OrbitJob](docs/operations/upgrading.md).
- If the upgraded database has no personal accounts, complete
  [manual initialization](docs/accounts.md#manual-initialization) before using
  the Console. Existing API keys remain automation credentials.

### Added

- Same-origin Console for authoring Jobs, Workflows and Functions, reviewing
  execution receipts and history, inspecting retained logs, monitoring Checks,
  SLIs and SLOs, and managing workspace access. Run history supports trigger
  filters and exact Run ID lookup.
- Checked Job and Workflow definition writes with immutable identity, version
  checks and recovery after an ambiguous response. Version 1 execution policies
  record resource settings and require a retry-safety declaration for repeated
  execution.
- Versioned Functions with editing, pause and resume, and revision-pinned
  invocation. Automatic Workflow cron scheduling supports time zones and
  records scheduled occurrences. Scheduled and manual Workflow starts use
  the same concurrency admission rules.
- Personal Console accounts with revocable sessions. Installation administrators
  can provision accounts with one-time password setup. Workspace administrators
  can assign existing accounts, apply built-in grants and review recent member
  access history. A fresh Helm installation creates an initial `admin` account
  with a generated password when its database is unclaimed. See
  [Accounts](docs/accounts.md).
- Durable stdout, stderr and execution evidence with bounded storage, cursor
  reads, downloads, visible collection gaps and independently authorized cleanup.
- Installation packages with a version-matched Chart, database configuration
  tools, checksums and digest-pinned references to all seven component images.
  See [Packaged installation](docs/setup/installation.md#use-a-packaged-release).

### Changed

- Publish reviewed English and Simplified Chinese documentation with localized
  navigation, search, and language switching that retains the selected topic.
  Cloudflare Pages builds from `main` for production and `dev` for previews.
  GitHub Pages remains available through a manual deployment workflow.
- Release and pre-release workflows require backend, Helm, PostgreSQL,
  vulnerability, documentation and installation lifecycle checks for the
  selected commit. Formal releases also require the historical benchmark
  archive and an upgrade from the published v0.2.1 release. Run
  [Console fixture checks](.github/workflows/console.yml) by manual dispatch
  and run [installed Console checks](docs/local-deployment.md#isolated-installation-and-console-checks)
  against a dedicated local installation.
- Pre-release publication uses attempt-specific `rc-<run>-<attempt>-<sha>`
  tags and records all seven image digests in the candidate manifest.
- Require Go 1.27.4 for source and Docker builds, which includes the fix for
  the HTTP/1 header race reported as GO-2026-6859.

### Fixed

- Keep CLI diagnostics on the selected Kubernetes context, reject malformed
  tenant-list responses and normalize API base URLs consistently across commands.
- Preserve immutable Kubernetes identities and execution evidence after an
  ambiguous create or cancellation. An unresolved Run retains its concurrency
  slot under `Forbid`. Persist Pod termination evidence before releasing the
  evidence finalizer and deleting the original Job.
- Serialize scheduled, manual and Workflow-task admission for the same source.
  Stop singleton work after loss of the client-go Lease and support leadership
  reacquisition. Recover pending terminal outcomes without duplicate SLI
  increments.
- Preserve historical Function invocation addresses during replay and retain
  the last recorded phase when a wait ends without a newer observation.
  Complete Workflow cancellation without requiring unused duration fields.
- Enforce tenant and resource-group scope for derived reads, request binding,
  permission delegation and API-key management. Apply the validated member grants
  and preserve the authorized workspace when renaming or revoking an API key.
- Retain the authenticated actor and persist Check, SLI and SLO mutations with
  their audit records in one transaction. Preserve complete namespaced resource
  identities in audit records through migration 0028 and enforce append-only audit
  permissions. Add tenant-qualified foreign keys from `slos` and
  `sli_snapshot_events` to `slis`.
- Accept whole-second SLO windows from 1 second through 8760 hours, inclusive,
  and preserve the accepted value. Advance stale Check plans without
  overwriting newer pause or version changes.
- Apply log-search length limits consistently as Unicode code points. Preserve
  collection gaps throughout multi-page exports, report unknown gap bounds and
  retain incomplete-download warnings after archive loss. Account for byte
  limits and free space on filesystems without finite inode counts.
- Recover bootstrap credential delivery after the API key is committed and
  preserve existing matching credentials. Limit admission webhook matching to
  the execution namespaces managed by the installation.
- Preserve pending authoring drafts and operation receipts across Console
  navigation. Scope uncertain execution controls to the authenticated subject
  and refresh newly created workspace memberships.
- Reject incomplete or contradictory load and recovery evidence. Report
  incomplete control-plane recovery during local database volume maintenance.

### Deprecated

- `bootstrap.secretName` is ignored. Remove overrides for this value. Bootstrap
  API key delivery uses the fixed `bootstrap-api-key` Secret.

### Known issues

- The CLI commands `jobs get`, `checks get` and `runs get` accept a positive
  response ID without comparing it with the requested ID. Both default and
  `--json` output can therefore report success for a mismatched response.
  See [#83](https://github.com/s3loy/orbitjob/issues/83).
- Some monitoring derivative tables retain Admin write privileges and lack
  tenant-qualified foreign keys. Direct database access or an internal writer
  defect can therefore alter monitoring history or create inconsistent
  references. Audit history remains append-only.
  See [#79](https://github.com/s3loy/orbitjob/issues/79).

## [0.2.1] - 2026-09-21

### Added

- Workflow execution: `WorkflowJob`/`WorkflowRun` custom resources, a DAG
  walker with dependency and conditional task gating, fail policies and
  cancel fan-out (`internal/operator/workflow.go`,
  `internal/core/domain/workflow/`, migration 0005).
- Functions (the Serverless surface): HTTP-invoked one-shot runs.
  `POST /api/v1/functions/{id}/invoke` with run reads under
  `/functions/{id}/runs`; definitions sync to immutable revisions on an
  operator loop (`internal/core/app/functionsync/`, migrations 0004 and
  0006).
- Pre-release image workflow: branch builds pushed to GHCR as
  `rc-<run>-<sha>` tags with a full-success `rc` alias
  (`.github/workflows/prerelease.yml`).

### Removed

- The legacy in-process pipeline (dispatcher and worker processes, tenant
  execution modes and Docker Compose deployment).

### Fixed

- User workload Pods no longer receive a projected Kubernetes service-account
  token, and the operator's Kubernetes permissions are limited to the tenant
  namespaces it actually watches.
- Formal releases require a new tag on the current `main` commit and refuse to
  overwrite any existing versioned image tag; mutable aliases are not
  published.
- Attempt observations require the immutable Kubernetes Job UID recorded when
  the attempt was created, so a replacement Job cannot mutate another
  workload's ledger entry.
- Load-test manifest generation now enforces the selected profile before
  writing output.
- The operator no longer loses its apiserver watches to silent connection
  stalls: the shared client carries TCP keepalive and HTTP/2 read-idle health
  checks, reconciles read their objects from the informer store under a
  per-pass budget instead of one throttled apiserver read per event, and the
  client states its rate (50 QPS, burst 150) instead of client-go's silent
  default of five (`internal/operator/factory.go`,
  `internal/operator/controller.go`, `internal/operator/dynamic_handler.go`).
- The smoke test's SLI payload names the `job_run` source the ledger cutover
  kept, not the retired `check_run` (`scripts/smoke-test.sh`).

[Unreleased]: https://github.com/s3loy/orbitjob/compare/v0.3.0...main
[0.3.0]: https://github.com/s3loy/orbitjob/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/s3loy/orbitjob/releases/tag/v0.2.1
