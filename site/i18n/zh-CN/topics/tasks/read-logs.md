# 读取执行日志

在 Run 中打开 **Execution logs**，读取跨 Attempt 的平台事件以及容器 stdout 和 stderr。根据缺失输出作出判断前，应核查采集状态和任何缺口标记。通过 Run 阶段确认最新记录的执行结果。

## 开始前

在所属工作区找到执行记录，并取得对应的日志授权：

- 对于 Job，从 **Jobs** 或 **Runs** 打开 Run。打开 Run 需要 `instance:Get`，读取输出需要 `instance:ReadLogs`。使用不受资源组限制的凭据。
- 对于 Workflow，打开已记录的任务图，选择任务并进入对应步骤 Run 的链接。该页面显示 Run 修订版本及已记录证据。如果能够在工作区查找当前源，则显示 **Open current job**。打开父运行需要 `workflow:Get`。打开步骤和读取其日志使用上述 Job 运行授权。
- 对于 Function，打开 **Invocations** 中已完成的 Run。查看调用详情需要 `function:Get`，读取输出需要 `function:ReadLogs`。如果凭据受资源组限制，请使用该组中 Function 的调用路由。
- 对于 Check，从 Check 结果或 **Runs** 打开执行 Run。该 Run 标识为 **Check execution**。保留的探测输出使用上述 Job 运行授权。打开 Check 结果需要 `checkrun:Get`。

如果个人账户可以读取 Run，但读取保留日志被拒绝，请在 **Execution logs** 中选择 **Check log permission**。Account 将填入针对该 Run 的确切授权项。选择 **Check policy grant** 检查该授权，然后使用 **Return to previous page** 重新打开 Run 并恢复原选择。

OrbitJob 根据运行记录中的标识查找归档。如果 Function 定义已不可用，即使磁盘上仍有文件，原日志 URL 也可能失效。

## 在 Console 中查看输出

1. 选择 **Command output** 读取保留的容器 stdout 和 stderr。选择 **Platform events** 读取准入、容器启动等执行阶段观测。执行台账中的准入可能先于容器启动。使用 **All stages** 一并读取输出和事件，包括准备及退出记录。**Download filtered logs** 应用所选阶段、Attempt 和搜索条件。

2. 选择一个或全部 Attempt，按阶段筛选，或搜索保留文本。在 Job 或 Workflow 步骤 Run 中，任一 Attempt 选择器都会更新地址；地址还保留所选日志阶段。重新打开或共享该地址可恢复这些选择。从 Attempt 详情中选择 **View retained output**，打开相应的归档筛选视图。当 **Container logs** 无法再读取原始 Pod 时使用该视图。
3. 查看采集状态和缺口标记。归档仍在采集时，继续跟踪新增输出。执行结果以 Run 阶段为准。

对于具有 Attempt 的活动 Job Run，先选择 **Check Pod scheduling**，再选择 **Read logs**。尚未分配节点时，**Pod waiting for scheduling** 显示已核验的 Pod 及其报告的调度条件。再次读取可更新快照。使用保留 Execution logs 中的 **Scheduling and preparation** 核查较早观测结果。

对于失败的 Job Run、执行结果未知的 Run 或失败的 Function 调用，打开 **Container logs and Job evidence** 并选择 **Read logs**。即使无法读取容器输出，保留的 Kubernetes Job 也可能提供最终失败条件。应另行核查 Run 阶段，确认执行台账中的当前结果。

日志行以 UTC 显示已记录的日期和时间。将指针悬停在时间上，可查看归档中以记录精度保存的时间戳。标记为 **Observed** 的时间来自归档观测。

选择行号，按归档序号读取该行。使用 **Copy log line link** 将其交接给工作区中的其他读取者。链接保留执行标识、行号及 Run 地址中选中的 Attempt。接收方需要访问该执行及其日志的权限。重新加载或登录后，浏览器重新读取该引用。搜索文本和日志内容不包含在地址中。使用 **Clear line reference** 返回归档的其他视图。无法读取确切日志行时，面板报告该状态。

在 **Exit result** 中，**Container exited** 描述任务容器。归档观测到失败 Run 的已核验最终失败条件时，独立的 **Kubernetes Job failed** 事件在最终 Attempt 下记录原因。Kubernetes 移除 Job 和 Pod 后，两类记录仍可能可用。

**Pause following** 停止检查新增输出，采集继续执行。读取失败后，面板清除缓存输出，重新连接时从起始位置加载。

