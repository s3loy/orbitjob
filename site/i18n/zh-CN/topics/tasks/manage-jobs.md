# 创建和更新作业

在 **Jobs** 中配置作业的容器镜像、命令和执行策略，选择手动运行或添加 cron 调度。保存后，等待 Operator 发布修订版本再触发执行。已经启动的运行继续使用各自原先的版本。

## 开始前

- 使用活动的工作区，以及映射到该工作区的执行命名空间。安装实例管理员负责配置映射和 Kubernetes RBAC。
- 使用不受资源组限制的凭据。请工作区管理员[授予 Job 编写权限](../accounts.md#grant-job-authoring-access)。列出 Job 需要 `job:List`，读取已保存的定义需要 `job:Get`，检查和保存定义需要针对目标位置的 `job:Apply`。
- 选择获准使用的运行时预设或自定义镜像。确认所需的命令、参数、资源和网络访问，以及重复执行会产生什么影响。需要镜像仓库凭据或 Kubernetes Secret 时，与安装实例管理员确认。

## 创建定义

1. 打开 **Jobs → Create a job**。给 Job 输入唯一的名称，选择已授权的命名空间。在 Shell 表单中输入代码，或选用其他运行时、任务模板或已保存的 Job 作为起点。
2. 选择 **Manual only** 或 **Scheduled and manual**。Job 的 cron 调度使用五个字段，默认时区为 UTC。使用具名时区时，检查生成的表达式。调度为空时只会按请求运行。
3. 检查超时和运行策略默认值。任务需要覆盖时，打开资源和重试设置。保存前阅读执行预览。
4. 选择 **Review and save**，再选择 **Check against cluster**。检查准确的准入后配置，包括 Kubernetes 准入所做的更改。
5. 选择 **Save definition**，再选择 **Confirm save**。保留回执，等待 **Saved version is ready** 后再请求运行。

集群检查使用预演请求。保存时，Console 提交已检查配置的摘要和对应请求 ID。看到 **Saved version is ready** 时，Operator 已发布该修订版本。手动作业还需要单独触发。按[首个作业教程](../tutorials/first-job.md#create-a-job-as-an-author)中的 Shell 示例完成这套流程。

如果 **Jobs** 显示 **No execution namespace connected**，打开 **View workspace connection** 确认当前工作区。安装实例管理员可以使用 **Review workspace setup** 检查映射。工作区分配到命名空间后再重新连接。

重新加载同一已登录的浏览器标签页，可恢复该工作区中未完成的 Job 草稿。Console 保留表单修改及尚未导入的 YAML。退出登录会清除草稿。使用 **Discard draft** 可在保持登录的情况下清除草稿。

编辑 Workflow 时，还可以[从任务创建 Job](functions-and-workflows.md#create-and-run-a-workflow)。该 Job 的修订版本就绪后，将出现在 **Jobs** 中。

## 从任务模板开始

选择 **Choose a task template**，准备消息、HTTP 状态检查或 JSON 任务。每个模板提供可编辑默认值，并说明输入要求。输入改变时，执行预览同步更新，显示将复制到 Job 中的镜像、程序、脚本及独立参数值。输入无效时阻止应用，并在受影响字段旁显示错误。

**Use this template** 准备普通 Job 草稿，不会连接 HTTP 目标、执行代码、保存定义或启动运行。替换已有草稿需要确认，并保留其目标命名空间。模板从手动模式开始，采用一个 Attempt 且不进行 Pod 重试。保存前检查生成的名称、执行内容和策略；生成的代码仍可编辑。

消息模板将文本输出到日志。HTTP 模板发出一次 GET 请求，不跟随重定向，将响应状态与预期状态比较，并在不匹配或网络错误时失败。它要求执行容器能够访问目标。JSON 模板格式化内联 JSON，或选择一个顶层字段，将其 JSON 表示输出到日志。这些模板不创建持久化文件。输入值成为 Job 定义的一部分，因此不要在其中输入凭据或机密数据。

## 复用已保存的 Job 执行手动工作

在 **Jobs → Create a job** 中选择目标执行命名空间。选择 **Reuse a Job**，查找已保存的源 Job，并在其所在行选择 **Reuse Job**。此操作需要列出 Job 和读取源定义的权限。草稿保留目标命名空间，建议一个新名称，并以 **Manual only** 模式开始，取消挂起设置。使用 **Review and save** 前，请核对复制的执行配置。

集群检查要求对指定工作区、命名空间和 Job 名称具有 `job:Apply` 权限。访问被拒绝时，Console 在标签页内保留草稿。选择 **Open draft YAML**，然后选择 **Copy YAML** 或 **Download YAML**。将已核对的草稿交给可以应用该 Job 的同事。该同事打开 **Jobs → Create a job → Advanced YAML**，粘贴草稿并选择 **Import YAML into form**，核对目标位置并运行 **Check against cluster**，再决定是否保存。检查进行准入验证，不保存定义或启动 Run。

## 选择运行时与执行内容

新草稿从手动 Shell 示例和 `busybox:1.37.0` 开始。**Runtime** 还提供使用 `python:3.14-slim` 的 Python 和使用 `node:24-bookworm-slim` 的 Node.js，均带有可编辑 Hello 代码。切换未修改的示例无需确认；替换已修改代码或自定义镜像则需要确认。**Custom image** 保留当前配置。额外依赖必须存在于镜像中；选择运行时不会安装软件包。镜像仍需通过现有集群检查和镜像策略。

**Command** 在一个字段中接受程序及其参数。引号将内容组成一个参数，包括空值；单引号外的反斜杠转义下一个字符。该字段不执行 shell 语法，也不展开变量。脚本模式将多行代码传给对应解释器。引号未闭合和空脚本会阻止审核和保存。包含额外 command 条目的导入定义，在 **Exact command and arguments** 中保留原数组。Kubernetes 变量展开和镜像启动配置仍然适用。

## 核对已保存的执行资源

打开已保存 Job 的 **Definition**，找到 **Container resources**，读取该修订版本中的 CPU、内存和临时存储请求量及限制量。此读取使用针对该修订版本的 `job:Get` 权限。同事可以在同意运行 Job 或提出变更请求前核对资源需求。

对于现有 Run，如果其修订版本仍被保留且可读，打开 **Recorded Job definition** 检查该修订版本的资源数量。资源数量不可用时，应先在已保存的源定义中确认，再估算请求量。使用[执行容量检查](../setup/installation.md#check-execution-capacity-for-a-workload)核对当前节点和命名空间的约束。实际使用量和调度位置属于单次 Attempt 的属性。

## 生成调度

选择 **Scheduled and manual** 后，使用 **Generate schedule** 设置常用分钟间隔、每小时、每日或每周执行。只有选择 **Use this schedule** 才会写入表达式；取消操作保留现有表达式，包括生成器无法表示的自定义模式。默认时区为 UTC。对于按本地业务时间重复执行的计划，在 **Schedule time zone** 中输入 IANA 时区，例如 `America/New_York`，再输入当地时间。生成器在表达式中保留命名时区。例如，`CRON_TZ=America/New_York 30 8 * * 1` 表示纽约时间每周一 08:30。时区偏移量变化时，对应的 UTC 时间也会变化。

选择 **Review and save**，然后选择 **Check against cluster**。通过检查的 Job 可以显示配置时区及 UTC 的后续日历时间，并注明计算时间。选择 **Save definition** 前，比较这些时间与预期班次。修改计划或显示的时间已经过去时，请重新执行检查。实际启动取决于活动定义、执行控制和准入。部分检查不返回日历预览；确认表达式及其时区后，仍可保存已通过验证的配置。Workflow 编写使用其独立配置的时区。

ScheduledJob 错过自动启动时间时，Operator 在后续检查中依据 `misfirePolicy` 选择候选时间。例如，调度为 `0,15,30,45 * * * *` 时，Operator 在 UTC 10:35 检查，默认的 `FireOnce` 会选择 10:30，`Skip` 会跳过错过的时间。当前补跑上限默认为一次，因此 `CatchUpBounded` 也只选择 10:30。如果 Operator 在 UTC 10:30:20 检查，三种策略均只选择按时触发的 10:30。回查与准入限制见 [ScheduledJob 参考](../reference/workload-resources.md#scheduledjob)。

## 核对已配置计划的 Job

维护窗口开始前，在待核对的工作区打开 **Jobs**。将 **Namespace** 设置为执行命名空间，并选择 **Schedule → With schedule**。该筛选在分页前应用于整个列表，包括已挂起但具有配置计划的 Job。**Run mode** 列反映 Job 定义。核对未配置计划的 Job 时，选择 **Without schedule**。

打开可能影响维护窗口的各 Job 的 **Definition**。**Upcoming calendar times** 根据已保存的 cron 表达式显示后续日期，注明 scheduler 时区及 UTC 参考时间。选择 **Refresh schedule times** 以当前服务器时间重新计算。具有 Job 读取权限的工作区成员可以通过已保存的定义核查这些时间。

将日历时间与计划维护时间对照，并在 **Execution controls** 中核对源是否暂停计划或任务。日历日期用于计划安排；准入和执行控制决定工作是否启动。使用 **Runs** 核对执行台账对历史发生项的记录。Workflow 和 Check 的计划应在各自列表中核对。

## 排查缺失的计划执行

打开 **Jobs**，选择 Job，并在 **Definition** 中核查当前计划及错过启动时的处理策略。将预期发生时间与 cron 时区对照。Console 生成的 Job 计划默认使用 UTC。核对执行控制是否处于暂停状态。这些设置描述当前定义和控制状态，与历史发生项如何处理无关。

打开该 Job 的 **Runs** 并选择 **Refresh runs**。历史表以 UTC 显示 **Created**。如果执行台账记录了计划发生时间，其行及 Run 详情将在创建时间旁显示 **Scheduled for**，两者均使用 UTC。根据 Run 阶段和执行证据核查可明确识别的发生项。较早的记录和手动启动可能没有计划时间。

对于找不到匹配 Run 的历史发生项，保留 Job 名称、命名空间及预期 UTC 时间。检查 [Operator 领导者状态和执行健康情况](../operations/monitoring.md#hand-off-an-installation-before-a-batch)。空历史无法提供单次调度决策的结果。手动启动前，检查是否已有被接受的工作，并确认重复执行交付任务是安全的。

## 按 Job 和时间范围查找 Run

交接时如需查找较早的执行，请打开正确的工作区，按名称搜索 **Jobs**。确认 Job 的命名空间，打开该 Job 的 **Runs** 并展开 **Created time range**。输入含时区的 RFC3339 起始时间（含）和结束时间（不含），然后选择 **Apply range**。结果包含该 Job 跨修订版本的 Run，并从第一个匹配页开始。使用 **Created** 时间与筛选条件对照。如果执行台账记录了计划发生时间，该行还显示 **Scheduled for**。

使用 **Copy Job link** 向有访问权限的同事共享筛选后的历史及其工作区。检查 Run 后，选择 **Back to Job** 恢复已保存的时间范围和页码。

## 失败执行后核对新的 Run

在 **Runs** 中打开失败的执行，记录其 Run 编号和 Job 修订版本。核对失败步骤的保留输出、命令及已记录的输入。归档可能只包含该次执行的部分证据。

使用 **Open current job** 核对 **Definition**。将其镜像、命令、参数和输入来源与失败执行对照。即使修订版本未改变，也可能从外部输入来源读取不同数据。启动后续工作前，请确认输入版本和重复执行交付任务均可接受。

**Trigger** 使用确认提示中显示的 Job 修订版本请求另一次手动执行。对于先前执行，原始 Run 保留其历史和证据。如果工作需要旧配置，请先通过编写流程恢复已核对的定义和输入版本。如果触发请求到达服务器前已有新定义生效，请重新打开当前 Job，核对定义后再确认。

## 更新定义

打开 Job 并选择 **Edit definition** 加载已保存的配置。保存确认后重新打开编辑器，将读取当前资源版本。如果自该次保存后配置发生变更，请在继续修改前核对实时定义。

**Review changes** 将 Job 的修改字段与该资源版本对照。完成 **Check against cluster** 后，建议值对应检查返回的配置。确认前，在 **Save changes?** 中再次核对已保存值和建议值。

写入时比较已加载的 Kubernetes UID 和资源版本；并发修改会导致冲突。在 **Review the changed live definition** 中选择 **Merge changes**，合并建议修改和已保存配置。检查 **Combined configuration**，选择 **Use merged draft**，然后在保存前检查并核对合并后的草稿。编辑使用的资源版本与 **Definition identity** 中显示的活动 Job 修订版本描述保存的不同阶段。新修订版本就绪后再触发。

如果另一个定义存在未完成的草稿，打开不同定义的编辑器时将以只读方式显示保留的草稿。选择 **Review retained draft** 返回其目标。丢弃该草稿后可打开请求的定义。需要使用其他名称或命名空间时，请创建新的 Job 草稿。

更改定义不会修改现有 Run 固定的镜像、命令、资源或重试预算。如果投影 generation 比保存回执更新，应先检查较新定义，再触发执行。

向同事交接 Job 时，共享工作区、命名空间及 Job 名称。在该工作区打开 **Jobs**，搜索原名称并确认命名空间。打开 **Definition → Definition identity** 确认活动修订版本。已保存的 Job 详情 URL 标识当前活动修订版本，后续更新后可能无法解析。

## 配置执行行为

在 **Resources and repeat safety** 中设置 CPU、内存或临时存储（`ephemeral-storage`）的请求量和限制量。Job 表单、YAML 及提交的 ScheduledJob 使用同一资源列表。在定义验证期间，拒绝 `nvidia.com/gpu` 等扩展资源请求。**Check against cluster** 验证资源配置和策略；Kubernetes 在调度 Attempt 时评估节点可用容量。

`maxAttempts` 包括首次平台 Attempt。ScheduledJob YAML 应填写正值，省略时使用一次
Attempt。CRD 会拒绝显式填写的零值。执行策略为版本 1 时，类型化定义 API 会在检查或保存定义前将零转换为一。Kubernetes `backoffLimit` 控制每个 Attempt 内的 Pod 替换。任一设置启用重复执行时，版本 1 都要求 `retrySafe`。 `timeoutSeconds` 适用于每个 Attempt，因此不是跨重试的总实际耗时预算。确认容器支持非 root 策略。请参阅[执行模型](../concepts/execution-model.md#retries-and-deadlines)。

挂起会阻止计划和手动启动。独立的源执行控制要求 `job:ManageExecution`：调度暂停阻止新的自动触发；执行暂停还会阻止新运行和尚未开始的派发。对于可能已启动的执行，仍可继续观察或请求取消。暂停来源不会停止这些执行。身份删除是独立且不可逆的控制，仅在停用该来源身份时使用。

## 暂停单个 Job 的计划以进行维护

在 **Jobs** 中打开 Job，在 **Definition** 中确认其名称、命名空间及 **Schedule**。**Manual only** 的 Job 没有自动启动时间；其暂停设置在 Job 具有计划时生效。

如果控制项显示 **Read access**，可在提供 **Check change permission** 时使用其[核验所需授权](../accounts.md#check-a-specific-permission)，确认当前修订版本的权限后再申请访问。

在 **Execution controls** 中为计划 Job 启用 **Pause schedule**。编辑尚未保存时，**Unsaved changes** 会显示最后一次确认的控制设置。选择 **Save controls**，等待 **Controls saved**，或刷新控制项以确认暂停状态。如果维护窗口仅暂停自动调度，请保持 **Pause tasks** 的当前设置。

使用同一 Job 的 **Runs** 检查暂停前已接受的工作。只要 **Pause tasks** 未启用，这些工作仍具备执行资格。Run 阶段和 Attempt 证据说明其是否继续执行。暂停计划仍允许手动启动。

恢复前返回 Job 并核对当前控制项。其他运维人员打开 Job 时，控制项可能发生变更。如果 **Pause schedule** 仍开启，则关闭并保存；如果返回的控制项已显示关闭，则无需保存变更。在下一个预期时间后使用 **Refresh runs** 确认新的发生项。

## 恢复无响应的保存

保留草稿、目标、请求 UUID、摘要和原始 UID/resourceVersion。在 Console 中选择 **Check save outcome**，查看原请求的结果。

后来出现相同的定义，也可能是另一项操作保存的。应根据原请求的记录判断保存结果。再次写入前必须调查未知结果。持久化操作历史按操作者和目标限定范围；请求引用不授予访问权限。

写入 **Execution controls** 时会核对版本。控制写入响应丢失后，先读取当前控制，再决定是否再次写入。当前状态相同并不是独立的历史操作回执。

遇到 403 时，请工作区管理员检查目标的编写授权。遇到 409 时，重新加载定义并与草稿对照。即使 Console 仍可访问，Kubernetes API 不可用也会阻止检查、保存或就绪确认。

从旧 schema 升级的安装实例，必须先应用迁移 0028，才能检查 `namespace/name` 长度超过 64 个字符的定义。当前 schema 保留完整标识符。请参阅[数据库迁移流程](../database-setup.md#migration-execution-and-compatibility)。
