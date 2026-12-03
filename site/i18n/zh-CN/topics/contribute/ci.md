# 持续集成

打开对应提交的 Actions 运行记录，可以定位失败的检查并下载产物。审查拉取请求时，先查看 **CI / Gate**，再分别检查 Integration、Lint、Govulncheck 和 Dependency Review。合并前必须通过哪些检查，由 GitHub 分支规则决定。

## 拉取请求与推送检查

| 工作流 | 触发条件 | 检查内容 |
|---|---|---|
| [CI](../.github/workflows/ci.yml) | 推送到 `main` 或 `dev`，或向这两个分支发起 PR | 单元测试、竞态测试、受检查软件包各自达到 60% 语句覆盖率、OpenAPI 同步、已发布迁移文件校验、安装工具测试、站点检查，以及 Linux 二进制和 amd64、arm64 组件镜像的构建。镜像构建完成后不会推送。 |
| [Integration](../.github/workflows/integration.yml) | 同上两个分支、手动触发和发布验收 | PostgreSQL 迁移、初始化、数据库访问层、Admin HTTP、负载测试隔离，以及真实安装测试凭据的回收。 |
| [Lint](../.github/workflows/lint.yml) | 同上两个分支和手动触发 | golangci-lint。 |
| [Govulncheck](../.github/workflows/govulncheck.yml) | 同上两个分支、手动触发和发布验收 | amd64 和 arm64 上可达的漏洞。 |
| [Dependency Review](../.github/workflows/dependency-review.yml) | 目标为 `main` 或 `dev` 的 PR | 检查依赖变更，达到高危阈值时失败。 |
| [Benchmark](../.github/workflows/benchmark.yml) | 推送到 `main`，或以它为目标的 PR | 推送时保存 Go 基准结果。有基线时，在 PR 上发布对比结果。 |

**CI / Gate** 包含组件镜像构建和[文档验证](../.github/workflows/docs-verification.yml)。Admin API 镜像的构建过程会编译 Console 前端，并将产物打包到镜像中。推送触发的检查使用 **CI / Post-merge** 和其他 `*-post-merge` 名称。即使同一提交的推送检查已通过，仍需核对 PR 运行中要求的检查。

[Console verification 工作流](../.github/workflows/console.yml)仅在手动触发时运行。它安装锁定的依赖，检查生成的契约和类型，执行 lint、单元测试和格式检查，构建前端，并使用 HTTP 夹具运行 Chromium 测试。

PR 的检查名称为 `CI / Gate`、`postgres-integration`、`golangci-lint`、`govulncheck` 和 `dependency-review`。查看仓库当前的分支规则，确认哪些是合并要求。只有 `ci.yml` 中的 Job 计入其 Gate，其他工作流独立报告结果。基准比较提供审查证据。[标签配置](../.github/labeler.yml)中的路径规则仅分配客观的 `area/*` 标签。优先级、安全影响、是否需要发布说明及破坏性变更由维护者确定。

Go 工作流从 [go.mod](../go.mod) 读取工具链版本。Govulncheck 如果报的是标准库漏洞，先核对扫描输出和实际使用的 Go 版本。修复标准库漏洞需要更新工具链。

## 文档构建

维护者可在 `main` 手动运行 [Documentation](../.github/workflows/docs.yml)，将文档部署到 GitHub Pages。部署前，[Documentation verification](../.github/workflows/docs-verification.yml) 会核对选定提交的 OpenAPI，构建双语站点，并检查链接及浏览器交互。正式发布要求该工作流验证历史基准档案，然后才开始安装验收。

