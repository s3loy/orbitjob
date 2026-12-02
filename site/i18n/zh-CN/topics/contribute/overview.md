# 为 OrbitJob 贡献代码与文档

准备所需工具并执行适用于本次变更的检查。外部贡献者应向 `dev` 提交 Pull Request。变更公共接口、执行行为或安装要求前，请与维护者讨论，说明受影响的用户、兼容性约束及拟采用的验证方法。

## 开发环境

- 后端开发需要 Git、GNU make 和 Go 1.27.4 或更高版本。最低 Go 版本在 [go.mod](go.mod) 中声明；镜像构建阶段见 [Dockerfile](Dockerfile)。
- 集成测试需要可丢弃的 PostgreSQL 17 实例。使用 [Integration 工作流](.github/workflows/integration.yml) 中按摘要固定的服务镜像。
- golangci-lint v2.15.0，版本固定在 [Lint 工作流](.github/workflows/lint.yml) 中。
- 修改 Chart 或 Kubernetes 部署时，需要支持 BuildKit 的 Docker、Helm 4、kind 和 kubectl。CI 使用 Helm v4.2.4 和 kind v0.32.0，版本固定在 [Load Test 工作流](.github/workflows/loadtest.yml) 中。kubectl 的主、次版本与集群保持一致。[本地开发指南](docs/local-deployment.md)说明容量和环境配置。

克隆仓库并下载 Go 依赖。外部贡献者应先在 GitHub 上 fork 仓库，再将下述克隆地址替换为自己的 fork 地址。

```bash
git clone --branch dev https://github.com/s3loy/orbitjob.git
cd orbitjob
go mod download
```

### 运行首次检查

在仓库根目录运行一个领域包的测试，不需要数据库、集群或容器运行时：

```bash
go test -count=1 ./internal/core/domain/coordination
```

