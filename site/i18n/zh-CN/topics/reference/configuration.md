# 配置参考

使用 Helm 安装时，通过 Chart 配置值和安装用的 Secret 配置各组件。在 Helm 之外直接运行组件，或核对 Chart 传给组件的配置时，请查阅下列环境变量。各进程在启动时读取配置。轮换数据库密码时，须同时更新 PostgreSQL 角色密码和客户端使用的凭据。

## Chart 配置

结合使用 [values.yaml](../../charts/orbitjob/values.yaml) 和 [values.schema.json](../../charts/orbitjob/values.schema.json)。schema 检查结构和条件要求；模板补充部署约束。

| 范围 | 配置与前提条件 |
| --- | --- |
| 镜像 | 使用一个 `global.imageTag` 指定从同一修订版本构建的镜像。为仓库镜像或本地加载的镜像设置拉取策略。 |
| 数据库 | 使用配置工具生成凭据，再创建安装 Secret；PostgreSQL 独立于此 Chart 运行。参见[数据库配置](../database-setup.md)。 |
| 工作区 | `operator.namespaceTenants` 将 Kubernetes 命名空间映射到工作区 ID。遵循[命名空间分配流程](../setup/installation.md#add-an-execution-namespace-for-another-workspace)，保留当前映射并核对渲染后的 RoleBinding。 |
| Console 访问 | `adminapi.service` 选择暴露方式。`adminapi.ingress` 使用已有控制器，并可选用已有 TLS Secret。配置精确的外部 Console origin。 |
| 运行时日志 | 归档存储、采集器暂存限制、内部 TLS 和网络策略需要按安装环境准备。参见[执行日志](../execution-logs.md)。 |
| 资源 | 组件资源请求和限制独立于工作负载容器所接受的资源配置。 |

使用 Bash 和 Helm 4，在准备安装的源码检出目录根部运行以下命令。按提示输入已准备的 values 文件路径，以及安装计划中的 Helm 发行实例名称和命名空间。对于已有安装，使用安装记录中的名称。[安装前提条件](../setup/prerequisites.md)和[安装流程](../setup/installation.md)说明如何准备这些输入。渲染结果可能包含 TLS 私钥，命令会将其保存到仅当前用户可读写的文件。

```bash
bash -e <<'BASH'
IFS= read -r -p 'Installation values file: ' values_file </dev/tty
if [[ ! -f "$values_file" || ! -r "$values_file" ]]; then
  printf '%s\n' 'Enter the path to a readable values file.' >&2
  exit 1
fi
IFS= read -r -p 'Helm release name: ' release_name </dev/tty
IFS= read -r -p 'Release namespace: ' release_namespace </dev/tty
if [[ ! $release_name =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?$ ||
      ! $release_namespace =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?$ ]]; then
  printf '%s\n' 'Enter a valid release name and namespace.' >&2
  exit 1
fi

helm lint ./charts/orbitjob --namespace "$release_namespace" -f "$values_file"
rendered_manifest=$(mktemp "${TMPDIR:-/tmp}/orbitjob-rendered.XXXXXXXX")
helm template "$release_name" ./charts/orbitjob \
  --namespace "$release_namespace" -f "$values_file" > "$rendered_manifest"
printf 'Rendered manifests: %s\n' "$rendered_manifest"
BASH
```

渲染不能证明 Secret 可用、存储已分配、网络策略已执行或数据库已连通。相应检查参见[安装流程](../setup/installation.md)。

## 数据库环境变量解析

每行使用第一个非空变量。DSN 必须标识该组件使用的角色；多个组件共用回退变量，并不意味着应用可以使用所有者连接。

| 进程 | 解析顺序 |
| --- | --- |
| Admin API | `ADMIN_DSN`，然后是 `DATABASE_DSN` |
| Operator | `OPERATOR_DSN`，然后是 `RUNTIME_DSN`，再是 `DATABASE_DSN` |
| Scheduler | `RUNTIME_DSN`，然后是 `SCHEDULER_DSN`，再是 `DATABASE_DSN` |
| 日志归档 | 必须提供 `RUNTIME_DSN` |
| 迁移器 | `MIGRATION_MODE=owner-init` 使用所有者初始化输入；`migrate` 需要 `MIGRATOR_DSN`。角色和校验和输入通道约束参见数据库指南。 |

在 Helm 之外运行组件时，使用[环境变量参考](../../deploy/env/)。本地 Admin API 和 Scheduler 进程可以从工作目录或父目录加载 `.env`；其他名称的文件不会自动加载。日志归档组件读取 Helm 或 Pod 提供的进程环境，不加载 `.env`。直接运行生产进程时，通过进程环境提供为该安装生成的配置值。这些参考文件列出可用变量，不会创建凭据或选择数据库 TLS 设置。[数据库配置解析器](../../internal/platform/config/)按上表选择角色和 DSN。

## API 与浏览器设置

| 变量 | 行为 |
| --- | --- |
| `PORT` | Admin HTTP 端口；为空时默认为 `8080`。 |
| `CONSOLE_PUBLIC_ORIGIN` | 精确的浏览器 origin，包含非默认端口；生产会话应使用 HTTPS。代理头不会重新定义该值。 |
| `CONSOLE_ALLOW_INSECURE_LOCALHOST` | 显式允许本地开发使用 HTTP 回环会话；不允许公开 HTTP origin。 |
| `CONSOLE_RECOVERY_CONTACT` | 未登录状态下的密码恢复页面可选的公开 HTTPS 支持页面或单个 `mailto:` 地址。Helm 从 `adminapi.console.recoveryContact` 设置该值。 |
| `OPERATOR_NAMESPACE_TENANTS` | Operator 和额外 Admin 路由使用的显式命名空间与租户映射。 |
| `OPERATOR_TASK_SERVICE_ACCOUNT` | 各映射执行命名空间中新建任务 Pod 使用的 ServiceAccount。未设置时默认为 `orbitjob-task`；显式空值或无效名称会阻止 Operator 启动。Helm 根据 `taskNamespace.serviceAccountName` 设置该值，并在各映射命名空间创建账户。独立运行的 Operator 在接收工作前需要预先创建这些账户。任务 Pod 不会自动挂载 API 令牌。 |
| `LOG_ARCHIVE_URL` | 内部归档端点。Admin 读取方使用挂载的读取方证书、密钥和 CA。 |
| `IMAGE_APPROVED_REGISTRIES` | 额外允许的 OCI 镜像仓库主机，以逗号分隔，可包含端口。Admin 镜像解析器默认允许 Docker Hub 和 GHCR。每项填写主机，不填写 URL 或仓库路径；标签解析使用 HTTPS，且只连接公开地址。 |
| `IMAGE_PRIVATE_REGISTRIES` | Admin 镜像解析器可以连接其私有地址或共享网络地址的 OCI 镜像仓库主机，以逗号分隔。这些主机同时被加入允许解析的列表。回环、链路本地和其他非全局单播地址仍被阻止。这是安装配置，不接受 API 调用方通过请求字段指定。 |

### HTTP 限流

Chart 根据 `adminapi.rateLimits` 设置环境变量。变量为空或值无效（包括小于 1）时，进程使用回退值。每个值同时决定令牌补充速率（请求数/秒）和突发容量。

| 请求类别 | Helm 配置项 | 环境变量 | Helm 默认值 | 进程回退值 |
| --- | --- | --- | --- | --- |
| 读取 | `readRPS` | `RATELIMIT_READ_RPS` | 100 | 100 |
| 通用写入，包括 Function 调用和 Workflow 变更 | `writeRPS` | `RATELIMIT_WRITE_RPS` | 100 | 10 |
| 作业触发和实例取消 | `triggerRPS` | `RATELIMIT_TRIGGER_RPS` | 10 | 5 |

每个 Admin API 进程按认证凭据所属的租户维护各类令牌桶。平台 key 不绑定租户，在每类请求中共用未绑定租户的令牌桶。以上值用于限制 HTTP 请求。客户端如何处理 `429`，见[调用 API](../tasks/call-api.md#handle-failures)。

## Operator 与归档设置

Operator 默认调度间隔为五秒（`OPERATOR_SCHEDULE_INTERVAL_SEC`），保留处理间隔为五分钟（`OPERATOR_RETENTION_INTERVAL_MIN`），健康端口为 `8082`（`OPERATOR_HEALTH_PORT`）。Scheduler 健康端口默认为 `6060`（`SCHEDULER_HEALTH_PORT`）。这些设置不构成调度延迟或可用性保证。

归档将数据保存在 `LOG_DIRECTORY` 下，默认目录为 `/data`。字节限制使用 `LOG_TOTAL_BYTES`、`LOG_RUN_BYTES`、`LOG_HEAD_BYTES`、`LOG_WORKFLOW_BYTES`、`LOG_TENANT_BYTES`、`LOG_DECLARED_BYTES` 和 `LOG_RESERVE_BYTES`。更改前应阅读[归档容量参考](../execution-logs.md)；降低配置预算不会释放文件系统空间，也不能安全丢弃受保护证据。

## CLI 连接设置

`--api-url` 覆盖 `ORBITJOB_API_URL`，后者覆盖 `ORBITJOB_API`；回退值为 `http://localhost:8080`。两个环境变量都是 URL。`--api-key` 覆盖 `ORBITJOB_API_KEY`。命令、输出和退出行为参见 [CLI 参考](../cli.md)。不要将凭据放入源码文件、终端录制或文档站点输入。
