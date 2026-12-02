# Maintain the documentation site

Edit the source for the page you want to change, then build the site and
follow the changed links in the browser. The site publishes English and
Simplified Chinese guides, plus references generated from OpenAPI, the chart
and Kubernetes resource schemas. Use an installed Console or API for any
procedure that needs credentials or changes an installation.

## Content and navigation

Find the source in [guide-sources.mjs](../site/scripts/guide-sources.mjs).
Each entry publishes one Markdown file as one topic. Keep the first heading
as an H1. Link between sources with relative Markdown paths and check fragment
links when changing a heading. Search shortcuts for common symptoms also point
to headings. Check their targets in both languages before publication.

Choose a page type from the reader's goal, following the Kubernetes
[page content types](https://kubernetes.io/docs/contribute/style/page-content-types/):

| Page type | What the reader needs |
|---|---|
| Tutorial | A complete example with a stated result, prerequisites, ordered steps, observation and cleanup. Keep one runnable path through the example. |
| Task | Steps for one operation, with the required inputs and permissions, expected result and relevant failure handling. Link to background when it helps the reader decide what to do. |
| Concept | An explanation of behavior, responsibilities or tradeoffs. Link to a task for the procedure. |
| Reference | Accepted fields, values, defaults, limits and errors, organized for lookup. Put a complete operation in its task page. |

Use direct instructions and concrete verbs. Explain a new term when the reader
first needs it. Prefer the present tense for current behavior and distinguish
planned work from implemented behavior. The Kubernetes
[style guide](https://kubernetes.io/docs/contribute/style/style-guide/) provides
examples of clear wording, headings and code formatting. Adapt the structure to
the page; a template does not require irrelevant sections.

Put prerequisites before the first command that uses them. State where the
reader obtains the installation address, credentials, namespace, image or other
required input. Keep commands separate from expected output. Check claims
against the parser, handler, chart or other implementation that enforces them.
Use an isolated installation to verify operations that depend on running
services, following the local development and acceptance procedures.

Read the complete page after editing, including unchanged sections. Follow the
steps in order: each input must already be available, each action must be
permitted, and the next step must follow from the observed result. Check that
saving, accepting a request, becoming ready, executing and completing are
described as separate states where the product distinguishes them. Remove
repeated explanation and links that interrupt the task; keep next steps short
and relevant.

Open the rendered page from its real README, navigation or search entry. Follow
its prerequisite and next-step links, check the table of contents, and read the
commands and results at a narrow viewport. Keep existing heading identities
when reorganizing a page, using explicit aliases for renamed headings. A passing
build checks structure and links; it does not establish that the procedure is
complete or understandable.

English uses the selected site base. Chinese is under `/zh-cn/` within that
base. The language-specific `/docs/` routes redirect to their home pages.
Cloudflare and the GitHub documentation workflow link to repository files at
the build commit. Cloudflare's `CF_PAGES_BRANCH` and GitHub's `GITHUB_REF_NAME`
select the documentation branch: `dev` uses the development preview; `main`
and other refs use `main`. Local builds default to `main`. Set
`ORBITJOB_DOCS_SOURCE_SHA` to a full commit SHA to pin repository links in a local
build. Edit links open the selected documentation branch. Only `dev` builds
show development-preview banners; official documentation has no source-branch
label. Publishing documentation does not publish the corresponding release
artifacts.

## Local checks

Use a Node.js version supported by [site/package.json](../site/package.json):
`>=22.23.4`. From the repository root:

```bash
npm --prefix site ci
make openapi-check
npm --prefix site run build
npm --prefix site exec -- playwright install chromium
npm --prefix site run test:browser
```

The build checks the translation review baseline, generates the references
and search index, then validates the output under `site/dist/`. Use the
browser suite to check navigation, code copying, search and the API explorer.
Run changed installation or API examples separately in their stated
environment.

Preview the production artifact:

```bash
npm --prefix site run preview -- --port 18432 --ignore-lock
```

Open `http://127.0.0.1:18432/orbitjob/`. The browser suite uses port 18433.
Set `SITE_BASE` consistently for build and test when verifying another base:

```bash
SITE_BASE=/preview npm --prefix site run build
SITE_BASE=/preview npm --prefix site run test:browser
```

Edit the Markdown, schema or generator that supplies the page. Rebuild after
editing. Checking existing output only validates the files already on disk.
The generated content, catalogs, OpenAPI JSON, search indexes and `site/dist/`
are recreated by the build.

## HTTP reference and downloadable assistant

Update HTTP descriptions and examples where the route and model are defined.
Check the handler for authentication, permissions, validation and actual
responses. The build reads chart defaults and CRD schemas for the Helm and
Kubernetes references. Put rules the schema cannot express in the relevant
task or reference. After an HTTP source change, run:

```bash
make openapi-gen
make openapi-check
npm --prefix web run generate
npm --prefix site run build
```

Readers can search the operation pages or browse the API explorer. To send
a request, use the installed API and a local client. The explorer provides
reference text without request execution or credential entry.

The Console's workload-assistant download includes selected English guides,
CRDs and OpenAPI. Use `npm --prefix web run generate` when one of these inputs
changes, and check the generated files with `npm --prefix web run types:check`.
Add to the generator's source list when a new page is necessary for workload
authoring. Check that relative links still work after extraction.

## Chinese maintenance

Complete and verify the English topic first. Each published topic has a full
Chinese counterpart under `site/i18n/zh-CN/topics/`, using the identity in
`guide-sources.mjs`. Check every paragraph for the same permissions, conditions,
normal and failure behavior, numbers and qualifications. Preserve literal API
fields, UI labels, commands, examples and link targets. The generator resolves
Chinese source links against the corresponding English source and sends links
to published topics to their Chinese pages. Non-topic repository links retain
their original language. Chinese headings keep the English heading identities
so cross-topic links and language changes preserve their destination.

Review HTTP descriptions in `site/i18n/zh-CN/api/current.json` against the exact
English keys. Translation changes display text only; paths, fields, schemas,
examples, enums and authentication requirements retain their contract values.
The Chinese API explorer uses a localized display copy; the download link
provides the original OpenAPI contract. Helm values and CRD literals remain
unchanged in both languages.

After completing semantic review, record the reviewed inputs:

```bash
node site/scripts/translation.mjs --record-reviewed
npm --prefix site run build
npm --prefix site run test:browser
```

The review baseline records source and translation hashes. A changed input
requires another complete-page review before updating it. Check meaning in
context as well as individual changed paragraphs. Hashes and matching code
blocks do not establish semantic equivalence. Build and browser checks cover both
languages, including navigation, page identities, search and language switching.
Earlier translations under `site/i18n/zh-CN/legacy/` are historical working
materials and are excluded from publication.

## CI and publication

The CI and release workflows run shared documentation checks. A manual GitHub
Pages deployment uses the same checks before publication. They verify the
requested commit, check OpenAPI, build the site and run browser tests. Formal releases
require this result before installation verification and image publication.
Cloudflare runs its own build when deploying a configured branch.

### GitHub Pages

This deployment path requires GitHub Pages to be enabled with
**Settings → Pages → Build and deployment → Source** set to **GitHub Actions**.
When Pages is enabled, open **Documentation** in GitHub Actions, select **Run workflow** and
choose `main`. The workflow verifies the selected commit with the
`/orbitjob` base and deploys the verified artifact. Open the deployment URL
from the successful run and check the changed page.

### Cloudflare Pages

Connect `s3loy/orbitjob` using [Cloudflare Pages Git integration](https://developers.cloudflare.com/pages/configuration/git-integration/).
Configure the production and preview branch settings under **Settings → Builds
& deployments**. See [Cloudflare Pages branch deployment controls](https://developers.cloudflare.com/pages/configuration/branch-build-controls/).

| Setting | Value |
|---|---|
| Production branch | `main` |
| Enable automatic production branch deployments | Enabled |
| Preview deployments | **Custom branches** with `dev` as the only included branch |
| Root directory | `site` |
| Build command | `npm ci --no-audit --no-fund && npm run build:cloudflare` |
| Build output directory | `dist` |
| Environment variable `NODE_VERSION` | `26.13.1` |
| Environment variable `SKIP_DEPENDENCY_INSTALL` | `1` |
| Production environment variable `SITE_ORIGIN` | The production Pages origin or custom domain, including `https://` and without a path |

Set `NODE_VERSION` and `SKIP_DEPENDENCY_INSTALL` in both Production and Preview.
The explicit `npm ci` installs the locked dependencies. Set `SITE_ORIGIN` in
Production only so that preview builds use Cloudflare's `CF_PAGES_URL` for
canonical links. The script sets `SITE_BASE=/`, so the artifact is served from
the domain root.

With this configuration, Cloudflare deploys the production site after
successful builds of `main` at the [production documentation site](https://orbitjob.pages.dev/).
The [development documentation preview](https://dev.orbitjob.pages.dev/) is
built from `dev`. After a successful preview deployment, use it to verify
changes before merging them into `main`.
Cloudflare runs the site build and its artifact checks independently of GitHub
Actions. Before announcing a public URL, confirm the deployment result on that
host and open the published site.

### Benchmark history

Builds for either host import the available `dev/bench/` archive from the `gh-pages` branch
at build time. To include the newest measurements on GitHub Pages, wait until
Benchmark succeeds before starting the manual deployment. If a Cloudflare build
fetched the archive before Benchmark completed, retry the current production
deployment after Benchmark succeeds or wait for the next build.

To include the archive in a local build, set `BENCHMARK_ARCHIVE` to the
directory containing its two files, `index.html` and `data.js`. The site
reuses the recorded measurements. To repeat a measurement, use the
[benchmark instructions](../CONTRIBUTING.md#benchmarks) at its source revision.
