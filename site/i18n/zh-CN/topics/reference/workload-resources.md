# 工作负载资源参考

OrbitJob 的 Kubernetes 资源使用 `workloads.orbitjob.io/v1alpha1`。通过 Console 或类型化定义 API 可以创建 ScheduledJob 和 WorkflowJob。直接向 Kubernetes 提交定义时，写入方必须具有命名空间 RBAC 权限和相应的准入授权。定义获准后，还要等 Operator 完成协调，相应修订版本才能运行。

## 定义创建与旧资源

通过默认的类型化定义 API 创建 ScheduledJob 或 WorkflowJob 时，请设置 `executionPolicyVersion: 1`。下文有关版本 0 或省略版本的说明适用于已有定义和底层 CRD。安装管理员可显式启用旧版适配器。

## ScheduledJob

| `spec` 中的字段 | 含义 |
| --- | --- |
| `schedule` | 为空或省略表示仅手动。配置的调度使用受支持的五字段 cron 语法。 |
| `executionPolicyVersion` | `1` 接受显式重试和资源策略；省略或为 `0` 时保留旧策略。 |
| `retrySafe` | 版本 1 中，`jobTemplate.backoffLimit > 0` 或 `retryPolicy.maxAttempts > 1` 时必填。声明它不会使对外部系统的操作具有幂等性。 |
| `suspend` | 停止自动调度并拒绝手动触发；不取消已经运行的执行。 |
| `concurrencyPolicy` | `Allow`、`Forbid` 或 `Replace`。结果未知的执行可能继续占用 Forbid 名额。 |
| `misfirePolicy` | `Skip`、`FireOnce`（默认）或 `CatchUpBounded`。当前分钟没有匹配的启动时间时，选择是否补跑错过的自动调度。 |
| `timeoutSeconds` | 复制到运行，并作为 `activeDeadlineSeconds` 应用于每个 Attempt 的 Kubernetes Job。它不限制多个 Attempt 合计的 Run 总耗时。 |
| `jobTemplate.image` | 必填容器镜像；镜像仓库访问是安装前提。 |
| `jobTemplate.command`、`jobTemplate.args` | 字面参数数组。只有显式选择 shell 作为命令时才使用 shell。 |
| `jobTemplate.backoffLimit` | 一个平台 Attempt 内的 Kubernetes Job 重试预算。 |
| `jobTemplate.resources` | 执行策略支持的 CPU、内存和临时存储请求及限制。 |
| `retryPolicy.maxAttempts` | 平台 Attempt 数量上限，包括首次。省略时解析为一次；CRD 中显式提供的值必须至少为一。版本 1 在确认任务 OOM 终止后可以提前停止重试；参见[重试行为](../concepts/execution-model.md#retries-and-deadlines)。 |
| `history.successfulRuns`、`history.failedRuns` | 按结果保留的终态运行。零值选择平台默认值，不表示无限历史。 |

Operator 默认回查一小时内匹配 ScheduledJob cron 表达式的时间。当前 UTC 分钟
内存在匹配时间时，本轮只考虑该时间。当前分钟没有匹配时间时，`Skip` 不选取
候选时间，`FireOnce` 选取最近一次，`CatchUpBounded` 在上限内选取最近
的若干次，并按时间顺序处理。安装后的 Operator 默认每轮为每个 ScheduledJob
最多选取一次补跑。调度实现的回查窗口上限为 24 小时，补跑次数上限为 100。
候选时间必须在活动修订版本的有效期内，且仍须通过并发及其他准入检查。
示例见[生成调度](../tasks/manage-jobs.md#generate-a-schedule)。

版本 1 按下表补齐省略的请求和限制，再校验 CPU、内存和临时存储的最终值是否超过接受上限。

| 资源 | 默认请求 | 默认限制 | 接受上限 |
| --- | --- | --- | --- |
| CPU | `100m` | `1` | `16` |
| 内存 | `128Mi` | `256Mi` | `64Gi` |
| 临时存储 | `100Mi` | `1Gi` | `100Gi` |

数量必须为正数，CPU 精度最多为毫核，字节数量必须是整数个字节。请求不能超过
限制。表中上限用于校验配置，实际节点容量需另行确认。已接受修订版本保留其规范化值。
配置原生工具时，参阅[执行策略实现](../../internal/domain/executionpolicy/policy.go)
和[随包分发的 CRD](../../charts/orbitjob/crds/workloads.orbitjob.io_scheduledjobs.yaml)。

类型化模板不接受任意 Kubernetes Pod spec。仅配置受支持字段；任意环境变量、
卷挂载和 Pod 安全设置不属于此 API 接受的字段。完整编写流程请参阅
[管理作业](../tasks/manage-jobs.md)。

## WorkflowJob

| `spec` 中的字段 | 含义 |
| --- | --- |
| `executionPolicyVersion` | 版本 `1` 在接受执行前固定引用任务修订版本；省略时保留旧的逐任务选择方式。 |
| `schedule`、`timeZone` | 可选 cron 调度和 IANA 时区。空调度表示仅手动；提供的时区仍必须有效。 |
| `suspend` | 停止自动调度，同时保留手动启动。 |
| `concurrencyPolicy` | `Allow` 或 `Forbid`；WorkflowJob 不支持 `Replace`。 |
| `timeoutSeconds` | Workflow 按实际经过时间计算的截止时间，由 Operator 执行。Operator 故障会延迟超时处理。 |
| `failPolicy` | `FailFast`（默认值）在步骤进入失败终态后停止创建新步骤；`Continue` 继续按依赖和条件评估其余任务。具体行为见下文。 |
| `tasks` | 非空命名任务列表，引用同命名空间 ScheduledJob。任务引用的依赖必须存在，且依赖关系不能形成循环。 |
| `history` | 按结果设置的终态工作流历史限制。零值选择默认值。 |

`FailFast` 允许已创建的步骤继续运行。尚无步骤的任务在依赖已确定结果后，以 `fail_fast` 原因标记为跳过；仍等待运行中依赖的任务暂不作判定。任务已可启动但其引用的 ScheduledJob 不可用时，该任务被跳过，`FailFast` 停止创建新步骤。`Continue` 允许任务在依赖结束后运行，包括依赖失败的情况，但必须满足已声明的条件。某个依赖任务被跳过时，依赖它的任务也会被跳过；未声明条件时，依赖失败本身不会使下一任务跳过。

未请求取消 Workflow 时，两种策略都会在所有任务均已确定结果后汇总：如果某个步骤失败，或某个任务因 ScheduledJob 引用不可用而被跳过，Workflow 结果为失败。仅因条件不满足而跳过不会使其失败。执行或取消证据未知时，Workflow 保持非终态。Workflow 取消和截止时间处理独立于 `failPolicy`，会停止新工作并请求取消执行中的步骤。

条件通过阶段比较（`eq`、`ne`、`in`、`not_in`）或数值 `attempts`/`duration_ms`
比较（`lt`、`le`、`gt`、`ge`）读取已声明依赖，不读取任意任务输出，也不构成
通用数据流系统。整数值必须保持精确。请参阅
[WorkflowJob CRD](../../charts/orbitjob/crds/workloads.orbitjob.io_workflowjobs.yaml)
和[Function 与 Workflow 任务](../tasks/functions-and-workflows.md)。

## JobRun 与 WorkflowRun

运行资源表示执行意图和观测。普通用户应通过已授权 API 触发或取消，不应构造
任意运行资源。运行标识来源和触发项，固定执行内容，并记录可信写入方提供的操作者。

`Succeeded`、`Failed` 和 `Canceled` 是 JobRun 终态结果。WorkflowRun 还具有
终态 `Rejected`，表示执行在准入期间被拒绝。`ExecutionUnknown` 和
`CancelUnknown` 保留未解决的证据状态。仅凭 Job 缺失、空 Pod 列表或取消请求
已被接受，均不能确定终止。请参阅[执行模型](../concepts/execution-model.md)。

## 定义接受与就绪

类型化 API 写入使用预演摘要、稳定请求 UUID，以及预期不可变 Kubernetes 身份
和资源版本。准入响应成功表示定义已被接受。触发请求版本前，检查已观测的 generation、活动修订版本和就绪状态。无法确定写入是否成功时，使用相同请求身份和当前
状态核对，避免提交不同写入。请参阅[管理作业](../tasks/manage-jobs.md)。
