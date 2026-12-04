# 配置 Check 与 SLO

要监测服务是否可用，先创建定期访问服务地址的 HTTP Check，查看第一次探测的结果。再创建服务等级指标（SLI），统计成功探测的比例，并为指标设置服务等级目标（SLO）。在 SLO 中可以查看错误预算和预算消耗告警。

## 开始前

打开活动工作区，向管理员申请创建资源和查看结果所需的权限。

| 任务 | 权限操作 |
|---|---|
| 创建、查找 Check 并读取定义 | `check:Create`、`check:List`、`check:Get` |
| 列出并打开 Check 结果 | `checkrun:List`、`checkrun:Get` |
| 创建、查找 SLI 并读取定义 | `sli:Create`、`sli:List`、`sli:Get` |
| 创建、查找 SLO 并读取定义 | `slo:Create`、`slo:List`、`slo:Get` |
| 读取当前预算、预算历史和告警 | `slo:GetBudget`、`slo:ListBudgets`、`sloalert:List`、`sloalert:Get` |

读取结果、预算或告警时，OrbitJob 会检查这条记录所属的 Check 或 SLO 及其资源组。能读取定义的账户仍需另行获得相应的读取权限。

向安装运维人员确认本工作区的探测命名空间。配置了命名空间与租户映射时，Operator 使用该租户映射的命名空间中按字典序排列的第一个。显式使用单租户回退模式时，探测运行在 Operator Pod 所在的命名空间。该命名空间必须能拉取按摘要固定的探测镜像，并能在其网络策略下访问目标 URL。

## 创建并观察 Check

1. 具有 `check:Create` 权限时，打开 **Checks → New check**。输入 **Name** 和可访问的 **URL**，例如服务的健康检查端点。选择 **GET** 或 **HEAD**，并在 **Expected status** 中输入端点应返回的 HTTP 状态（100 至 599）；端点健康时返回 `200` 的情况下使用该值。不要在 URL 中放置凭据，因为该 URL 出现在已保存配置中。探测会比较所有信息性（1xx）响应后的最终 HTTP 状态，不跟随重定向，因此将重定向评估为最终响应。对于新 Check，GET 响应体超过 1 MiB 时失败；即使没有发送正文，声明的 Content-Length 超过 1 MiB 也可能使 HEAD 失败。端点支持 HEAD 且仅需响应头时，选择 HEAD。
2. 将 **Timeout (seconds)** 设置为至少 1。对于新 Check，连接超时取该值和五秒中的较短者；同一设置限制探测 Job 的活动时长，包括 Pod 启动。将 **Retry limit** 设置为 0 至 10。在 **Schedule** 中选择 **Interval**，输入至少 30 的 **Interval (seconds)**。对于 **Cron**，输入 **Cron expression**，例如 `*/5 * * * *`。需要 UTC 以外的时区时，打开 **Time zone** 设置 **Timezone**。
3. 选择 **Create check**。打开新 Check 的 **Configuration**，核对目标地址、预期状态码和调度配置。
4. 返回 **Results**。下一次计划执行后，选择 **Refresh** 并打开结果，查看其状态及时间。将计划执行时间 **Scheduled** 与结果行写入时间 **Recorded** 对照。显示的时间戳采用 UTC。共享结果页面地址可重新打开该结果，或选择 **Execution run ID** 旁的 **Copy ID**，在事件记录中保留执行标识。

   在提供 **Recorded HTTP probe** 时打开该区域，核查结果固定的版本、方法、预期状态和超时。响应区报告是否保留了观测到的负载数据。当 **Open execution Run** 可用时进入该链接，核查已记录的 Attempt 及保留执行输出。此链接要求使用不受资源组限制的凭据，并具有针对该 Run 的 `instance:Get` 权限。读取保留日志需要独立授权。探测的结果页面可能没有响应数据，但执行输出仍可能存在错误。使用 **Review current check settings** 准备后续探测，并核验从工作负载网络的可达性。如果没有结果，确认 Check 活动且 Operator 可以启动其探测。

