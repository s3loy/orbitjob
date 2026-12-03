# Continuous integration

Open the Actions run for your commit to see which check failed and download its
artifacts. On a pull request, start with **CI / Gate**, then check Integration,
Lint, Govulncheck and Dependency Review separately. GitHub branch rules determine
which checks are required for a merge.

## Pull request and push checks

| Workflow | When it runs | What it checks |
|---|---|---|
| [CI](../.github/workflows/ci.yml) | Pushes and PRs to `main` or `dev` | Unit and race tests, 60% coverage per gated package, current OpenAPI, released migration bytes, installation tooling, site checks, Linux binaries and component image builds for amd64 and arm64. Images are built without pushing. |
| [Integration](../.github/workflows/integration.yml) | Same branches, manual dispatch and release verification | PostgreSQL migrations, bootstrap, repositories, Admin HTTP, load-tool isolation and installed Console fixture credential retirement. |
| [Lint](../.github/workflows/lint.yml) | Same branches and manual dispatch | golangci-lint. |
| [Govulncheck](../.github/workflows/govulncheck.yml) | Same branches, manual dispatch and release verification | Reachable vulnerabilities on amd64 and arm64. |
| [Dependency Review](../.github/workflows/dependency-review.yml) | PRs to `main` or `dev` | Dependency changes with a high-severity failure threshold. |
| [Benchmark](../.github/workflows/benchmark.yml) | Pushes and PRs to `main` | Stores Go benchmark results on push. On a PR, posts a comparison when a baseline exists. |

**CI / Gate** includes the component image builds and [documentation verification](../.github/workflows/docs-verification.yml).
The Admin API image build compiles and bundles the Console frontend. For a push,
**CI / Post-merge** and the other `*-post-merge` check names identify push runs.
Check the PR run for the required PR contexts even when the same commit has a
successful push run.

The [Console verification workflow](../.github/workflows/console.yml) runs only
on manual dispatch. It installs locked dependencies, checks generated contracts
and types, runs lint, unit and format checks, builds the frontend and runs
Chromium tests with HTTP fixtures.

The PR check names are `CI / Gate`, `postgres-integration`, `golangci-lint`,
`govulncheck` and `dependency-review`. Check the repository's current branch
rules to see which are required. Only jobs in `ci.yml` contribute to its Gate;
the other workflows report independent results. Benchmark comparisons provide
evidence for review. The path rules in [the label configuration](../.github/labeler.yml)
assign only objective `area/*` labels. Maintainers classify priority, security
impact, release-note eligibility and breaking changes.

Go workflows select the toolchain from [go.mod](../go.mod). If Govulncheck reports
a standard-library vulnerability, inspect the selected Go version and the scanner
output. Changing a module dependency cannot fix a vulnerability in the toolchain.

## Documentation builds

[Documentation](../.github/workflows/docs.yml) deploys GitHub Pages when a
maintainer runs it on `main`. Before deployment it calls
[Documentation verification](../.github/workflows/docs-verification.yml) for the
selected commit. That workflow checks OpenAPI, builds both languages, validates
links and runs the browser suite. Formal releases require this workflow to
verify the historical benchmark archive before the installation job.

