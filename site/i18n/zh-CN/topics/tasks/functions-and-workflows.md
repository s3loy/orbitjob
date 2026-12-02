# 使用 Function 与 Workflow

调用方需要按预设命令运行单个容器时，可以使用 Function。作业需要等待上游任务结束，或满足条件后才能启动时，可以使用 Workflow。每次 Function 调用和每个 Workflow 任务都按容器作业执行，可以像查看独立作业一样查看各次 Attempt 的记录。

## 管理并调用 Function

使用活动工作区，并确认 Operator 正在运行。请安装运维人员确认工作区的执行命名空间，以及该命名空间能够拉取获准镜像并访问命令所需的输入或目标。配置命名空间映射时，Function 调用使用该工作区所映射命名空间中按字典序排列的第一个。显式单租户回退模式使用 Operator Pod 所在命名空间。如果工作区没有执行命名空间，请先由安装运维人员[分配命名空间](../setup/installation.md#add-an-execution-namespace-for-another-workspace)，再等待已保存的 Function 就绪。

创建、编辑和调用 Function 分别需要 `function:Create`、`function:Update` 和 `function:Invoke` 权限。列出 Function 或查询调用历史需要 `function:List`，查看定义或单次调用详情需要 `function:Get`，读取输出需要 `function:ReadLogs`。限定资源组的凭据只能在本组创建 Function。访问已有 Function 及其调用记录时，按已保存的 Function 所属资源组鉴权。显式 Deny 仍然生效。

### 在 Console 中创建并调用

1. 打开 **Functions → Create a function**。输入名称，检查容器镜像、命令和参数、资源、超时、重试设置及活动或暂停状态。如果准备调用，在 **Invocation state** 中使用 **Active**。
2. 选择 **Review function**，核对拟保存的配置，再选择 **Confirm save**。
3. 等待 **Saved version is ready**。调用前，活动执行修订版本必须与已保存的定义版本一致。如果保存时处于暂停状态，先核对状态再发起新调用。
4. 选择 **Invoke**，核对定义版本，再选择 **Confirm invoke**。调用使用该版本保存的命令和参数。**Wait for an outcome (seconds)** 控制请求等待执行结果的时长。
5. 保留 JobRun 回执，按下方说明用 **Occurrence key** 查找同一次执行。确认已记录的终态；具有日志权限时，读取 **Execution logs**。

如果确认对话框打开期间 Function 发生变更，请在被拒绝的确认中选择 **Read current definition**。对照版本、活动执行版本、镜像、命令及参数。新读取的版本就绪后，确认该版本以启动独立调用。读取操作本身不会启动调用。

### 查找本次调用

保留 JobRun 回执。调用历史仅包含已结束的执行，Operator 写入终态后，调用历史可能稍后才更新。暂时查不到记录不能说明调用失败。可以按以下方式找到本次调用：

1. 在 Console 回执中展开 **Request identity and original response**，保留其 **Occurrence key**。选择 **Check execution history again** 恢复检查。选择 **Open live run**，使用 `instance:List` 和 `instance:Get` 观测活动执行。请求取消需要 `instance:Cancel`。这些执行台账操作要求使用不受资源组限制的凭据。使用限定资源组的凭据时，通过 Function 的终态调用历史继续查询。匹配的终态调用出现时，选择 **Open this execution**。**Open invocation history** 打开 Function 的 **Invocations** 标签页，可分页查看较早记录。
2. 使用 API 请求 `GET /api/v1/functions/{id}/runs?occurrence_key=KEY`。将 `id` 设置为被调用 Function 的 ID，将 `KEY` 设置为回执中的确切键。保留历史与执行台账一致时，结果包含终态调用。安装实例的 OpenAPI 文档未列出此筛选项时，使用 `limit=20` 和 `offset` 读取连续页面，匹配返回的 `function_id` 和完整 `occurrence_key`。
3. 将匹配记录中的 `run_id`（UUID）用于 `GET /api/v1/functions/{id}/runs/{run_id}`，查看结果和各次 Attempt。在 **Execution logs** 中查看保留的输出，也可以请求 `GET /api/v1/functions/{id}/runs/{run_id}/logs/archive`。历史记录的数字 ID 和实例数字 ID 都不能代替该 UUID。

保留的执行台账条目缺失或关联存在歧义时，历史返回 `occurrence_key: null`，详情响应包含 `attempts: null`；确切查找在此情况下不返回匹配项。记录终态调用期间也可能返回空响应。观察期限结束后查找仍为空时，请保留回执。安装运维人员可以按命名空间和名称核查原始 JobRun。

### 查看和交接已记录结果

从 **Runs** 开始交接时，打开已完成的 Function 执行并选择 **Find this invocation**。Console 查找相同 Function 和完整触发标识，并使用现有定义及历史权限打开匹配调用。如果准确结果不可用，选择 **Open invocation history** 核查已记录结果。在匹配调用中，**Back to Run** 返回原始执行台账条目。

从 **Invocations** 开始交接时，打开结果并选择 **Find execution Run**，在通用 **Runs** 执行台账中定位相同执行。查找使用 Function 源和完整触发标识。选择 **Open execution Run #…** 核查执行台账条目及其 Attempt。**Back to Invocation** 返回同一结果。查找需要工作区中的 `instance:List` 权限，打开 Run 需要 `instance:Get`。关联缺失或存在歧义时，Console 保留原始调用以供核查。

调用的 **Execution revision** 和 **Definition version** 来自唯一匹配的保留执行台账条目。交接核查时，将这些标识与其输出结合使用。**Open current function** 打开当前 **Configuration** 标签页；考虑替代执行前，核查当前 Function 状态和定义。选择 **Back to Invocation** 返回同一已记录结果。映射仍可用时，调用详情标识历史修订版本。展开 **Recorded container configuration** 查看该调用保留修订版本中的镜像、命令和参数。此读取要求针对 Function 的 `function:Get`。已记录输入不可用时，使用原始已核查定义作为早期执行的证据。

**Invocations** 显示结果中保存的 **Latest attempt duration**。**Trigger to recorded finish** 衡量两个已记录时间戳之间的区间，详情页以 UTC 显示二者。OrbitJob 在有证据时使用最近 Attempt 的完成时间作为结束时间；缺少该证据时，结束时间可能是结果记录时间。API 响应延迟应在调用方测量。任一时间戳不可用时，Console 不记录该间隔值。

在调用详情页面，使用 **Copy invocation link** 将其工作区包含在地址中。位于另一工作区的接收方可以先确认指定工作区，再打开记录。接收方需要该工作区的访问权限及读取调用的权限。使用独立标签页打开链接可保留原工作区及当前视图。

### 编辑或暂停 Function

交接配置供核查时，打开 Function 的 **Configuration** 标签页，并与在该工作区具有定义读取权限的同事共享页面。Console 确认同事没有更新权限时，页面不显示 **Edit function**。直接打开编辑器链接时显示 **Function update access required**，并提供 **View saved configuration**。

选择 **Copy configuration JSON** 共享已保存 Function 的可编辑字段。JSON 与 Function API 使用的定义请求体一致。在同一工作区创建独立 Function 时，使用新名称以及具有 `function:Create` 权限的账户或 key。

更新将替换完整的可变定义，并要求提供 `expected_version`。编辑现有 Function 时，选择 **Review function**，将变更后的输入与草稿所依据的已保存版本对照。核查中还提供完整的拟议配置。**Keep editing** 保留本地草稿。如果用于比较的版本不可用，并且准备从当前已保存定义重新开始，则使用 **Discard edits and reload current version**。增加 **Retries after the first attempt** 后，符合重试条件的失败可能触发额外 Attempt。打开核查不会修改已保存定义，也不会调用 Function。

如果已保存版本发生变化，再次提交更新前，应读取并核对该版本。省略的可选设置解析为创建默认值。

暂停 Function 阻止新调用。通过回执或 **Invocations** 继续观测已接受的调用。如果确认对话框打开期间其他作者暂停了 Function，请求将被拒绝。在同一对话框中选择 **Read current definition**，核查调用状态和版本。暂停的定义不允许确认。管理 API 不提供 Function 删除操作。

### 使用 Function API

按 [API 连接说明](call-api.md#before-you-begin)将本地客户端连接到安装实例。使用对目标工作区及资源组具有 Function 授权的密钥。

创建 API 要求 `X-OrbitJob-Idempotency-Key`。在保留的相同操作者及请求身份下，相同规范化载荷返回原始创建快照，即使 Function 后来已被编辑。同一身份下的输入变化会冲突。

API 请求使用空请求体的 `POST /api/v1/functions/{id}/invoke`。提供稳定的 `X-OrbitJob-Idempotency-Key` 使同一调用可重试，并设置 `expected_version` 查询参数要求指定定义版本。`wait_seconds` 默认值为 0，立即返回；1 至 60 的值最多等待相应秒数，并返回截至该时刻观测到的阶段。等待到期后，执行仍可能继续。

### 恢复 Function 保存

当前已登录标签页为所选工作区保留草稿及未确认的保存状态。重新加载标签页可以恢复原始创建请求。响应丢失后选择 **Retry the same creation request**，发送其原始输入和 key。对于未确认的更新，使用 **Check stored definition** 对照已保存版本和配置。检查不会提交另一次更新。

## 创建并运行 Workflow

Workflow 读取要求 `workflow:Get` 和 `workflow:List`。编写还要求 `workflow:Apply`、已授权命名空间，以及不受资源组限制的凭据。触发和取消使用 `workflow:Trigger`。

选择映射到该工作区的命名空间。对于新建的版本 1 Workflow，每个引用 Job 都需要就绪的活动修订版本，其中包含版本 1 执行设置及不可变镜像摘要。可以先按 [Job 编写流程](manage-jobs.md)准备这些 Job，也可以在下方第 2 步的任务面板中创建。

1. 打开 **Workflows → Create a workflow**，输入名称，选择执行命名空间并打开 **Tasks**。为各任务分配唯一名称，并按依赖顺序连接节点。`dependsOn` 中存在循环或未知任务名称时，无法投影。

2. 对于各任务，使用 **Choose an existing job** 在同一命名空间选择 ScheduledJob，或选择 **Create job** 在任务面板配置可复用 Job。创建需要 `job:Apply`，读取其投影修订版本需要 `job:List`。核对配置、执行集群检查并确认保存 Job。已检查修订版本就绪后选择 **Use job in task**。Job 独立于 Workflow 草稿出现在 **Jobs** 中，Workflow 自身在另一步骤保存。

3. 选择 Allow 或 Forbid 并发策略。可选计划采用五字段 cron 及 IANA 时区，默认为 UTC。**Preview schedule times** 使用 scheduler 的解析器显示当前配置未来匹配的日历时间，包括自动启动已暂停的情况。实际自动 Run 遵循已保存定义和执行控制。错过的自动启动将被跳过。夏令时空缺时间被跳过，重复的本地时间表示不同时间点。自动启动暂停期间仍可提交手动请求。使用独立的执行暂停控制，暂停新的执行准入。

4. 选择 **Review and save**，再选择 **Check against cluster**。核对检查后的配置，选择 **Save definition** 和 **Confirm save**，等待 **Saved version is ready**。
5. 从保存结果选择 **Run once**，或从 Workflow 页面选择 **Trigger**，核对目标后确认。保留回执，打开匹配的执行，核对父运行及各步骤的结果。

在配置核查中，**Jobs referenced by multiple tasks** 列出各共享 Job 及选择它的任务。Workflow 分别评估各任务的依赖和条件。多个任务执行同一 Job 时，各任务具有独立 Run 与 Attempt 历史。启动 Workflow 前，核查各任务规则及适用运行控制。

非空的 `jobRef` 可以引用不可用的 ScheduledJob 并仍然完成投影；活动 Workflow 修订版本不能证明其引用的 Job 已就绪。任务条件可以读取已声明上游的终态阶段、Attempt 数量或终态 Attempt 时长。条件未通过时，跳过任务，不创建子 Run。

执行策略版本 1 在父运行准入时固定所有任务的修订版本。每个引用的 ScheduledJob 都必须有活动修订版本，且其中包含已解析的版本 1 执行设置和不可变镜像摘要。旧版 0 在任务开始时解析作业并选择修订版本。引用作业缺失时，旧版任务可能以 `missing_job_reference` 为原因跳过。每个任务使用其引用作业自身的资源、超时和重试预算。Workflow 实际耗时超时由 Operator 强制实施，因此 Operator 故障可能延迟超时处理。它不替代每个 Attempt 的 Kubernetes 截止时间。

FailFast 下，终态步骤失败停止新工作，已运行步骤仍可观测；Continue 则由依赖和条件规则决定符合条件的工作。执行证据未知的步骤阻止新的 Workflow 工作；不可假定其失败、已取消或可安全替换。

### 编辑任务并恢复草稿

重命名现有任务时，选中该任务，输入 1 至 128 字符的唯一名称，并按 Enter 或离开字段。Console 在同一次编辑中更新引用原名称的依赖及条件规则。如果字段显示错误，请更正新名称或重新输入当前名称，再进行检查或保存。编辑有效前，图和生成的 YAML 保留当前名称。如果较早草稿已包含无效引用，应与已知正常定义对照，更正受影响的依赖列表和 **Condition rules**，再重新检查草稿。

重新加载同一已登录标签页时，Console 恢复 Workflow 草稿，包括任务位置、依赖、条件规则、未解决的任务名称和尚待处理的 YAML 编辑。恢复任务编辑器内未完成的 Job 时，选择 **Resume job draft**。浏览器在当前账户和工作区下保留草稿。

如果 Job 保存响应丢失，选择 **Resume job draft** 检查原始保存结果。待处理保存还出现在 **Activity** 中，其中 **Return to workflow task** 打开原编辑器。

### 查看 Workflow 及其已记录任务

交接已保存任务供核查时，等待 **Saved version is ready**，然后选择 **Open workflow**。在 **Definition** 标签页选择任务并复制浏览器地址。同事在同一工作区具有读取权限时，可以打开地址并核查所选任务的 Job 引用、依赖及条件。如果任务不可用，定义显示可用任务，并注明无法选择链接指定的任务。

核查已保存任务引用的当前 Job 时，选择 **Find current Job definition**。查找需要对实时定义具有 `job:Get`，并对活动 Job 投影具有 `job:List`。匹配修订版本可用时选择 **Open current Job definition**。**Back to Workflow** 返回同一任务。在历史 Workflow Run 中，通过 **Pinned Job revision** 核查该次执行所选版本。

在已记录任务图中打开步骤的日志和 Attempt，排查其结果。使用 **Open current workflow** 返回可用的当前定义。对该定义的变更适用于未来 Run。历史页面显示执行固定的修订版本。

选择任务读取 **Pinned Job revision**。该值为 Workflow Run 准入时为任务记录的 Job 修订版本。使用 **Recorded step runs** 判断任务是否执行。被跳过的任务也可能具有固定 Job 修订版本。固定修订版本不可用时，面板显示 **Not recorded**。打开 **Task versions** 核查所有任务的快照，或较早记录的版本选择行为。触发新 Workflow 前，核查其当前定义及 Job 引用。请求使用确认中显示的 Workflow 修订版本。该修订版本在准入时固定任务版本的情况下，新 Run 在准入时解析 Job 修订版本。

选择任务，读取其 **Dependencies** 及各依赖的已记录结果。按名称打开依赖，可在同一固定 Workflow Run 中选择该任务。已记录步骤显示其阶段；跳过任务显示已记录的决策原因。**No recorded step** 标识没有上述任一观测的依赖。具有所需读取权限时，打开步骤 Run 核查 Attempt 或其输出。

排查失败交付时，选择上游任务并核查其已记录步骤及 Attempt。选择下游任务，读取 **Recorded decision** 和 **Pinned condition rules**。已记录的 **Skipped (condition)** 决策标识该次执行中评估结果为假的条件。打开独立分支的步骤 Run 并读取可用输出以核查这些分支。选定任务后，为具有同一工作区读取权限的同事复制 Run 地址。重新打开地址或从步骤日志返回时，恢复固定任务图中的所选任务。

### 共享已记录的 Workflow 证据

访问单个 Workflow Run 要求针对其 Workflow 的 `workflow:Get`。Run 页面显示固定任务及已记录步骤摘要。打开步骤 Run 及 Attempt 要求针对该步骤 Run 的 `instance:Get`；读取其日志还需要 `instance:ReadLogs`。Console 确认无法打开步骤 Run 时，任务和 **Recorded steps** 表显示步骤编号、已记录状态及 **Run read access required**。申请额外访问权限时，使用 Workflow 和步骤 Run ID 标识资源。

在历史 Run 中选择 **Open current workflow**，以在计划另一次执行前核查已保存定义。如果选定任务后打开 **Edit definition**，则 **Back to Workflow** 返回已保存定义及所选任务。在该页面选择 **Back to Workflow run** 返回已记录 Run 及其历史任务选择。编辑器的变更在保存前保留于草稿中。使用 Run 核查该次执行的记录。

### 判断是否触发单个 Job

父级为 **Canceled** 时，重复工作前应核查各已记录任务及决策。某些任务可能已成功，某项条件也可能独立于父级最终阶段跳过其他任务。对于已记录步骤，**Open current job** 进入其当前 Job 定义。选择其中的 **Trigger** 启动独立 Job Run。Workflow 对其自身任务评估依赖及条件规则。确认前，核验当前 Job 具有所需输入，并确认重复其影响对于本次交付是可接受的。

请求取消后，Operator 会记录停止请求，并通知尚未结束的步骤。待 Operator 确认子运行的终止结果后，父运行才能确认取消。请参阅[取消运行](cancel-a-run.md#workflow-run)和[执行模型](../concepts/execution-model.md)。

## 复用已保存的 Workflow 定义

打开源 Workflow，选择 **Edit definition → Advanced spec JSON → Copy saved YAML**。复制的清单包含编辑器已加载的保存定义中的名称、命名空间及 spec。源工作区所有者可以将其共享给获准接收此配置的人员。

在目标工作区打开 **Workflows → Create a workflow → Advanced YAML**。粘贴清单，设置目标名称及执行命名空间，并选择 **Import YAML into form**。发布前核查计划和任务引用。各被引用 Job 必须存在于目标执行命名空间；如果 Job 在目标中使用不同名称，应更新任务的 Job 引用。保存前使用 **Review and save** 和 **Check against cluster** 检查目标配置。

集群检查报告任务的 Job 不可用时，选择该任务的 **Edit Job reference for**，返回其 **Referenced Job name**。在 Workflow 执行命名空间选择现有 Job，或安排在该处发布预定 Job。保存前再次检查修正草稿。检查核验当时的引用；后来被引用 Job 变为不可用时，执行准入仍可能变化。

## 共享未保存的 Workflow 草稿供核查

编辑现有 Workflow 时，选择 **Advanced spec JSON → Copy draft YAML** 导出当前未保存配置。复制前解决无效任务名称和条件。**Copy saved YAML** 继续导出已加载的保存定义。草稿导出使用 Workflow 名称、命名空间和 spec；其内容为拟供获准接收方使用的配置。

接收方可以打开 **Workflows → Create a workflow → Advanced YAML**，粘贴副本并选择 **Import YAML into form**。打开 **Tasks** 核查拟议变更。导入准备本地草稿供核查；保存定义为独立操作。

## 核查并发 Workflow 变更

编辑 Workflow 期间，如果其他作者保存更新版本，针对先前版本的保存可能被拒绝。在 **Review the changed live definition** 中检查 **Current live spec** 并选择 **Merge changes**。核查 **Combined configuration**，为编辑器列出的各冲突字段选择值。选择 **Use merged draft** 在本地打开合并后的配置。

检查 DAG 中各受影响任务及条件。选择 **Check against cluster**，核查结果，再选择 **Save definition** 和 **Confirm save**。出现 **Saved version is ready** 后，打开 Workflow 的 **Definition**，从已保存版本读取受影响任务条件。

## 观察待准入的 Workflow

在已接受回执中打开 **Request identity and original response**。记录 WorkflowRun 的命名空间/名称、`occurrence_key`、请求键及触发的 Workflow 修订版本。选择 **Check execution history again** 恢复观测；出现匹配项后选择 **Open this execution**。

执行出现在历史之前，回执可以显示原始 WorkflowRun 的最近一次观测。**Waiting for a referenced Job to become ready** 表示 Operator 无法准入所需 Job 修订版本；也可能报告正在等待并发执行。未观测到或无法读取的请求具有未确认结果。检查其状态时保留原始回执。

API 查找使用 `GET /api/v1/workflows/{id}/runs?occurrence_key=KEY`，不指定时间范围或分页偏移。将 `id` 设置为 Workflow 修订版本 ID，将 `KEY` 设置为回执中的 `occurrence_key`。`items` 包含记录时，将返回的 `workflow_source_uid` 与所选 Workflow 核对。如果没有执行台账行，`request_status` 可以报告 `present`、`not_observed` 或 `unavailable`。存在的请求可以包含 `blocking_reason`，例如 `workflow_reference_not_ready`。较早服务器可能返回空列表且不含请求观测。安装实例的 OpenAPI 文档未在该路由列出 `occurrence_key` 时，使用 `limit` 和 `offset` 依次读取历史页面并比较键。保留的历史修订版本仍可提供此列表和 Run 详情。取消要求同一源的活动修订版本及父级 Run ID。请保留两个数值 ID 的精确十进制文本，用于 [API 取消流程](cancel-a-run.md#workflow-run)。读取被拒绝时，核验所选工作区中用于历史和请求观测的 `workflow:List` 或用于详情的 `workflow:Get`。

例如，升级后，新建的版本 1 Workflow 可以引用保留的版本 0 ScheduledJob。触发操作会发布 WorkflowRun。只要该引用不符合要求，Operator 就会将 WorkflowRun 置于 `Pending`，并报告条件消息 `workflow_reference_not_ready`。这时执行台账中尚无父运行记录，也未创建子 Run。引用没有活动修订版本，或镜像没有不可变摘要时，也可能出现相同状态。

保留原回执，请有 Kubernetes 读取权限的安装实例管理员[检查 WorkflowRun 和引用作业](../operations/troubleshooting.md#a-workflow-stays-pending)。如果能够让目标引用作业满足要求，请继续观察原请求。Operator 会按固定的 Workflow 修订版本重试准入，并重新检查引用作业当前的活动修订版本。编辑 Workflow 会影响后续触发。需要停止原请求时，请安装实例管理员先停止待准入的 WorkflowRun，再提交替代请求。已有台账运行 ID 时，按[Workflow 取消流程](cancel-a-run.md#workflow-run)操作。

## 恢复不确定的修改

保留请求键、目标版本和已接受资源引用。Function 创建响应丢失时，使用精确的原始创建请求核对。Function 更新响应丢失时，读取已存储版本并审核，再进行下次写入。Workflow 类型化保存保留持久化操作身份，并要求 UID/resourceVersion 检查。复用已接受请求会核对该操作；更改内容会产生冲突。

触发或调用响应成功确认发布，不确认执行。历史读取被拒绝不表示原始请求被拒绝。触发结果未知时，保留原始请求身份，观察或核对后再启动替代工作。
