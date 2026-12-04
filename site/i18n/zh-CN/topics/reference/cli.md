# orbitjob 命令行工具

使用 `orbitjob` 可以通过 Admin API 列出作业、触发指定修订版本、查看 Run 进度和检查 Check。诊断安装环境时还会用到 `kubectl`。这两类操作均无需数据库凭据。编辑定义和管理访问权限请使用 Console 或 Admin API。

## 安装

对于安装包部署，请[从已验证的安装包中选择 CLI](setup/installation.md#use-the-packaged-cli)。`orbitjob version` 输出构建时记录的安装包版本、源码修订版本及源码状态。

从源码构建时，请安装 Go 1.27.4 或更高版本，并在仓库检出目录中运行命令。以下命令将二进制文件安装到 Go 工作区的 `bin` 目录。

```sh
mkdir -p "$(go env GOPATH)/bin"
go build -o "$(go env GOPATH)/bin/orbitjob" ./cmd/orbitjob
```

将该目录添加到 `PATH`，或通过绝对路径调用二进制文件。API 命令需要安装实例的
API 地址，以及具有相应权限的命名 API key。作业和 Run 命令需要绑定租户的密钥。CLI 没有租户选择参数。使用平台密钥时，请改用 [HTTP API](tasks/call-api.md)，通过 `tenant_id` 指定目标租户。

`status` 和 `doctor` 的集群部分还需要
kubectl，以及允许检查该安装实例的 kubeconfig 身份。

## 配置

连接标志属于各个末级命令。将它们放在子命令之后，例如
`orbitjob jobs list --api-url https://orbitjob.example.com`。
CLI 没有配置文件或全局标志前缀。

| 设置 | 优先级 |
|---|---|
| API 基础 URL | 非空 `--api-url`，其次为去除首尾空白的 `ORBITJOB_API_URL`，再为去除首尾空白的 `ORBITJOB_API`，最后为 `http://localhost:8080` |
| API key | 非空 `--api-key`，其次为 `ORBITJOB_API_KEY`；缺少凭据时 API 命令失败 |
| doctor 备用密钥 | 标志和环境变量均未提供密钥时，读取发行实例命名空间中的 `bootstrap-api-key` |

URL 变量只包含基础 URL；`ORBITJOB_API_KEY` 包含密钥。使用环境变量或常规
凭据管理机制，避免将密钥字面值写入共享 shell 历史。

集群诊断默认使用当前 kubeconfig 上下文、命名空间 `orbitjob-system`、发行实例 `orbitjob` 和监控命名空间 `monitoring`。`status --context NAME` 为命令选择上下文并在整个检查过程中固定该上下文；省略该参数时，在启动时固定当前上下文。使用 `--namespace` 和 `--release` 选择发行实例，使用 `--monitoring-namespace` 选择监控安装实例。`status` 使用 kubeconfig 中的 Kubernetes 身份执行检查。`doctor` 在启动时固定当前上下文，后续所有 Kubernetes 读取均使用该上下文，包括读取安装引导凭据。上下文选择失败时，命令会在读取该凭据或联系 API 前停止。仅在具有安装管理权限时运行该命令，或显式提供预定的专用密钥。

`doctor` 的 Operator Lease 项根据观测时的时间核对已记录的续约时间和到期时间。交接班时，请使用[批处理交接检查](operations/monitoring.md#hand-off-an-installation-before-a-batch)分别记录集群证据和工作负载证据。

对于源码开发使用的 kind 安装实例，打开交互式 Bash 终端并输入上下文和发行实例命名空间。
此命令仅在回环地址上转发 Admin Service。

```bash
(
  set -e
  kubectl config get-contexts -o name || exit 1
  printf '%s' 'Local kind Kubernetes context: ' >&2
  IFS= read -r LOCAL_CONTEXT || exit 1
  printf '%s' 'Local OrbitJob release namespace: ' >&2
  IFS= read -r LOCAL_NAMESPACE || exit 1
  [[ -n $LOCAL_CONTEXT && $LOCAL_NAMESPACE =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?$ ]] || exit 1
  kubectl --context "$LOCAL_CONTEXT" -n "$LOCAL_NAMESPACE" \
    port-forward svc/orbitjob-admin-api 18080:8080
) </dev/tty
```

保持端口转发运行。在另一个终端中，将 API 基础 URL 设为 `http://localhost:18080`，并通过 `ORBITJOB_API_KEY` 提供已签发的租户密钥。CLI 使用密钥绑定的租户，无需另外指定租户。[本地部署](local-deployment.md)说明源码开发安装及其前提。

## 命令

| 命令 | 操作 |
|---|---|
| `status` | 通过 kubectl 检查安装对象 |
| `doctor` | 执行安装检查，以及 API 认证、Lease 和 RBAC 检查 |
| `account initial-password` | 读取全新 Helm 安装生成的 `admin` 凭据并保存到私有文件 |
| `account setup` | 查找 Admin Deployment，为尚未设置首个账户的账户数据库签发手动设置链接 |
| `account recover` | 查找 Admin Deployment 并创建安装实例管理员恢复链接 |
| `jobs list` | `GET /api/v1/jobs` |
| `jobs get ID` | `GET /api/v1/jobs/{id}` |
| `jobs trigger ID` | `POST /api/v1/jobs/{id}/trigger` |
| `runs list` | `GET /api/v1/instances` |
| `runs get ID` | `GET /api/v1/instances/{id}`，包括 Attempt |
| `runs cancel ID` | `POST /api/v1/instances/{id}/cancel` |
| `checks list` | `GET /api/v1/checks` |
| `checks get ID` | `GET /api/v1/checks/{id}` |

账户命令使用当前 kubeconfig 上下文，并通过 Admin Deployment 查找安装命名空间。显式指定 Console 的 `--origin` 可区分多个安装实例。如果 Kubernetes 拒绝集群范围的列表查询，CLI 将尝试该上下文所选的命名空间。如果仍无法发现或存在歧义，使用 Helm 输出中的 `--namespace`。`initial-password` 要求读取指定 Secret 的权限。`setup` 和 `recover` 要求在 Admin Pod 中执行命令的权限。CLI 将结果写入私有文件并输出其路径。首次登录和恢复操作参阅 [Console 账户](accounts.md#create-the-first-administrator)。

作业 ID 是活动修订版本 ID。运行 ID 是台账实例数字 ID。Check ID 标识已存储的
Check 定义。使用相应列表响应中的 ID。触发返回 JobRun 引用和触发标识，不包含
台账运行 ID；Operator 准入随后异步创建该行。

列表命令接受 `--limit` 和 `--offset`；API 默认返回 50 项，允许 1–100 项。
`runs list` 还接受 `--phase`；`checks list` 接受 `--status active|paused`。
CLI 提供的过滤器少于 HTTP API。例如：

```sh
orbitjob jobs list --limit 20
orbitjob runs list --phase Running --limit 20 --offset 0
orbitjob checks list --status active
```

## 触发与取消

按[触发并观察运行](tasks/trigger-and-observe.md#use-the-cli)在触发前检查活动修订版本，
并记录唯一的请求键。在请求身份仍被保留时，使用相同目标和请求键可核对同一请求。
省略该标志的请求会创建独立的身份。显式设置为空串或仅含空白的 `--idempotency-key` 会在发送请求前被拒绝。响应丢失后，应使用原始身份核对，再请求替代运行。

按[取消运行](tasks/cancel-a-run.md#job-run)核对台账 ID、请求停止并查询同一运行。
只有确认进入 `Canceled` 阶段才能判定已停止。`CancelUnknown` 和 `ExecutionUnknown`
属于非终态。命令报告请求时观测到的阶段。

## 输出与帮助

API 命令输出表格或详情字段。`--json` 输出 API 响应体并附加一个末尾换行符，
不保证与传输字节完全一致。`status` 和 `doctor` 输出诊断行或由 `{status, detail}`
记录组成的 JSON 数组。JSON 不改变它们失败时的退出码。

对受支持的末级命令使用帮助：

```sh
orbitjob status -h
orbitjob doctor -h
orbitjob runs list -h
orbitjob jobs trigger -h
```

末级 `-h` 输出标志并成功退出，不连接 API。顶层 `orbitjob -h` 和只有命令组
的 `orbitjob jobs -h` 不是受支持的帮助命令。ID 命令接受标志前或后的 ID。
列表命令应将标志放在位置参数之前；Go 标志解析遇到第一个位置参数时停止。

## 解读安装诊断

`status` 读取最高可见的 Helm release Secret 修订版本、Admin/Operator/scheduler 三个 Deployment、已观测的 Pod 重启次数、`<release>-migrations` 中提供的迁移文件名、四种 CRD 和 `kube-prometheus-stack` 发行实例。首条 `status --json` 记录保留 `status` 和 `detail` 值，并增加包含 `context`、`namespace`、`release` 和 `cluster_uid` 的 `target` 对象。UID 为 `null` 表示集群标识证据不可用，即使其他检查均成功也是如此。发行实例项报告可见的 Secret 修订版本。如果升级失败但先前的 Deployment 仍健康，`status` 和 `doctor` 均可能将该项报告为 `[OK]`。对同一上下文、命名空间和发行实例使用 `helm status` 检查状态，确认修订版本符合预期且状态为 deployed。升级时应另外核对 Hook 结果和已应用的 `schema_migrations`。

重启检查要求 Pod 列表非空、可读，并具有有效容器状态计数器。证据缺失或格式
错误会导致失败，不会报告为零次重启。本 CLI 将缺少 Workflow CRD 和监控视为
警告。chart 仍随包分发全部四个 CRD；容忍警告不能证明当前安装实例有效。

`doctor` 包含上述检查，并且：

- 报告凭据来源，不输出凭据。
- 检查 `GET /api/v1/tenants` 是否返回成功的租户列表响应。JSON 无效、`items` 集合缺失或格式错误、租户缺少 ID 时，检查失败。空列表有效。专用工作负载密钥缺少租户列表权限时，可能在其他任务正常的同时无法通过该检查。
- 检查 `orbitjob-operator-singleton` 是否有持有者、续约时间戳和正数租期。信息缺失、租约过期或续约时间晚于观测时间都会使检查失败。有效的 Lease 不能证明执行有进展。
- 以当前 kubeconfig 身份，对 JobRun 以及已安装时的 Workflow 资源执行
  `kubectl auth can-i`。`--namespaces` 选择工作负载命名空间；否则读取已部署
  Operator 的命名空间映射。该操作不测试工作负载 ServiceAccount 的权限。

诊断通过仅说明可见配置和访问情况符合检查要求，不执行工作负载、不验证故障恢复，也不构成
安装验收。

## 退出码与范围

| 代码 | 含义 |
|---|---|
| 0 | 命令成功；诊断没有 `[FAIL]` 行 |
| 1 | 用法、传输、服务端、解码或其他未分类错误；诊断失败 |
| 3 | API 404 |
| 4 | API 401 或 403 |

API 错误保留服务端的错误代码和消息。客户端从错误输出中省略 Authorization
请求头。连接失败时，提示会要求检查所选 URL、网络、TLS 配置和必要的端口转发。仅有警告不会使 `status` 或 `doctor` 失败。

CLI 不提供持续观察、日志跟随、shell 补全、守护进程或直接 SQL。工作负载写操作仅限触发和取消；账户设置和恢复使用上文的安装管理命令。[日志](tasks/read-logs.md)、[编写](tasks/manage-jobs.md)、
[Function 与 Workflow](tasks/functions-and-workflows.md)以及访问管理使用 API
或 Console。
