# OrbitJob

- Use `dev` for routine maintainer work. Follow [CONTRIBUTING.md](CONTRIBUTING.md)
  for contribution conventions and checks that apply to the change. Use the
  [Makefile](Makefile) for local commands.
- Reuse the single `orbitjob-dev` kind cluster for local work. Do not create a
  kind cluster per task or worktree; isolate work with namespaces and tenants
  inside it. `make kind-clusters` lists clusters and `make kind-clean-stale`
  reports stale ones (add `ARGS=--yes` to delete).
- For module boundaries, authorization, or execution changes, consult
  [Architecture](docs/architecture.md) and the relevant implementation. Use
  `CLAUDE.md` for local context when available. Consult available ADRs when
  changing a recorded decision. Create an ADR only when s3 requests one.
- Preserve published migration bytes, including comments. Follow the
  [database requirements](docs/database-setup.md#migration-execution-and-compatibility)
  for migration changes.
- Update reader instructions affected by behavior changes. Check commands and
  defaults against their owning sources. Write docs and code comments in
  English. Edit localized prose only when s3 requests localization. Follow
  [the site guide](docs/project-site.md) for site changes. Use the local
  `orbitjob-docs-style` skill for substantial prose edits when available.
- Verify claims about installations, upgrades, the installed Console, or releases
  by exercising the relevant flow in the stated environment. Record durable
  findings in the relevant
  [status](docs/status.md), [verification](docs/verification.md), and
  [known issues](docs/known-issues.md) documents.
