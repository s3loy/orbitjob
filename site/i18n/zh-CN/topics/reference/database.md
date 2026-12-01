# 数据库配置

请先准备数据库，再[安装 Helm Chart](setup/installation.md)。同一个 PostgreSQL 数据库存储定义、执行元数据、账户、授权和审计历史。维护数据库结构、运行 Admin API 和运行其他运行时组件分别使用不同的凭据。日志归档将执行输出和生命周期事件的正文保存在专用 PVC 上。

在贡献者使用的本地 kind 环境中，`make kind-db` 会准备数据库和 Kubernetes Secret。命令使用的固定凭据仅适用于该本地环境。使用外部数据库时，按下文配置角色和凭据。

## 数据库角色与管理员访问

准备一个已有数据库，以及具备 `LOGIN`、`CREATEROLE`、数据库所有权和在 `public` 中安装 `pgcrypto` 权限的引导账户。本地 PostgreSQL 17 镜像允许数据库所有者在没有超级用户权限的情况下安装该受信任扩展。外部服务可能对扩展或模式施加其他限制；设置前应验证这些限制。

对于已有的 OrbitJob 角色，请参阅[外部数据库交接](#prepare-an-external-database-handoff)。数据库管理员必须纠正非预期的 `SUPERUSER`、`BYPASSRLS`、`CREATEROLE`、`INHERIT` 或 `LOGIN` 属性，才能继续初始化角色。

所有者初始化会创建以下身份：

| 角色 | 允许登录 | 用途 |
|---|---|---|
| `orbitjob_table_owner` | 否 | 拥有模式对象；迁移器切换为该角色 |
| `orbitjob_migrator` | 是 | 执行 `SET ROLE orbitjob_table_owner` 后按顺序运行迁移 |
| `orbitjob_admin` | 是 | Admin 应用存储和获准使用的身份函数 |
| `orbitjob_runtime` | 是 | Operator、Scheduler、准入和归档存储 |
| `orbitjob_operator` | 否 | 已有模式权限身份；不是连接用户 |
| `orbitjob_owner` | 否 | 已有模式身份；不是维护登录账户 |
| `orbitjob_reader` | 否 | 已有模式身份；不是已签发的只读登录账户 |

受管角色不具备超级用户、绕过 RLS、创建角色或继承角色的权限。仅迁移器拥有表所有者角色的成员资格。应用进程不会获得引导 DSN。Kubernetes 钩子 Job 使用引导账户设置角色，并使用迁移器修改模式。应保留引导账户供后续 owner-init 钩子使用，并将其凭据的使用范围限制在安装管理。

PostgreSQL 角色属于整个服务器，这些角色名称固定不变。同一服务器上两个数据库分别生成的安装密码可能改变另一安装使用的凭据。应使用专用服务器，或使用经过管理员审查的共享角色凭据方案；仅使用不同数据库名称无法隔离角色设置或轮换。

租户查询使用事务局部的 `app.tenant_id` 和行级安全（RLS）。使用应用登录账户但未设置租户上下文的普通 SELECT 可能不返回任何行。不能据此判定安装没有数据。跨租户维护需要得到明确授权的维护身份。

## 选择数据库模式

`bundled` 和 `external` 选项用于配置凭据；两者都不会通过 Helm 安装 PostgreSQL 服务器。

| 模式 | 初始设置行为 | 服务器准备 |
|---|---|---|
| `bundled` | 不连接 PostgreSQL，直接生成安装状态 | 管理员单独提供服务器 |
| `external` | 创建或验证角色，应用生成的密码并检查每个登录账户 | 管理员或外部服务提供服务器 |

两种模式默认都会写入 `.runtime/database.json` 和 `.runtime/database.env`。这些文件包含凭据，以 `0600` 模式创建，并由 Git 忽略。其所在目录也以私有权限创建。应将这两个文件的受保护备份与安装记录一并保留。

使用发行包安装时，请继续使用[安装指南](setup/installation.md#use-a-packaged-release)中选定并验证的 `ORBITJOB_CONFIGURE` 二进制文件。使用源码安装时，请取消设置 `ORBITJOB_CONFIGURE`，并在所选源码的根目录执行配置命令。

已有状态文件优先于新的连接选项。重复执行配置时，工具加载该文件并更新环境变量文件，不轮换凭据。提供预期数据库和登录角色选项时，外部数据库配置会在更新环境变量文件前检查已保存的连接。其他配置调用仅使用已保存的配置更新该文件。

`--reconfigure` 会替换 bundled 状态并生成新的角色密码；它本身不会改变在线数据库密码。external 模式拒绝该选项。删除状态或针对新端点重新运行设置，不等于数据库迁移或协调完成的凭据轮换。

## Bundled PostgreSQL

使用这些生成值前，应先准备服务器和数据库。默认端点为 `postgres://pg:5432/orbitjob?sslmode=disable`，默认引导用户名为 `orbitjob`。应提供符合实际网络的端点，并在需要时使用经过验证的 TLS 设置。

在交互式 Bash 终端中完整粘贴命令块。按提示输入实际的集群内端点和已有服务器所有者密码。终端不会回显密码。

```bash
(
  set -e
  printf '%s' 'In-cluster PostgreSQL endpoint without credentials: ' >&2
  IFS= read -r BUNDLED_ENDPOINT || exit 1
  printf '%s' 'Existing PostgreSQL owner password: ' >&2
  IFS= read -r -s PG_PASSWORD || exit 1
  printf '\n' >&2
  [[ -n $BUNDLED_ENDPOINT && -n $PG_PASSWORD ]] || exit 1
  export PG_PASSWORD
  configure=(go run ./cmd/configure)
  if [[ -n ${ORBITJOB_CONFIGURE:-} ]]; then
    configure=("$ORBITJOB_CONFIGURE")
  fi
  "${configure[@]}" setup --mode bundled --bundled-endpoint "$BUNDLED_ENDPOINT"
) </dev/tty
```

此命令不会测试连通性、创建角色或应用迁移。安装 Secret 创建后，Chart 钩子才会执行这些操作。如果服务器、引导账户或集群内端点不可用，不要继续。

## 外部 PostgreSQL

使用包含数据库名称、用户名和非空密码的 PostgreSQL URI。手工编写 URI 时，应对保留字符进行百分号编码。`configure` 在派生角色 DSN 时保留连接和 TLS 查询参数，并移除登录覆盖参数 `user`、`password`、`passfile`、`service` 和 `servicefile`。生成的用户名和密码按 URL 规则编码。

在 Bash 中新建私有 DSN 文件。从配置到清理均使用此终端，本次安装只创建一次文件。

```bash
umask 077
BOOTSTRAP_DSN_FILE="$(mktemp "${TMPDIR:-/tmp}/orbitjob-bootstrap-dsn.XXXXXXXX")"
```

按以下格式准备实际连接 URI：

```text
postgres://dbadmin:PERCENT_ENCODED_PASSWORD@db.example.com:5432/orbitjob?sslmode=verify-full
```

完整粘贴下方命令，然后在提示中输入 URI。终端不会回显输入内容。Shell 会将其写入刚创建的私有文件。

```bash
(
  set -e
  umask 077
  [[ -f "${BOOTSTRAP_DSN_FILE:?Create the private DSN file first}" && ! -L "$BOOTSTRAP_DSN_FILE" ]] || exit 1
  printf '%s' 'Bootstrap PostgreSQL URI: ' >&2
  IFS= read -r -s BOOTSTRAP_URI || exit 1
  printf '\n' >&2
  [[ -n $BOOTSTRAP_URI ]] || exit 1
  printf '%s\n' "$BOOTSTRAP_URI" > "$BOOTSTRAP_DSN_FILE"
) </dev/tty
```

### 准备外部数据库交接

数据库管理员应独立提供服务地址、数据库名称和引导登录角色，不要仅依赖私有连接 URI。为引导登录角色授予 `LOGIN`、`CREATEROLE`、必要的数据库所有权和扩展权限。安装人员即可使用该角色执行配置，无需超级用户凭据。引导登录角色与配置工具创建的受管登录角色应相互独立。

复用已有 OrbitJob 角色的服务器前，应确认这些角色属于当前安装环境。具有 `CREATEROLE` 的引导登录角色还需要有效的 `ADMIN OPTION`，才能设置已有 `orbitjob_migrator`、`orbitjob_admin` 和 `orbitjob_runtime` 角色的密码。如果 `orbitjob_table_owner` 已存在，引导登录角色还必须能够将该角色的成员资格授予 `orbitjob_migrator`。此权限要求直接或通过继承的成员资格持有 `ADMIN OPTION`。

在 PostgreSQL 17 中，数据库管理员可以为指定受管角色授予所需权限。将 `orbitjob_installer` 替换为当前安装的引导登录角色。仅对预检指出且已确认属于当前安装环境的角色执行相应授权。

```sql
GRANT orbitjob_runtime TO orbitjob_installer
  WITH ADMIN TRUE, INHERIT FALSE, SET FALSE;
GRANT orbitjob_table_owner TO orbitjob_installer
  WITH ADMIN TRUE, INHERIT FALSE, SET FALSE;
```

这些授权使引导登录角色能够管理相关角色，同时对其成员资格禁用 `INHERIT` 和 `SET`。请检查其他已有成员资格。全新安装可以在专用 PostgreSQL 服务器中由引导登录角色创建受管角色。

### 配置前确认外部数据库

从数据库管理员提供的交接记录中获取预期的 PostgreSQL 服务地址、数据库名称和引导登录角色。将 URI 中的地址与该记录核对，并将记录中的预期数据库和登录角色作为独立输入执行只读检查。保留当前终端以继续配置。

```bash
configure=(go run ./cmd/configure)
if [[ -n ${ORBITJOB_CONFIGURE:-} ]]; then
  configure=("$ORBITJOB_CONFIGURE")
fi
unset EXPECTED_DATABASE EXPECTED_DATABASE_USER
IFS= read -r -p 'Database name from the handoff: ' EXPECTED_DATABASE &&
  IFS= read -r -p 'Bootstrap login from the handoff: ' EXPECTED_DATABASE_USER &&
  "${configure[@]}" setup --mode external --check-only \
    --database-dsn-file "${BOOTSTRAP_DSN_FILE:?Create the private DSN file first}" \
    --expect-database "${EXPECTED_DATABASE:?Enter the expected database}" \
    --expect-user "${EXPECTED_DATABASE_USER:?Enter the expected login}"
```

该检查根据交接记录核对实际连接的数据库和当前登录角色，并验证 `CREATEROLE` 及数据库所有者权限。消息 `PostgreSQL checked administration of existing OrbitJob login roles and table owner.` 表明检查已覆盖设置已有受管登录角色密码以及授予已有表所有者角色成员资格的权限。如果未显示此消息，请在首次配置前由数据库管理员确认两项权限。检查还分别报告服务器会话的 TLS 状态和客户端证书验证策略。TCP 连接应使用 `sslmode=verify-full`，以要求验证证书链和主机名。执行配置前，请与数据库管理员解决不一致之处。该检查不会修改角色或本地输出文件。角色属性、其他角色授权、扩展策略和迁移执行仍需分别验证。

如果工作站使用 `PGSSLMODE` 或 `PGSSLROOTCERT`，请在私有 URI 中提供所需的非空 `sslmode` 和 `sslrootcert` 值。角色 DSN 会保留 URI 选项，但工作站的环境变量不会随配置分发。首次配置或只读检查时，工具会拒绝不会保留在生成配置中的继承值。如果获准使用的 URI 已有相应默认值，请清除继承的覆盖项。即使工作站连接已验证 TLS，也仍须为其[运行时使用方](#tls-files)提供相同的信任配置。

只读检查成功后，使用相同的预期值执行配置。使用同时支持两类检查的工具时，首次配置在修改 PostgreSQL 前会再次检查连接和角色管理权限。

```bash
"${configure[@]}" setup --mode external \
  --database-dsn-file "${BOOTSTRAP_DSN_FILE:?Create the private DSN file first}" \
  --expect-database "${EXPECTED_DATABASE:?Enter the expected database}" \
  --expect-user "${EXPECTED_DATABASE_USER:?Enter the expected login}" \
  --state .runtime/database.json \
  --runtime-env .runtime/database.env
```

输入必须是普通私有文件，不得向所属组或其他用户授予权限。首次配置外部数据库时，工具使用五秒超时检查连接，初始化角色和密码，然后分别以迁移角色、管理角色和运行时角色检查登录连接。它不会执行编号迁移或创建 Default 工作区。若配置失败，请保留文件并检查错误后再重试。如果状态文件已经写入，请使用相同路径重新执行配置命令以更新环境变量文件。如果未写入状态文件，请让数据库管理员检查哪些角色或密码已发生变更。重新尝试首次配置会生成新的角色密码。确认这些角色属于当前安装环境并纠正错误后，再使用原输入文件重新配置。

配置机器上的端口转发地址不能由集群 Pod 访问。应配置所有使用方均可访问的 DNS 端点，或参照 kind 辅助工具，通过经过审查的端点替换生成单独的集群内 Secret。替换地址时必须保留预期数据库、TLS 身份和凭据映射。

### TLS 文件

DSN 可以包含 `sslrootcert`、`sslcert` 或 `sslkey`。每个引用路径在所有使用方的环境中都必须可读。宿主机文件不会自动出现在 Pod 中。当前 Chart 未提供通用的数据库 TLS 卷挂载配置。当需要私有 CA 或客户端证书文件时，请为 owner-init、migrate、bootstrap 以及所有应用使用方提供持续维护的定制配置。安装前确认渲染出的 Pod 均获得相应文件。不得通过降低 `sslmode` 的校验要求来规避缺失的信任配置。

### 创建安装 Secret

首次安装时，按[安装流程](setup/installation.md#prepare-namespaces-and-database-credentials)
创建发行实例命名空间。选择该上下文和命名空间，并输入 Chart values 中配置的 Secret 名称。
默认 Secret 名称为 `orbitjob-database`。

```bash
unset DATABASE_CONTEXT DATABASE_NAMESPACE DATABASE_SECRET_NAME
if {
  kubectl config get-contexts -o name &&
  printf '%s' 'Intended Kubernetes context: ' >&2 &&
  IFS= read -r DATABASE_CONTEXT &&
    [[ -n $DATABASE_CONTEXT ]] &&
  printf '%s' 'Release namespace: ' >&2 &&
  IFS= read -r DATABASE_NAMESPACE &&
    [[ $DATABASE_NAMESPACE =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?$ ]] &&
  printf '%s' 'Database Secret name from the reviewed chart values: ' >&2 &&
  IFS= read -r DATABASE_SECRET_NAME &&
    [[ $DATABASE_SECRET_NAME =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]] &&
  kubectl --context "$DATABASE_CONTEXT" get namespace "$DATABASE_NAMESPACE"
} </dev/tty; then
  export DATABASE_CONTEXT DATABASE_NAMESPACE DATABASE_SECRET_NAME
else
  unset DATABASE_CONTEXT DATABASE_NAMESPACE DATABASE_SECRET_NAME
  printf 'Select a reachable context and an existing release namespace first.\n' >&2
  false
fi
```

以下命令创建私有临时清单，不会将凭据放入命令参数。它需要 Bash、Python 3、OpenSSL 和 kubectl。命令拒绝覆盖已有 Secret：

```bash
(
  set -euo pipefail
  umask 077
  set -a
  . .runtime/database.env
  set +a
  : "${DATABASE_CONTEXT:?Select the release context first}"
  : "${DATABASE_NAMESPACE:?Select the release namespace first}"
  : "${DATABASE_SECRET_NAME:?Set the Secret name first}"
  INSTALL_BOOTSTRAP_KEY="otj_$(openssl rand -hex 24)"
  export INSTALL_BOOTSTRAP_KEY
  manifest="$(mktemp "${TMPDIR:-/tmp}/orbitjob-database-secret.XXXXXX")"
  trap 'rm -f "$manifest"' EXIT
  python3 >"$manifest" <<'PY'
import json
import os
import sys

fields = {
    "bootstrap-owner-dsn": "BOOTSTRAP_OWNER_DSN",
    "migrator-dsn": "MIGRATOR_DSN",
    "admin-dsn": "ADMIN_DSN",
    "runtime-dsn": "RUNTIME_DSN",
    "migrator-password": "MIGRATOR_PASSWORD",
    "admin-password": "ADMIN_PASSWORD",
    "runtime-password": "RUNTIME_PASSWORD",
    "bootstrap-api-key": "INSTALL_BOOTSTRAP_KEY",
}
values = {key: os.environ[variable] for key, variable in fields.items()}
if not all(values.values()):
    raise SystemExit("a required database Secret value is empty")
json.dump({
    "apiVersion": "v1",
    "kind": "Secret",
    "metadata": {
        "name": os.environ["DATABASE_SECRET_NAME"],
        "namespace": os.environ["DATABASE_NAMESPACE"],
    },
    "type": "Opaque",
    "stringData": values,
}, sys.stdout)
PY
  kubectl --context "$DATABASE_CONTEXT" create -f "$manifest"
)
```

该 Secret 包含四个角色 DSN、三个角色密码和初始 API key。`database.secretName` 和 `database.keys` 用于自定义映射；自定义时应同时更新所有字段。副本共享这份安装配置，但这并不能证明具备高可用性。

此流程仅适用于首次安装。不要为已初始化的数据库生成新的引导 API key。Bootstrap 会将 API key 身份提交到 PostgreSQL，并将其交付到另一个固定名称为 `bootstrap-api-key`、键为 `api-key` 的 Secret。已有交付 Secret 发生冲突属于错误，不能据此替换数据库 API key。`bootstrap.secretName` 已弃用且会被忽略。

核对安装状态并妥善保存备份后，在创建临时 DSN 文件的终端中删除该文件。

```bash
rm -f -- "${BOOTSTRAP_DSN_FILE:?}"
unset BOOTSTRAP_DSN_FILE
```

确保生成的状态文件、集群中的 Secret 和 PostgreSQL 角色密码保持一致。

## 迁移执行与兼容性

Chart 在安装或升级前，先以钩子权重 `-30` 运行 owner-init，再以 `-20` 运行 migrate。应用 bootstrap 在安装或升级后以权重 `-10` 运行。钩子完成与工作负载就绪是不同状态。

迁移器需要 `MIGRATION_MODE=migrate`、`MIGRATOR_DSN` 和迁移目录。它获取安装级建议锁，验证已记录的文件校验和，并在独立事务中应用每个尚未应用的 `.up.sql`。后续迁移失败时，之前成功的迁移仍保持已提交。部分历史变更存在以 `.down.sql` 结尾的 SQL 文件，但部署迁移器不提供 down 操作。`MIGRATIONS_BASELINE_VERSION` 会被拒绝。

使用获得授权的维护连接检查完整台账：

```sql
SELECT version, name, checksum, applied_at
FROM schema_migrations ORDER BY version;
```

当前源码的迁移链从 `0001_baseline` 到 `0033_workspace_administrator_handoff`。除了最大版本号，还应验证文件身份及顺序。已发布迁移的字节内容（包括注释）及记录的校验和必须保持不变。

升级前，使用[候选迁移检查](operations/upgrading.md#validate-candidate-database-migrations)将此台账与候选 Chart 挂载的 SQL 字节内容进行比较。

### 保留迁移输入通道

Chart 使用 YAML `|-` 将 SQL 打包进 ConfigMap，这会移除末尾的换行字节。迁移器对挂载文件中读取的字节计算哈希。因此，通过 Helm 初始化的数据库与通过原始文件系统初始化的数据库，可能为相同 SQL 语句记录不同校验和。

安装实例应继续使用初始化迁移台账时的输入通道。对于 Chart 安装，应保留并验证 Helm 挂载的 ConfigMap 表示形式。对于原始文件系统安装，应保留最初的原始输入。未经单独审查的兼容性流程，不要对 Helm 初始化的安装运行 `make migrate-up`。为匹配校验和而恢复末尾换行、编辑 `schema_migrations` 或修改历史 SQL，会失去兼容性检查的保护。

<a id="consolidated-local-development-lineage"></a>

### 已有开发迁移链

如果数据库将版本 7 记录为 `storage_integrity`，它属于较早的纯后端开发迁移链。当前版本 7 是 `platform_key_documents`；校验和验证必须拒绝这种不匹配。保留其数据和回执。仅可重建可丢弃数据库；需要保留的数据必须有经过审查的导出恢复或迁移方案。不要应用两个版本 7 文件，也不要清空台账使其看似已更新。

### 写入方切换

对于需要保留的安装，应在应用新 CRD 和迁移前[停止提交并排空](operations/upgrading.md#stop-submissions-and-drain)。停止旧版 Admin API 发布方、Operator 和其他不兼容写入方，确认它们已终止，执行迁移，然后仅启动兼容镜像。Helm pre-upgrade 钩子不会停止旧 Deployment。

应保留以下兼容性约束：

- 迁移 0012 在切换时确认已有终态结果，以保留其统计数据。自动恢复适用于之后产生的终态结果。每次运行的 SLI 去重事实会在运行历史清理后保留；显式执行 SLI 或租户维护时，必须按要求的顺序删除其依赖事实。
- 迁移 0013 及后续执行处理保留原始 JobRun/Job 身份、执行不确定性和持久停止证据。`ExecutionUnknown` 和 `CancelUnknown` 属于未解决状态。API 对象缺失或等待时间已过，均不构成重试、确定终态结果或释放并发占用的依据。
- 完整摘要运行地址需要兼容的发布方。已有匹配历史资源无需批量重命名即可继续读取。应使用返回的 Kubernetes 地址，不要自行重建缩短的后缀。
- 推进 Attempt 或清理前，必须提交保留的 Pod 证据和待完成释放进度。在证据保留 finalizer 安全释放前，应保持 PostgreSQL 和兼容 Operator 可用。遵循[升级与卸载排空流程](operations/upgrading.md#stop-submissions-and-drain)。

迁移 0012 前，使用维护身份检查跨租户 SLO 引用：

```sql
SELECT s.id AS slo_id, s.tenant_id AS slo_tenant, i.tenant_id AS sli_tenant
FROM slos s JOIN slis i ON i.id = s.sli_id
WHERE s.tenant_id <> i.tenant_id;
```

迁移前应解决查询返回的所有权不一致。新的外键会拒绝这种情况；迁移不会重新分配或删除这些行。

## 模式权限与账户变更

迁移 0012 撤销应用对审计父表及已有分区的 `UPDATE`、`DELETE` 和 `TRUNCATE` 权限。新分区必须保留应用只能追加的边界。离线维护审计保留数据时，应使用获得授权的表所有者维护身份。

迁移 0014 增加受 RLS 保护的执行日志目录。Runtime 可以管理其中的记录；Admin 可以读取记录，并且仅能更新 `cleanup_requested_at` 以执行带审计的清理。输出仍保存在单独的归档 PVC 上。目录存储和身份准入分别具有独立容量限制；参见[执行日志](execution-logs.md)。

受限的 SECURITY DEFINER 函数仅向 Admin 提供所需的读取与身份操作接口，同时保留租户表 RLS：

| 迁移 | 行为 |
|---|---|
| 0007 | 为已认证密钥提供平台 API key 预设文档和获准的预设边界；不认证调用方，也不返回租户策略 |
| 0011 | 工作区元数据目录使用应用已授权的租户范围，并在分页前进行字面搜索 |
| 0027 | 提供固定的身份操作集合，涵盖账户、成员资格、会话、能力凭据和安装审计 |

这些函数由 `orbitjob_table_owner` 拥有，固定 `search_path`，并且不向 runtime、operator 或 PUBLIC 授予这些特权接口的访问权限。平台策略读取方保留显式 Deny 和权限边界交集；选定租户不会解析平台预设的 `self` 范围。

迁移 0008 和 0009 增加 Function 创建回执和 Workflow 调度元数据。应先应用迁移，再部署相应读写方。命名内置预设增加操作时，已有自定义策略文档不会随之扩展。历史 Workflow 计划时间仍为 NULL；被拒绝的行必须包含原因，已记录来源 UID 继续保持唯一性。

迁移 0027 添加个人 Console 账户，不会将 API 密钥转换为用户或成员资格。已有 API 密钥继续使用 bcrypt 认证并服务于脚本，但不能用于登录 Console。请部署对应的 Admin 镜像，配置 HTTPS 或显式的回环开发模式。如果升级后的数据库没有个人账户，请按[手动初始化](accounts.md#manual-initialization)操作。初始化需要处于活动状态的 Default 工作区。配置过程会原子地消费一次性凭据，并记录管理员、明确的工作区所有权和永久认领标记。丢失管理权限时，应使用[运维人员恢复](accounts.md#recover-installation-administration)，而非删除账户或清除该标记。

迁移 0028 将分区父表及其已有分区中的 `audit_events.resource_id` 扩展为 `TEXT`。定义检查与保存流程的审计事件保留完整的 `namespace/name`；合法 Kubernetes 身份可能超过原先 64 字符列的限制。已有行、资源索引、租户策略和应用权限均予以保留。应由拥有表所有权的迁移器应用此迁移，再部署匹配的应用。已有审计分区必须保留该所有权。遵循上述写入方切换和输入通道规则；旧安装在迁移前仍可能拒绝较长身份。一旦记录了较长标识符，恢复为 64 字符列就需要另行审查数据处理方案。

迁移 0029 新增三项内置工作区策略，分别用于审查执行、操作工作负载和编写工作负载。工作区邀请及成员权限变更可以选择这些策略。已有策略文档和成员授权的标识及内容保持不变。

## 进程配置

受控启动程序可以加载生成的文件：

```bash
set -a
. .runtime/database.env
set +a
```

| 使用方 | DSN 选择 |
|---|---|
| Admin API | `ADMIN_DSN`，然后是旧版 `DATABASE_DSN` |
| Scheduler | `RUNTIME_DSN`，然后是旧版 `SCHEDULER_DSN`，再是 `DATABASE_DSN` |
| Operator | `OPERATOR_DSN`，然后是 `RUNTIME_DSN`，再是旧版 `DATABASE_DSN` |
| 日志归档和准入 | `RUNTIME_DSN` |
| Bootstrap | `ADMIN_DSN`，然后是旧版 `DATABASE_DSN`；也接受位置参数 DSN |
| Owner-init | `BOOTSTRAP_OWNER_DSN` 和三个角色密码变量 |
| Migrate | `MIGRATOR_DSN` |

新部署应使用主要变量。Dispatcher 和 worker DSN 变量不再配置任何组件。应用入口不会加载生成的 JSON 来代替环境配置。Admin、Operator 和归档需要集群内 Kubernetes 配置；原生二进制文件和主机 kubeconfig 不会自动提供该环境。

## 轮换、端点变更与恢复

更新 Secret 不会重启使用方，重启 Pod 也不会轮换 PostgreSQL 密码。轮换必须协调在线角色变更、DSN、密码字段、本地安装状态、钩子和工作负载重启。Chart 不实现这一协议。`make kind-db` 可以在其 Secret 变化后重启本地 Deployment；它是开发辅助工具，不是通用轮换流程。

### 重启使用方前检查候选角色凭据

请在协调安排的维护窗口中操作。PostgreSQL 修改角色密码前建立的连接，可能在旧密码已经无法通过新连接认证后继续工作。因此，在重启将使用拟定 Secret 的组件之前，必须建立新连接进行检查。

根据该安装环境已经审核的配置值，确认目标服务器、数据库、登录角色和 Secret 键映射。例如，默认映射下 Admin API 读取 `admin-dsn`，而 owner-init Hook 读取 `admin-password`。两项值必须来自同一候选配置。对应的其他组合是 `migrator-dsn` 与 `migrator-password`，以及 `runtime-dsn` 与 `runtime-password`。owner-init 能够根据其 Secret 中的密码重设 PostgreSQL 角色密码，即使配对 DSN 已包含更新的密码。

将候选 DSN 的准确值及其配对密码分别放在权限模式为 `0600` 的私有普通文件中。密码文件必须包含 Secret 的原始值，不得附加换行。不要将这两个文件的内容写入终端输出或维护记录。使用提供 `check-role-credential --help` 的发行包二进制文件。此命令仅在包含凭据检查的构建中可用。较早的发行包须先取得包含此命令、版本匹配且经过审核的配置工具，才能执行本流程。

数据库管理员完成协调的密码变更后，在修改线上 Secret、重启使用方或执行 Helm Hook 前运行检查。运行环境必须能够按照候选 DSN 的 TLS 配置连接目标数据库。

```bash
configure=(go run ./cmd/configure)
if [[ -n ${ORBITJOB_CONFIGURE:-} ]]; then
  configure=("$ORBITJOB_CONFIGURE")
fi
"${configure[@]}" check-role-credential \
  --database-dsn-file "${CANDIDATE_ROLE_DSN_FILE:?Set the private candidate DSN file}" \
  --password-file "${CANDIDATE_ROLE_PASSWORD_FILE:?Set the private paired password file}" \
  --expect-database "${EXPECTED_DATABASE:?Enter the expected database}" \
  --expect-user "${EXPECTED_DATABASE_USER:?Enter the expected login role}"
```

该检查比较配对值，并通过新连接确认数据库、登录角色和当前活动角色。发现不匹配或连接失败时，请停止操作。在数据库管理员与安装环境维护人员核对并纠正候选值之前，不得应用候选配置或执行 owner-init。该检查不会修改角色、本地状态或 Secret；它仅观察自身建立的新连接。

重启任何组件前，应确认其已部署的 Secret 名称与键引用和审核过的候选配置一致。协调变更完成后，确认目标工作负载已经重启、达到就绪状态并能通过正常应用入口处理获得授权的请求。记录已经验证的角色、数据库、发行实例和组件。

### 端点变更与恢复

更改端点会改变安装的数据来源。应停止写入方、备份、恢复或迁移数据，并在切换凭据前验证新服务器。在验证新安装的历史、账户、策略、执行证据和归档读取前，保留旧数据库和卷。参见[备份与恢复](operations/backup-and-recovery.md)。

应用回滚必须保留新增的数据库结构、账户、审计记录、去重和不确定性证据。缺少这些约定的旧二进制文件不能作为兼容恢复版本。需要回滚数据库结构时，应恢复协调备份。不要将运行历史 down 文件或编辑迁移台账作为运维回滚流程。

权限、连通性和迁移失败的处理参见[故障排查](operations/troubleshooting.md)。