Operator 默认每五秒扫描一次处于活动状态且已到 `next_run_at` 的 Check。如果计划执行时间早于当前修订版本的生效时间，且该次执行尚未获准，Operator 会跳过这次调度。因此，新建或恢复的 Check 可能要等到再下一个间隔或 cron 时间才会产生第一条结果。如果已接受的运行发布失败，Operator 可以在后续协调时根据已记录的身份重新发布同一次运行。使用 `check:Pause` 或 `check:Resume` 控制后续调度。对于暂停前可能已启动的执行，继续跟踪其结果，必要时另行处理。

## 创建 SLI

1. 在 Check 页面选择 **Create indicator**，在 **Name** 中填写名称。也可以打开 **SLOs → SLIs → New SLI**，填写名称，然后在 **Monitoring source** 中选择该 Check。
2. 如需用探测成功占比衡量可用性，在 **SLI type** 中选择 **Availability**，在 **Aggregation** 中选择 **Ratio**，在 **Good execution rule** 中选择 **Successful runs**。这会保存规则 `{"status":"success"}`。
3. 选择 **Create SLI**。在将指标用于目标前，核对监控来源、聚合方式及 **Good execution rule**。安装实例显示 **Measurement starts** 时检查该时间，并打开 **Good-event criteria** 查看已保存 JSON。较早的结果继续保留在 Check 历史中。对于当前探测，指标统计事件时间落在其配置有效期内的成功和失败结果。有可信的终止证据时，OrbitJob 使用已记录的容器完成时间，否则使用观测到结果的时间。在指标生效前完成的探测仍可能于之后出现在历史中。

通过 `POST /api/v1/slis` 创建 SLI 时，这三种来源的类型均填 `job_run`。根据来源填写 `source_config.source_uid`。

| 来源 | 填写的值 |
|---|---|
| Check | 在 Check 的数字 ID 前加上 `check-`。例如，Check 42 填 `check-42`。 |
| 作业 | 原样复制 `GET /api/v1/jobs/{id}` 返回的作业记录中的 `source_uid`。数字字段 `id` 标识单个修订版本。 |
| Function | 在 Function 定义的数字 ID 前加上 `function-`。例如，Function 7 填 `function-7`。 |

判定条件可以使用 `status`（`success` 或 `failed`）和 `duration_ms`。数值耗时条件支持 `==`、`!=`、`<`、`<=`、`>` 和 `>=`，阈值必须为有限非负数。延迟 SLI 要求耗时条件。可用性和质量 SLI 要求非空的良好事件条件。

系统按五分钟分桶聚合执行结果。窗口评估对完整桶使用汇总计数，对窗口仅覆盖一部分的桶使用带时间戳的事实，包含窗口起点并排除终点。调度遵循情况没有专用的 SLI 数据来源。选择所用来源能够产生的数据作为判定条件。

## 创建并查看 SLO

选择当前工作区中有权访问的 SLI。如果凭据受资源组限制，SLI 必须属于同一资源组。Operator 执行探测，Scheduler 根据指标数据计算预算并产生预算消耗告警。

### 在 Console 中创建

1. 在指标页面选择 **Create objective**，也可以打开 **SLOs → Objectives → New SLO**，然后在 **Service indicator** 中选择该 SLI。
2. 输入名称和 **Target (%)**。在 **Rolling window (hours)** 中输入 1 至 8760 的整数，一天的滚动窗口填 `24`。将 **Fast burn threshold** 设为高于 **Slow burn threshold** 的值。
3. 选择 **Create SLO**，在 **Budget** 标签页的 **Objective settings** 中确认目标和窗口。

### 通过 HTTP API 创建

发送 `POST /api/v1/slos` 请求，填写 `name`、`sli_id`、表示比例的 `target` 和 `window_duration`。通过 `window_type` 选择 `rolling`（滚动，默认）、`calendar`（自然月）或 `quarterly`（自然季度）。Console 创建表单支持按整小时设置滚动窗口。自然月、自然季度或需要精确到小时以下的滚动窗口应通过 API 配置。

