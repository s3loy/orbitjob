# 本地开发

用 kind 运行仓库里的 OrbitJob 源码，测试 Console、API、Operator 和日志保留。安装命令会使用 `orbitjob-dev` 集群，并把当前 Kubernetes 上下文切换为 `kind-orbitjob-dev`。如果已经装过 OrbitJob，先检查集群中的数据和 Chart 版本。要保留数据，请按[升级准备](operations/upgrading.md)操作。

每台机器只使用一个长期保留的 `orbitjob-dev` 集群。不要为每项任务或每个工作树分别创建 kind 集群；请通过该集群内的命名空间和租户隔离工作。`make kind-clusters` 列出集群，`make kind-clean-stale` 报告陈旧的 `orbitjob-*` 集群（添加 `ARGS=--yes` 执行删除）。

如果集群由其他工具或团队管理，请参阅[安装指南](setup/installation.md)。

## 环境要求

- 为 Docker 至少分配 4 个 vCPU 和 8 GiB 内存，并在 Docker 存储所在磁盘上保留 40 GiB 可用空间。PostgreSQL 申请 5 GiB 持久卷，日志归档另申请 10 GiB，采集器也会占用节点存储。
- 安装 Git、Go 1.27.4 或更高版本、支持 BuildKit 的 Docker、kind、Helm 4、与集群 Kubernetes 次版本一致的 kubectl，以及 Bash、GNU make、netcat、OpenSSL 和 `shasum`。托管安装工作流使用 kind 0.32.0 和 Helm 4.2.4。
- 使用默认配置时，保留本地端口 15432 和 18080。

在主机上开发 Console 时，安装 npm 和工具链支持的 Node.js（22.x 中的 22.13.0 或更高版本、24.x，或 26.0.0 及以上版本）。数据库集成测试需要 PostgreSQL 客户端工具，验证已安装的 Console 或检查网络需要 Python 3。存储、网络、权限和证书要求见[安装前提条件](setup/prerequisites.md)。

## 获取源码

```bash
git clone --branch dev https://github.com/s3loy/orbitjob.git
cd orbitjob
```

后续命令均在仓库根目录执行。启动 Docker。如果用脚本首次安装，可以直接进入下一节。手动安装前，先检查 Docker 资源。

```bash
docker info
bash scripts/preflight-local.sh
```

创建集群前，预检脚本可启动临时只读 PostgreSQL 容器，检查 Docker 内部的可用空间。如果使用 Docker Desktop，脚本还会检查虚拟磁盘所在的宿主机文件系统。在 macOS 上，如果虚拟磁盘不在默认位置，请将 `ORBITJOB_DOCKER_STORAGE_PATH` 设为同一文件系统上的现有路径。在运行 Docker 的主机上执行预检，按提示解决资源不足后再安装。

## 使用脚本快速安装

首次安装时，可以用脚本准备集群和数据库、构建并载入镜像，再安装 Chart。

```bash
bash scripts/quickstart.sh
```