[Cloudflare Pages](project-site.md#cloudflare-pages) runs its own build for
production changes on `main` and previews on `dev`. Open the deployment for
the commit you are reviewing. A successful GitHub Actions push run does not
report the outcome of the Cloudflare build.

## Installation and image publication

[Release verification](../.github/workflows/verification.yml) checks one exact
commit. Pre-release and formal release verification run Go, Helm, PostgreSQL,
vulnerability and documentation checks. The **Installation lifecycle** job
verifies fresh installation, repeated upgrade, rollback of a deliberately
failed migration, and uninstall and reinstall in a disposable kind cluster.

Formal releases also verify upgrade from the published v0.2.1 chart and its
five digest-pinned images in a separate disposable cluster. The check confirms
that the upgrade preserves the original migration ledger and a completed Run
and that a new Run can execute afterward. It then confirms that uninstall
preserves the execution namespace and its definition. Recovery while a
workload is running requires separate verification.

Before creating a formal tag, manually dispatch **Pre-release Images** for the
candidate ref with `verify_release=true`. This enables the published-release
upgrade and historical benchmark checks. Ordinary pushes leave both disabled.
The run still publishes `rc-<run>-<attempt>-<sha>` images. Tag validation and
publication to the formal image tags remain part of **Release**.

Use the [isolated installation procedure](local-deployment.md#isolated-installation-and-console-checks)
to run the installed Console browser suite locally against the real API and
Kubernetes. The local verifier rejects missing, skipped, failed or retried
tests and writes a verification receipt.

| Workflow | Trigger | Result after verification |
|---|---|---|
| [Pre-release Images](../.github/workflows/prerelease.yml) | Push to `dev` or manual dispatch | Publishes GHCR images tagged `rc-<run>-<attempt>-<sha>` and records all seven digests for the same attempt. It creates no Git tag. |
| [Release](../.github/workflows/release.yml) | Push of a `v*` tag | Requires the tag to match the Chart, OpenAPI and Console product versions and point to the current commit of the repository's default branch. Refuses an existing version tag in the target registries. Publishes versioned images to GHCR and, when configured, Docker Hub. Uploads the installation package and the standalone chart. |

Use the candidate manifest and the installation or upgrade guide from its
source revision. If an attempt fails, rerun all jobs to publish all components
under a new tag. Formal image tags are immutable under the release workflow.
If publication fails after a versioned image has been pushed, prepare a new
version. The workflow does not publish a `latest` alias or create a GitHub Release.

The `orbitjob-install-<tag>` artifact contains an archive and its SHA-256
file. The archive contains the chart, the selected checkout revision,
database configuration binaries for amd64 and arm64 on Linux and macOS, and
values with all seven GHCR image digests captured by the same workflow attempt.
The archive is the input for a [packaged installation](setup/installation.md#use-a-packaged-release).
Keep a verified copy before the Actions artifact expires.

The Makefile's `DOCKER_COMPONENTS` controls PR image builds and
`make docker-build`. The release and prerelease workflows each have their own
publication matrix. Update those lists and the chart together when adding or
renaming a component.

## Load test runs

[Load Test](../.github/workflows/loadtest.yml) is manual. Choose `smoke` for
a short run or `standard` for a qualification attempt. The GitHub job budgets
are 90 and 350 minutes respectively. The eight-hour `long` profile requires a
separate host.

Read the job summary and `result.json` for the same run. The verifier can finish
successfully and record `FAIL` or `INCONCLUSIVE`; the workflow status indicates
only whether the harness completed. The settle step samples in-flight rows and
continues to verification when its wait expires. The verifier then matches
accepted manual requests to ledger rows and checks workload and recovery evidence.
See [load testing](loadtest-guide.md#6-read-and-retain-the-result) for how to
interpret the verdict.

## Run a check locally

| Check | Command or procedure |
|---|---|
| Backend checks | `make check` runs lint, vet, race tests, OpenAPI freshness and `go mod tidy -diff`. Use the linter version pinned in [Lint](../.github/workflows/lint.yml). |
| Coverage | `make test-cover-check`. |
| Installation and mirror scripts | `make test-python` and `bash scripts/check-published-migrations.sh` from a checkout containing the v0.2.1 Git source. |
| Integration | [Start a disposable PostgreSQL server](local-deployment.md#isolated-postgresql-checks) and run `make integration`. The target requires `TEST_DATABASE_DSN` and runs eight packages serially without cached results. |
| Image build | `make docker-build` on the local architecture. CI also builds for the other release architecture. |
| Console | Run [frontend checks](../CONTRIBUTING.md#frontend-checks) with the version of Node.js supported by the Console. |
| Helm and installed Console | Use [isolated installation and Console checks](local-deployment.md#isolated-installation-and-console-checks). |
| Documentation | [Build and check the site](project-site.md#local-checks). |
| Go benchmark measurements | `make bench`. It removes the previous `bench.txt` and publishes a fresh file only if the process succeeds and records numeric measurements. |
| Cluster load test | Follow [load testing](loadtest-guide.md) on a disposable installation. |

## Manual triggers

For maintainers with workflow dispatch access, the Actions UI and `gh` CLI
offer the same manual triggers.

```bash
gh workflow run loadtest.yml -f profile=standard
gh workflow run integration.yml
gh workflow run prerelease.yml --ref dev -f verify_release=true
gh workflow run docs.yml --ref main
```

The last command deploys GitHub Pages after verification. Use the local
documentation checks to preview a change.

## Artifacts

Find artifacts under **Actions → run → Artifacts**. The `binaries` artifact
contains Linux/amd64 binaries and is retained for seven days. Load test
artifacts are retained for 14 days, release installation packages and charts
for 90 days, and published-release upgrade receipts for 30 days. Console and
documentation browser diagnostics are retained for seven days after a failure.
The verified site artifact for a manual Pages deployment is retained for one day.
