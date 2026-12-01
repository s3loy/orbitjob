<p align="center">
  <img src="site/public/favicon.svg" alt="OrbitJob logo" width="80" height="80">
</p>

<h1 align="center" id="orbitjob">OrbitJob</h1>

<p align="center">
  <strong>Container jobs and workflows on Kubernetes</strong>
</p>

<p align="center">
  <a href="https://github.com/s3loy/orbitjob/actions/workflows/ci.yml?query=branch%3Adev"><img src="https://github.com/s3loy/orbitjob/actions/workflows/ci.yml/badge.svg?branch=dev" alt="CI on dev"></a>
  <a href="https://github.com/s3loy/orbitjob/releases"><img src="https://img.shields.io/github/v/release/s3loy/orbitjob?color=3977b8" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-BSD--3--Clause-3977b8" alt="BSD 3-Clause license"></a>
</p>

<p align="center">
  <a href="#get-started">Get started</a> ·
  <a href="https://dev.orbitjob.pages.dev/">Documentation (dev)</a> ·
  <a href="#contributing">Contributing</a> ·
  <a href="README.zh.md">Simplified Chinese</a>
</p>

OrbitJob runs scheduled and on-demand container workloads on Kubernetes.
Define jobs in the Console, compose them into Workflows, or expose a versioned
container definition as a Function. Use the HTTP API and CLI to integrate
execution into your own tools.

Each run records its definition revision, trigger identity and execution
attempts. Retained logs remain available after workload cleanup and identify
known collection gaps.

## Features

- **Jobs:** manual and cron triggers, time zones, concurrency policies, retries,
  deadlines and cancellation.
- **Workflows:** job dependencies, scheduled and manual starts, failure policies
  and cancellation across workflow tasks.
- **Functions:** versioned container definitions with invocation and execution
  history.
- **Execution history and logs:** recorded revisions, requesting identities,
  Attempt results and archived output with collection-gap reporting.
- **HTTP monitoring:** scheduled Checks, service-level indicators and objectives,
  error budgets and burn alerts.
- **Workspace access:** personal accounts, workspace memberships, scoped grants
  and dedicated API keys for automation.

## Get started

Build the current development source and run a Shell job on a local kind cluster.
For a published release, use the documentation and artifacts from that release's
Git tag.

### Requirements

- Docker with BuildKit, at least 4 vCPUs and 8 GiB of memory, and at least
  40 GiB free on its storage disk.
- Git, Bash, Go 1.27.4 or later, GNU make, kind, Helm 4, kubectl, netcat,
  OpenSSL and shasum. Match kubectl's major and minor versions to the kind
  Kubernetes server. The build runs Node.js inside Docker.
- Available local ports 15432 and 18080 for database setup and Console access.

### Run your first job

```bash
git clone --branch dev https://github.com/s3loy/orbitjob.git
cd orbitjob
bash scripts/quickstart.sh
```

The helper prepares the shared `orbitjob-dev` cluster, builds and loads the
images, and installs OrbitJob. It selects `kind-orbitjob-dev` as the current
Kubernetes context. Wait for `[quickstart] [OK] quickstart complete`, then
continue with [Open the Console](docs/getting-started.md#open-the-console)
to sign in, create a manual Shell job and read `hello from OrbitJob` in its log.
Saving the definition and triggering the job are separate steps.

The helper stops when the cluster already contains an installation or database.
Use the [upgrade procedure](docs/operations/upgrading.md) to retain its data.
If your team provides an installation and an account, start with
[Run your first job](docs/tutorials/first-job.md).

### Install or build from source

For an existing Kubernetes cluster, follow [Install OrbitJob](docs/setup/installation.md).
Prepare PostgreSQL and durable database and log storage, and use the chart,
migrations and images that match the selected version. The guide covers
credentials, namespace mappings, networking and installation checks.

For source development, use [Local development](docs/local-deployment.md).
Local tasks share `orbitjob-dev` and use separate namespaces and tenants.
Use [registry mirrors](docs/operations/registry-mirrors.md) when your environment
requires an alternative image-pull route.

## Documentation

The [documentation preview](https://dev.orbitjob.pages.dev/) tracks `dev`.
Guides are available in English and [Simplified Chinese](https://dev.orbitjob.pages.dev/zh-cn/).

<a id="next-steps"></a>

| Start here | What you will find |
| --- | --- |
| [Tutorials and tasks](USAGE.md) | Author, trigger and cancel workloads, read logs, and manage access. |
| [Concepts](https://dev.orbitjob.pages.dev/docs/concepts/) | Definition revisions, Run and Attempt states, retries and execution guarantees. |
| [Reference](https://dev.orbitjob.pages.dev/docs/reference/) | Workload fields, configuration settings and CLI commands. |
| [Operations](https://dev.orbitjob.pages.dev/docs/operations/) | Monitoring, backup, recovery and troubleshooting. |
| [Architecture](docs/architecture.md) | Components, database ownership and Kubernetes execution. |
| [Security](SECURITY.md) | Authentication, authorization and trust boundaries. |

For API clients, start with [Call the Admin API](docs/tasks/call-api.md).
Read `/openapi.json` from your installation for its enabled routes; the
repository contract is [api/openapi.yaml](api/openapi.yaml).

## Contributing

Contributions to code, tests and documentation are welcome. Use
[GitHub issues](https://github.com/s3loy/orbitjob/issues) for bug reports and
feature proposals. Discuss changes to public interfaces, execution behavior or
installation requirements with a maintainer before implementation.

Read [CONTRIBUTING](CONTRIBUTING.md) for setup, branch conventions and required
checks. Contributions target `dev`. Documentation changes follow the
[documentation guide](docs/project-site.md).

## Project status

This README describes the current development source. See
[Releases](https://github.com/s3loy/orbitjob/releases) and the
[Changelog](CHANGELOG.md) for published versions and release notes.
The [Release workflow](docs/ci.md#installation-and-image-publication) publishes
the matching chart package and component images.

The [implementation status](docs/status.md), [known limitations](docs/known-issues.md)
and [verification record](docs/verification.md) describe current behavior and
the environments and scenarios tested. Workload retries can repeat external
effects; make those effects idempotent where repetition is unsafe.

## License

OrbitJob is licensed under the [BSD 3-Clause License](LICENSE).
