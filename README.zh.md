<p align="center">
  <img src="site/public/favicon.svg" alt="OrbitJob 标识" width="80" height="80">
</p>

<h1 align="center" id="orbitjob">OrbitJob</h1>

<p align="center">
  <strong>在 Kubernetes 上运行容器作业与工作流</strong>
</p>

<p align="center">
  <a href="https://github.com/s3loy/orbitjob/actions/workflows/ci.yml?query=branch%3Adev"><img src="https://github.com/s3loy/orbitjob/actions/workflows/ci.yml/badge.svg?branch=dev" alt="dev 分支 CI"></a>
  <a href="https://github.com/s3loy/orbitjob/releases"><img src="https://img.shields.io/github/v/release/s3loy/orbitjob?color=3977b8" alt="最新发布版本"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-BSD--3--Clause-3977b8" alt="BSD 3-Clause 许可证"></a>
</p>

<p align="center">
  <a href="#开始使用">开始使用</a> ·
  <a href="https://dev.orbitjob.pages.dev/zh-cn/">开发文档</a> ·
  <a href="#参与贡献">参与贡献</a> ·
  <a href="README.md">English</a>
</p>

OrbitJob 在 Kubernetes 上按计划或按需运行容器工作负载。在 Console 中定义作业，
将多个作业编排为 Workflow，或通过 Function 调用指定版本的容器定义。
HTTP API 和 CLI 可将执行操作接入现有工具。

每次运行都会记录定义修订版本、触发标识和执行尝试。工作负载清理后仍可读取保留的归档日志，
其中会标出已知的采集缺口。

## 主要功能

- **作业：** 手动与 cron 触发、时区、并发策略、重试、截止时间和取消。
- **工作流：** 作业依赖、定时与手动启动、失败策略，以及对工作流任务的取消。
- **Function：** 容器定义的版本管理、调用及执行历史。
- **执行历史与日志：** 定义修订版本、请求身份、Attempt 结果，以及包含采集缺口说明的归档输出。
- **HTTP 监测：** 定期 Check、服务等级指标与目标、错误预算和消耗速率告警。
- **工作区访问：** 个人账户、工作区成员、范围受限的授权，以及供自动化使用的专用 API key。

## 开始使用

从当前开发源码构建，在本地 kind 集群中运行一个 Shell 作业。
使用已发布版本时，按该版本 Git 标签中的文档和配套产物安装。

### 使用要求

- 支持 BuildKit 的 Docker，至少分配 4 个 vCPU 和 8 GiB 内存，其存储磁盘至少有 40 GiB 可用空间。
- Git、Bash、Go 1.27.4 或更高版本、GNU make、kind、Helm 4、kubectl、netcat、OpenSSL 和 shasum。
  kubectl 的主、次版本号应与 kind 集群的 Kubernetes 服务端一致。构建在 Docker 内运行 Node.js。
- 本地端口 15432 和 18080 可用，供数据库配置和 Console 访问使用。

### 运行首个作业

```bash
git clone --branch dev https://github.com/s3loy/orbitjob.git
cd orbitjob
bash scripts/quickstart.sh
```

辅助脚本准备共享的 `orbitjob-dev` 集群，构建并加载镜像，然后安装 OrbitJob。
它会将当前 Kubernetes 上下文切换为 `kind-orbitjob-dev`。
看到 `[quickstart] [OK] quickstart complete` 后，继续[打开 Console](https://dev.orbitjob.pages.dev/zh-cn/docs/getting-started/#open-the-console)，
完成登录、创建手动 Shell 作业，并在日志中读取 `hello from OrbitJob`。
保存定义和触发执行是两个独立步骤。

如果集群中已有安装或数据库，脚本会停止。需要保留数据时，按[升级流程](https://dev.orbitjob.pages.dev/zh-cn/docs/operations/upgrading/)操作。
团队已经提供安装和账户时，从[运行第一个作业](https://dev.orbitjob.pages.dev/zh-cn/docs/tutorials/first-job/)开始。

### 安装或从源码构建

在已有 Kubernetes 集群中安装时，按[安装 OrbitJob](https://dev.orbitjob.pages.dev/zh-cn/docs/setup/installation/)操作。
准备 PostgreSQL 以及持久化的数据库和日志存储，使用与所选版本匹配的 Chart、迁移文件和镜像。
指南说明凭据、命名空间映射、网络配置和安装检查。

源码开发按[本地开发](https://dev.orbitjob.pages.dev/zh-cn/docs/contribute/local-development/)操作。
本地任务共享 `orbitjob-dev`，使用独立的命名空间和租户。
环境要求通过其他地址拉取镜像时，使用[镜像站配置](https://dev.orbitjob.pages.dev/zh-cn/docs/operations/registry-mirrors/)。

## 文档

[文档预览](https://dev.orbitjob.pages.dev/zh-cn/)跟随 `dev` 更新，同时提供中文和[英文](https://dev.orbitjob.pages.dev/)。

<a id="后续阅读"></a>

| 入口 | 内容 |
| --- | --- |
| [教程和任务](https://dev.orbitjob.pages.dev/zh-cn/docs/tasks/) | 编写、触发和取消工作负载，读取日志，管理访问权限。 |
| [概念](https://dev.orbitjob.pages.dev/zh-cn/docs/concepts/) | 定义修订版本、Run 与 Attempt 状态、重试和执行保证。 |
| [参考](https://dev.orbitjob.pages.dev/zh-cn/docs/reference/) | 工作负载字段、配置项和 CLI 命令。 |
| [运维](https://dev.orbitjob.pages.dev/zh-cn/docs/operations/) | 监控、备份、恢复和故障排查。 |
| [架构](https://dev.orbitjob.pages.dev/zh-cn/docs/concepts/architecture/) | 组件职责、数据库写入权限和 Kubernetes 执行过程。 |
| [安全](https://dev.orbitjob.pages.dev/zh-cn/docs/concepts/security/) | 认证、授权和信任边界。 |

API 客户端从[调用 Admin API](https://dev.orbitjob.pages.dev/zh-cn/docs/tasks/call-api/)开始。
实际安装开放的接口以该环境的 `/openapi.json` 为准；仓库内的契约是 [api/openapi.yaml](api/openapi.yaml)。

## 参与贡献

欢迎贡献代码、测试和文档。通过 [GitHub Issues](https://github.com/s3loy/orbitjob/issues)报告问题或提出功能建议。
涉及公共接口、执行行为或安装要求的改动，在实现前与维护者讨论。

[贡献指南](https://dev.orbitjob.pages.dev/zh-cn/docs/contribute/overview/)说明开发环境、分支约定和必要检查。
贡献以 `dev` 为目标分支。文档改动按[文档维护指南](https://dev.orbitjob.pages.dev/zh-cn/docs/contribute/documentation/)执行。

## 项目状态

本 README 描述当前开发源码。已发布版本及其说明见 [Releases](https://github.com/s3loy/orbitjob/releases)
和[变更日志（英文）](CHANGELOG.md)。[Release 工作流](https://dev.orbitjob.pages.dev/zh-cn/docs/contribute/ci/#installation-and-image-publication)
发布配套的 Chart 安装包和组件镜像。

[实现状态（英文）](docs/status.md)、[已知限制](https://dev.orbitjob.pages.dev/zh-cn/docs/operations/limitations/)
和[验证记录（英文）](docs/verification.md)说明当前行为、已检查的环境与场景。
工作负载重试可能重复产生外部效果；重复操作会导致错误结果时，工作负载需要实现幂等处理。

## 许可证

OrbitJob 使用 [BSD 3-Clause 许可证](LICENSE)。
