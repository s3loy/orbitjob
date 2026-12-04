# 已知问题与验证缺口

规划安装、判断结果未知的 Run 或选择恢复演练场景时，请考虑以下限制。特定构建和集群的测试结果见[验证记录](verification.md)。当前源码已实现的功能见[项目状态](status.md)。

## 当前实现缺口

### 数据库尚未完整约束监控派生数据的完整性

审计记录的仅追加缺陷已修复，`orbitjob_admin` 对核心执行台账仅具有读取权限。但 `sli_snapshots` 到 `slis`、`budgets` 到 `slos`，以及 `budget_alerts` 到 SLO 和预算记录的单 ID 外键尚未完整约束租户及父记录的一致性。`orbitjob_admin` 还保留对 `check_runs`、`sli_snapshots`、`budgets` 和 `budget_alerts` 的 `INSERT`、`UPDATE` 及 `DELETE` 权限。因此，直接数据库访问、SQL 注入或遭入侵的内部写入方可以修改这些监控派生数据，或创建不一致的关联。这一限制不能证明普通 HTTP 请求可绕过租户隔离。参阅[问题 #79](https://github.com/s3loy/orbitjob/issues/79)。

### CLI get 命令尚未校验返回资源的 ID

CLI 为 `jobs get`、`checks get` 和 `runs get` 发送请求的 ID，但普通输出和 `--json` 均接受任意正值响应 `id`，不检查其是否与请求的 ID 一致。HTTP 和网络错误处理的修复未覆盖这一身份校验。应将响应 `id` 与目标 ID 比较，或使用显式校验两者相等的 API 客户端。参阅[问题 #83](https://github.com/s3loy/orbitjob/issues/83)。

### Chart 未提供 Admin 镜像仓库策略配置项

Admin 进程接受 `IMAGE_APPROVED_REGISTRIES` 和 `IMAGE_PRIVATE_REGISTRIES`，但当前 Chart 既没有对应配置项，也没有通用环境变量覆盖项。仅通过 Helm `--set` 无法配置这些进程选项。工作负载仓库需要扩展策略时，应维护经过审查的 Deployment 定制，并单独验证 Admin 的仓库访问与节点镜像拉取。节点级镜像站不会配置 Admin 解析器。参阅[镜像站配置](operations/registry-mirrors.md)。

### Check 结果可能缺少响应观测数据

保存的配置及最终 Run 阶段可能比探测输出保留得更久。如果对应 Run 仍被保留且可访问，请使用 Check 结果上的执行链接。探测错误输出可帮助识别传输故障。空结果负载或缺失日志不能证明端点实际返回的 HTTP 状态。参阅[创建并观察 Check](tasks/checks-and-slos.md#create-and-observe-a-check)。

### 验证故障恢复需要在实际安装中完成演练

负载测试工具针对 Operator、Admin API、PostgreSQL 和 Scheduler 的故障分别准备恢复探针。验证时要核对租户台账记录、Kubernetes 资源的归属关系、测试程序连续记录的观测日志，以及 Scheduler 对预算的计算结果。仅凭副本就绪或人工报告，无法确认恢复成功。探针未准备就绪、缺少来源观测或日志中断时，结果均为 `INCONCLUSIVE`。测试程序将日志保存在内存中；一旦重启，即使能观察到后续执行效果，也无法补回本次测试中断的记录。

这些检查需要针对实际候选版本运行已安装故障场景，才能用于适用性验证。它们不能证明任意网络分区或 Lease 丢失后的恢复。参见[负载测试](loadtest-guide.md)和限定范围的[验证记录](verification.md)。

### 尚未测量新机器完成快速入门所需的时间

项目尚未在新机器上测量快速入门耗时。实际安装时间取决于下载速度、镜像构建时间和主机资源。安装检查参见[验证记录](verification.md)，接入范围参见[产品需求](prd.md)。

### 查看者在 Console 中确认工作区访问权限

Console 为已登录的 Viewer 显示分配的工作区及角色。部署身份（包括 Helm 发行、Chart 版本及集群）可通过安装环境维护人员的网关及发行检查获得。接收方及维护人员的步骤参阅[确认团队 Console 交接](setup/installation.md#confirm-a-team-console-handoff)。

### 没有活动管理员的工作区

在整个安装环境内禁用账户会撤销该账户的会话并保留其成员资格记录。如果禁用账户是某个活动工作区的唯一管理员，安装实例管理员仍可查看工作区元数据，但管理其成员需要在该工作区中持有活动管理员成员资格。重新启用被禁用账户后，该账户持有者再次登录时会恢复已有成员资格。

对于在较早版本通过成员资格变更已经失去最后一位管理员的工作区，当前 Console 没有成员资格恢复操作。常规账户停用前，请使用[工作区交接流程](tasks/manage-access.md#hand-off-workspace-administration)。

### 按资源组筛选的浏览链接覆盖 Check

Console 可以从 **Administration → Resource
groups** 打开某个组的 Check 列表。其他监控列表及 Function 列表继续使用其已有的工作区或凭据范围。因此，仅限某个组的策略可能允许访问单条记录，却拒绝普通工作区列表。参阅[资源组 Check 交接](tasks/manage-access.md#hand-off-a-resource-groups-checks)。

### Job 创建权限取决于目标定义

在具有执行命名空间的工作区中，Jobs 页面会在编写者选择命名空间及名称之前提供草稿编辑器。集群检查对所选定义评估 `job:Apply`。工作区级的能力探测无法证明对特定定义的访问权限，因为策略可能仅对该定义授权。参阅 [Job 编写授权](accounts.md#grant-job-authoring-access)。

### Job 详情链接可能在更新后失效

Job 详情 URL 标识活动修订版本的数字 ID。新的修订版本成为活动版本后，较早的 URL 可能返回 HTTP 404，即使 Job 仍存在于工作区中。请在同一工作区打开 **Jobs**，搜索原 Job 名称，验证命名空间并检查活动修订版本的 **Definition →
Definition identity**。参阅[浏览器验证](verification.md#reviewing-a-shared-job-update-2026-11-27)。

### 执行证据可能始终无法恢复

已绑定的 Job 消失且缺少可信的终止证据时，Run 可能进入 `ExecutionUnknown`。Pod 列表为空、节点丢失或对象被强制删除后，原进程仍可能在运行。处于 `ExecutionUnknown` 或 `CancelUnknown` 的 Run 尚未结束，会继续占用 Forbid 并发槽，常规历史清理也会跳过这些 Run。系统没有强制释放 API。长期无法确认执行结果时，可能需要人工隔离，并单独审查恢复方案。

新工作负载 Pod 会保留容器退出证据，直到 Operator 提交证据。因此 Operator 或数据库中断可能使已退出 Pod 及其 Job 继续存在。移除安装前，应恢复兼容 Operator 和数据库，并遵循[升级检查](operations/upgrading.md)。没有这类保护的历史工作负载不会在升级时获得缺失证据。

没有可信容器退出状态的终态 Pod 仍应视为未知，即使 Kubernetes 报告 Job 失败。此情况包括清理期间标记为 Failed 的未调度 Pod。其证据保留状态将持续，直至另行审核的恢复操作确定哪些内容可以安全移除。参阅[已安装环境调度及截止时间检查](verification.md#investigating-a-pod-that-could-not-be-scheduled-2026-11-27)。

### 调度遵从性没有专用 SLI 派生

台账记录 `scheduled_for`，但支持的 SLI 类型和运行结果条件不会派生专用调度遵从性指标。已有状态和时长 SLI 不能完整衡量调度遵从性。词汇定义位于 `internal/core/domain/sli/create_input.go` 和 `criteria.go`；`scheduled_for` 本身不是遵从性求值。

### 缺失的 Job Run 没有该次计划执行的调度判定

Run 历史公开已准入计划执行所记录的计划时间。如果某个预期时间没有 Run，当前暂停状态及错过启动策略可作为调查上下文，但不能据此证明过去发生了跳过、暂停或错过调度窗口。在启动替代工作之前，遵循[缺失计划执行调查](tasks/manage-jobs.md#investigate-a-missing-scheduled-delivery)流程。

### 复现历史 Job 需要重新审核其输入

手动触发 Job 使用确认时所选的活动修订版本。Run 历史保留较早执行的修订版本及可用执行证据。若要复现较早的执行，应通过编写流程核对所需配置及输入版本。参阅[失败执行流程](tasks/manage-jobs.md#review-a-new-run-after-a-failed-delivery)。

### Job 资源请求覆盖 CPU、内存及临时存储

ScheduledJob 定义接受这三种资源类型，表单公开其请求及限制。YAML 导入及工作负载 API 在创建 Attempt 前拒绝 GPU 及其他 Kubernetes 扩展资源请求。Kubernetes 在调度期间检查节点容量。参阅[配置执行行为](tasks/manage-jobs.md#configure-execution-behavior)。

### Workflow 取消从台账开始

已接受的 WorkflowRun 可能在 Operator 记录其父 Run 前一直处于待处理状态，例如引用的 Job 没有符合条件的修订版本。台账 Run 尚不存在时，回执可以显示 Operator 报告的阻塞原因。观测缺失或不可用时，结果仍未确认。Console 取消需要父 Run ID。考虑启动替代工作前，请通过[待处理 Workflow 流程](tasks/functions-and-workflows.md#observe-a-pending-workflow)检查原请求。

### Function 回执关联需要保留的台账证据

查询终态 Function 调用需要保留的历史行，以及同一 Function 下唯一的台账关联。如果该关联缺失或存在歧义，回执无法确定终态详情或日志页面。在不支持精确筛选的旧服务器上，Console 每次观测最多检查 50 页，每页 20 条终态记录。分别读取活动和终态记录的方法参阅[查找调用](tasks/functions-and-workflows.md#manage-and-invoke-a-function)。

### SLI 退役保留未解决历史

原始 Run 已删除、所有计划成员均有匹配事实，且计划和最新事实均超过最短 30 天重放期限后，Operator 才会按有界分页退役重放明细。可查询的 `unavailable` 事实会保留到支持的最长 SLO 窗口，当前为 8760 小时。已评估样本及其关联计划会保留到所在五分钟桶完全超出该窗口，以便在 Run 历史清理后仍能准确计算窗口边缘。这些明细可能保留约一年再加一个桶，PostgreSQL 容量应按这段历史估算，不能仅按最短 30 天期限估算。缺少事件时间的不可评估观测、投影不完整或 Run 被保留都会阻止自动退役。聚合快照和观测状态继续保留。

来源锁和事件运行锁串行化计划创建、事实记录和退役；已退役计划不能授权再次增加计数器。维护包含仍在 Operator 命名空间映射中的非活动来源和已暂停租户。将租户从该映射移除，也会将其从自动维护中移除。应保留其数据供显式审查。参见[结果恢复](database-setup.md#writer-cutover)。

## 运维与兼容性约束

- **较长定义身份需要迁移 0028。** 较旧模式将审计 `resource_id` 限制为 64 字符，可能在 checked save 时拒绝本身有效的 `namespace/name`。当前迁移扩展已有分区中的该列，不会截断审计身份。部署匹配应用前，应遵循[数据库迁移流程](database-setup.md#migration-execution-and-compatibility)。

- **账户功能推出需要安装环境检查。** 个人账户需要迁移 0027、正确的 Console 源及带外设置和恢复工具。直接创建账户及分配成员资格需要迁移 0030 和匹配的 Admin 镜像。保留原 API 密钥及迁移输入渠道，停止旧写入方，并在协调切换后验证个人会话、已有自动化及保留历史。
- **已有安装需要各自的维护验证。** 原生 kind 网络策略执行和有界采集器文件系统已在可丢弃集群中演练。安装自身的流量、挂载、容量和重启检查通过前，验证标志必须保持未设置。使用 Docker Desktop 时，存放虚拟磁盘的主机文件系统也必须至少有 40 GiB 可用空间。安排变更前应遵循[本地维护](local-maintenance.md)。

- **收敛检查观测的是已投影 JobRun 台账。** 托管运行器现在使用 `loadtest settle`，结合事务局部租户上下文和本次运行记录的修订版本 ID。观测缺失或查询错误仍属于未知。零计数不能证明未投影 CR 已完成，不会停止活动 cron 定义，也不能证明故障恢复；独立验证器仍负责最终判定。
- **历史投影切换。** 迁移 0012 保留旧聚合并确认已有终态行。它无法区分之前已计数的历史事件和遗漏的投影。自动恢复覆盖之后的终态转换；较早缺失投影需要离线审查。应用迁移前停止旧 Operator，之后启动新版本；新旧写入方重叠可能破坏去重。
- **迁移校验和通道不同。** 已有 Helm ConfigMap 的 `|-` 投影移除末尾 LF 字节；迁移器对实际输入计算哈希。因此对于已有台账，原始目录和 Helm 挂载 SQL 不是可互换的校验和通道。保留其原始输入通道，并同时保留源码清单和投影清单；绝不能重写已记录校验和。参见[数据库设置](database-setup.md#writer-cutover)。
- **凭据轮换需要协调。** 单独更改安装 Secret 不会改变 PostgreSQL 角色密码，也不会改变运行中 Pod 的环境。遵循[数据库设置](database-setup.md)中的 owner-init 和升级流程，验证新连接和重启后的工作负载。通过信任规则建立的回环或端口转发连接不能证明所提供密码有效。
- **集成测试需要可丢弃数据库。** 测试可能重建模式、准备角色并更改数据。专用 `TEST_DATABASE_DSN` 绝不能指向安装状态。支持的命令和串行化方式参见 [CONTRIBUTING.md](../CONTRIBUTING.md) 和 Makefile；没有强制的机器专属测试端口或容器名称。
- **命名空间接入必须显式完成。** 工作负载命名空间必须包含在 `operator.namespaceTenants` 中，并获得对应 RBAC。仅新增租户行不会准备命名空间或扩大 Operator 权限。
- **已部署镜像可能仅在其源节点上可用。** 单独的运行时镜像 ID 可能标识一个没有可拉取仓库摘要的本地镜像对象。在认定安装环境可复现之前，应根据仓库引用或可转移归档验证每个镜像。参阅[已部署镜像证据](operations/troubleshooting.md#record-deployed-image-identities)。
- **外部工作可能重复。** Job 退避和平台重试可能再次执行工作负载代码，重复产生外部副作用。需要时，工作负载必须通过幂等性确保重复副作用安全。工作也可能在应用代码执行前失败，因此重试不能保证业务副作用一定发生。成功触发响应确认的是运行资源，不代表工作负载已完成，也不代表台账行已对查询可见。

## 仍需现场证据

受控恢复场景不能证明任意网络分区恢复、生产韧性或通用 Job/Pod 垃圾回收时序。升级、回滚和备份恢复必须针对所涉及的实际源码、数据库历史和部署配置验证。已完成检查和待验证场景参见[验证记录](verification.md)。

2026-11-30 的本地 v0.3.0 候选版本检查未启动安装生命周期、完整的已安装 Console 测试，或从已发布 v0.2.1 版本开始的升级。原因是本地主机未满足文档规定的 Docker 资源要求。这三项结果尚未验证，不属于安装失败结果。参阅[本地验证记录](verification.md#local-v030-candidate-repair-and-qualification-2026-11-30)。

一次本地 kind Function 执行中，任务容器在 Job 配置的截止时间前以 0 退出。该 Job 随后报告 `DeadlineExceeded`，调用记录了 Job 的失败结果。Job 条件延迟的原因尚未验证。参阅 [Function 调用期间的暂停交接证据](verification.md#checking-a-function-paused-during-an-invocation-handoff-2026-11-27)。

负载配置持续时间和托管选项定义在 [test/load/config/](../test/load/config/) 和[负载工作流](../.github/workflows/loadtest.yml)中。读取 `result.json` 中的产品结论；仅负载工具执行成功不构成适用性验证。