解析后的 `target` 必须介于 `0.0001` 和 `1` 之间，最多保留四位小数，对应 0.01% 至 100%，步长为 0.01 个百分点。每个消耗速率阈值最多保留两位小数，且必须介于 `0.1` 和 `9999.99` 之间；省略或填写零使用对应默认值。生效的快速阈值必须大于生效的慢速阈值。精度超限或越界的值返回 HTTP 400，不会在存储时舍入。

三种窗口都必须填写 `window_duration`。使用范围为 `1s` 至 `8760h` 的 Go 时长，解析结果必须为整秒。一天填 `24h`，30 天填 `720h`。API 按准确时长存储有效值。小于一秒或包含不足一秒余量的值会返回 HTTP 400，错误字段为 `window_duration`。按天计算的时长请换算为小时，解析器不接受 `d` 后缀。自然月和自然季度按日历边界计算。

### 读取预算和告警

在另一次计划探测完成并经过 Scheduler 下一次评估后打开 **Budget**。同时核查允许、已消耗和剩余错误数量及预算状态。使用 **History** 查看较早评估，使用 **Alerts** 查看消耗速率告警。各读取需要[开始前](#before-you-begin)规定的相应授权。Deny 或权限边界可能阻止对请求范围的列表读取。

**No budget recorded** 表示安装实例尚未返回该目标的评估。来源不活动或窗口缺少符合条件的观测时，评估可能报告 **Coverage not established**。核查 **Evaluated** 和已记录的说明，然后打开关联 SLI，确认来源及测量起始时间。**History** 保留各返回窗口的状态及已记录说明。比较显示的 UTC 窗口和评估时间戳。较早响应可能省略评估时间或说明。

窗口仅覆盖历史桶的一部分，而该桶缺少完整的带时间戳事件清单时，预算状态为 `unevaluated`，原因为 `dependency_unavailable`。Scheduler 在该次评估中保留现有告警，不使用整个桶的汇总计数估算缺失部分。

交接某次保留评估时，从 **History** 打开对应窗口，并共享生成的地址。请接收方在同一工作区使用对目标的 `slo:Get` 和 `slo:ListBudgets` 权限打开它。重新打开链接将读取该窗口当前保留的评估。出现较新评估时，链接继续标识同一窗口。选择 **Back to budget history** 核查其他窗口。窗口不可用时，确认工作区并检查保留历史。

API 客户端可以使用 `GET /api/v1/slos/{id}/budgets` 读取同一记录，将 `budget_id` 设置为历史条目返回的 ID。省略历史条目 ID 的较早版本仅提供分页视图。

100% 的目标允许零次错误；记录一次错误即耗尽预算。即使允许错误数为零，**Budget** 和 **History** 仍显示已保存的评估状态。此时消耗比例不可用。

显示 **At reporting limit** 的告警具有已保存的消耗速率值 `999999`。Scheduler 在消耗速率达到或超过报告上限，以及允许事件数为零但记录到失败时使用该值。打开目标，并使用 **History** 比较较早窗口的已记录数量及状态。**Budget** 显示当前窗口。

暂停 SLO 会停止正常评估，并保留其定义和历史。

### 从消耗速率告警追踪 Check 结果

打开 **Alerts** 并选择已记录告警。使用 **Copy Alert link** 向在其工作区具有访问权限的读取者共享链接。位于其他工作区的读取者应先确认切换，Console 才会请求告警。

打开告警上的 **Budget window #…**，读取与该告警关联的预算记录。读取者需要对目标具有 `slo:Get` 和 `slo:ListBudgets` 权限。窗口显示其保留评估，包括同一窗口之后的评估。告警上的 **Burn at trigger** 保留已记录的触发值。使用 **Back to Alert** 返回告警。

检查探测结果时，进入告警的 **Objective** 链接，打开 SLI 并选择其当前 Check 来源。如果对各相关记录均具有读取权限，Check 的 **Results** 页面将显示告警的准确触发时间。使用该时间作为选择附近结果的参考。消耗速率告警描述聚合评估，各 Check 结果具有各自证据。

打开 **Recorded time range**，输入带时区的边界并选择 **Apply range**。下界包含其时间戳，上界不包含。范围使用结果的 **Recorded (UTC)** 时间。使用 **Result status** 将列表缩小至失败，再打开结果，比较计划、启动和完成时间并检查响应证据。复制筛选后的 Results 地址，供具有同一工作区访问权限的核查人员使用。

当安装实例在 OpenAPI 文档中声明这些边界时，API 客户端可以在 `GET /api/v1/check-runs` 上将 `created_from` 和 `created_before` 与 `check_id` 及 `status` 结合使用。较早安装版本提供 Check、状态和分页筛选。

### 替换窗口时长为零的旧 SLO

时长校验在创建时执行，已有定义按原值保留。如果旧 SLO 显示 `0s`，无法从该值恢复此前被截断的时长。使用 `slo:Pause` 和当前版本停止常规评估，并保留定义和历史记录。复核预期窗口并确认符合创建要求后，再创建替代 SLO。

## 恢复后验证计划

恢复后打开 **Results** 并选择 **Refresh** 读取当前 Check 状态。**Next scheduled** 以 UTC 显示该 Check 计划中的时间。使用新结果记录的 **Scheduled** 时间确认实际执行了哪次探测。较早的结果及其原始时间戳继续保留在历史中。计划探测尚未启动时，核查执行控制。

## 交接恢复证据

如果交接从 **Runs** 开始，打开 Check 执行，并在 **Open Check result** 链接可用时选择它。这需要对保留结果具有 `checkrun:Get` 权限。结果对应一次探测，Run 展示该次执行的各 Attempt。使用 **Back to Run** 返回先前检查的 Attempt。

打开受影响端点所属 Check 的 **Results**。下一次计划探测后选择 **Refresh**。打开近期 **Success**，比较其 **Scheduled** 和 **Recorded** 时间与事件窗口。另行打开较早的 **Failed** 结果，记录其包含的证据。随后核查成功结果之后记录的其他结果。如果较新的结果失败，附上其链接，并报告持续恢复尚未确认。在各结果中选择 **Copy Check result link**，向下一班次共享这些链接、Check 名称和预期状态。位于其他工作区的接收方应在加载结果前确认指定工作区。接收方需要活动成员身份和对该结果的 `checkrun:Get` 权限。

当状态或记录时间筛选返回 **No matching results** 时，调整筛选条件核查其他历史。**Clear status filter** 保留记录时间范围并返回第一页。对于已暂停 Check，空结果仅描述所选筛选范围。等待新结果前，应另行核查调度计划。

## 更改或移除监控资源

执行需要版本的 Check、SLI 或 SLO 修改前，先读取当前版本。暂停 SLO 需要 `slo:Pause`，恢复 SLO 需要 `slo:Resume`。删除 Check、SLI 或 SLO 分别需要 `check:Delete`、`sli:Delete` 或 `slo:Delete`。按 [OpenAPI](../../api/openapi.yaml) 的要求，将版本放入 DELETE 请求体。

指标详情页面中，`sli:Get` 允许查看其设置。**Create objective** 需要独立的 `slo:Create` 授权。**Delete** 要求对该指标的工作区及资源组具有 `sli:Delete` 权限。未报告此删除权限的旧版 Admin API 仍可向 Console 提供指标详情。

### 恢复未确认的创建

在同一标签页、账户会话和工作区重新打开创建表单。未确认的提交保留其名称，并使 **Create** 不可用，包括重新加载后。选择 **Find submitted name** 搜索当前列表。打开任何匹配记录，将其已保存配置与拟提交内容对照。搜索可能返回多个条目。

核对结果后，重新打开表单并使用 **Discard draft** 清除未确认的提交。这会清除本地创建状态。结果仍不确定时保留该提交，因为再次创建请求可能重复已接受的资源。

结果投影和去重参阅[架构](../architecture.md#terminal-recovery-and-slos)。父资源和集合授权参阅[安全](../../SECURITY.md#monitoring-evidence)。
