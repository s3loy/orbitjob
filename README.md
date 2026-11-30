# OrbitJob

[Simplified Chinese](README.zh.md) · [Development documentation preview](https://dev.orbitjob.pages.dev/) · [Releases](https://github.com/s3loy/orbitjob/releases)

OrbitJob runs containers on Kubernetes, on demand or on a cron schedule. Use
the Console to define a job, run it and inspect its history. Scripts can
trigger jobs through the HTTP API or CLI. Workflows run dependent jobs in
order, and Functions let callers invoke a versioned container definition.

Each run records the definition revision it used. Open its history to see what
triggered it, who requested it and how each Attempt ended. Each Attempt uses
one Kubernetes Job, which may start replacement Pods. The log archive retains
output after workload cleanup and identifies known gaps in collection.

For HTTP monitoring, schedule a Check, define which results count toward your
service-level indicator and set an objective to track its error budget.

## Get started

### Requirements

To use an existing installation, obtain its trusted Console address, a workspace
invitation and permission to run the intended job and read its execution history.
Reading output requires separate log access. Personal accounts sign people into
the Console; API keys authenticate scripts and HTTP clients. See
[account setup and access](docs/accounts.md) for invitations and administrator setup.

To install OrbitJob, prepare Kubernetes, PostgreSQL, durable database and log
storage, and the required component images. The
[installation prerequisites](docs/setup/prerequisites.md) specify versions,
capacity, namespace mapping and permissions. For a source development
environment, use the [local development guide](docs/local-deployment.md).

### Run your first job

On a configured installation with a job supplied by your administrator:

1. Sign in to `/console/`. Under **Account**, select the workspace and choose
   **Open workspace**.
2. Open **Jobs**, select the job and review its namespace and execution settings.
   Select **Trigger** and confirm the request.
3. Keep the receipt and follow it to the recorded run. Inspect the final phase
   and its Attempts; open **Execution logs** when authorized.

Run history can take time to appear after you receive the receipt. Check the
phase on the run itself. The
[first-job tutorial](docs/tutorials/first-job.md) includes the permissions,
observation steps and cleanup. It also walks authors through creating a small
manual job that prints a message. Saving a manual definition does not run it.

### Install or build from source

Use the [installation guide](docs/setup/installation.md) for an existing cluster.
It covers released artifacts beginning with v0.3.0 and source builds from a
reviewed commit. Use the chart, migrations and images from the same revision.
The guide covers credentials, storage, namespace mappings, access and
installation checks.

For local source development, the [kind workflow](docs/local-deployment.md)
builds and loads development images into an isolated cluster. Its prerequisites
and lifecycle differ from upgrading an existing installation. See the
[upgrade procedure](docs/operations/upgrading.md) before changing a working system.
Use a [registry mirror profile](docs/operations/registry-mirrors.md) when your
environment routes image pulls through an alternative registry.

## Next steps

- Follow the [getting-started guide](docs/getting-started.md) for workspace access
  and the request-to-result flow.
- Browse [tutorials and tasks](USAGE.md) for workload authoring, execution,
  cancellation, logs and access management.
- Read the [execution model](docs/concepts/execution-model.md) and
  [technical architecture](docs/architecture.md) for revisions, retries,
  uncertainty and component responsibilities. External workload effects can
  repeat; make them idempotent where repetition is unsafe.
- [Call the API](docs/tasks/call-api.md) with a separately issued API key. The
  installation exposes its contract at `/openapi.json`; use the contract that
  matches the installation. The repository copy is [OpenAPI](api/openapi.yaml).
- Look up [workload resources](docs/reference/workload-resources.md),
  [configuration](docs/reference/configuration.md) and [CLI commands](docs/cli.md).
- Review [database roles and migrations](docs/database-setup.md),
  [execution-log retention](docs/execution-logs.md), [security](SECURITY.md) and
  [known limitations](docs/known-issues.md) before operating an installation.

## Contributing

See [CONTRIBUTING](CONTRIBUTING.md) for development prerequisites, tests, branch
conventions and migration rules. Documentation contributions follow the
[documentation workflow](docs/project-site.md).

## Project status

See [GitHub Releases](https://github.com/s3loy/orbitjob/releases) and the
[changelog](CHANGELOG.md) for version notes. The
[Release workflow](docs/ci.md#installation-and-image-publication) uploads the
chart to its Actions run and publishes the matching images to the registry.
The [verification record](docs/verification.md) lists the environments and
behaviors tested.

## License

[BSD 3-Clause](LICENSE)
