# 取消运行

请求停止 Job 或 Workflow 运行，然后继续跟踪同一次执行，直到结果明确。取消请求成功表示请求已被接受；之后出现的 `Canceled` 阶段才确认取消完成。Operator 核查终止状态期间，容器可能继续运行。

## 开始前

核对工作区、目标运行及其 Attempt。取消运行无法撤销容器已对外部系统产生的影响。以下两种操作都需要使用不受资源组限制的凭据。

- 取消作业运行需要实例的数字 ID。提交请求需要 `instance:Cancel` 权限，查看结果需要 `instance:Get` 权限。
- 取消 Workflow 运行时，使用 `workflow:List` 查找定义和父运行，使用 `workflow:Get` 查看父运行和步骤详情，使用 `workflow:Trigger` 请求取消。

## 请求取消

### 作业运行

1. 在目标工作区打开 Job 运行，核对其 Attempt。
2. 选择 **Request cancel**，核对对话框中的运行 ID，然后选择 **Confirm cancel request**。
3. 返回同一 Run 并刷新阶段。按[解读结果](#interpret-the-result)区分已记录的请求、已确认的停止和已完成的执行。

使用 CLI 时，先[配置并导出 API 地址和租户 API 密钥](../cli.md#configuration)。
将触发回执与实例列表核对后，输入精确的台账实例 ID。确认前，核对返回的工作区、
来源及触发标识。按十进制文本核对 ID，以保留全部数字。

```bash
(
  set -e
  : "${ORBITJOB_API_KEY:?Set the tenant API key first}" || exit 1
  printf '%s' 'Ledger Run ID: ' >&2
  IFS= read -r RUN_ID || exit 1
  [[ $RUN_ID =~ ^[1-9][0-9]{0,18}$ ]] || { printf 'Enter a positive decimal ID.\n' >&2; exit 1; }
  orbitjob runs get "$RUN_ID" --api-url "${ORBITJOB_API_URL:?Set the API address first}" --json || exit 1
  printf 'If this is the intended execution, type "cancel %s": ' "$RUN_ID" >&2
  IFS= read -r CONFIRM || exit 1
  [[ $CONFIRM == "cancel $RUN_ID" ]] || exit 1
  orbitjob runs cancel "$RUN_ID" --api-url "${ORBITJOB_API_URL:?Set the API address first}" --json || exit 1
  orbitjob runs get "$RUN_ID" --api-url "${ORBITJOB_API_URL:?Set the API address first}" --json || exit 1
) </dev/tty
```

取消请求的响应包含资源引用和请求时的运行阶段。继续查询同一实例，直到能够确定执行结果。

### Workflow 运行

在 **Workflows** 中选择当前定义，从运行历史中打开目标父运行。选择 **Request cancel**，核对父运行 ID，然后选择 **Confirm cancel request**。返回同一父运行查看各步骤的结果。

通过 API 操作时，先取得可信的安装地址和目标工作区的租户 API 密钥。按 [API 连接说明](call-api.md#before-you-begin)设置 `ORBITJOB_API_URL`、`ORBITJOB_API_KEY` 和 `ORBITJOB_TENANT_ID`。调用 `POST /api/v1/workflows/{id}/runs/{run_id}/cancel` 前，先确认两个数字 ID：

1. 使用触发时的修订版本，通过 `GET /api/v1/workflows/{id}/runs` 查询运行历史。使用 `limit` 和 `offset` 翻页，在 `items` 中找到与触发回执的 `occurrence_key` 完全相同的记录，记下父运行的 `id` 和 `workflow_source_uid`。子作业的运行 ID 指向另一条执行记录。
2. 在 `GET /api/v1/workflows` 中找到 `source_uid` 与父运行相同的活动 Workflow。取消请求的 URL 使用该定义的 `id`。保留的历史修订版本仍可查询运行列表和详情，但只有同一来源的活动修订版本接受取消请求。同名重建的 Workflow 具有不同的来源 UID。

如果 WorkflowRun 仍在等待准入，执行台账中尚无父运行 ID，请保留原回执。需要另行发起运行时，先请安装实例管理员[检查待准入的 WorkflowRun](../operations/troubleshooting.md#a-workflow-stays-pending)并停止原请求。如果原 Workflow 已无活动修订版本，也应将原运行的标识交给管理员处理。

输入精确的活动修订版本 ID 和父运行 ID。用历史记录中的来源 UID 及触发回执中的
触发标识核对父运行。此命令需要 Bash 及上述 API 工具，在请求确认前显示父运行
及其各步骤，然后发送不带请求体的停止请求。

```bash
(
  set -e
  printf '%s' 'Active Workflow revision ID: ' >&2
  IFS= read -r WORKFLOW_ID || exit 1
  [[ $WORKFLOW_ID =~ ^[1-9][0-9]{0,18}$ ]] || { printf 'Enter a positive decimal ID.\n' >&2; exit 1; }
  printf '%s' 'Parent ledger Run ID: ' >&2
  IFS= read -r PARENT_RUN_ID || exit 1
  [[ $PARENT_RUN_ID =~ ^[1-9][0-9]{0,18}$ ]] || { printf 'Enter a positive decimal ID.\n' >&2; exit 1; }
  printf '%s' 'Workflow source UID from the matching history entry: ' >&2
  IFS= read -r SOURCE_UID || exit 1
  printf '%s' 'Occurrence key from the trigger receipt: ' >&2
  IFS= read -r OCCURRENCE_KEY || exit 1
  [[ -n $SOURCE_UID && -n $OCCURRENCE_KEY ]] || exit 1
  run_url="${ORBITJOB_API_URL:?}/api/v1/workflows/$WORKFLOW_ID/runs/$PARENT_RUN_ID"
  api=(curl --silent --show-error --fail-with-body \
    -H "Authorization: Bearer ${ORBITJOB_API_KEY:?}" \
    --url-query "tenant_id=${ORBITJOB_TENANT_ID:?}")
  detail=$("${api[@]}" "$run_url") || exit 1
  if ! jq -e --arg source "$SOURCE_UID" --arg occurrence "$OCCURRENCE_KEY" \
    '.workflow_source_uid == $source and .occurrence_key == $occurrence' \
    >/dev/null <<< "$detail"; then
    printf 'Workflow source or occurrence does not match.\n' >&2
    exit 1
  fi
  printf '%s\n' "$detail"
  printf 'If the parent and steps match, type "cancel %s": ' "$PARENT_RUN_ID" >&2
  IFS= read -r CONFIRM || exit 1
  [[ $CONFIRM == "cancel $PARENT_RUN_ID" ]] || exit 1
  "${api[@]}" -X POST "$run_url/cancel" || exit 1
  "${api[@]}" "$run_url"
) </dev/tty
```

停止请求的响应包含请求时观测到的阶段。使用 `GET /api/v1/workflows/{id}/runs/{run_id}` 继续查询父运行和步骤。Operator 停止接纳新步骤，向尚未结束的步骤逐一发出停止请求，并等待各步骤的结果。

## 解读结果

| 阶段 | 含义 |
|---|---|
| `CancelRequested` | Operator 已记录停止请求，正在检查执行是否已经停止。 |
| `Canceled` | Operator 已确认取消完成。 |
| `Succeeded` 或 `Failed` | 执行已经成功或失败。之后提交停止请求不会改变这一结果。 |
| `Rejected`（Workflow） | 父运行未获准入，未启动任何步骤。 |
| `CancelUnknown` | Operator 尚无足够证据确认执行已停止。保留执行记录，以便恢复时排查。 |
| `ExecutionUnknown` | 执行结果未知。提交停止请求后，仍需等待 Operator 确认。 |

对于已取消的 Workflow，在交接或重复执行工作前，请核对已记录的步骤及任务决策。最终阶段与已记录的取消原因是独立字段。源资源不可用时，请报告已确认的阶段并保留父级 Run 和各步骤 Run 的链接。Run 上显示的触发方式标识其启动方式。需要进一步排查时，请使用保留的取消回执，或请平台运维人员核对原始执行和请求的证据。

对于作业，Operator 核对原 Job 的标识和版本，缩短其执行期限，并等待 Kubernetes 控制器确认停止。Operator 记录所属 Pod 的终止证据后，才移除用于保留证据的 finalizer 并启动前台删除。仅有删除时间戳、Pod 列表为空或 UID 缺失，都不足以确认执行已停止。五分钟确认期从记录的取消时间起算，Operator 重启后继续计时。确认期届满本身不能证明取消已完成。

## 恢复丢失的取消响应

先查询原作业实例或 Workflow 父运行，保留其命名空间、资源名称、触发标识和运行 ID。如果 Operator 已记录请求，继续观察。如果运行已经结束，以记录的结果为准。如果仍无法确认请求是否受理且需要重试，向同一次运行重新提交停止请求。此时发起替代运行可能导致两次执行重叠。

出现 `CancelUnknown` 时，请管理员检查原 Job、保留的 Pod、执行台账和 Operator 错误。强制删除 Pod、移除用于保留证据的 finalizer 或删除台账记录，都可能破坏恢复所需的证据。平台没有公开的强制裁定接口。参见[执行恢复](../architecture.md#execution-recovery-and-concurrent-admission)。
