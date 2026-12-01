# 运行第一个作业

运行团队已有的作业，或[创建一个手动 Shell 作业](#create-a-job-as-an-author)来输出 `hello from OrbitJob`。两种练习都通过触发回执找到对应的 Run 并查看结果。

## 开始前

确认安装实例已提供 Console，Operator 正在运行，且目标工作区已映射执行命名空间。

- 刚完成全新 Helm 安装时，[以 `admin` 登录](../accounts.md#fresh-helm-installation)并使用 Default 工作区。使用现有安装时，准备其 Console 地址和工作区邀请或账户。
- 两种练习都需要 `job:List`、`job:Get` 和 `job:Trigger` 来查找和触发作业，需要 `instance:List` 和 `instance:Get` 来跟踪 Run。如需读取输出，再申请 `instance:ReadLogs`。使用不受资源组限制的凭据。**Run workloads** 访问预设包含这些权限。使用自定义角色时，参阅[工作区访问权限](../tasks/manage-access.md)。

使用个人账户登录。如果 Console 打开了其他工作区，请通过 **Account → Open workspace** 选择目标工作区。

## 运行现有作业

向工作区管理员索取一个已就绪且可以安全运行的作业名称。

1. 打开 **Jobs**，找到该作业，确认命名空间、镜像、命令、超时和重试设置。
2. 如果作业显示 **Paused**，请先联系作者审核并恢复作业。作业可触发时，选择 **Trigger**，核对请求并选择 **Confirm trigger**。保留回执。在 Operator 报告阶段之前，初始阶段可能为空。
3. 回执显示 **View run** 后，选择它打开运行记录。也可以在 **Runs** 中找到对应的 Run，将 **Run identity & trigger** 下的 **Occurrence key** 与回执 **Request details** 下的 **Occurrence** 核对。
4. 确认匹配的记录是否已显示 `Succeeded`、`Failed` 或 `Canceled`。查看 Attempt 详情，核对 OrbitJob 的每次执行尝试。
5. 有权限时，打开 **Execution logs**，查看保留的事件和输出。使用输出前，检查采集警告和缺口。

采用 Forbid 并发策略时，已受理的 Run 可能需要等待先前的 Run 结束。如果 Run 正在等待或结果迟迟无法确认，保留回执并[跟踪原请求](../tasks/trigger-and-observe.md#follow-the-accepted-request)。归档不可用或部分输出缺失时，参阅[读取执行日志](../tasks/read-logs.md)。

## 作为作者创建作业

使用 Default 工作区的初始 `admin` 账户，或确认当前账户在目标工作区具备 [`job:Apply` 和日志访问权限](../accounts.md#grant-job-authoring-access)。确认默认 BusyBox 镜像已获批准，节点能够拉取镜像并以非 root 用户运行。如果安装实例要求使用另一个获准镜像，使用该镜像。集群检查会解析镜像标签。要核验输出，安装实例必须归档执行日志，且当前账户需要 `instance:ReadLogs` 权限。

1. 打开 **Jobs → Create a job**。输入 `hello-orbitjob`，或编写授权范围内其他未使用的名称。选择已映射的命名空间。在 **Shell script** 中输入 `printf 'hello from OrbitJob\n'`，附加参数保持为空。

   本练习保留下列默认值。

   | 设置 | 默认值 |
   |---|---|
   | 触发模式 | **Manual only** |
   | 运行时 | **Shell**（`busybox:1.37.0`） |
   | 执行方式 | **Shell script** |
   | 超时（秒） | 120 |
   | **Run policies** 中的 **Maximum attempts** | 1 |
   | Kubernetes Job 退避限制 | 0 |

   **Manual only** 让示例保持无调度。Attempt 数量为 1、退避限制为 0，可关闭两层重试。如需复现镜像内容，使用已获批准的镜像摘要。

2. 选择 **Review and save**，再选择 **Check against cluster**。检查解析得到的镜像摘要和 Kubernetes 准入所作的更改，确认检查结果中的资源请求、限制及 **Kubernetes Job backoff limit**。
3. 选择 **Save definition**，再选择 **Confirm save**。保留回执，等待出现 **Saved version is ready**。此时 Console 已找到 Operator 根据保存的定义生成的修订版本。
4. 选择 **Run once** 和 **Confirm run**，然后在回执中使用 **View run** 打开运行记录，确认运行阶段为 `Succeeded`。
5. 在 **Execution logs** 中按需选择 **Refresh output**。预期输出为 `hello from OrbitJob`，且该 Run 只有一次成功的 Attempt。

如果就绪检查暂停，选择 **Check readiness again**。如果已有新版本生效，先打开作业核对该版本，再触发运行。启用其他作业的重复执行时，执行策略版本 1 要求声明作业可以安全重试。对于需要 GPU 的工作负载，在准备定义前核对[执行环境和已安装的发行版本](../setup/installation.md#check-gpu-prerequisites-for-an-execution-environment)。

如果保存响应丢失，保留草稿，重新保存前先选择 **Check save outcome**。如果集群检查报告镜像错误，将镜像引用和报错交给安装实例管理员。如果 Run 一直无法启动，保留回执，按 [Pod 镜像拉取排障](../operations/troubleshooting.md#pods-cannot-pull-or-start-their-image)分别检查镜像拉取和容器启动。如果归档报告缺口或因容量不足拒绝写入，参阅[日志恢复流程](../tasks/read-logs.md)。编写和保存恢复流程见[管理作业](../tasks/manage-jobs.md)。

## 完成练习

移除示例前，确认运行已到达终态。**Manual only** 会保留空调度，可以保留定义以供后续手动运行。无需再使用时，请命名空间管理员按安装实例批准的原生资源流程移除定义。仍在运行的作业和日志清理分别按相应授权流程处理。结果尚未确定时，保留回执和执行记录。
