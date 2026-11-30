# 运行第一个作业

运行团队提供的作业，或[创建一个手动 Shell 作业](#create-a-job-as-an-author)来输出 `hello from OrbitJob`。触发后，按回执找到这次运行并查看结果。

## 开始前

安装实例应提供 Console、正常运行的 Operator，以及已配置执行命名空间的工作区。如果刚完成全新 Helm 安装，请[以 `admin` 登录](../accounts.md#fresh-helm-installation)并使用 Default 工作区。加入现有安装时，请先获取其 Console 地址和工作区邀请。

查找和触发作业需要 `job:List`、`job:Get` 和 `job:Trigger`，跟踪运行需要 `instance:List` 和 `instance:Get`。如需读取输出，还要申请 `instance:ReadLogs`。这些操作都要求凭据不受资源组限制。默认的 Operator 角色邀请会授予这些权限。使用自定义角色或策略时，参阅[工作区访问权限](../tasks/manage-access.md)。

使用个人账户登录。如果 Console 打开了其他工作区，请通过 **Account → Open workspace** 选择目标工作区。

## 运行现有作业

向工作区管理员索取一个已就绪且可以安全运行的作业名称。

1. 打开 **Jobs**，找到该作业，确认命名空间、镜像、命令、超时和重试设置。
2. 如果作业显示 **Paused**，请先联系作者审核并恢复作业。作业可触发时，选择 **Trigger**，核对请求并选择 **Confirm trigger**。保留回执。在 Operator 报告阶段之前，初始阶段可能为空。
3. 回执显示 **View run** 后，选择它打开运行记录。也可以在作业的 **Runs** 标签页打开一条记录，将 **Run identity & trigger** 下的 **Occurrence key** 与回执 **Request details** 下的 **Occurrence** 核对。
4. 确认匹配的记录是否已显示 `Succeeded`、`Failed` 或 `Canceled`。在 **Attempts and container logs** 中可以查看 OrbitJob 的每次执行尝试。
5. 有权限时，打开 **Execution logs**，查看保留的事件和输出。使用输出前，检查采集警告和缺口。

采用 Forbid 并发策略时，可能已收到回执，但先前的运行还未结束。出现这种情况，或执行结果迟迟无法确认时，保留回执并[跟踪原请求](../tasks/trigger-and-observe.md#follow-the-accepted-request)。归档不可用或部分输出缺失时，参阅[读取执行日志](../tasks/read-logs.md)。

## 作为作者创建作业

初始 `admin` 账户在 Default 工作区具有作业编写和日志访问权限。其他账户应在目标工作区核对 [`job:Apply` 和日志访问权限](../accounts.md#grant-job-authoring-access)。使用映射至该工作区的命名空间和已获批准的 BusyBox 镜像。Admin API 在集群检查期间解析镜像标签；节点仍需具备拉取镜像的条件，且镜像必须支持以非 root 用户运行。核验输出需要 `instance:ReadLogs` 权限，安装实例还须归档执行输出。

对于需要 GPU 的工作负载，请在准备定义前核对[执行环境和已安装的发行版本](../setup/installation.md#check-gpu-prerequisites-for-an-execution-environment)。

1. 打开 **Jobs → Create a job**，按以下设置填写。

   | 设置 | 值 |
   |---|---|
   | 名称 | `hello-orbitjob`，或编写授权范围内其他未使用的名称 |
   | 命名空间 | 已映射的执行命名空间 |
   | 触发模式 | **Manual only** |
   | 运行时 | **Shell**（`busybox:1.37.0`） |
   | 执行方式 | **Shell script** |
   | Shell 脚本 | `printf 'hello from OrbitJob\n'` |
   | 超时（秒） | 60 |
   | **Run policies** 中的 **Maximum attempts** | 1 |
   | Kubernetes Job 退避限制 | 0 |

   将 **Shell script** 中的 Hello 示例替换为表中的脚本，附加参数保持为空。如需复现镜像内容，固定已获批准的镜像摘要。

2. 选择 **Review and save**，再选择 **Check against cluster**。检查解析得到的镜像摘要和 Kubernetes 准入对配置所作的更改，确认资源请求、限制及 **Kubernetes Job backoff limit**。本练习保持禁用重试。执行策略版本 1 要求启用重复执行时声明作业可以安全重试。
3. 选择 **Save definition**，再选择 **Confirm save**。保留保存回执，等待出现 **Saved version is ready**。这表示 Operator 已根据保存的定义生成可执行的修订版本。若自动检查暂停，选择 **Check readiness again**。若已有新版本生效，先打开作业核对该版本，再触发运行。
4. 选择 **Run once** 和 **Confirm run**，然后在回执中使用 **View run** 打开运行记录，确认运行阶段为 `Succeeded`。
5. 在 **Execution logs** 中查看 `hello from OrbitJob`，需要时选择 **Refresh output**。通过运行阶段确认作业已完成，通过日志核对输出。如果归档报告缺口或因容量不足拒绝写入，参阅[日志恢复流程](../tasks/read-logs.md)。

如果保存响应丢失，请保留草稿，重新保存前先选择 **Check save outcome**。如果集群检查报告镜像错误，将镜像引用和报错交给安装实例管理员。如果保存后 Run 一直无法启动，保留回执，按 [Pod 镜像拉取排障](../operations/troubleshooting.md#pods-cannot-pull-or-start-their-image)区分拉取错误和容器启动错误。编写与保存恢复流程见[管理作业](../tasks/manage-jobs.md)。

## 完成练习

移除示例前，确认运行已到达终态。**Manual only** 会保留空调度，可以保留定义以供后续手动运行。无需再使用时，请命名空间管理员按安装实例批准的原生资源流程移除定义。仍在运行的作业和日志清理分别按相应授权流程处理。结果尚未确定时，保留回执和执行记录。