**Copy loaded output** 复制浏览器当前加载的记录。选定阶段、Attempt 或搜索条件后，选择 **Copy filtered output** 复制已加载的匹配记录。修改搜索条件后，应等待新结果再复制。**Download logs** 独立于屏幕筛选条件读取保留输出。下载文件在开头注明范围。筛选后的导出注明所选 Attempt 和阶段，并标明是否应用文本搜索。每条筛选记录包含归档序号、Attempt、输出流或事件类型及已记录时间戳。使用序号在 Console 中定位相应记录。结束标记确认该范围内保留输出已交付。

如果格式化输出超过 40 MiB，或无法在 100,000 页内完成，浏览器将停止导出。归档仍在采集时，下载结果为保留输出的快照。浏览器限制导致无法导出时，使用经过认证的 [API 下载](#read-an-archive-through-the-api)。

日志可以显示镜像、启动参数、标准输出、标准错误，以及已观察到的退出码或信号。只有工作负载打印命令或开启跟踪时，日志才会显示容器内部执行的 Shell 命令。请按敏感信息处理日志。

归档封存后仍可能缺少输出。节点丢失、队列丢弃旧数据、日志轮转或容量不足都可能造成缺口。缺口标记有时只能提示输出丢失，无法确定丢失了多少。搜索没有结果时，查看采集状态，再取消筛选重试。

## 通过 API 读取归档

按照[调用 API](call-api.md)连接并认证。输入匹配运行的台账 ID，保留完整十进制数字。
使用平台密钥时，租户 ID 指定目标工作区。

```bash
(
  set -e
  printf '%s' 'Matching ledger Run ID: ' >&2
  IFS= read -r RUN_ID || exit 1
  [[ $RUN_ID =~ ^[1-9][0-9]{0,18}$ ]] || { printf 'Enter a positive decimal ID.\n' >&2; exit 1; }
  api=(curl --silent --show-error --fail-with-body \
    -H "Authorization: Bearer ${ORBITJOB_API_KEY:?Connect to the API first}" \
    --url-query "tenant_id=${ORBITJOB_TENANT_ID:?Select the workspace first}")
  "${api[@]}" --url-query 'after=0' --url-query 'limit=500' \
    "${ORBITJOB_API_URL:?}/api/v1/instances/$RUN_ID/logs/archive"
) </dev/tty
```

读取下一页时，将响应中的 `next` 作为 `after` 传入，游标必须为非负数。用 `limit` 设置每页条数，可取 1 至 1,000。省略或传入 `0` 时，每页返回最多 500 条。用正整数 `attempt` 读取指定的 Attempt，省略或传入 `0` 时读取所有 Attempt。`search` 最多接受 256 个 Unicode 码点，只匹配保留的输出。Function 使用 `/api/v1/functions/{function_id}/runs/{history_uuid}/logs/archive`。

在路径末尾、查询字符串之前加上 `/download` 可导出文本。文件中的 `# OUTPUT GAP` 表示采集有缺口。文件末尾应有 `# END OF RETAINED LOG EXPORT`；缺少该标记或出现 `# EXPORT INCOMPLETE`，说明下载未能读完整个保留归档。

独立的 `/attempts/{attempt}/logs` 端点从保留的 Kubernetes 资源读取有界快照。它不保证持久化保留，并可能在 Kubernetes 垃圾回收后不可用。`attempt` 路径使用台账中的正 Attempt 编号，不是行 ID。

## 保留与删除

默认情况下，归档从完成和采集封存两者中较晚的时间起保护 15 天。后续接受的输出延长保护期；输出上限仍适用。默认逻辑执行预算为 32 MiB，由全部 Attempt、Pod 和流共享。超限输出保留最初 8 MiB 及最近 24 MiB 窗口，并显示省略情况。租户、工作流和安装实例预算请参阅[归档限制](../execution-logs.md#installation-and-capacity)。

归档响应确认对该执行具有独立的 `instance:DeleteLogs` 或 `function:DeleteLogs` 权限后，Console 显示 **Delete retained logs**。日志读取者仍可复制或下载可用输出。删除请求覆盖已完成执行的整个归档，包括全部 Attempt，即使处于保护期内也是如此。选择 Attempt 或搜索日志不会限制删除范围。
API 记录请求和审计事件后返回 HTTP 202 及 `{"state":"requested"}`。清理异步执行，并保留执行摘要和源定义。

归档不可用或出现完整性错误时，保留错误中报告的归档标识，联系安装实例管理员。不要用空归档替换损坏的证据。按[归档恢复](../execution-logs.md#integrity-and-recovery)排查。
