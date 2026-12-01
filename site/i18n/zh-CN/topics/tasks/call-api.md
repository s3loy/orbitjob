# 调用 Admin API

使用具名 API key [读取指定 Run](#read-a-run-by-id)进行交接，或[触发 Job](#trigger-one-run)启动新的执行。触发 Job 时，请保存回执，以便响应丢失后定位同一执行。使用新请求键再次触发可能启动第二次 Run。

## 开始前

打开终端前，先准备：

- 安装实例的可信 API 源地址和目标工作区租户 ID。
- 具有所需操作权限的专用 API key。读取 Run 需要 `instance:Get`；完整触发流程需要 `job:List`、`job:Get`、`job:Trigger`、`instance:List` 和 `instance:Get`。Job 和 Instance 路由要求凭据不受资源组限制。
- 交互式 Bash 终端、7.87.0 或更高版本的 `curl`、`uuidgen` 和 `jq`。

如果还没有密钥，请工作区管理员[签发自动化密钥](manage-access.md#issue-an-automation-key)。通过 **Administration → API keys → API connection details** 复制已签发密钥的源地址和工作区 ID。对于租户 key，也可从 `GET /api/v1/identity` 读取其 `tenant_id`。平台 key 必须在下列各 Job 和 Instance 请求中显式选定获授权租户。租户 key 可以发送其自身租户 ID。

除显式配置的回环开发环境外，均使用 HTTPS。源地址仅包含协议、主机和可选端口。
在交互式 Bash 终端中完整粘贴每段命令。提示输入已签发的密钥时，终端不会回显，
也不会将其写入 shell 历史。示例使用 7.87.0 或更高版本的 `curl`
提供 `--url-query` 和 `--fail-with-body`，使用 `uuidgen` 生成幂等键，
并通过 `jq` 处理请求与回执中的字符串。

```bash
unset ORBITJOB_API_URL ORBITJOB_TENANT_ID ORBITJOB_API_KEY
if {
  printf '%s' 'Trusted Admin API origin: ' >&2 &&
  IFS= read -r ORBITJOB_API_URL &&
    [[ $ORBITJOB_API_URL =~ ^https://([a-zA-Z0-9.-]+|\[[0-9a-fA-F:]+\])(:[0-9]+)?$ ||
       $ORBITJOB_API_URL =~ ^http://(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?$ ]] &&
  printf '%s' 'Target workspace tenant ID: ' >&2 &&
  IFS= read -r ORBITJOB_TENANT_ID &&
    [[ $ORBITJOB_TENANT_ID =~ ^[A-Za-z0-9]+$ ]] &&
  printf '%s' 'Issued API key: ' >&2 &&
  IFS= read -r -s ORBITJOB_API_KEY &&
  printf '\n' >&2 &&
    [[ -n $ORBITJOB_API_KEY && $ORBITJOB_API_KEY != *[[:space:]]* ]]
} </dev/tty; then
  export ORBITJOB_API_URL ORBITJOB_TENANT_ID ORBITJOB_API_KEY
else
  unset ORBITJOB_API_URL ORBITJOB_TENANT_ID ORBITJOB_API_KEY
  printf '\nEnter the intended origin, tenant ID and key before continuing.\n' >&2
  false
fi
```

所有连接参数均通过检查后再继续。通过 Authorization 请求头发送密钥。
安装实例的机器可读契约位于 `$ORBITJOB_API_URL/openapi.json`。
源码契约见 [OpenAPI](../../api/openapi.yaml)。

使用无损 JSON 解析保留数字 ID，并遵循每个集合的分页契约。精确 int64 值、标识符类型、时间窗口和追踪诊断请参阅[HTTP 客户端约定](../reference/http-conventions.md)。

## 按 ID 读取 Run

对于只读自动化，从交接记录获取 Console Run 链接及工作区租户 ID。链接路径中的 `/console/runs/{id}` 包含执行台账 ID。申请具有针对该 Run 的 `instance:Get` 权限的 key。调用方需要[保留输出](read-logs.md#read-an-archive-through-the-api)时，应加入针对同一 Run 的 `instance:ReadLogs` 权限。即使 key 无法列出 Job 或 Run，针对指定 Run 的读取仍可能成功。

```bash
(
  set -e
  printf '%s' 'Ledger Run ID: ' >&2
  IFS= read -r RUN_ID || exit 1
  [[ $RUN_ID =~ ^[1-9][0-9]{0,18}$ ]] || { printf 'Enter a positive decimal ID.\n' >&2; exit 1; }
  printf 'Authorization: Bearer %s\n' "${ORBITJOB_API_KEY:?Connect to the API first}" |
    curl --silent --show-error --fail-with-body --header @- \
      --url-query "tenant_id=${ORBITJOB_TENANT_ID:?Select the workspace first}" \
      --write-out '%{stderr}HTTP %{http_code} Retry-After: %header{retry-after}\n' \
      "${ORBITJOB_API_URL:?}/api/v1/instances/$RUN_ID"
) </dev/tty
```

从响应正文读取 Run 阶段及 Attempt 记录。该命令将 HTTP 状态和任何重试延迟写入标准错误输出。遇到临时 `503` 时，如果响应包含 `Retry-After`，应遵循该值并在有限等待时间内重试同一读取操作。向另一调用方交接结果时保留 Run ID。仅 `Succeeded`、`Failed` 和 `Canceled` 确立终态 Run 结果。

## 读取可用作业

使用在目标工作区具有 `job:List` 权限的密钥。此示例每页最多返回 20 个已投影的活动修订版本。如果目标 Job 位于后续页，按集合的分页约定继续读取。

```bash
curl --silent --show-error --fail-with-body \
  -H "Authorization: Bearer ${ORBITJOB_API_KEY:?}" \
  --url-query "tenant_id=${ORBITJOB_TENANT_ID:?}" \
  --url-query 'limit=20' \
  "${ORBITJOB_API_URL:?}/api/v1/jobs"
```

响应的 `items` 是已授权工作区中完成投影的活动作业修订版本。记录目标条目的数字 `id` 和 `source_uid`。列表需要 `job:List`。触发前，使用 `job:Get` 调用 `GET /api/v1/jobs/{id}`，检查该作业的命名空间和执行配置。作业和实例路由要求凭据不受资源组限制。

## 触发一次运行

在本次运行专用的私有工作目录中，输入同一作业列表条目中的精确十进制修订版本 ID
和来源 UID。将 ID 保留为文本。命令用新的请求键保存本次请求，已有请求文件时
会拒绝覆盖。保留该文件供重试使用。

```bash
(
  set -e
  set -C
  umask 077
  printf '%s' 'Active Job revision ID: ' >&2
  IFS= read -r JOB_ID || exit 1
  [[ $JOB_ID =~ ^[1-9][0-9]{0,18}$ ]] || { printf 'Enter a positive decimal ID.\n' >&2; exit 1; }
  printf '%s' 'Job source UID from the same list entry: ' >&2
  IFS= read -r SOURCE_UID || exit 1
  [[ -n $SOURCE_UID ]] || exit 1
  REQUEST_KEY=$(uuidgen) || exit 1
  [[ -n $REQUEST_KEY ]] || exit 1
  jq -n --arg api_url "${ORBITJOB_API_URL:?}" \
    --arg tenant_id "${ORBITJOB_TENANT_ID:?}" \
    --arg job_id "$JOB_ID" --arg source_uid "$SOURCE_UID" \
    --arg request_key "$REQUEST_KEY" \
    '{api_url: $api_url, tenant_id: $tenant_id, job_id: $job_id, source_uid: $source_uid, request_key: $request_key}' \
    > orbitjob-trigger-request.json
) </dev/tty
```

在同一目录中，使用已签发的密钥检查已保存的目标。命令会核对保存的连接是否与
当前连接一致，以及修订版本是否属于所选工作区和来源。输入确认语句前，核对其命名空间、
名称及执行配置。触发需要 `job:Trigger`，请求无需携带请求体。

如果响应丢失，保留原始文件。如果存在回执，则通过该回执继续追踪；否则使用原始请求[恢复触发](#recover-a-trigger-without-its-receipt)。重试活动修订版本时，应返回同一目录，使用相同 API URL、租户和凭据重新连接，再执行此代码块。它发送原始请求键。个人账户会话与 API key 标识不同的认证主体。

如果原始修订版本已失效或暂停，请使用只读恢复请求。在查找较早的 Run 时，保留原始修订版本和请求键。

```bash
(
  set -e
  umask 077
  request_file=orbitjob-trigger-request.json
  jq -e --arg url "${ORBITJOB_API_URL:?}" --arg tenant "${ORBITJOB_TENANT_ID:?}" \
    '.api_url == $url and .tenant_id == $tenant' "$request_file" >/dev/null || exit 1
  JOB_ID=$(jq -er '.job_id | strings | select(test("^[1-9][0-9]{0,18}$"))' "$request_file") || exit 1
  SOURCE_UID=$(jq -er '.source_uid | strings | select(length > 0)' "$request_file") || exit 1
  REQUEST_KEY=$(jq -er '.request_key | strings | select(length > 0)' "$request_file") || exit 1
  api=(curl --silent --show-error --fail-with-body \
    -H "Authorization: Bearer ${ORBITJOB_API_KEY:?Connect to the API first}" \
    --url-query "tenant_id=${ORBITJOB_TENANT_ID:?Select the workspace first}")
  job_url="${ORBITJOB_API_URL:?Connect to the API first}/api/v1/jobs/$JOB_ID"
  job=$("${api[@]}" "$job_url") || exit 1
  if ! jq -e --arg source "$SOURCE_UID" --arg tenant "$ORBITJOB_TENANT_ID" \
    '.source_uid == $source and .tenant_id == $tenant' >/dev/null <<< "$job"; then
    printf 'The revision belongs to a different source or workspace.\n' >&2
    exit 1
  fi
  printf '%s\n' "$job"
  printf 'If the job and workspace match, type "trigger %s": ' "$JOB_ID" >&2
  IFS= read -r CONFIRM || exit 1
  [[ $CONFIRM == "trigger $JOB_ID" ]] || exit 1

  draft=$(mktemp ./orbitjob-trigger-receipt.XXXXXXXX) || exit 1
  trap 'rm -f -- "$draft"' EXIT
  HTTP_STATUS=$("${api[@]}" --output "$draft" --write-out '%{http_code}' \
    -X POST -H "X-OrbitJob-Idempotency-Key: $REQUEST_KEY" "$job_url/trigger") || exit 1
  case "$HTTP_STATUS" in
    200|201) ;;
    *) printf 'Unexpected trigger status: %s\n' "$HTTP_STATUS" >&2; exit 1 ;;
  esac
  jq -es 'length == 1 and (.[0].occurrence_key | type == "string" and length > 0)' \
    "$draft" >/dev/null || exit 1
  mv -f -- "$draft" orbitjob-trigger-receipt.json || exit 1
  cat orbitjob-trigger-receipt.json
) </dev/tty
```

API 创建 JobRun 时返回 201，匹配到已有 JobRun 时返回 200。命令只有在收到这两种状态之一，且响应包含非空触发标识时，才保存回执。下面的 201 响应尚未填写阶段，因为 Operator 还未看到该资源。下一步用回执中的触发标识查找台账 ID 和执行状态。

```json
{
  "namespace": "workloads",
  "name": "invoice-check-fbefe28332774a158c30630eb1249157168bff50a1a705b9b3728b3cd25986ee",
  "occurrence_key": "fbefe28332774a158c30630eb1249157168bff50a1a705b9b3728b3cd25986ee",
  "trigger": "Manual",
  "phase": "",
  "created": true
}
```

API 去除请求键首尾空白，处理后最多接受 128 字节。省略请求键时，每次触发都会获得新的标识。携带请求键时，触发标识受租户、源 UID 和所选修订版本 ID 限定。更改修订版本或请求键可能请求另一次运行。恢复同一请求依赖仍在保留期内的标识记录。

## 观察请求

连接到同一工作区后，在保存了请求和回执的目录中执行下方命令。
它按 `source_uid` 和 `occurrence_key` 的组合精确查询，需要独立的 `instance:List` 权限。

```bash
(
  set -e
  request_file=orbitjob-trigger-request.json
  jq -e --arg url "${ORBITJOB_API_URL:?}" --arg tenant "${ORBITJOB_TENANT_ID:?}" \
    '.api_url == $url and .tenant_id == $tenant' "$request_file" >/dev/null || exit 1
  SOURCE_UID=$(jq -er '.source_uid | strings | select(length > 0)' "$request_file") || exit 1
  OCCURRENCE_KEY=$(jq -er '.occurrence_key | strings | select(length > 0)' orbitjob-trigger-receipt.json) || exit 1
  api=(curl --silent --show-error --fail-with-body \
    -H "Authorization: Bearer ${ORBITJOB_API_KEY:?Connect to the API first}" \
    --url-query "tenant_id=${ORBITJOB_TENANT_ID:?Select the workspace first}")
  "${api[@]}" --url-query "source_uid=$SOURCE_UID" --url-query "occurrence_key=$OCCURRENCE_KEY" \
    "$ORBITJOB_API_URL/api/v1/instances"
)
```

如果列表为空，等待数秒后重复查找。在 Forbid 并发策略下，Operator 可能让该请求等待较早的执行结束，再写入执行台账记录。设置轮询时间限制；未显示匹配项时保留回执。出现匹配项后，使用其准确的执行台账 `id` [读取 Run 和 Attempt](#read-a-run-by-id)。

使用 `POST /api/v1/instances/{id}/cancel` 和 `instance:Cancel` 请求停止，随后继续观察。读取或下载归档需要独立的 `instance:ReadLogs` 操作。请参阅[取消](cancel-a-run.md)和[日志](read-logs.md)。

## 在缺少回执时恢复触发请求

保留 `orbitjob-trigger-request.json` 并使用原始工作区和凭据。对于 OpenAPI 列出 **Recover a retained manual trigger identity** 的安装实例，`GET /api/v1/jobs/{id}/trigger` 接受已保存的修订版本 ID、`source_uid` 和原始 `X-OrbitJob-Idempotency-Key`。该操作要求针对原始 Job 修订版本具有 `job:Trigger` 权限，并在相同认证主体下读取保留的执行台账。它可以识别非活动修订版本。

如果具有请求文件但缺少回执，请从同一私有目录运行此代码块。读取成功后，保存触发标识，以便按[观察请求](#observe-the-request)查找 Run。

```bash
(
  set -e
  umask 077
  request_file=orbitjob-trigger-request.json
  if [[ -e orbitjob-trigger-receipt.json ]]; then
    printf 'The receipt is already present. Continue with Observe the request.\n' >&2
    exit 1
  fi
  jq -e --arg url "${ORBITJOB_API_URL:?}" --arg tenant "${ORBITJOB_TENANT_ID:?}" \
    '.api_url == $url and .tenant_id == $tenant' "$request_file" >/dev/null || exit 1
  JOB_ID=$(jq -er '.job_id | strings | select(test("^[1-9][0-9]{0,18}$"))' "$request_file") || exit 1
  SOURCE_UID=$(jq -er '.source_uid | strings | select(length > 0)' "$request_file") || exit 1
  REQUEST_KEY=$(jq -er '.request_key | strings | select(length > 0)' "$request_file") || exit 1
  draft=$(mktemp ./orbitjob-trigger-lookup.XXXXXXXX) || exit 1
  trap 'rm -f -- "$draft"' EXIT
  HTTP_STATUS=$(curl --silent --show-error --output "$draft" --write-out '%{http_code}' \
    -H "Authorization: Bearer ${ORBITJOB_API_KEY:?Connect to the API first}" \
    -H "X-OrbitJob-Idempotency-Key: $REQUEST_KEY" \
    --url-query "tenant_id=$ORBITJOB_TENANT_ID" --url-query "source_uid=$SOURCE_UID" \
    "$ORBITJOB_API_URL/api/v1/jobs/$JOB_ID/trigger") || exit 1
  case "$HTTP_STATUS" in
    200) ;;
    404) printf 'The original trigger remains unconfirmed. Keep the saved request.\n' >&2; exit 1 ;;
    *) printf 'Trigger recovery returned HTTP %s. Keep the saved request.\n' "$HTTP_STATUS" >&2; exit 1 ;;
  esac
  jq -es --arg source "$SOURCE_UID" \
    'length == 1 and (.[0] | .source_uid == $source and (.occurrence_key | test("^[0-9a-f]{64}$")))' \
    "$draft" >/dev/null || exit 1
  mv -- "$draft" orbitjob-trigger-receipt.json
)
```

HTTP 200 确认执行台账保留了该请求。准入尚未完成或证据已被清理时，可能返回 404。保留该请求，并在有限等待时间内重复读取。如果安装实例没有恢复端点，或读取结果仍未确认，请在请求其他工作前，使用原始标识遵循[不确定触发处理流程](trigger-and-observe.md#recover-an-uncertain-trigger)。

## 读取单个目标的当前预算

从目标的 **SLOs** 地址获取其数值 ID，并获取 API 源地址和工作区 ID。获取具有针对该目标的 `slo:GetBudget` 权限的 key。使用该 key 和所属租户请求 `GET /api/v1/slos/{id}/budget`。记录返回的 `status`、`window_start` 和 `window_end`。`unevaluated` 预算表示该窗口尚无评估结果。

读取目标配置、列出目标以及读取预算历史需要独立授权。

## 处理失败

| 结果 | 客户端操作 |
|---|---|
| 400 或 413 | 重试前修正请求或请求体大小。Admin 请求体限制为 1 MiB。 |
| 401 | 认证被拒绝。获取有效凭据；不要将其解释为工作负载结果。 |
| 403 | 检查精确操作、目标、成员资格、Deny 和边界。重复提交无法解决授权问题。 |
| 404 | 核实目标和范围；当前视图中资源不存在，不能证明工作负载代码从未运行。 |
| 409 | 重新加载当前状态，检查契约中的版本或身份冲突。 |
| 429 | 延长重试间隔并加入随机延迟，限制重试次数或总时长。重试这次触发时，沿用已保存的请求和相同凭据。 |
| 5xx、传输错误或响应丢失 | 保留原始请求。请求新工作前，先观察或核对其结果。 |

认证和权限存储故障可能返回 503，此时当前凭据仍可能有效。响应提供 `Retry-After` 时应遵循。作业触发和实例取消共用专用限流桶。Helm 默认值、进程回退值和突发容量见[HTTP 限流](../reference/configuration.md#http-rate-limits)。

定义保存、Function 创建和带版本更新各有独立身份及并发要求。只有路由定义了核对行为时，才复用完整保留请求。通用 HTTP 重试策略无法安全重放每种修改。请参阅[管理作业](manage-jobs.md)和[Function 与 Workflow](functions-and-workflows.md)。
