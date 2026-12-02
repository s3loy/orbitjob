# Contribute to OrbitJob

Set up the tools you need and run the checks that apply to your change.
Submit external contributions as pull requests against `dev`. Discuss changes
to public interfaces, execution behavior or installation requirements with a
maintainer before implementing them. Describe the affected users, compatibility
constraints and how you intend to verify the change.

## Development environment

- Git, GNU make and Go 1.27.4 or later for backend development. The minimum Go
  version is declared in [go.mod](go.mod); image build stages are in [Dockerfile](Dockerfile).
- PostgreSQL 17 on a disposable instance for integration tests. Use the pinned
  service image in [the Integration workflow](.github/workflows/integration.yml).
- golangci-lint v2.15.0, pinned in [the Lint workflow](.github/workflows/lint.yml).
- Docker with BuildKit, Helm 4, kind and kubectl for chart or Kubernetes changes.
  CI uses Helm v4.2.4 and kind v0.32.0, pinned in [the Load Test workflow](.github/workflows/loadtest.yml).
  Match kubectl's major and minor versions to the cluster. The
  [local guide](docs/local-deployment.md) covers capacity and setup.

Clone the repository and download its Go dependencies. External contributors
should fork the repository on GitHub and use their fork's clone URL below.

```bash
git clone --branch dev https://github.com/s3loy/orbitjob.git
cd orbitjob
go mod download
```

### Run an initial check

From the repository root, run one domain package without a database, cluster or
container runtime:

```bash
go test -count=1 ./internal/core/domain/coordination
```