[Cloudflare Pages](project-site.md#cloudflare-pages) 为 `main` 构建正式站点，为 `dev` 构建预览。请在 Cloudflare 上打开对应提交的部署记录，查看构建状态和实际页面。GitHub Actions 的推送检查只反映自身工作流的结果。

## 安装验收与镜像发布

[Release verification](../.github/workflows/verification.yml) 针对指定的提交执行验证。预发布和正式发布均执行 Go、Helm、PostgreSQL、漏洞扫描和文档检查。**Installation lifecycle** 作业在可丢弃的 kind 集群中验证全新安装、重复升级、预设迁移失败后的回滚，以及卸载和重新安装。

正式发布另用可丢弃的集群，从已发布的 v0.2.1 Chart 和按摘要固定的五个镜像执行升级验证。该检查核对原迁移台账和已完成的 Run，验证升级后能执行新的 Run，并确认卸载后仍保留执行命名空间及其中的定义。工作负载执行期间的恢复需要单独验证。

创建正式标签前，针对候选引用手动运行 **Pre-release Images**，并设置 `verify_release=true`。这会启用已发布版本升级和历史基准检查。普通推送不启用这两项检查。该次运行仍发布 `rc-<run>-<attempt>-<sha>` 镜像。标签校验及正式镜像标签的发布仍由 **Release** 执行。

按照[隔离安装流程](local-deployment.md#isolated-installation-and-console-checks)，在本地使用实际 API 和 Kubernetes 集群运行安装版 Console 浏览器测试。任何用例缺失、跳过、失败或重试都会使本地验证失败。验证程序会写入验证回执。

| 工作流 | 触发条件 | 验收通过后的产物 |
|---|---|---|
| [Pre-release Images](../.github/workflows/prerelease.yml) | 推送到 `dev` 或手动触发 | 发布带 `rc-<run>-<attempt>-<sha>` 标签的 GHCR 镜像，并记录同一次尝试的七个镜像摘要。该流程不创建 Git 标签。 |
| [Release](../.github/workflows/release.yml) | 推送 `v*` 标签 | 要求标签与 Chart、OpenAPI 和 Console 的产品版本一致，并指向仓库默认分支的当前提交。目标镜像仓库中已存在相应版本标签时拒绝发布。向 GHCR 发布版本化镜像，并在配置后向 Docker Hub 发布；上传安装包和独立 Chart。 |

使用候选版本清单及该清单所指提交的安装或升级指南。如果一次尝试失败，重新运行全部作业，让所有组件以新标签发布。正式发布禁止覆盖现有版本镜像。如果已有某个组件的版本镜像发布成功，后续步骤却失败了，准备一个新版本。工作流不发布 `latest` 别名，也不会创建 GitHub Release。

`orbitjob-install-<tag>` 产物包含归档及其 SHA-256 文件。归档包含 Chart、选定的源码修订版本、Linux 和 macOS 上 amd64 与 arm64 的数据库配置二进制文件，以及固定同一次工作流尝试所获取的七个 GHCR 镜像摘要的配置值。该归档用于[安装包部署](setup/installation.md#use-a-packaged-release)。请在 Actions 产物过期前保留已验证的副本。

PR 镜像构建和 `make docker-build` 由 Makefile 的 `DOCKER_COMPONENTS` 控制。正式发布和预发布各有自己的镜像构建矩阵。新增或重命名组件时，同时更新这些列表和 Chart。

## 负载测试运行

手动运行 [Load Test](../.github/workflows/loadtest.yml) 时，选 `smoke` 做短时检查，选 `standard` 尝试达到验收条件。两种 GitHub 作业的时限分别为 90 分钟和 350 分钟。8 小时的 `long` 需要另备主机。

查看同一次运行的作业摘要和 `result.json`。验证程序正常退出时，仍可能给出 `FAIL` 或 `INCONCLUSIVE`；工作流状态只表明测试工具是否完成运行。等待阶段抽查仍在执行的 Run，等待超时后继续验证。验证程序会将已接受的手动请求与执行台账记录对应起来，并检查工作负载结果和故障恢复记录。[负载测试指南](loadtest-guide.md#6-read-and-retain-the-result)说明了各项结论的含义。

## 在本地运行检查

| 检查 | 命令或操作 |
|---|---|
| 后端 | `make check` 运行 lint、vet、竞态测试、OpenAPI 同步检查和 `go mod tidy -diff`。使用 [Lint](../.github/workflows/lint.yml) 中固定的工具版本。 |
| 覆盖率 | `make test-cover-check`。 |
| 安装和镜像代理脚本 | 在包含 v0.2.1 Git 源码的检出目录中运行 `make test-python` 和 `bash scripts/check-published-migrations.sh`。 |
| 集成 | [启动可丢弃的 PostgreSQL 实例](local-deployment.md#isolated-postgresql-checks)，再运行 `make integration`。命令要求设置 `TEST_DATABASE_DSN`，串行运行八个软件包的测试，且不使用缓存结果。 |
| 镜像构建 | `make docker-build` 构建本机架构的镜像。CI 还会构建另一种发布架构。 |
| Console | 使用 Console 支持的 Node.js 版本，运行[前端检查](../CONTRIBUTING.md#frontend-checks)。 |
| Helm 和真实安装的 Console | 参见[隔离安装与 Console 验收](local-deployment.md#isolated-installation-and-console-checks)。 |
| 文档 | [构建并检查站点](project-site.md#local-checks)。 |
| Go 基准测试 | `make bench` 会先清除旧的 `bench.txt`。命令完成且取得数值结果后才写入新文件。 |
| 集群负载测试 | 在可丢弃的安装中按照[负载测试指南](loadtest-guide.md)操作。 |

## 手动触发工作流

有权手动运行工作流的维护者可使用 Actions 界面或 `gh` 命令。

```bash
gh workflow run loadtest.yml -f profile=standard
gh workflow run integration.yml
gh workflow run prerelease.yml --ref dev -f verify_release=true
gh workflow run docs.yml --ref main
```

最后一条命令会在验收通过后部署 GitHub Pages。检查尚未发布的变更，请使用本地预览。

## 工作流产物

在 **Actions → run → Artifacts** 中查找产物。`binaries` 产物包含 Linux/amd64 二进制文件，保留七天。负载测试产物保留 14 天，发布安装包和 Chart 保留 90 天，从已发布版本升级的验证回执保留 30 天。Console 和文档的浏览器诊断产物在检查失败后保留七天。手动 Pages 部署的已验证站点产物保留一天。