命令退出状态为零，且 `orbitjob/internal/core/domain/coordination` 返回 `ok`，表示该包的检查通过。测试覆盖触发标识的确定性，以及来源、修订版本和时间的区分。这不代表安装验收通过。准备提交变更时，继续执行[测试](#testing)中适用于该变更的检查。

## 源码结构

修改前，可通过以下入口定位实现。

| 路径 | 内容 |
| --- | --- |
| [`cmd/`](cmd/) | 可执行程序入口和依赖组装。 |
| [`internal/admin/`](internal/admin/) | HTTP 适配、管理用例，以及管理和查询持久化。 |
| [`internal/core/`](internal/core/) | 领域规则、执行用例和核心持久化。 |
| [`internal/operator/`](internal/operator/) | Kubernetes 协调、触发调度和 Workflow 推进。 |
| [`internal/admission/`](internal/admission/)、[`internal/logarchive/`](internal/logarchive/) | 定义准入和执行日志保留。 |
| [`internal/platform/`](internal/platform/)、[`internal/domain/`](internal/domain/) | 基础设施辅助代码及共享资源、错误类型。 |
| [`web/`](web/)、[`site/`](site/) | 安装版 Console 和文档站。 |
| [`db/migrations/`](db/migrations/)、[`charts/orbitjob/`](charts/orbitjob/)、[`deploy/`](deploy/) | 数据库迁移、Helm 分发和环境配置。 |

## 分支约定

`dev` 是共享开发分支，也是贡献的目标分支。外部贡献者可另建分支，名称用简短的小写单词，以连字符分隔。维护者在审查及相关检查通过后将 `dev` 的变更合入 `main`。发布镜像还要单独验收。

PR 根据变更路径添加 `area/*` 标签。维护者确定 `kind/*`、`priority/*`，并审查安全影响、破坏性变更和是否需要发布说明。[CI 指南](docs/ci.md)列出了 PR 对应的检查。

## 代码约定

core 包不依赖 Admin 或 Operator 的适配层。Admin HTTP 处理函数调用 Admin 用例，用例可以使用 core 的领域类型。Admin 和 core 都可以使用 platform 包。

运行以下命令检查 core 的导入关系：

```bash
go list -f '{{.ImportPath}} -> {{join .Imports " "}}' ./internal/core/... \
  | grep -E 'orbitjob/internal/(admin|operator)'
```

预期无匹配，`grep` 此时以状态码 1 退出。

HTTP 请求和响应类型放在适配层。使用上下文的函数以 `context.Context` 为第一个参数。引入依赖前，先查看标准库和仓库中的现有实现。

新增 Admin 操作时，在同一次变更中校验输入并落实认证和授权。API 错误使用 `{error:{code,message,field}}`。相关写入由一个事务保护。并发更新时核对资源的 `version`；多个处理方竞争领取一批记录时使用 `FOR UPDATE SKIP LOCKED`。为运维人员需要定位的操作提供诊断信息，以便确认操作是否执行及其失败原因。

## 数据库迁移

迁移文件以四位数字编号：

```text
NNNN_description.up.sql
```

版本从 `0001` 开始连续递增。迁移工具只执行前向迁移，忽略 `.down.sql` 文件；down 文件不是回滚机制。已经发布或已记入 `schema_migrations` 的文件必须保持原样，迁移工具会比对 SHA-256 校验和。需要变更时新增一份前向迁移，并说明备份、恢复或兼容性条件。

修改 `db/migrations/*.up.sql` 后，同步到 Helm Chart：

```bash
make helm-migrations-sync
make helm-migrations-check
```

涉及角色、RLS、所有权或 `SECURITY DEFINER` 函数的变更必须说明：

- 哪个 PG 角色获得相应权限
- 是否绕过或强制执行 RLS
- 为何使用 `SECURITY DEFINER` 而非租户范围的查询
- 变更回退是否可逆

按照[迁移执行和兼容性要求](docs/database-setup.md#migration-execution-and-compatibility)，先停旧写入方，再迁移和部署。Helm 滚动升级本身不会完成停写。操作步骤见[数据库配置](docs/database-setup.md#writer-cutover)。

## 测试

提交 Go 变更前运行：

```bash
make check
make test-cover-check
```

`internal/{core,admin}/{domain,app,store}` 下纳入检查的软件包须分别达到 60% 的语句覆盖率。`scripts/coverage-baseline.txt` 记录了仅含声明、没有可执行语句的软件包。业务规则用领域测试，HTTP 行为用 `httptest`，SQL 查询、迁移和角色权限由 PostgreSQL 集成测试验证。

改动数据库、仓库层、迁移、初始化或 RLS 时，把 `TEST_DATABASE_DSN` 指向[可丢弃的 PostgreSQL 实例](docs/local-deployment.md#isolated-postgresql-checks)，再运行 `make integration`。该命令要求提供 DSN，串行执行测试并禁用结果缓存。

对于 Helm 或 Kubernetes 变更，运行 `make kind-verify`。该目标包含用于渲染和校验 Chart 的 `make helm-check`。按[隔离安装与 Console 流程](docs/local-deployment.md#isolated-installation-and-console-checks)使用固定的 `orbitjob-console-e2e` 验收环境和私有 kubeconfig。生命周期验证会改写数据库和 Helm 发行实例，不能指向需要保留数据的安装。报告所使用的源码检出目录及实际执行的安装或升级操作。

日常 Kubernetes 开发复用长期保留的 `orbitjob-dev` 集群，不同本地任务使用独立的命名空间和租户。固定验收环境用于破坏性生命周期检查及安装版 Console 测试，不是为每个任务或 worktree 各建一个集群。`make kind-clean-stale` 列出过期的 `orbitjob-*` 集群，不会执行删除。

### 前端检查

从仓库根目录运行：

```bash
npm --prefix web ci
npm --prefix web run check
npm --prefix web run format:check
npm --prefix web exec -- playwright install chromium
npm --prefix web run test:browser
```

使用 [web/package.json](web/package.json) 声明的 Node.js 版本：22.x 中的 22.13.0 或更高版本、24.x，或 26 及更高版本。常规浏览器测试使用夹具和模拟 HTTP。变更涉及实际 API 或 Kubernetes 执行时，运行[真实安装的 Console 测试](docs/local-deployment.md#isolated-installation-and-console-checks)。跨越 HTTP 接口的变更还要运行 Go 检查。修改接口契约后，用 `npm --prefix web run generate` 重新生成前端类型。

### 基准测试

`make bench` 测量 Go 进程中的代码，例如触发标识计算、Job 渲染和 SLI 计算。命令只在 `BENCH_PACKAGES` 列出的软件包中运行基准测试。取得数值结果且进程成功退出后，才会写入 `bench.txt`。端到端测量见[集群负载测试](docs/loadtest-guide.md)。

复测 Benchmark 历史记录中的结果时，打开对应数据点并复制完整提交 SHA。查阅该提交中的 Benchmark 工作流和 Go 版本。例如，下列归档结果使用 Go 1.27.1：

```bash
git clone https://github.com/s3loy/orbitjob.git orbitjob-benchmark && (
  cd orbitjob-benchmark &&
  git switch --detach 4a11d9112640b0712f4b2fddd837fda78b83ba78 &&
  GOTOOLCHAIN=go1.27.1 go version &&
  GOTOOLCHAIN=go1.27.1 make bench
)
```

从尚未包含 `orbitjob-benchmark` 检出目录的位置开始。Go 执行完成后，检查 `orbitjob-benchmark/bench.txt`。对于旧提交，还应检查进程输出；旧版 Make 目标可能保留失败基准测试的输出。对比结果时请确认基准名称、输入和单位一致。比较代码层面的结果时，应在同一 Go 版本、CPU、操作系统和基准配置下运行两个修订版本。历史测量所用的 GitHub runner 硬件可能不同。

`make bench-etcd-memory` 重复运行进程内选主基准。运行 `make bench-etcd` 需要可访问的专用 etcd，端点通过 `ETCD_ENDPOINTS` 指定，默认是 `localhost:2379`。新增基准时用有代表性的输入，调用 `b.ReportAllocs`，并注明哪些外部依赖的开销不计入测量。

## 本地 Git 钩子

安装 [pre-commit](https://pre-commit.com) 后，Hook 针对暂存的文件执行本地提交检查。在使用 Homebrew 的 macOS 上，安装工具并配置 Hook 一次即可。

```bash
brew install pre-commit ggshield
ggshield auth login
make hooks
```

在其他系统中，通过系统软件包管理器、`pipx` 或 Python 虚拟环境安装 `pre-commit`。
如果 Python 由外部工具管理，使用上述方式以保留系统 Python 包。按 GitGuardian 文档安装
`ggshield`，并确认两个命令均在 `PATH` 中，然后完成认证和钩子安装。`ggshield auth login` 将个人访问令牌保存在本机 GitGuardian 配置中。不得将令牌写入仓库或受版本控制的环境文件。

`make hooks` 调用 `pre-commit install`，安装 pre-commit 和 commit-msg 钩子。钩子按暂存路径筛选，但 vet、OpenAPI 和 Chart 检查可能读取检出目录中的其他依赖文件。trailing-whitespace、end-of-file-fixer、mixed-line-ending 与 go-fmt 改写文件后以非零状态退出。审查修改，用 `git add` 重新暂存，再提交。

| 检查 | 运行条件 | 失败条件 |
|---|---|---|
| trailing-whitespace、end-of-file-fixer、mixed-line-ending | 每次提交 | 发现可修复的行尾空格、文件末尾换行或行尾格式。修复后重新暂存。 |
| check-yaml | 每次提交 | YAML 无法解析。允许多文档，排除 Chart 模板。 |
| check-added-large-files | 每次提交 | 暂存文件大于 1 MB。 |
| check-merge-conflict | 每次提交 | 暂存内容含合并冲突标记。 |
| ggshield | 暂存变更 | GitGuardian 发现疑似密钥，或扫描未完成。 |
| go-fmt | 暂存的 `*.go` | `gofmt` 改写了暂存文件，需要重新暂存。 |
| go-vet | 暂存的 `*.go` | `go vet` 在相关软件包中发现问题。 |
| no-cjk | 每次提交 | `README.zh.md` 和 `site/` 以外的文件出现中日韩字符。 |
| no-artifacts | 每次提交 | 暂存文件匹配仓库的 `.gitignore` 规则，包括通过 `git add -f` 强制暂存的文件。 |
| openapi-drift | 暂存了 `api/openapi.yaml`、`internal/admin/http/` 或领域包的 `create_input.go` | `make openapi-check` 发现契约未同步。 |
| chart-gate | 暂存了 `charts/` 中的文件 | `make helm-check` 失败。 |
| commit-msg | 每次提交 | 标题为空、超过 72 字符或为 `WIP` 标记。 |

另行运行 `make check`。钩子失败时先和维护者核对原因，再考虑是否需要例外。

## CI

在[工作流指南](docs/ci.md)中查找失败作业、相应的本地命令和可下载产物。PR 的汇总检查会构建两种发布架构的组件镜像，Admin API 镜像包含编译后的 Console 前端。独立的 Console verification 工作流仅在手动触发时运行，其中的 Chromium 测试使用 HTTP 夹具。

预发布和正式发布均在可丢弃的 kind 集群中验证安装生命周期。正式发布还验证从已发布的 v0.2.1 版本升级的流程。按照[隔离安装流程](docs/local-deployment.md#isolated-installation-and-console-checks)在本地运行安装版 Console 浏览器测试。

## OpenAPI

修改 HTTP 路由、请求字段、枚举或错误响应后，更新 `api/openapi.yaml`：

```bash
make openapi-gen
make openapi-check
```

安装环境通过 `GET /openapi.json` 提供接口契约。如果处理函数的某项行为暂时无法用 OpenAPI 表达，在 PR 描述和 `USAGE.md` 中注明差异。

## 文档

更新使用变更后行为所需的指南。根据实现核对命令、权限、前置条件和预期结果。README 用于介绍项目，[USAGE](USAGE.md) 用于查找任务。[文档维护指南](docs/project-site.md)说明如何组织主题、更新生成的参考页、检查链接和测试站点。按顺序完整阅读修改后的页面，包括未改动的上下文，再在渲染后的站点中打开其入口链接和下一步链接。

发布前逐项复核中文主题及 API 译文，再记录审查哈希。运行文档检查，并在对应环境执行改动过的操作示例。工作负载指南下载包的输入变更后，重新生成下载包。

## 提交标题

使用 Conventional Commits：

```text
type(scope): description
```

描述用小写英文，句末不加句号，标题总长不超过 72 字符。常见类型包括 `feat`、`fix`、`refactor`、`test`、`docs`、`chore`、`style`、`perf`。

| 范围 | 适用变更 |
|---|---|
| `core/domain` | 领域规则 |
| `core/store` | core 写入存储 |
| `core/app` | core 用例 |
| `admin/http` | HTTP 处理函数与中间件 |
| `admin/store` | Admin 读取存储 |
| `admin/app` | Admin 用例 |
| `schedule` | Scheduler 进程 |
| `operator` | Operator 进程和 CRD 控制器 |
| `check` | Check 与 CheckRun |
| `slo` | SLI、SLO 与错误预算 |
| `bootstrap` | 首次初始化 |
| `deploy` | Docker 镜像、Helm 与 kind |
| `platform` | 迁移、协调层与基础设施 |
| `ci` | CI/CD |
| `docs` | 文档 |

一次提交处理一组可以独立理解的变更，测试和必要文档随其功能或修复提交。

## PR 描述

向 `dev` 发起 PR 时，先说明为什么需要这次变更，再说明行为或设计改了什么。简单改动可用一句话交代。复杂改动应写明因果关系、取舍、迁移影响、已知限制，以及审查者需要查阅的 Issue、ADR 或历史 PR。

根据变更选择段落、标题或列表。逐文件改动、提交和 CI 上已经可见的结果，可通过对应入口查看。测试、基准结果、手动验证、跳过或失败的检查，在影响审查结论时写入正文。

破坏性变更、不可逆迁移、Secret 键名和升级顺序应写在 PR 正文中。解决 Issue 时使用 `Fixes #issue`。提交前，作者要核实每条陈述，并把助手生成的草稿改写成自己对变更的说明。

## 行为准则

交流时保持专业与友善，遵守 [Contributor Covenant](https://www.contributor-covenant.org/)。
