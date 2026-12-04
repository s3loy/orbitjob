# 管理工作区访问权限

向工作区添加账户，或为脚本签发具名 API key。首先确定调用方在目标工作区所需的操作。例如，可以触发 Job 的人员还需要独立授权，才能追踪 Run 或读取其输出。

## 开始前

- 使用自己的账户登录可信 Console 地址。管理成员和 API key 时，选择目标工作区。更改成员需要该工作区的活动管理员成员身份。创建工作区或账户需要安装实例管理员权限。
- 确认自己的有效策略允许授予目标权限。委派同时检查 Allow、Deny 语句及权限边界。
- 读取成员列表和通过浏览器更改访问权限时，准备确认密码。密码确认有效期为 15 分钟。创建一次性自动化密钥前，准备私密交付渠道及密钥存储。

## 选择所需能力

| 任务 | 所需操作 |
|---|---|
| 查找和查看作业 | `job:List`、`job:Get` |
| 创建或更新类型化作业定义 | `job:Apply` |
| 触发作业 | `job:Trigger` |
| 列出和查看运行 | `instance:List`、`instance:Get` |
| 取消运行 | `instance:Cancel` |
| 读取或下载作业运行日志 | `instance:ReadLogs` |
| 删除作业运行日志 | `instance:DeleteLogs` |
| 创建或更新 Function | 分别为 `function:Create`、`function:Update` |
| 调用 Function | `function:Invoke` |
| 读取或删除 Function 日志 | 分别为 `function:ReadLogs`、`function:DeleteLogs` |
| 创建或更新 Workflow 定义 | `workflow:Apply` |
| 触发或取消 Workflow 运行 | `workflow:Trigger` |
| 暂停执行准入 | 对应来源种类的 `ManageExecution` 操作 |

Check、SLI、SLO、预算和告警的集合读取与详情读取具有独立操作。父定义授权不隐含所有派生读取。即使另一个策略允许某项操作，显式 Deny 和权限边界仍然生效。

集合列表或摘要要求针对完整查询范围具有对应的 List 权限。针对单项资源拒绝该 List 操作时，整个请求会在读取记录或计数前被拒绝。仅拒绝 Get 不禁止 List。策略、资源组和 API key 清单覆盖整个租户；其 List 授权必须覆盖该范围，包括使用绑定资源组的凭据时。

Job、Workflow 和实例接口无法执行资源组范围控制时，要求凭据不受资源组限制。Check、Function 和监控接口根据已保存的父资源确定所属资源组。请求引用或猜测的资源 ID 不授予任何权限。

## 为团队设置工作区

