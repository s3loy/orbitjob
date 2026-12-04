# 触发并观察运行

触发作业后，OrbitJob 会为所选修订版本返回回执。同一作业存在并发触发请求时，使用回执中的触发标识定位对应的执行。

## 开始前

需要对作业具有 `job:Get`、`job:List` 和 `job:Trigger`。观察需要独立的 `instance:List` 和 `instance:Get` 授权。作业和实例路由要求凭据不受资源组限制。日志还需要 `instance:ReadLogs`。如果必须查看执行结果，应在触发前获取所需访问权限。

作业必须具有已投影的活动修订版本，且不能处于挂起状态。确认其命名空间和可执行配置，尤其是重试安全性和超时。请参阅[执行模型](../concepts/execution-model.md)。

## 使用 Console

1. 打开 **Jobs**，选择 Job 并选择 **Trigger**。核对目标后选择 **Confirm trigger**。
2. 保留回执。打开 **Request details**，记录资源命名空间/名称、**Occurrence**（`occurrence_key`）和 **Intent**（请求键）。
3. 出现 **View run** 时选择该链接。如果从 Job 的 **Runs** 标签页打开记录，将 **Run identity & trigger** 下的 **Occurrence key** 与回执对照。
4. 查看匹配 Run 的阶段及 Attempt。`Succeeded`、`Failed` 和 `Canceled` 为终态结果。如果 Run 仍在等待或结果未知，[继续跟踪已接受的请求](#follow-the-accepted-request)。

发送 Job 触发请求前，Console 会在当前登录及工作区对应的 `sessionStorage` 中保存请求键、来源 UID 和修订版本。在同一浏览器标签页、登录会话和工作区中，已接受回执及未确认请求会跨导航和重新加载保留。重新加载不会发送触发请求。Console 无法验证会话，或无法保存并读回恢复记录时，会阻止新的触发请求。

关闭标签页、清除浏览器存储或重新登录后，这些记录可能无法恢复。执行上述操作前，在浏览器外保留尚未解决的请求键。不同标签页之间不会持续同步这些记录。

在 Run 中，**Run revision** 标识该次执行使用的定义。对于 Job Run，选择 **Recorded Job definition** 检查已保存的镜像、命令、参数、超时、计划，以及已保存的资源请求量和限制量。定义必须仍被保留，且需要对 Run 修订版本具有 `job:Get` 权限。具有访问权限时，**Open current job** 打开活动 Job 定义。使用其配置解释早期 Run 前，请对照修订版本号。

交接指定执行时，将其 **Created** 时间与 Job 的 **Runs** 历史按 UTC 对照。如果证据涉及指定 Attempt，请在选择 **Copy Run link** 前先选中该 Attempt。链接保留工作区、Run ID 及所选 Attempt。当前位于其他工作区的接收方，应先确认对链接工作区执行 **Open**，Console 才会请求 Run。接收方需要该工作区的活动成员身份及读取该 Run 的权限。

如果交接内容包含 Run 编号，选择指定工作区，然后打开 **Runs → Open by Run ID**。按交接记录输入编号，例如 `Run #21`。该操作使用针对指定 Run 的 `instance:Get` 权限，在当前列表阶段及时间筛选条件之外打开执行台账记录。将其修订版本、阶段和 Attempt 与交接内容对照。使用 **Back to Runs** 返回相同的历史筛选条件。

执行台账记录了计划时间时显示 **Scheduled for**。仅凭创建时间戳不能确定 scheduler 原计划何时派发工作。

对于作为 Workflow 步骤启动的 Run，当 **Parent Workflow run** 链接可用时选择该链接，打开已记录的父级 Run 及其固定修订版本。报告批处理结果前，核对父级最终阶段及同级步骤。链接需要针对该修订版本独立的 `workflow:Get` 权限。交接时，向具有两项授权的读取者共享父级 Run 链接及指定子级 Run 链接。

## 跟踪已接受的请求

1. 找不到对应 Run 时，检查工作区、筛选条件和时间范围。历史列表和详情分别需要 `instance:List` 和 `instance:Get`。读取被拒绝时，请工作区管理员确认所需授权。此时，原请求仍然有效。
2. 如果作业使用 Forbid，检查此前的 Run 是否仍在执行或结果仍不确定。已接受的 JobRun 可能仍在等待准入，尚未写入执行台账。保留原回执。自动观察暂停时，选择 **Refresh observation**。浏览器暂停检查期间，服务端仍可继续执行。
3. 出现匹配的 Run 时，打开该记录并核对 Run 阶段及各 Attempt。每次 Attempt 通过一个 Kubernetes Job 派发，该 Job 可以创建多个 Pod。Attempt 时间包含派发及容器准备过程。执行台账中的 Running 阶段可能包含处于 Pending 状态的 Pod。先选择 **Check Pod scheduling**，再选择 **Read logs**，读取当前已核验 Pod 报告的调度条件。
   如果 Run 没有产生命令输出，请在保留的 **Execution logs** 中使用 **Scheduling and preparation** 和 **Exit result** 核查启动或退出证据。对于失败 Run，**Container logs and Job evidence** 打开所选 Attempt 的日志面板。在保留已记录 Kubernetes Job 期间，选择 **Read logs** 核查失败原因；即使 Pod 已移除，该原因仍可能可用。需要时，请向安装实例管理员获取其他 Job 或 Pod 证据。根据终态 Run 阶段确认完成情况。
4. 如果先前执行已结束但仍未出现匹配 Run、Attempt 无法启动或结果仍未知，请向安装实例管理员提供工作区、命名空间/名称、`occurrence_key`、请求时间，以及任何 Run/Attempt ID 或错误。使用[安装故障排查](../operations/troubleshooting.md#a-trigger-was-accepted-but-the-run-is-not-complete)检查同一请求。考虑替代执行前，继续观测该原始请求。返回原工作区可恢复回执观测。退出登录或会话到期会清除保留的回执。

### Attempt 之间的等待

Run 显示 **Retry waiting** 时，已记录一次失败的 Attempt。OrbitJob 尚需确定启动下一次 Attempt，还是以 **Failed** 结束 Run。该阶段不包含重试启动时间。继续观测同一 Run；自动观测暂停时选择 **Refresh**。

如果 **View retained output** 可用，选择该项可在刷新后继续查看同一失败 Attempt。记录多次 Attempt 后，**Inspect attempt** 可选择原始 Attempt。需要停止时，在 Run 中使用 **Request cancel**。请求回执确认请求已被接受；之后出现的 **Canceled** 阶段确认取消。

如果包含先前失败 Attempt 的 Run 在随后记录的 Attempt 中成功，请使用 **Inspect successful Attempt** 核对其结束情况。向下一班次共享所选 Attempt 链接及成功 Attempt 的完成时间。重复工作前，确认成功 Attempt 的实际交付结果，并考虑先前失败 Attempt 可能产生的影响。

## 使用 CLI

按 [CLI 配置](../cli.md#configuration)设置并导出安装实例的 API 地址和专用租户密钥。
命令需要 Bash 及 `uuidgen`。执行以下命令，列出活动修订版本。
增大 `--offset` 可读取更多页。复制目标作业 ID 的全部十进制数字，保留为文本。
输入确认语句前，核对返回的工作区、命名空间、名称、来源 UID 和执行配置。

```bash
orbitjob jobs list --api-url "${ORBITJOB_API_URL:?Set the API address first}" --limit 20 --json
```

```bash
(
  set -e
  : "${ORBITJOB_API_KEY:?Set the tenant API key first}" || exit 1
  printf '%s' 'Active Job revision ID from jobs list: ' >&2
  IFS= read -r JOB_ID || exit 1
  [[ $JOB_ID =~ ^[1-9][0-9]{0,18}$ ]] || { printf 'Enter a positive decimal ID.\n' >&2; exit 1; }
  orbitjob jobs get "$JOB_ID" --api-url "${ORBITJOB_API_URL:?Set the API address first}" --json || exit 1
  printf 'If the job and workspace match, type "trigger %s": ' "$JOB_ID" >&2
  IFS= read -r CONFIRM || exit 1
  [[ $CONFIRM == "trigger $JOB_ID" ]] || exit 1
  REQUEST_KEY=$(uuidgen) || exit 1
  [[ -n $REQUEST_KEY ]] || exit 1
  printf 'Save for reconciliation: revision=%s request_key=%s\n' "$JOB_ID" "$REQUEST_KEY" >&2
  orbitjob jobs trigger "$JOB_ID" --api-url "${ORBITJOB_API_URL:?Set the API address first}" --json --idempotency-key "$REQUEST_KEY"
) </dev/tty
```

此命令为一次预期的运行生成新的请求键。关闭终端前，保存命令输出的键和修订版本 ID。
核对不确定请求时复用这两个值。保存所显示作业修订版本的 `source_uid` 和触发回执的
`occurrence_key`。回执还包含 `namespace`、`name`、`trigger`、`phase` 和 `created`。
Operator 观察前，空阶段是有效状态。

使用同一 API 地址和租户密钥，按这两个值联合查询。此读取操作需要 `instance:List`
以及 curl 7.87.0 或更高版本。响应没有匹配项时，保留回执，等待 Operator 接纳运行后
再次查询。

```bash
(
  printf '%s' 'Source UID from the displayed Job revision: ' >&2
  IFS= read -r SOURCE_UID || exit 1
  printf '%s' 'Occurrence key from the CLI receipt: ' >&2
  IFS= read -r OCCURRENCE_KEY || exit 1
  [[ -n $SOURCE_UID && $OCCURRENCE_KEY =~ ^[0-9a-f]{64}$ ]] || exit 1
  curl --silent --show-error --fail-with-body \
    -H "Authorization: Bearer ${ORBITJOB_API_KEY:?Set the tenant API key first}" \
    --url-query "source_uid=$SOURCE_UID" \
    --url-query "occurrence_key=$OCCURRENCE_KEY" \
    "${ORBITJOB_API_URL:?Set the API address first}/api/v1/instances"
) </dev/tty
```

将运行记录与回执核对后，输入精确的台账 ID。

```bash
(
  set -e
  : "${ORBITJOB_API_KEY:?Set the tenant API key first}" || exit 1
  printf '%s' 'Matching ledger Run ID: ' >&2
  IFS= read -r RUN_ID || exit 1
  [[ $RUN_ID =~ ^[1-9][0-9]{0,18}$ ]] || { printf 'Enter a positive decimal ID.\n' >&2; exit 1; }
  orbitjob runs get "$RUN_ID" --api-url "${ORBITJOB_API_URL:?Set the API address first}" --json || exit 1
) </dev/tty
```

检查所有 Attempt 及 Run 阶段。**Worker nodes** 列出 Attempt 保留的 Pod 终止证据中观测到的不同 Kubernetes 节点。较早的 Attempt 或缺少此证据的 Attempt 可能没有已记录的调度位置。`ExecutionUnknown` 和 `CancelUnknown` 仍为非终态。日志或 Kubernetes 对象缺失不能证明成功、失败或取消。

## 在 Overview 中核对班次

在该班次对应的工作区打开 **Overview**。**Last 24 hours** 按每个 Run 的当前阶段统计显示时间区间内创建的 Run。出现 **Stop unconfirmed** 或 **Outcome unknown** 时选择对应状态。链接将通过相同的时间区间和所选阶段打开 **Runs**。打开具体 Run 核对其 Attempt 和可用证据。先前班次无法确认停止时，使用[取消结果指南](cancel-a-run.md#interpret-the-result)。

核查更早的未解决工作时，打开 **View all runs**，在不设置创建时间范围的情况下选择阶段。已接受的请求可能仍在等待 Run 进入执行台账；使用其回执追踪该请求。

在 **Runs** 中使用 **Started from** 将混合历史缩小到指定的已记录触发方式。选择 **Schedule** 查看计划 Job Run，选择 **Workflow** 查看 Workflow 步骤 Run。列表及对应计数使用相同的触发方式、阶段和创建时间范围。如果共享地址指定了触发方式，而当前连接的安装实例无法应用该条件，请选择 **Clear trigger filter** 浏览剩余筛选条件下的记录。

按等待状态统计已记录的工作时，打开 **Runs** 并选择 **All phases**。**Waiting states in the Run ledger** 分别显示 **Pending**、**Preparing attempt** 和 **Retry waiting** 的数量，包括零值。选择计数，可使用相同的创建时间范围及执行筛选条件检查具体阶段。零表示所选范围中当前没有处于该阶段的 Run。对于已接受但仍在等待首条 Run 记录的请求，请通过原始请求回执追踪。

## 恢复不确定的触发

在 Console 中打开 **Activity**，或重新打开原修订版本的 **Trigger**。未确认请求会显示 **Job revision**、**Source UID** 和 **Request key**。使用 **Copy request key** 保留原键。**Retry same trigger** 需要明确操作，并复用该键，包括重新加载之后的重试。

原修订版本改变后，查找 Console 请求时，请保持原始用户登录同一安装实例。在该安装实例页面打开浏览器开发者控制台，执行以下只读请求。按提示输入原始工作区 ID、**Job revision**、**Source UID** 和 **Request key**。修订版本 ID 保持为字符串。

```javascript
{
  const workspace = prompt('Original workspace ID');
  const revision = prompt('Original Job revision');
  const source = prompt('Original Source UID');
  const key = prompt('Original Request key');
  if (![workspace, revision, source, key].every(value => value?.trim())) {
    throw new Error('All four original request identifiers are required');
  }
  const query = new URLSearchParams({ source_uid: source, tenant_id: workspace });
  const response = await fetch(
    '/api/v1/jobs/' + encodeURIComponent(revision) + '/trigger?' + query,
    {
      method: 'GET',
      credentials: 'same-origin',
      redirect: 'error',
      headers: { 'X-OrbitJob-Idempotency-Key': key },
    },
  );
  console.log(response.status, await response.json());
}
```

成功查找会返回保留的 `source_uid` 和 `occurrence_key`。HTTP 404 表示当前没有匹配证据，不能证明未启动执行。HTTP 403 需要核查原始工作区中的 `job:Trigger` 权限。该请求使用当前登录的 Cookie，无需导出 Cookie，也不会提交触发请求。

最初使用 API key 发送的请求，应使用相同密钥执行[API 恢复流程](call-api.md#recover-a-trigger-without-its-receipt)。API key 不能接管人类用户的 actor 身份来恢复其请求。对于较早的安装版本，仅当原始修订版本仍处于活动状态并可核对保留请求时，才可使用原始键重新发出相同触发请求。新键或新修订版本可能启动独立的工作。仅对具有保留标识的请求配置自动重试。如果恢复结果仍未确认，请管理员先核对原始执行证据，再请求替代执行。

401 表示认证被拒绝；应重新登录或获取有效密钥。403 表示访问被拒绝，不能据此认定会话已过期。429 需要延迟且有界的重试，并复用原始请求身份。传输故障或 5xx 可能使操作结果不确定。发出新请求前，保留回执或请求身份，并观察或核对。

核对现有触发时，使用相同的认证主体和工作区。个人会话请求与 API key 请求记录不同操作者；跨这些身份复用键不会转移原始请求的所有权。
