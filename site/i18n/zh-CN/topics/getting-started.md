# 入门

从源码构建 OrbitJob，安装到本地 kind 集群，再通过 Console 运行一个 Shell 作业。作业会打印 `hello from OrbitJob`，完成后可在执行日志中查看。

## 准备环境

- 启动支持 BuildKit 的 Docker，至少分配 4 个 vCPU 和 8 GiB 内存。Docker 存储所在磁盘至少有 40 GiB 可用空间。
- 安装 Git、Bash、Go 1.27.4 或更高版本、GNU make、kind、Helm 4、`kubectl`、netcat、OpenSSL 和 `shasum`。`kubectl` 的主版本号和次版本号应与 kind 集群的 Kubernetes 服务端一致。构建时在 Docker 内运行 Node.js。
- 使用默认配置时，保留本地端口 15432 和 18080，供数据库配置和 Console 访问使用。

<a id="choose-your-starting-point"></a>

## 安装到 kind

1. 克隆仓库并运行快速安装脚本。如果你已经克隆仓库，在仓库根目录运行最后一条命令即可。

   ```bash
   git clone --branch dev https://github.com/s3loy/orbitjob.git
   cd orbitjob
   bash scripts/quickstart.sh
   ```

   脚本会检查 Docker 资源，准备 `orbitjob-dev` 集群和 PostgreSQL，构建并加载组件镜像，然后等待 Helm 完成安装。脚本会把当前 Kubernetes 上下文切换为 `kind-orbitjob-dev`。安装完成后，终端会显示 `[quickstart] [OK] quickstart complete`。

   如果集群中已有 OrbitJob 安装或数据库，脚本会停止。你可以继续使用已有安装，也可以按本文末尾的升级流程操作。

2. 打开 Console 前，检查这些资源的状态。

   ```bash
   kubectl --context kind-orbitjob-dev --namespace orbitjob-system \
     get deployments,statefulsets,daemonsets,pvc
   ```

   OrbitJob 的 Deployment 和 StatefulSet 在 `READY` 列中的两个数字应相同。日志采集器 DaemonSet 的 `READY` 应等于 `DESIRED`，归档 PVC 的状态应为 `Bound`。

   组件未就绪时，先检查对应 Pod 的事件和日志，再继续操作。安装脚本失败时，保留最初的错误信息。

<a id="obtain-access"></a>

## 打开 Console

1. 打开另一个终端，启动端口转发并保持运行。`kubectl` 开始转发后，打开 `http://localhost:18080/console/`。

   ```bash
   kubectl --context kind-orbitjob-dev --namespace orbitjob-system \
     port-forward service/orbitjob-admin-api 18080:8080
   ```

2. 如果是全新安装，在第一个终端中读取初始密码。请妥善保管密码。

   ```bash
   kubectl --context kind-orbitjob-dev --namespace orbitjob-system \
     get secret orbitjob-initial-admin \
     -o 'go-template={{.data.password | base64decode}}{{"\n"}}'
   ```

3. 以 `admin` 登录。在 **Account → Change password** 中输入至少 15 个字符的新密码，再选择 **Change password and sign out**。
4. 用新密码重新登录后，在 **Account** 中选择 Default 工作区，再选择 **Open workspace**。然后从集群中删除初始凭据。

   ```bash
   kubectl --context kind-orbitjob-dev --namespace orbitjob-system \
     delete secret orbitjob-initial-admin
   ```

<a id="follow-one-execution"></a>

## 运行 Shell 作业

1. 在 Default 工作区打开 **Jobs → Create a job**，填写名称、命名空间和脚本。本地 Chart 将 `default` 命名空间映射到该工作区。

   | 设置 | 值 |
   | --- | --- |
   | Name | `hello-orbitjob` |
   | Namespace | `default` |
   | Shell script | `printf 'hello from OrbitJob\n'` |

   其他设置保持默认。作业使用 **Manual only** 触发方式、**Shell** 运行环境（`busybox:1.37.0`）和 120 秒超时，只尝试一次，Kubernetes Job 的退避重试次数上限为 0。

2. 选择 **Review and save**，然后选择 **Check against cluster**。Admin API 需要访问镜像仓库以解析标签，kind 节点需要能够拉取解析出的镜像。核对镜像摘要，选择 **Save definition**，再选择 **Confirm save**。
3. 等待 **Saved version is ready**。选择 **Run once**，再选择 **Confirm run**。从回执打开 **View run**，等待 Run 进入 `Succeeded`。
4. 在 **Execution logs** 中查看 `hello from OrbitJob`，需要时选择 **Refresh output**。这个作业没有定时计划，需要检查时可再次手动运行。完成后，在端口转发所在的终端按 Ctrl+C 停止转发。

## 接下来

从当前源码重新构建和部署时，参阅[本地开发](local-deployment.md)。为团队集群安装时，参阅[安装 OrbitJob](setup/installation.md)。如果 kind 中已有需要保留的 OrbitJob 安装，参阅[升级 OrbitJob](operations/upgrading.md)。首次安装失败时，参阅[安装恢复](setup/installation.md#if-installation-fails)。

如果团队已经为你开通账户，请在该安装环境中继续[运行第一个作业](tutorials/first-job.md)。