1. 以安装实例管理员身份打开 **Administration → Workspaces**，选择 **New workspace**，输入显示名称及唯一 slug，再选择 **Create workspace**。按 slug 查找新行。
2. 使用该行中的 **Manage members**，为团队账户授予所需访问权限。
3. 向团队提供可信 Console 地址、工作区名称和 slug。请接收方使用自己的账户登录，在 **Account → Open workspace** 中确认工作区。如果未显示工作区，在该工作区的 **Manage members** 视图中核查成员身份。
4. 告知团队可以运行工作负载前，打开新工作区所在行的 **Execution setup**。尚未分配命名空间时，通过 **Copy workspace ID** 向安装运维人员提供 ID，按[命名空间分配流程](../setup/installation.md#add-an-execution-namespace-for-another-workspace)完成配置，再选择 **Recheck execution setup**，确认显示预期命名空间。

## 添加 Console 成员

在目标工作区打开 **Administration → Accounts**。变更访问权限前，核查 **Members of** 下的 slug，尤其是两个工作区使用相同显示名称时。选择成员将承担的工作。**Build workloads** 允许同事在一个工作区内创建、编辑、运行和诊断 Job 及 Workflow。**Review runs** 授予执行结果读取权限。**Run workloads** 另外授予执行操作及日志读取权限。**Manage members** 还授予工作区成员管理权限。需要不同的操作或资源范围时，选择 **Custom policies**。

输入现有账户的用户名并选择 **Add member**。对于新账户，先完成[账户创建](../accounts.md#create-an-account)。安装实例管理员可在 **Installation accounts** 中核查 **Password setup pending**，账户持有人丢失设置链接时可以替换该链接。更新现有成员时，选择 **Change access**，核对新角色及策略选择，再选择 **Save access**。委派受限于您的有效授权和策略边界。较窄的编写授权参阅[授予 Job 编写权限](../accounts.md#grant-job-authoring-access)。

管理临时授权前，读取成员所在行的 **Assigned policies** 以及任何策略边界。选择该行中的具名策略，核对其已保存的操作和资源范围。关闭策略文档可返回同一成员。该文档仅展示单个策略。如果决策取决于成员的有效访问权限，请要求该成员[检查确切操作和资源](../accounts.md#check-a-specific-permission)。工作区策略目录无法返回匹配策略时，策略名称可能不可用。

临时工作结束后，在目标成员所在行选择 **Disable member** 并确认其 **Disabled** 状态。

如果 **Change access** 打开期间成员访问权限发生变化，OrbitJob 保持草稿可见并停止保存。选择 **Load current access**，用已保存的角色及策略替换草稿。核对最新配置，重新执行拟议修改并选择 **Save access**。仅已提交的更新出现在 [Access history](#review-a-members-access-history) 中。

成员身份控制工作区访问权限。检查工作区所在行的 **Administration → Workspaces → Execution setup** 以确认命名空间映射。如果工作区需要分配首个执行命名空间，遵循[命名空间分配流程](../setup/installation.md#add-an-execution-namespace-for-another-workspace)。

账户停用和密码重置是安装实例范围的操作，仅限安装实例管理员执行。参阅[账户管理](../accounts.md#invite-and-manage-members)。

## 交接工作区管理权限

1. 在 **Administration → Accounts** 中确认工作区 slug。使用 **Manage members** 添加接任成员，或使用 **Change access** 向现有成员分配该角色。
2. 请接任成员使用自己的密码登录，并打开该工作区的 **Administration → Accounts**。确认其能够查看成员列表，以及添加成员或变更访问权限的控制项。
3. 在离任管理员所在行使用 **Change access** 或 **Disable member**。OrbitJob 拒绝移除工作区最后一名活动管理员的变更。接任成员必须具有已设置密码的活动账户，以及活动工作区管理员成员身份。

安装实例管理员因常规离职流程停用离任者账户之前，应完成此交接。参阅[没有活动管理员的工作区](../known-issues.md#workspaces-without-an-active-administrator)。

## 授予特定 Job 和 Run 的访问权限

在 **Administration → Accounts** 中选择 **Custom policies**；适用策略不存在时选择 **Create policy**。新建引导策略不包含任何操作。设置资源范围并选择交接所需操作。仅当任务模板列出的操作与所需授权一致时使用该模板。对于包含不同资源范围的多条语句，使用 **Advanced JSON**。

对于现有 Job，如果同事需要检查其配置并启动手动 Run，请使用活动修订版本 ID 及 `job:Get` 和 `job:Trigger`。对于现有 Run，如果同事需要检查其记录并请求取消，请使用执行台账 ID 及 `instance:Get` 和 `instance:Cancel`。同事还需读取日志时，在同一 Run 范围加入 `instance:ReadLogs`。Job 与 Run 的资源 ID 不同时，应使用独立语句。

将策略分配给现有账户，并共享工作区名称及 Job 和 Run 详情链接。同事可打开工作区，并在详情页面核验已授予的操作。仅具有确切资源策略时，工作区范围的列表请求可能返回 HTTP 403。Job 详情链接使用活动修订版本 ID，生成新投影后该 ID 可能变化。参阅 [Job 详情链接](../known-issues.md#job-detail-links-can-expire-after-an-update)。

对于只读脚本，将 Run 策略绑定至其专用 API key，并向调用方提供 Run 链接和工作区租户 ID。使用 `instance:Get`；仅当脚本需要保留输出时加入 `instance:ReadLogs`。按照[按 ID 读取 Run](call-api.md#read-a-run-by-id)验证调用方访问权限。

## 交接资源组中的 Check

1. 在 **Administration → Policies** 中将 **Resource scope** 设置为目标资源组，并选择 `check:List` 和 `check:Get`。在 **Accounts** 中将策略分配给同事。保存访问权限前，核对所选策略。
2. 打开 **Administration → Resource groups**，在该组所在行使用 **Open Checks**。共享此 Checks 链接，其中标识工作区及资源组。
3. 接收方使用自己的账户打开该链接。如果当前活动工作区不同，请确认 Console 中显示的工作区。核查列表上方显示的组，然后打开获准的 Check。该链接在搜索、分页、刷新及从 Check 详情返回时保留资源组。

列表要求针对所选组具有 `check:List` 权限。打开 Check 需要 `check:Get`。如果授权仅限个别 Check，请共享其详情链接。普通 **Checks** 导航请求工作区列表。
绑定资源组的凭据会隐式选择该组；此类请求同样需要通过完整范围检查。

## 共享 Job 供核对

在所属工作区打开 Job，并选择 **Copy Job link**。链接包含工作区及当前打开的 Job 视图。接收方需要该工作区的成员身份及读取 Job 的权限。编辑定义和触发 Run 需要独立授权。安装实例确认某项操作被拒绝时，Job 详情不显示相应控制项。

如果当前活动工作区不同，Console 将显示目标工作区，并要求接收方先打开该工作区，再请求 Job。接收方可以在新浏览器标签页打开链接，保留当前工作区和页面。

如果接收方无法访问目标工作区，Console 保留其当前工作区。Job 链接还引用指定修订版本。如果修订版本已经变化，请通过[所属工作区中的 Jobs](../known-issues.md#job-detail-links-can-expire-after-an-update)按名称重新打开活动定义。

## 核对成员的访问权限历史

在相关工作区打开 **Administration → Accounts**。查找成员并选择 **Access history**。活动工作区管理员在前 15 分钟内确认密码后，可以读取历史。视图列出最多 20 条已保存成员更新，按时间从新到旧排序。每行显示更新类别、时间和记录编号、任何已记录的角色或状态，以及可用的操作主体标识。初始成员身份及其他管理活动在此视图之外独立记录。

在记录行选择 **Copy**，向同事共享记录编号及详情。接收这些详情的工作区管理员可以重新打开同一成员的历史，并在该更新仍处于显示范围时对照记录编号。记录访问权限编辑时，在 **Change access** 中选择 **Save access** 并等待确认。

## 签发自动化密钥

需要对目标工作区具有 `apikey:Create` 权限，并有权委派全部所选授权。列出现有密钥需要 `apikey:List`。创建前须在此前 15 分钟内确认密码。

1. 在所属工作区打开 **Administration → API keys**。在 **API connection details** 中为调用方复制 API 源地址及工作区 ID。
2. 选择 **New API key**，按调用方命名并选择最小所需策略。核对完整 **Selected** 列表，其中包含当前搜索结果之外的策略。
3. 核对 **Advanced access restrictions** 下的权限边界和资源组，再选择 **Create API key**。
4. 将一次性密钥复制至预定密钥存储，再选择 **Discard key** 关闭显示。

每次成功创建都会清空用于下一调用方的表单，包括策略、权限边界及资源组。没有授权的 API key 可以通过认证，但受保护操作仍需要适用授权。

每个调用方使用独立 key，以便其标识和撤销相互独立。计划替换时，保持当前 key 活动并创建具有所需范围的新 key。配置调用方使用新 key，并验证来自该调用方的获准请求。然后在 **API keys** 中定位旧 key，选择 **Revoke** 并确认。验证旧 key 被拒绝，且调用方使用替换 key 继续正常工作。对于已确认泄露的 key，应尽快撤销。不要将安装引导 key 用于普通工作负载。

如果创建响应丢失，或丢弃一次性结果之前页面重新加载，请在同一标签页、账户会话和工作区重新打开 **Administration → API keys**。恢复条目显示请求名称；如果服务器响应已经到达，还显示已确认的 key 前缀。选择 **Refresh** 并核查 key 列表。仅当能够确认某个 key 是该请求产生且不再需要的结果时，才撤销该 key。核查结果后选择 **I reconciled the key creation**，以启用下一次创建。

Console 要求每次请求均执行显式创建操作。一次性密钥仅在内存中可用，直至丢弃、重新加载页面或断开连接。退出登录会清除恢复条目。

## 离职交接时核查工作区 key

打开 **Administration → API keys** 并确认管理工作区。对于活动 key，选择 **Review access** 查看其已保存策略绑定、权限边界和资源组。展开可用的策略名称以读取其文档。读取策略文档和组名称需要独立的工作区访问权限。如果 Console 报告 **Saved access details unavailable**，则清单尚未确立该 key 的授权。

停用成员或 Console 账户影响个人访问权限。工作区 API key 具有独立撤销控制。替换或撤销前，请与团队确认 key 对应的自动化调用方。已保存的绑定描述访问范围，不标识负责该调用方的人员，也不能证明特定 API 请求的结果。

## 停用不再使用的工作区策略

在所属工作区打开 **Administration → Policies**，定位策略并选择 **Delete**。如果策略仍分配给成员、用作成员权限边界或绑定至 API key，OrbitJob 将报告阻止删除的引用。已停用成员身份和已撤销 API key 继续保留这些引用。

对于成员策略分配，打开 **Administration → Accounts** 并为该成员选择 **Change access**。选择替代访问权限，核对完整策略列表并选择 **Save access**，再重试删除。替换成员权限边界时，使用 [Accounts](../accounts.md#replace-a-permission-boundary) 中描述的成员访问 API。成员身份变更在其下一次获准请求时生效。

## 排查访问失败

遇到 401 时，重新登录或检查 API 凭据。遇到 403 时，检查活动工作区、成员状态、确切操作、资源范围、显式 Deny 和权限边界。安装实例管理员访问工作区负载也需要明确授权。先确定缺少哪项预期授权，再决定是否调整密钥范围。

与 HTTP 授权同时适用的数据库、Kubernetes、会话和日志边界，请参阅[安全模型](../../SECURITY.md)。

文档字段、资源模式、Deny 优先级和权限边界请参阅[访问策略参考](../reference/access-policies.md)。