脚本先运行本地预检，再将 `:dev` 镜像载入 `kind-orbitjob-dev` 对应的集群。看到 `[quickstart] [OK] quickstart complete` 后，直接前往[访问 API 和 Console](#access-the-api-and-console)。

如果集群已有 Helm 发行、安装凭据或 PostgreSQL，脚本会在写入集群资源前停止。如果只准备了数据库，先检查数据库，再使用已有凭据继续下面的手动安装流程。如果安装失败，保留 Hook、数据库和归档，按[安装恢复](setup/installation.md#if-installation-fails)流程处理。已有安装可以按[升级](operations/upgrading.md)流程更新。

## 创建集群和数据库

```bash
make kind-up
make kind-db
bash scripts/preflight-local.sh --cluster
```

执行 `kind-up` 后，确认节点已就绪，当前上下文为 `kind-orbitjob-dev`。下一条命令会配置数据库初始化账号；若 `orbitjob` 命名空间尚无 PostgreSQL Deployment，还会启动 PostgreSQL 17。凭据保存在 `.runtime/kind/`，数据库连接信息写入发布命名空间 `orbitjob-system` 的 `orbitjob-database` Secret。重复执行时会复用已有配置和初始化 API 密钥。

集群预检会核对 kubectl 与服务端的次版本，并检查 PostgreSQL 挂载的持久卷声明是否申请了至少 5 GiB。若旧数据库的申请容量不足，请暂停安装。如果需要保留数据，请先[备份并在独立环境中验证恢复](operations/backup-and-recovery.md#before-you-begin)，再规划存储迁移。

## 构建并载入镜像

```bash
make docker-build TAG=dev
make kind-load TAG=dev
```

以上命令构建并载入 Admin API、Scheduler、Operator、迁移、初始化、归档和准入组件的镜像。Admin 镜像包含 Console 和 `orbitjob-identity`。执行 `kind-load` 时还会导入固定版本的 Fluent Bit 采集器镜像。每个 kind 节点都必须有 Chart 指定的完整镜像引用。通过 Docker 构建时，宿主机无需安装 Node.js。

## 安装开发版 Chart

首次安装时执行：

```bash
helm install orbitjob ./charts/orbitjob \
  --kube-context kind-orbitjob-dev \
  --namespace orbitjob-system \
  -f deploy/kind/values-dev.yaml \
  --wait --wait-for-jobs --timeout 10m
```

开发配置使用已载入 kind 的 `:dev` 镜像，拉取策略为 `Never`。它将 Kubernetes 的 `default` 命名空间映射到 ID 为 `00000000000000000000000001` 的 Default 工作区，并允许通过回环地址使用 HTTP Console 会话。如需调整命名空间映射、网络规则或日志存储，请先阅读[安装要求](setup/prerequisites.md)。

检查各 Deployment、归档 StatefulSet 和日志采集器 DaemonSet 的就绪状态：

```bash
kubectl --context kind-orbitjob-dev -n orbitjob-system rollout status deployment/orbitjob-admin-api --timeout=5m
kubectl --context kind-orbitjob-dev -n orbitjob-system rollout status deployment/orbitjob-scheduler --timeout=5m
kubectl --context kind-orbitjob-dev -n orbitjob-system rollout status deployment/orbitjob-operator --timeout=5m
kubectl --context kind-orbitjob-dev -n orbitjob-system rollout status deployment/orbitjob-admission --timeout=5m
kubectl --context kind-orbitjob-dev -n orbitjob-system rollout status statefulset/orbitjob-log-archive --timeout=5m
kubectl --context kind-orbitjob-dev -n orbitjob-system rollout status daemonset/orbitjob-log-collector --timeout=5m
kubectl --context kind-orbitjob-dev -n orbitjob-system get pods,jobs,pvc
```

每条 rollout 命令都应成功结束。继续操作前，确认归档 PVC 为 `Bound`，组件 Pod 已就绪。命令超时时，先检查对应组件的事件和日志，再打开 Console。

## 访问 API 和 Console

在使用安装环境 kubeconfig 的第二个终端中，启动到开发集群的端口转发。使用 Console 期间保持该进程运行。若升级替换了选中的 Admin Pod，请重新启动端口转发。

```bash
kubectl --context kind-orbitjob-dev -n orbitjob-system port-forward svc/orbitjob-admin-api 18080:8080
```

打开 `http://localhost:18080/console/`。新数据库首次登录时，按 Helm 安装说明读取 `admin` 的初始密码。在执行说明中命令的终端里，设置 `KUBE_CONTEXT=kind-orbitjob-dev`。已经有账户时，继续使用原有用户名和密码。参阅[首次登录与凭据清理](accounts.md#fresh-helm-installation)。

如需独立检查 API，请在源码根目录使用原终端，加载引导集成密钥并查询 API：

```bash
source <(make kind-env)
curl --fail-with-body -H "Authorization: Bearer $ORBITJOB_API_KEY" \
  http://localhost:18080/api/v1/tenants
```

租户列表应包含处于启用状态、ID 为 `00000000000000000000000001` 的 Default 工作区。未提供身份凭据的请求返回 401。请妥善保存密钥，并为日常脚本签发权限更小的密钥。`kind-env` 从 Secret `bootstrap-api-key` 的 `api-key` 字段读取密钥。Console 需要另行登录。

按[运行第一个作业](tutorials/first-job.md#create-a-job-as-an-author)保存定义，等待修订版本生效，再触发执行并查看输出。`/healthz` 用于确认 Admin 进程能否响应。实际运行作业还可一并检查数据库、Operator 和执行流程。

## 检查并重新部署改动

根据[贡献指南](../CONTRIBUTING.md)执行适用于本次改动的检查。常规 Go 检查如下：

```bash
make check
make test-cover-check
```

前端有改动时，在 `web/` 下执行 `npm ci` 和 `npm run check`。浏览器测试另有环境要求。数据库集成检查应使用独立的服务实例，步骤见下文。

确认已安装的数据库模式和仍在写入的组件满足兼容性要求后，重新构建并载入七个镜像，再执行升级：

```bash
make docker-build TAG=dev
make kind-load TAG=dev
helm upgrade orbitjob ./charts/orbitjob \
  --kube-context kind-orbitjob-dev \
  --namespace orbitjob-system -f deploy/kind/values-dev.yaml \
  --wait --wait-for-jobs --timeout 10m
kubectl --context kind-orbitjob-dev -n orbitjob-system rollout restart \
  deployment/orbitjob-admin-api deployment/orbitjob-scheduler \
  deployment/orbitjob-operator deployment/orbitjob-admission \
  statefulset/orbitjob-log-archive daemonset/orbitjob-log-collector
```

测试改动前，重复“安装开发版 Chart”中的 rollout 检查。Helm 或 rollout 失败时，保留最初的错误信息。

复用 `:dev` 标签时，Pod 模板不会随镜像内容改变。只执行 Helm 升级可能仍在运行旧镜像。重新构建准入镜像后，也要像其他使用新镜像的组件一样重启准入 Deployment。更新完成后，请验证一项实际受影响的用户操作。如果变更涉及数据库模式、CRD、身份管理或写入约定，请依照维护流程操作。

## 在独立实例上检查 PostgreSQL

`make integration` 需要设置 `TEST_DATABASE_DSN`。命令逐包执行测试，禁用测试缓存。测试可能重建数据库模式、清空表数据，还可能修改整个 PostgreSQL 实例的角色密码。在同一实例上使用不同数据库仍会共享角色，请为集成测试准备专用的临时 PostgreSQL 实例。

在仓库根目录用 Bash 执行下方命令，连接本机 Docker 守护进程。Docker 会分配一个空闲的回环端口。测试只连接本次启动的容器。数据库未就绪时，命令会在配置角色之前停止。

```bash
(
  set -e
  TEST_PG_IMAGE="$(sed -n 's/^        image: //p' .github/workflows/integration.yml)"
  TEST_PG_ID=$(docker run -d --rm -p 127.0.0.1::5432 \
    -e POSTGRES_DB=orbitjob_test -e POSTGRES_PASSWORD=postgres "${TEST_PG_IMAGE:?}")
  printf 'Test PostgreSQL container ID: %s\n' "$TEST_PG_ID"
  TEST_PG_ADDRESS=$(docker port "$TEST_PG_ID" 5432/tcp)
  for attempt in {1..30}; do
    if docker exec "$TEST_PG_ID" pg_isready -q -h 127.0.0.1 -U postgres -d orbitjob_test; then
      break
    fi
    sleep 1
  done
  docker exec "$TEST_PG_ID" pg_isready -h 127.0.0.1 -U postgres -d orbitjob_test
  export TEST_DATABASE_DSN="postgres://postgres:postgres@${TEST_PG_ADDRESS:?}/orbitjob_test?sslmode=disable"
  go run ./scripts/provision-test-roles
  make integration
)
```

如果 DSN 为空，Make 目标会在测试开始前报错。直接用 Go 指定测试标签运行时，缺少这个变量可能导致数据库测试被跳过，此时无法验证数据库行为。查看结果或排查完故障后，将上面输出的容器 ID 传给 `docker stop`。容器停止后，Docker 会移除该容器。

## 在独立集群中验证安装和 Console

`make kind-verify TAG=dev` 调用 `deploy/kind/verify-install.sh`。脚本创建或复用指定的验证集群，构建 Chart 渲染结果指定的镜像并安装 PostgreSQL，然后检查迁移、角色、初始化、重复升级和故障处理。脚本可能切换当前上下文，失败时会保留本次新建的集群。它会更改数据库和 Helm 安装状态。使用下文的私有 kubeconfig 和固定验收环境，不要对需要保留的开发安装执行此命令。该环境用于安装生命周期验收；日常任务和工作树仍在共享开发集群内部隔离。

另开一个终端，进入仓库根目录执行本节操作。让原开发终端继续使用 `kind-orbitjob-dev` 上下文。已安装环境的浏览器测试使用集群名 `orbitjob-console-e2e`。先通过私有 kubeconfig 创建集群，再运行 `kind-verify`，以便脚本完成后保留安装。如果同名集群已存在，请在运行安装生命周期检查前确认集群归属和正在使用的 kubeconfig。

```bash
export KUBECONFIG="$PWD/.runtime/console-kind/kubeconfig"
umask 077
mkdir -p "$(dirname "$KUBECONFIG")"
kind create cluster --name orbitjob-console-e2e --kubeconfig "$KUBECONFIG" --wait 5m
KIND_CLUSTER_NAME=orbitjob-console-e2e make kind-verify TAG=dev
```

测试准备程序会直接写入定义 CR。准备测试数据前，先将专用集群的管理员加入准入白名单。通过 `kubectl auth whoami` 确认用户名，并在下面的配置中使用实际值；kind 的常见值为 `kubernetes-admin`。

```bash
helm upgrade orbitjob ./charts/orbitjob -n orbitjob --reuse-values \
  --set-json 'admission.nativeWriters=["kubernetes-admin"]' \
  --wait --wait-for-jobs --timeout 8m
```

安装 Console 锁定版本的测试依赖和 Chromium，然后准备测试专用账号与工作负载，再运行测试：

```bash
npm --prefix web ci
npm --prefix web exec -- playwright install chromium
python3 scripts/console-installed.py prepare \
  --kubeconfig "$KUBECONFIG" --state-dir "$PWD/.runtime/console-kind/fixtures" --port 0
python3 scripts/console-installed.py run \
  --kubeconfig "$KUBECONFIG" --state-dir "$PWD/.runtime/console-kind/fixtures" --port 0
```

检查某一项行为时，可用 `python3 scripts/console-installed.py run --help` 查看 `--spec` 的可选值。监控测试需要等候五分钟的 SLO 评估周期，取消测试也需等到停止确认期限。请查看测试记录，确认实际执行的用例。出现失败、跳过、重试或缺失用例时，整份结果均无法通过验证。要验证完整的安装测试范围，请省略 `--spec`。

清理前请先查看私有测试结果。若测试持有 finalizer 时中断，请核对归属记录，并在满足恢复条件后仅释放该测试持有的 finalizer。删除专用集群前，先停用本次测试创建的定义并撤销测试凭据。清理失败时，保留集群和测试记录，先处理报错。

```bash
python3 scripts/console-installed.py cleanup \
  --kubeconfig "$KUBECONFIG" --state-dir "$PWD/.runtime/console-kind/fixtures" --port 0 &&
  kind delete cluster --name orbitjob-console-e2e
```

清理程序会核验测试身份，并保留历史执行记录。请分别记录已安装环境、浏览器模拟测试和 Demo 的结果。

大批量或反复运行安装测试会积累受保护的归档，可能耗尽测试租户的日志配额。可使用新的专用安装，按所选工作负载核对容量，或在取得独立授权后通过日志清理 API 删除已完成的测试归档。归档状态为 `capacity` 表示日志证据缺失，即使工作负载执行成功，对其输出的断言仍不能算作通过。尚待核实的执行记录应保留到专用测试环境退役。

## 排查、监控和清理

回到原开发终端，确认上下文为 `kind-orbitjob-dev`，再查看开发发行版命名空间中的组件日志：

```bash
kubectl config current-context
kubectl --context kind-orbitjob-dev logs -n orbitjob-system deployment/orbitjob-operator --tail=100
kubectl --context kind-orbitjob-dev logs -n orbitjob-system deployment/orbitjob-admin-api --tail=100
```

[监控指南](operations/monitoring.md)介绍独立的 Prometheus/Grafana 监控栈，[负载测试](loadtest-guide.md)列出可选负载配置，[故障排查](operations/troubleshooting.md)则按症状说明诊断方法。

kind 节点的存储中包含数据库、日志归档和采集器数据。删除需要保留数据的环境前，请先等待执行证据收集完毕，再创建并验证[协调备份](operations/backup-and-recovery.md)。对于无需再保留证据的临时环境，运行 `make kind-down` 后须输入 `delete-kind` 才会删除 `orbitjob-dev`。清理测试任务时请保留共享的 `default` 命名空间。若执行证据未能收集完毕，请排查原因，勿通过删除 PVC 或移除证据 finalizer 强行清理。

使用 `make kind-clean-stale` 列出陈旧的按任务创建的 `orbitjob-*` 集群；默认仅模拟执行，传入 `ARGS=--yes` 才执行删除。

## 离线使用收到的预览包

### 离线准备收到的 kind 预览包

本地预览包 `20261127-sc2c342190dd7-kind-install1` 包含 OrbitJob 和 Fluent Bit 镜像及数据库配置工具的二进制文件。断网前，请准备 Docker、kind、Helm 4、Bash、OpenSSL、Python 3 和与 Kubernetes v1.37 匹配的 kubectl。在 kind 将使用的 Docker 引擎上准备固定版本的 kind 节点镜像及 PostgreSQL 17.12 镜像。两者都必须能够通过原始完整引用在本地解析，并匹配所选平台。如果从其他机器转移镜像或通过镜像站获取，请在接收端引擎上重新验证引用。

从预览包交付物中取得 `prepare-kind-db-cache-first.sh` 及其独立的 `.sha256` 文件。按照随包 README 验证原始归档文件和其中内容，然后将这两个配套文件放在解包目录的 README 旁。将校验和配套文件与交付记录核对，再在 Bash 中运行以下只读检查。amd64 节点使用 `linux/amd64`。

```bash
(
  set -e
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum -c prepare-kind-db-cache-first.sh.sha256
  else
    shasum -a 256 -c prepare-kind-db-cache-first.sh.sha256
  fi
  bash prepare-kind-db-cache-first.sh --check-images linux/arm64
)
```

如果任一准确的镜像引用缺失，请先取得该镜像再创建集群。两项检查均通过后，按照随包 README 使用固定版本的节点镜像和私有 kubeconfig 创建新的 kind 集群。在相同目录和终端中运行随包提供的 OrbitJob 及 Fluent Bit 镜像加载工具，再使用配套脚本执行数据库准备步骤。

```bash
bash load-kind-images.sh "${KIND_CLUSTER_NAME:?Create the kind cluster from the bundle README first}" &&
  ORBITJOB_OFFLINE=1 bash prepare-kind-db-cache-first.sh "$KIND_CLUSTER_NAME" \
    orbitjob-system orbitjob-preview-db
```

配套脚本按实际检测到的 kind 节点平台选择 PostgreSQL 镜像。在设置 `ORBITJOB_OFFLINE=1` 时，如果镜像缺失或不匹配，它会在加载 PostgreSQL 镜像或创建 Kubernetes 资源前停止。辅助脚本成功完成后，继续按照随包 README 操作。

### 选择并验证预览包镜像归档

选择与[管理工作站](setup/installation.md#use-a-packaged-release)操作系统和 CPU 匹配的配置工具。再从所选 kind 上下文查询[执行节点平台](setup/installation.md#verify-image-access)。预览包分别为 `linux/arm64` 和 `linux/amd64` 提供 OrbitJob 及 Fluent Bit 镜像归档，两种镜像的归档均须匹配节点平台。预览包加载器要求节点采用同一架构。如果节点架构混合，请使用发布的镜像索引，并验证所有必需的节点平台均已覆盖。

收到的 Fluent Bit 归档保留上游镜像索引，并包含所选平台的镜像内容。检查归档内容前，先验证随包校验和。将 `COLLECTOR_ARCHIVE` 设置为 `BUNDLE.json` 中记录的目标平台归档路径，将 `TARGET_PLATFORM` 设置为节点对应的 `linux/arm64` 或 `linux/amd64`。加载镜像前，请在解包目录执行此项检查。

```bash
python3 - "${COLLECTOR_ARCHIVE:?Set the received collector archive path}" \
  "${TARGET_PLATFORM:?Select the Linux node platform}" <<'PY'
import hashlib
import json
import re
import sys
import tarfile

path, target = sys.argv[1:]
if target not in {"linux/arm64", "linux/amd64"}:
    sys.exit("Select a platform provided by this preview.")

with tarfile.open(path, mode="r:*") as archive:
    def blob(descriptor, kind):
        digest = descriptor["digest"]
        if not re.fullmatch(r"sha256:[a-f0-9]{64}", digest):
            sys.exit(f"{kind} has an invalid digest.")
        try:
            member = archive.getmember("blobs/" + digest.replace(":", "/", 1))
        except KeyError:
            sys.exit(f"{target}: missing {kind} blob {digest}.")
        if not member.isfile():
            sys.exit(f"{target}: {kind} blob must be a regular file.")
        with archive.extractfile(member) as stream:
            payload = stream.read()
        observed = "sha256:" + hashlib.sha256(payload).hexdigest()
        if len(payload) != descriptor["size"] or observed != digest:
            sys.exit(f"{target}: {kind} blob does not match its descriptor.")
        return payload

    with archive.extractfile("index.json") as stream:
        layout = json.load(stream)
    index = json.loads(blob(layout["manifests"][0], "upstream index"))
    matches = [entry for entry in index["manifests"]
               if "/".join(entry.get("platform", {}).get(part, "")
                           for part in ("os", "architecture")) == target]
    if len(matches) != 1:
        sys.exit(f"{target}: no unique image manifest in this index.")
    manifest = json.loads(blob(matches[0], "platform manifest"))
    config = json.loads(blob(manifest["config"], "image configuration"))
    if "/".join((config["os"], config["architecture"])) != target:
        sys.exit(f"{target}: image configuration declares a different platform.")
    for layer in manifest["layers"]:
        blob(layer, "image layer")
    print(f"{target}: collector manifest, configuration and all layer blobs verified.")
PY
```

此项检查确认所选归档包含必需的镜像字节内容。加载两个匹配的归档之前，请确认实际目标节点。
