# 入门

要在 OrbitJob 中运行容器，先加入团队的工作区。工作区决定可访问的作业和运行记录。首次运行可以用 Console，自动化脚本可以调用 API。

## 选择起点

| 任务 | 起点 |
|---|---|
| 执行团队提供的作业 | [运行第一个作业](tutorials/first-job.md) |
| 创建并运行自己的容器作业 | [运行 Shell 示例](tutorials/first-job.md#create-a-job-as-an-author) |
| 接入脚本或服务 | [调用 API](tasks/call-api.md) |
| 为团队安装 OrbitJob | [安装 OrbitJob](setup/installation.md) |
| 了解运行、重试和不确定结果 | [执行模型](concepts/execution-model.md) |

## 获取访问权限

向安装管理员或工作区管理员索取可信的 Console 地址，例如 `https://orbitjob.example.com/console/`。用邀请加入工作区，或使用已经加入该工作区的账户。要运行现有作业，先向管理员确认可运行哪一个。要创建自己的作业，先确认映射到工作区的执行命名空间，并申请创建作业的权限。具体授权见[管理访问权限](tasks/manage-access.md#select-the-required-capabilities)。

用个人用户名和密码登录。在 **Account** 中选择已启用的工作区，再选择 **Open workspace**。脚本调用 API 时，单独申请有名称的 API 密钥，并在授权请求头中发送。邀请、密码、会话和管理员设置见[账户指南](accounts.md)。

运行已有作业时，默认 Operator 角色可以触发作业、查看运行记录和读取日志。Viewer 如需触发作业，要另外申请授权。创建作业需要 `job:Apply`，即使受邀时选了 Administrator 角色，也需要另行授予这项权限。该角色读取执行日志也需要额外授权。实际权限取决于工作区中生效的策略。

## 跟踪一次执行

[运行第一个作业](tutorials/first-job.md)列出了触发前所需的权限。保留触发回执，直到找到对应的运行记录。该记录显示 `Succeeded`、`Failed` 或 `Canceled` 时，结果已经确认。若显示 `ExecutionUnknown` 或 `CancelUnknown`，继续跟踪这条记录。有日志读取权限时，可另行核对输出。

查找等待执行或结果尚未确定的运行，参阅[触发与观察](tasks/trigger-and-observe.md)。如需请求停止运行或解读保留的输出，参阅[取消运行](tasks/cancel-a-run.md)或[读取日志](tasks/read-logs.md)。