An exit status of zero and an `ok` result for
`orbitjob/internal/core/domain/coordination` confirm this package check passed.
Its tests cover deterministic occurrence keys and their source, revision and
time identities. This does not verify an installation. Use the checks under
[Testing](#testing) for the change you plan to submit.

## Source layout

Use these entry points to locate the implementation before changing it.

| Path | Contents |
| --- | --- |
| [`cmd/`](cmd/) | Executable entry points and dependency wiring. |
| [`internal/admin/`](internal/admin/) | HTTP adapters, management use cases and management/query persistence. |
| [`internal/core/`](internal/core/) | Domain rules, execution use cases and core persistence. |
| [`internal/operator/`](internal/operator/) | Kubernetes reconciliation, occurrence scheduling and Workflow progression. |
| [`internal/admission/`](internal/admission/), [`internal/logarchive/`](internal/logarchive/) | Definition admission and retained execution logs. |
| [`internal/platform/`](internal/platform/), [`internal/domain/`](internal/domain/) | Infrastructure helpers and shared resource/error types. |
| [`web/`](web/), [`site/`](site/) | Installed Console and documentation site. |
| [`db/migrations/`](db/migrations/), [`charts/orbitjob/`](charts/orbitjob/), [`deploy/`](deploy/) | Database migrations, Helm distribution and environment configuration. |

## Branch strategy

Use `dev` as the shared development branch and the target for contributions.
External contributors can use a topic branch with a short kebab-case name.
Maintainers promote changes from `dev` to `main` after review and the
applicable checks. Release image publication has its own verification.

Pull requests receive `area/*` labels based on changed paths. Maintainers
classify `kind/*` and `priority/*` and review security, breaking changes and
release-note eligibility. See the [workflow guide](docs/ci.md) for the checks
associated with a pull request.

## Code conventions

Keep the core packages independent of Admin and Operator adapters. Admin HTTP
handlers call Admin use cases, which can use core domain types. Both Admin
and core use platform packages.

To check imports from core, run:

```bash
go list -f '{{.ImportPath}} -> {{join .Imports " "}}' ./internal/core/... \
  | grep -E 'orbitjob/internal/(admin|operator)'
```

The command should produce no matches; `grep` then exits with status 1.

Keep HTTP request and response types in the adapter. Pass `context.Context`
as the first argument for operations that use it. Prefer the standard library
and existing implementations before adding dependencies.

For a new Admin operation, validate input and enforce authentication and
permissions in the same change. Use the API error envelope
`{error:{code,message,field}}`. Protect related writes in one transaction,
check the resource's `version` when updating concurrently and use
`FOR UPDATE SKIP LOCKED` for competing batch claims. Add diagnostics where
an operator needs to tell whether the operation ran and why it failed.

## Database migrations

File names use a four-digit ordinal:

```text
NNNN_description.up.sql
```

Versions must be contiguous from `0001`. The runner applies forward migrations
only and ignores `.down.sql` files; a down file is not a rollback mechanism.
Published migrations, or ones already recorded in `schema_migrations`, must
never be modified; the runner detects changes via SHA-256 checksums. Add a new
forward migration and document any backup/restore or compatibility boundary.

After editing `db/migrations/*.up.sql`, sync the Helm chart copy:

```bash
make helm-migrations-sync
make helm-migrations-check
```

Changes touching roles, RLS, ownership or `SECURITY DEFINER` functions must state:

- which PG role gains the privilege
- whether RLS is bypassed or enforced
- why `SECURITY DEFINER` instead of a tenant-scoped query
- whether rollback is reversible

The [migration and compatibility requirements](docs/database-setup.md#migration-execution-and-compatibility)
require stopping older writers before migration/deployment. A Helm
rolling upgrade alone does not implement that boundary. See
[database setup](docs/database-setup.md#writer-cutover).

## Testing

Run the backend checks before submitting a Go change:

```bash
make check
make test-cover-check
```

Coverage is measured per package under
`internal/{core,admin}/{domain,app,store}`. Each gated package must reach
60% statement coverage. Declaration-only packages listed in
`scripts/coverage-baseline.txt` have no executable statements. Use domain
tests for business rules, `httptest` for HTTP behavior and PostgreSQL
integration tests for queries, migrations and role boundaries.

For database, repository, migration, bootstrap or RLS changes, set
`TEST_DATABASE_DSN` to a [disposable PostgreSQL server](docs/local-deployment.md#isolated-postgresql-checks)
and run `make integration`. The target requires the DSN and runs packages
serially without cached results.

For Helm or Kubernetes changes, run `make kind-verify`. It includes
`make helm-check` to render and validate the chart. Follow the
[isolated installation and Console procedure](docs/local-deployment.md#isolated-installation-and-console-checks),
which uses the fixed `orbitjob-console-e2e` acceptance environment and a private
kubeconfig. Lifecycle verification rewrites the database and Helm release;
do not point it at an installation whose data you need to retain. Report the
checkout and the install or upgrade you exercised.

Routine Kubernetes development reuses the long-lived `orbitjob-dev` cluster,
with separate namespaces and tenants for local tasks. The fixed acceptance
environment serves the destructive lifecycle and installed Console harness;
it is not a cluster per task or worktree. `make kind-clean-stale` lists stale
`orbitjob-*` clusters without deleting them.

### Frontend checks

Run the Console checks from the repository root:

```bash
npm --prefix web ci
npm --prefix web run check
npm --prefix web run format:check
npm --prefix web exec -- playwright install chromium
npm --prefix web run test:browser
```

Use Node.js 22.13.0 or later in the 22.x line, 24.x, or 26 or later, as
declared in [web/package.json](web/package.json).
The browser suite uses fixtures and mocked HTTP. Use the
[installed Console suite](docs/local-deployment.md#isolated-installation-and-console-checks)
for a change that needs real API and Kubernetes execution. Run the Go
checks too when a change crosses the HTTP boundary. If the API contract
changed, regenerate the frontend declarations with
`npm --prefix web run generate`.

### Benchmarks

Run `make bench` to measure Go code paths such as occurrence-key derivation,
Job rendering and SLI calculations. Make runs the packages in
`BENCH_PACKAGES`, skips ordinary tests and writes `bench.txt` after a
successful run with numeric measurements. Use
[cluster load testing](docs/loadtest-guide.md) for end-to-end measurements.

To reproduce a result from the Benchmark history, open the data point and
copy its full commit SHA. Read the Benchmark workflow and Go version at that
commit. For example, this archived result used Go 1.27.1:

```bash
git clone https://github.com/s3loy/orbitjob.git orbitjob-benchmark && (
  cd orbitjob-benchmark &&
  git switch --detach 4a11d9112640b0712f4b2fddd837fda78b83ba78 &&
  GOTOOLCHAIN=go1.27.1 go version &&
  GOTOOLCHAIN=go1.27.1 make bench
)
```

Start in a directory without an `orbitjob-benchmark` checkout. Inspect
`orbitjob-benchmark/bench.txt` after Go completes. On older commits, check
the process output too: the older Make target can leave output from a failed
benchmark. Match benchmark names, inputs and units when comparing results.
For a code-level comparison, run both revisions with the same Go version,
CPU, operating system and benchmark settings. GitHub runner hardware can
vary between historical measurements.

Use `make bench-etcd-memory` to repeat the in-memory election benchmarks.
Use `make bench-etcd` with a reachable, dedicated etcd endpoint selected by
`ETCD_ENDPOINTS` (default `localhost:2379`). When adding a performance
benchmark, use representative inputs, call `b.ReportAllocs` and state
which external dependency costs the benchmark excludes.

## Local hooks

Once installed, [pre-commit](https://pre-commit.com) hooks run local commit
checks selected by what you stage. On macOS with Homebrew, install the tools
and hooks once.

```bash
brew install pre-commit ggshield
ggshield auth login
make hooks
```

On other systems, install `pre-commit` through the system package manager,
`pipx` or a Python virtual environment. For externally managed Python
installations, use one of those methods to keep system Python packages intact.
Follow the GitGuardian installation instructions for `ggshield` and make both
commands available on `PATH` before authenticating and installing the hooks.
`ggshield auth login` stores a personal access token in the developer's local
GitGuardian configuration. Never put that token in this repository or an env
file under version control.

`make hooks` runs `pre-commit install`, which wires both the pre-commit and
commit-msg hooks. Hooks select staged paths, but package vet, OpenAPI and chart
checks may read their dependencies elsewhere in the checkout. The gates that
rewrite files — trailing-whitespace, end-of-file-fixer, mixed-line-ending,
go-fmt — exit non-zero after fixing: review the changes, `git add` them, and
commit again.

| Gate | Triggers on | Fails when |
|---|---|---|
| trailing-whitespace, end-of-file-fixer, mixed-line-ending | every commit | fixable whitespace, EOF-newline or line-ending issues (fixed; re-stage) |
| check-yaml | every commit | a YAML file does not parse (multi-doc allowed; chart templates excluded) |
| check-added-large-files | every commit | a staged file exceeds 1 MB |
| check-merge-conflict | every commit | conflict markers are staged |
| ggshield | staged changes | GitGuardian detects a possible secret or the scan cannot complete |
| go-fmt | staged `*.go` | `gofmt` rewrote a staged file (fixed; re-stage) |
| go-vet | staged `*.go` | `go vet` flags a package containing staged files |
| no-cjk | every commit | CJK characters appear outside `README.zh.md` and `site/` |
| no-artifacts | every commit | a staged file matches a repository `.gitignore` rule, including files added with `git add -f` |
| openapi-drift | `api/openapi.yaml`, `internal/admin/http/` or a domain `create_input.go` staged | `make openapi-check` reports spec drift |
| chart-gate | `charts/` staged | `make helm-check` fails |
| commit-msg | every commit | subject is empty, longer than 72 characters, or a `WIP` marker |

Run `make check` separately. Hooks select staged changes and some checks also
read package dependencies, OpenAPI inputs or chart files. Discuss a failing hook
with a maintainer before attempting an exception.

## CI

Use the [workflow guide](docs/ci.md) to find the failing job, a local equivalent
or the artifacts for an Actions run. The pull request gate builds component
images for both release architectures. The Admin API image includes the
compiled Console frontend. The dedicated Console verification workflow, which
includes Chromium tests with HTTP fixtures, runs only on manual dispatch.

Pre-release and formal release verification check the installation lifecycle in
a disposable kind cluster. Formal release verification also tests upgrade from
the published v0.2.1 release. Run the installed Console browser suite locally
using the [isolated installation procedure](docs/local-deployment.md#isolated-installation-and-console-checks).

## OpenAPI

After changing HTTP routes, request fields, enums or error responses, update `api/openapi.yaml`:

```bash
make openapi-gen
make openapi-check
```

Runtime documentation is at `GET /openapi.json`. If handler behavior temporarily cannot be expressed in OpenAPI, flag the deviation explicitly in the PR description and `USAGE.md`.

## Documentation

Update the guide someone needs to use the changed behavior. Check its commands,
prerequisites, permissions and expected results against the implementation.
Keep README focused on introducing the project and [USAGE](USAGE.md) focused
on finding tasks. The [documentation guide](docs/project-site.md) explains how
to structure a topic, update generated references, check links and test the site.
Read the complete changed page in order, including unchanged surrounding
sections, then follow its entry link and next step in the rendered site.

Before publication, review the Chinese counterpart and API descriptions
against the English source. Record review hashes after checking the actual
meaning. Run the documentation checks and execute changed operational
examples in the environment they describe. Regenerate the distributed
workload-assistant package when its inputs change.

## Commit format

Conventional Commits:

```text
type(scope): description
```

Descriptions are lowercase English with no trailing period; the entire subject
is at most 72 characters. Common types: `feat`, `fix`, `refactor`, `test`, `docs`,
`chore`, `style`, `perf`.

| Scope | Purpose |
|---|---|
| `core/domain` | domain rules |
| `core/store` | core write store |
| `core/app` | core use cases |
| `admin/http` | HTTP handlers and middleware |
| `admin/store` | admin read store |
| `admin/app` | admin use cases |
| `schedule` | scheduler process |
| `operator` | operator process and CRD reconciler |
| `check` | Checks and CheckRuns |
| `slo` | SLIs, SLOs and error budgets |
| `bootstrap` | first-time initialization |
| `deploy` | Docker images, Helm and kind |
| `platform` | migrations, coordination layer, infrastructure |
| `ci` | CI/CD |
| `docs` | documentation |

Do not fold unrelated features into one commit, and do not split one logical unit into per-file commits.

## PR descriptions

When a PR is used, target `dev`. Write for the reviewer, not as release notes: start with why
the change exists, then explain the behavior or design that changed. A small
change may need only one sentence. A larger change should explain causality,
tradeoffs, migration impact, known limitations and any issue, ADR or prior PR
that provides necessary context.

Do not force a fixed section structure. Avoid enumerating files, commits or
every feature in the diff, and do not repeat CI checks visible on the PR.
Mention a test, benchmark, manual check, skipped test or failure only when it
materially helps review. Use headings or bullets only when they make a long
description easier to review.

Breaking changes, irreversible migrations, Secret key names and upgrade order
belong in the PR body, not only in review comments. Use `Fixes #issue` when the
PR resolves an issue. The author owns every claim; agent-assisted drafts must
be verified and rewritten in the author's own voice before submission.

## Code of conduct

Stay professional and friendly. Follow the [Contributor Covenant](https://www.contributor-covenant.org/).
