# OrbitJob

[English](README.md) · [中文开发文档预览](https://dev.orbitjob.pages.dev/zh-cn/) · [已发布版本](https://github.com/s3loy/orbitjob/releases)

OrbitJob 可以在 Kubernetes 上按需或按 cron 调度运行容器。在 Console 中可以定义作业、触发执行和查看运行历史，脚本则可通过 HTTP API 或 CLI 触发作业。需要按依赖关系执行多个作业时，使用 Workflow；需要让调用方运行某个版本的容器定义时，使用 Function。

每次运行都会记录所用的定义版本。在运行历史中可以查看触发方式、请求人和每次执行尝试（Attempt）的结果。每个 Attempt 使用一个 Kubernetes Job，同一个 Job 可能启动替代 Pod。工作负载清理后仍可从归档读取保留的日志；已知的采集缺口会在归档中标出。

要监测 HTTP 服务，可以创建定期执行的 Check，指定哪些结果计入服务等级指标，再设置服务等级目标并查看错误预算。

## 开始使用

### 使用要求

使用已有安装时，应取得可信的 Console 地址、工作区邀请，以及运行目标作业和读取其执行历史的权限。读取输出需要独立的日志访问权限。使用个人账户登录 Console。脚本和 HTTP 客户端使用 API key。邀请和管理员设置见[账户与工作区访问](https://dev.orbitjob.pages.dev/zh-cn/docs/operations/accounts/)。

安装 OrbitJob 前，应准备 Kubernetes、PostgreSQL、持久化数据库与日志存储，以及所需的组件镜像。[安装前提](https://dev.orbitjob.pages.dev/zh-cn/docs/setup/prerequisites/)说明版本、容量、命名空间映射和权限要求。搭建源码开发环境时，使用[本地开发指南](https://dev.orbitjob.pages.dev/zh-cn/docs/contribute/local-development/)。

### 运行首个作业

在已配置且由管理员提供了目标作业的安装中：

1. 登录 `/console/`。在 **Account** 中选择工作区，再选择 **Open workspace**。
2. 打开 **Jobs**，选择目标作业并核对其命名空间和执行设置。选择 **Trigger**，确认请求。
3. 保留回执，并从回执打开对应的运行记录。检查最终阶段及各次 Attempt；拥有权限时打开 **Execution logs**。

回执确认平台收到了触发请求。运行记录可能稍后出现。通过回执查到对应的 Run，再查看执行阶段。缺少终止证据时，Run 可能保持未知状态。[首个作业教程](https://dev.orbitjob.pages.dev/zh-cn/docs/tutorials/first-job/)说明如何确认结果，并说明作业作者如何创建输出消息的手动 Shell 作业。保存手动作业后，还需单独触发才会执行。

### 安装或从源码构建

在已有集群中安装时，请参阅[安装指南](https://dev.orbitjob.pages.dev/zh-cn/docs/setup/installation/)。指南涵盖从 v0.3.0 开始的发布制品及从已审查提交构建的源码版本。使用来自同一修订的 Chart、迁移文件和镜像。

本地源码开发使用 [kind 工作流](https://dev.orbitjob.pages.dev/zh-cn/docs/contribute/local-development/)，构建开发镜像并加载到隔离集群中。如果已有需要保留的部署，请按[升级流程](https://dev.orbitjob.pages.dev/zh-cn/docs/operations/upgrading/)操作。

## 后续阅读

- 按[入门指南](https://dev.orbitjob.pages.dev/zh-cn/docs/getting-started/)取得工作区访问权限，在[任务目录](https://dev.orbitjob.pages.dev/zh-cn/docs/tasks/)查找编写、执行、取消和读取日志的步骤。
- 重试可能再次写入外部系统。如果重复写入会产生错误结果，工作负载应能识别并跳过已处理的请求。重试条件和执行保证见[执行模型](https://dev.orbitjob.pages.dev/zh-cn/docs/concepts/execution-model/)和[架构](https://dev.orbitjob.pages.dev/zh-cn/docs/concepts/architecture/)。
- 使用单独签发的 API key [调用 API](https://dev.orbitjob.pages.dev/zh-cn/docs/tasks/call-api/)。目标安装的 `/openapi.json` 提供对应的 HTTP 契约。当前源码副本见 [OpenAPI](api/openapi.yaml)。
- 在[参考资料](https://dev.orbitjob.pages.dev/zh-cn/docs/reference/)中查找工作负载字段、配置和 CLI 命令，在[运维指南](https://dev.orbitjob.pages.dev/zh-cn/docs/operations/)中查找备份、恢复和故障排查步骤。
- 维护安装实例前，核对[数据库角色与迁移](https://dev.orbitjob.pages.dev/zh-cn/docs/reference/database/)、[日志保留规则](https://dev.orbitjob.pages.dev/zh-cn/docs/reference/execution-logs/)、[安全模型](https://dev.orbitjob.pages.dev/zh-cn/docs/concepts/security/)和[已知限制](https://dev.orbitjob.pages.dev/zh-cn/docs/operations/limitations/)。

## 参与贡献

[贡献指南](https://dev.orbitjob.pages.dev/zh-cn/docs/contribute/overview/)说明开发前提、测试、分支约定和迁移规则。文档贡献遵循[文档维护流程](https://dev.orbitjob.pages.dev/zh-cn/docs/contribute/documentation/)。

## 项目状态

版本说明见 [GitHub Releases](https://github.com/s3loy/orbitjob/releases) 和[变更日志（英文）](CHANGELOG.md)。[Release 工作流](https://dev.orbitjob.pages.dev/zh-cn/docs/contribute/ci/#installation-and-image-publication)将 Chart 上传到对应的 GitHub Actions 运行，并将配套镜像发布到镜像仓库。[验证记录（英文）](docs/verification.md)列出了已检查的环境和行为。

## 许可证

[BSD 3-Clause](LICENSE)
