# 安装 OrbitJob

首次安装时，可使用已发布标签的 Chart 包和镜像，也可从已审查的源码提交构建镜像。先核对[安装前提条件](prerequisites.md)。集群中已有 OrbitJob 数据库、工作负载 CR 或 Helm 发行版时，按[升级流程](../operations/upgrading.md)操作。搭建临时 kind 集群请参阅[本地开发](../local-deployment.md)。

## 开始前

取得集群管理权限，准备 PostgreSQL 数据库和归档存储。所有可能运行 OrbitJob 组件的节点都须能拉取镜像。使用私有镜像仓库时，通过集群已有的镜像拉取机制配置访问权限。当前 Chart 没有 `imagePullSecrets` 配置项。节点需要通过镜像站拉取镜像时，参阅
[镜像站配置](../operations/registry-mirrors.md)。

请在 Bash 中运行以下命令。确认输出的上下文对应目标集群，并在遵循所链接的数据库说明时保持选中该上下文。保留当前终端以执行安装步骤。发行包安装路径提供数据库配置工具的二进制文件；源码安装路径使用所选修订版本的 Go 工具链。

```bash
unset KUBE_CONTEXT ORBITJOB_CONFIGURE RELEASE_IMAGE_VALUES_FILE
KUBE_CONTEXT=$(kubectl config current-context) &&
  export KUBE_CONTEXT RELEASE_NAMESPACE=orbitjob-system RELEASE_NAME=orbitjob EXECUTION_NAMESPACE=orbitjob-tasks &&
  printf 'Kubernetes context: %s\n' "$KUBE_CONTEXT"
```

按以下顺序完成安装：

1. 从下文选择一种制品获取方式：经过验证的发行包，或源码构建。
2. 准备发行命名空间和执行命名空间，再配置数据库。
3. 选择 Console 访问方式，审查网络和存储配置。
4. 渲染 Chart，验证镜像访问，再安装发行。
5. 验证钩子、数据库访问、登录和一次完整的工作负载执行。

容量和 GPU 检查用于评估具体的工作负载环境；安装计划需要这些检查时再执行。后文的管理工作站和工作区章节适用于已有安装的交接或扩展。

## 使用已发布的 Chart 包

本流程适用于从 `v0.3.0` 开始的正式发布版本。安装更早的版本时，使用该 Git 标签中的 README。所需版本还没有已发布标签和成功的 Release 运行时，请[从已审查的源码提交构建镜像](#build-and-publish-the-images)。

从[仓库标签列表](https://github.com/s3loy/orbitjob/tags)选择已发布标签，并从该标签对应的成功 [Release 工作流运行记录](https://github.com/s3loy/orbitjob/actions/workflows/release.yml)复制数字运行 ID。构建产物 `orbitjob-install-<tag>` 包含 Chart、数据库配置工具的二进制文件及固定的 GHCR 镜像配置值。登录 GitHub CLI 后获取该运行记录及其构建产物。

```bash
unset RELEASE_TAG RELEASE_RUN_ID RELEASE_SHA RELEASE_RUN INSTALLATION_PACKAGE_DIR CHART
if IFS= read -r -p 'Published release tag (v0.3.0 or later): ' RELEASE_TAG &&
  [[ $RELEASE_TAG =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ && $RELEASE_TAG != v0.[012].* ]] &&
  IFS= read -r -p 'Successful Release run ID: ' RELEASE_RUN_ID &&
  [[ $RELEASE_RUN_ID =~ ^[0-9]+$ ]] &&
  RELEASE_RUN=$(gh run view "$RELEASE_RUN_ID" --repo s3loy/orbitjob \
    --json workflowName,event,conclusion,headBranch,headSha \
    --jq '[.workflowName,.event,.conclusion,.headBranch,.headSha] | @tsv') &&
  RUN_PREFIX=$'Release\tpush\tsuccess\t'"$RELEASE_TAG"$'\t' &&
  [[ $RELEASE_RUN == "$RUN_PREFIX"* ]] &&
  RELEASE_SHA=${RELEASE_RUN#"$RUN_PREFIX"} &&
  [[ $RELEASE_SHA =~ ^[0-9a-f]{40}$ ]]; then
  printf 'Verified release %s at %s\n' "$RELEASE_TAG" "$RELEASE_SHA"
else
  unset RELEASE_TAG RELEASE_RUN_ID RELEASE_SHA RELEASE_RUN
  printf 'Select a published tag and a successful Release run for its exact commit.\n' >&2
  false
fi
```

通过验证的运行记录将安装构建产物保留 90 天。请将经过验证的归档文件及其 SHA-256 文件与安装记录一起保存，或使用同一次运行已保留的副本。

```bash
unset INSTALLATION_PACKAGE_DIR CHART
INSTALLATION_PACKAGE_DIR=$(mktemp -d "${TMPDIR:-/tmp}/orbitjob-installation.XXXXXXXX") &&
  gh run download "${RELEASE_RUN_ID:?Verify the release run first}" --repo s3loy/orbitjob \
    --name "orbitjob-install-$RELEASE_TAG" --dir "$INSTALLATION_PACKAGE_DIR"
```

解包前验证外层归档，并根据已验证的运行记录确认归档中的源码修订版本。如果使用保留副本，请将两个文件都放入 `$INSTALLATION_PACKAGE_DIR`，再运行相同的检查。

```bash
(
  set -e
  cd -- "${INSTALLATION_PACKAGE_DIR:?Retrieve the installation package first}"
  archive="orbitjob-install-${RELEASE_TAG:?Select the release first}.tar.gz"
  if command -v sha256sum >/dev/null 2>&1; then
    verify=(sha256sum -c)
  else
    verify=(shasum -a 256 -c)
  fi
  test ! -e "${archive%.tar.gz}"
  "${verify[@]}" "$archive.sha256"
  tar -xzf "$archive"
  cd -- "${archive%.tar.gz}"
  "${verify[@]}" SHA256SUMS
  grep -Fx "version=$RELEASE_TAG" RELEASE
  grep -Fx "revision=${RELEASE_SHA:?Verify the release run first}" RELEASE
  grep -Fx "source=clean" RELEASE
)
```

选择适用于**安装机器**的数据库配置工具二进制文件，并检查 Chart。仅在以下验证命令块成功后继续。

```bash
unset CHART ORBITJOB_CONFIGURE RELEASE_IMAGE_VALUES_FILE
case "$(uname -s):$(uname -m)" in
  Linux:x86_64) platform=linux-amd64 ;;
  Linux:aarch64|Linux:arm64) platform=linux-arm64 ;;
  Darwin:x86_64) platform=darwin-amd64 ;;
  Darwin:arm64) platform=darwin-arm64 ;;
  *) platform= ;;
esac
bundle="${INSTALLATION_PACKAGE_DIR:?Verify the installation package first}/orbitjob-install-$RELEASE_TAG"
if [[ -n $platform && -x $bundle/bin/orbitjob-configure-$platform ]] &&
  helm show chart "$bundle/orbitjob-${RELEASE_TAG#v}.tgz"; then
  export ORBITJOB_CONFIGURE="$bundle/bin/orbitjob-configure-$platform"
  CHART="$bundle/orbitjob-${RELEASE_TAG#v}.tgz"
  RELEASE_IMAGE_VALUES_FILE="$bundle/release-images.yaml"
  unset ORBITJOB_REGISTRY ORBITJOB_IMAGE_TAG
else
  printf 'Use a verified package on a supported Linux or macOS installation machine.\n' >&2
  false
fi
```

确认 Chart 名称为 `orbitjob`，version 和 appVersion 均与不含前导 v 的标签一致。随包镜像配置值指定该标签和同一次运行中七个组件镜像各自的 OCI 摘要。如果节点只能从内部仓库拉取镜像，请先检查[全部镜像引用及拉取路径](#verify-image-access)。继续执行[准备命名空间和数据库凭据](#prepare-namespaces-and-database-credentials)。

### 使用发行包中的 CLI

安装不强制使用 CLI。需要从另一台工作站检查已有发行时，可以使用它。执行本小节时，另开一个 Bash 终端；保留安装终端及其变量，以便继续后续安装步骤。

解包前验证归档，再检查解包目录中的 `SHA256SUMS`。两项检查都应遵循附带的 README。将 `RELEASE` 与交付记录中的版本及源码修订版本核对。选择与运行 CLI 的机器匹配的可执行文件。发行包已经提供该文件，当前机器不需要 Go 工具链或检出的源码。在已验证、已解包的发行包目录运行下方命令。

```bash
unset ORBITJOB_CLI
case "$(uname -s):$(uname -m)" in
  Linux:x86_64) platform=linux-amd64 ;;
  Linux:aarch64|Linux:arm64) platform=linux-arm64 ;;
  Darwin:x86_64) platform=darwin-amd64 ;;
  Darwin:arm64) platform=darwin-arm64 ;;
  *) platform= ;;
esac
candidate="$PWD/bin/orbitjob-$platform"
if [[ -n $platform && -x $candidate && -s RELEASE ]] &&
  package_version=$(cat RELEASE) &&
  cli_version=$("$candidate" version) &&
  [[ $cli_version == "$package_version" ]]; then
  export ORBITJOB_CLI="$candidate"
  printf '%s\n' "$cli_version"
else
  printf 'Check the verified package, host platform and CLI version before continuing.\n' >&2
  false
fi
```

选择[已有安装环境](#continue-operations-from-another-administration-workstation)。使用获准检查该发行的 Kubernetes 身份运行 `status`。在接收端终端使用该安装环境的 kubeconfig，并一并传入已经确认的上下文、命名空间和发行名称，以便将状态报告交接给其他维护人员。

```bash
"${ORBITJOB_CLI:?Verify and select the packaged CLI first}" status \
  --context "${KUBE_CONTEXT:?Select the installation context first}" \
  --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" \
  --release "${RELEASE_NAME:?Select the release name first}" --json
```

`status` 在每次读取中都固定所选的上下文。它输出的第一条 JSON 记录在 `target` 中包含上下文、命名空间、发行名称及集群 UID。集群 UID 为 `null` 表示尚未验证 UID。如果较早发行包中的 CLI 不支持 `--context`，请先确认该安装环境专用 kubeconfig 的当前上下文，再执行其 `status` 命令。

本地 `version` 输出标识 CLI 发行包。使用[发行修订版本检查](#reopen-the-installation-instructions)确认同一安装环境已部署的 Helm 修订版本和状态。

## 构建与发布镜像

从源码安装时，使用干净的源码目录和有推送权限的仓库。输入已审查的完整提交 SHA 和 OrbitJob 镜像的仓库前缀。前缀包含仓库主机名、所需端口和仓库命名空间（如有）。为 Docker 配置推送凭据。每次发布使用唯一的镜像标签，以便按标签取得当次构建的镜像。

```bash
git clone https://github.com/s3loy/orbitjob.git &&
  cd orbitjob
```

```bash
unset ORBITJOB_REGISTRY ORBITJOB_IMAGE_TAG CHART ORBITJOB_CONFIGURE RELEASE_IMAGE_VALUES_FILE
if {
  printf '%s' 'Full reviewed commit SHA: ' >&2 &&
  IFS= read -r SOURCE_COMMIT &&
    [[ $SOURCE_COMMIT =~ ^[a-f0-9]{40}$ ]] &&
    printf '%s' 'Writable image registry prefix: ' >&2 &&
    IFS= read -r REGISTRY_PREFIX &&
    [[ $REGISTRY_PREFIX =~ ^[a-z0-9][a-z0-9._:/-]*$ && $REGISTRY_PREFIX != *://* && $REGISTRY_PREFIX != */ ]] &&
    [[ ${REGISTRY_PREFIX%%/*} == *.* || ${REGISTRY_PREFIX%%/*} == *:* || ${REGISTRY_PREFIX%%/*} == localhost ]] &&
    git checkout --detach "$SOURCE_COMMIT" &&
    [[ -f charts/orbitjob/Chart.yaml ]]
} </dev/tty; then
  CHART="$PWD/charts/orbitjob"
  export ORBITJOB_REGISTRY="$REGISTRY_PREFIX" ORBITJOB_IMAGE_TAG="source-$SOURCE_COMMIT"
else
  printf 'Check the reviewed commit and registry prefix before building.\n' >&2
  false
fi
```

使用同一标签构建七个组件镜像：

```bash
(
  set -e
  make docker-build REGISTRY="${ORBITJOB_REGISTRY:?Select the registry first}" \
    TAG="${ORBITJOB_IMAGE_TAG:?Select the source revision first}"
  for component in admin-api scheduler operator migrate bootstrap log-archive admission; do
    docker push "$ORBITJOB_REGISTRY/orbitjob-$component:$ORBITJOB_IMAGE_TAG"
  done
)
```

默认命令为当前选定的 Docker 平台构建镜像。混合架构集群需要为所有可能运行组件的节点架构发布镜像。节点还必须能够拉取 `logs.collectorImage` 指定的 Fluent Bit 镜像。确认七个 OrbitJob 镜像均已推送，记录各自的摘要和对应提交，并一并保存 Chart、CRD、迁移文件和镜像。

## 准备命名空间与数据库凭据

### 检查执行命名空间的所有权

创建命名空间或数据库凭据前，请先确定哪个安装环境管理团队的工作负载。如果团队加入已有安装环境，请使用[该发行中的另一个工作区](#add-an-execution-namespace-for-another-workspace)。如果使用独立发行，请为其选择专用的发行命名空间及与其他 OrbitJob Operator 管理范围不重叠的执行命名空间，并按照[数据库角色](../database-setup.md#database-roles-and-administrator-access)使用独立的数据库凭据配置。

处于 Active 状态的命名空间仍可能存在由其他发行拥有的资源，例如先前配置留下的任务服务账户。继续前应检查运行中的 Operator 及候选执行命名空间。为拟定安装环境设置 `KUBE_CONTEXT`、`RELEASE_NAMESPACE`、`RELEASE_NAME` 及 `EXECUTION_NAMESPACE`。如果候选配置变更 `taskNamespace.serviceAccountName`，将 `TASK_SERVICE_ACCOUNT` 设置为相应值。使用 Bash 和 Python 3 运行以下命令，并具备列举相关 Deployment 和命名空间资源的权限。命令输出所有权及管理范围的检查结果。

```bash
python3 - "${KUBE_CONTEXT:?Select the installation context first}" \
  "${RELEASE_NAMESPACE:?Select the release namespace first}" \
  "${RELEASE_NAME:?Select the release name first}" \
  "${EXECUTION_NAMESPACE:?Select the execution namespace first}" \
  "${TASK_SERVICE_ACCOUNT:-orbitjob-task}" <<'PY'
import json
import subprocess
import sys

context, release_namespace, release_name, execution_namespace, task_account = sys.argv[1:]
expected_owner = (release_namespace, release_name)

def get(*args):
    result = subprocess.run(["kubectl", "--context", context, "--request-timeout=10s",
                             "get", *args, "-o", "json"], capture_output=True, text=True)
    if result.returncode:
        raise SystemExit("Cannot verify execution namespace ownership. Check the context and Kubernetes read permissions.")
    return json.loads(result.stdout) if result.stdout.strip() else None

def helm_owner(obj):
    metadata = obj["metadata"]
    annotations = metadata.get("annotations", {})
    return annotations.get("meta.helm.sh/release-namespace"), annotations.get("meta.helm.sh/release-name")

def describe_owner(owner):
    return "/".join(owner) if all(owner) else "unknown Helm owner"

conflicts = []
for operator in get("deployment", "--all-namespaces", "-l", "app.kubernetes.io/name=orbitjob-operator")["items"]:
    owner = helm_owner(operator)
    if owner == expected_owner:
        continue
    metadata = operator["metadata"]
    containers = operator["spec"]["template"]["spec"]["containers"]
    mappings = [entry.get("value") for container in containers for entry in container.get("env", [])
                if entry.get("name") == "OPERATOR_NAMESPACE_TENANTS"]
    if len(mappings) != 1 or not mappings[0]:
        conflicts.append(f"Cannot verify execution scope for Operator in {metadata['namespace']} ({describe_owner(owner)}).")
    elif execution_namespace in {entry.split("=", 1)[0].strip() for entry in mappings[0].split(",")}:
        conflicts.append(f"Execution namespace {execution_namespace} is already mapped by {describe_owner(owner)}.")
    if metadata["namespace"] == release_namespace:
        conflicts.append(f"Release namespace {release_namespace} already contains an Operator owned by {describe_owner(owner)}.")

namespace = get("namespace", execution_namespace, "--ignore-not-found")
if namespace:
    if namespace["status"]["phase"] != "Active":
        conflicts.append(f"Execution namespace {execution_namespace} is not Active.")
    roles = {"orbitjob-admin-api", "orbitjob-operator", "orbitjob-log-archive"}
    names = {"Role": roles, "RoleBinding": roles,
             "ServiceAccount": {"orbitjob-task", task_account},
             "NetworkPolicy": {"orbitjob-execution-restricted-v1"}}
    objects = get("role,rolebinding,serviceaccount,networkpolicy", "--namespace", execution_namespace)
    for obj in objects["items"]:
        kind, metadata = obj["kind"], obj["metadata"]
        name = metadata["name"]
        if name not in names.get(kind, set()):
            continue
        owner = helm_owner(obj)
        if owner != expected_owner or metadata.get("labels", {}).get("app.kubernetes.io/managed-by") != "Helm":
            conflicts.append(f"{kind} {execution_namespace}/{name} has incompatible ownership ({describe_owner(owner)}).")
        elif kind == "RoleBinding" and any(subject.get("kind") == "ServiceAccount" and
                                           subject.get("namespace") != release_namespace
                                           for subject in obj.get("subjects", [])):
            conflicts.append(f"RoleBinding {execution_namespace}/{name} refers to a different service account namespace.")

if conflicts:
    raise SystemExit("\n".join(conflicts))
print(f"No OrbitJob execution ownership conflicts found for {execution_namespace} and {describe_owner(expected_owner)}.")
PY
```

如果其他发行拥有相关资源或已经映射该命名空间，请停止操作。应选择其他命名空间、扩展拥有该资源的发行，或与其维护人员协调独立的交接流程。在交接完成前，保留原有 Helm 所有权及绑定。无冲突结果仅覆盖本项所有权检查。安装或升级前，还应审核渲染后的资源并验证完整候选配置。

### 创建命名空间并准备数据库

在预期上下文中创建发行版命名空间和执行命名空间：

```bash
(
  set -eo pipefail
  for namespace in "$RELEASE_NAMESPACE" "$EXECUTION_NAMESPACE"; do
    kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
      create namespace "$namespace" --dry-run=client -o yaml |
      kubectl --context "$KUBE_CONTEXT" apply -f -
  done
)
```

按[数据库配置](../database-setup.md#external-postgresql)生成本次安装的数据库配置，并在 `$RELEASE_NAMESPACE` 中创建 `orbitjob-database` Secret。请先完成这一步，再运行 Helm，安装前钩子启动时就需要该 Secret。Pod 必须能解析 DSN 中的地址，钩子和常驻组件也都必须能读取所需的 TLS 文件。生成的安装状态和引导凭据应妥善保密。

此初始映射将执行命名空间归属于引导创建的 Default 工作区，其 ID 为 `00000000000000000000000001`。增加租户映射时，需要已有工作区身份和命名空间，以及 Chart 对应的命名空间内授权。不要将命名空间映射到虚构的租户 ID。

## 配置安装

创建私有配置目录，并将执行命名空间写入 `installation-values.yaml`。从源码构建时加入所选仓库及标签。发行包安装使用经过验证的 `release-images.yaml` 中的镜像引用。

```bash
unset INSTALLATION_CONFIG_DIR
INSTALLATION_CONFIG_DIR=$(mktemp -d "${TMPDIR:-/tmp}/orbitjob-config.XXXXXXXX") && (
  set -eC
  umask 077
  {
    if [[ -z ${RELEASE_IMAGE_VALUES_FILE:-} ]]; then
      cat <<EOF
global:
  imageRegistry: "${ORBITJOB_REGISTRY:?Select an image registry first}"
  imageTag: "${ORBITJOB_IMAGE_TAG:?Select an image tag first}"
  imagePullPolicy: IfNotPresent
EOF
    fi
    cat <<EOF
operator:
  namespaceTenants: "${EXECUTION_NAMESPACE:?Select an execution namespace first}=00000000000000000000000001"
taskNamespace:
  create: false
  name: "$EXECUTION_NAMESPACE"
  serviceAccountName: "${TASK_SERVICE_ACCOUNT:-orbitjob-task}"
EOF
  } > "$INSTALLATION_CONFIG_DIR/installation-values.yaml"
  printf 'Installation configuration: %s\n' "$INSTALLATION_CONFIG_DIR"
)
```

`taskNamespace.create: false` 使用前面准备的执行命名空间，并使其保持在 Helm 管理范围之外。

### 通过 HTTPS 访问 Console

如需在本机以外访问，先准备 Ingress 控制器、DNS 记录及发行版命名空间中的 TLS Secret。输入已配置的主机名、Ingress 类和 Secret 名称，创建 `console-values.yaml`。Ingress、证书和 `publicOrigin` 必须使用同一主机名。

```bash
(
  set -eC
  umask 077
  cd -- "${INSTALLATION_CONFIG_DIR:?Create the installation configuration first}"
  printf '%s' 'Console DNS hostname: ' >&2
  IFS= read -r CONSOLE_HOST
  printf '%s' 'Ingress class name: ' >&2
  IFS= read -r INGRESS_CLASS
  printf '%s' 'TLS Secret name: ' >&2
  IFS= read -r TLS_SECRET
  if [[ ! $CONSOLE_HOST =~ ^[a-z0-9][a-z0-9.-]*$ ||
        ! $INGRESS_CLASS =~ ^[a-z0-9][a-z0-9.-]*$ ||
        ! $TLS_SECRET =~ ^[a-z0-9][a-z0-9.-]*$ ]]; then
    printf 'Enter the DNS hostname, Ingress class and TLS Secret by name.\n' >&2
    exit 1
  fi
  kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    get ingressclass "$INGRESS_CLASS" -o name
  kubectl --context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" get secret "$TLS_SECRET" -o name
  cat > console-values.yaml <<EOF
adminapi:
  console:
    publicOrigin: "https://$CONSOLE_HOST"
    allowInsecureLocalhost: false
  service:
    type: ClusterIP
  ingress:
    enabled: true
    className: "$INGRESS_CLASS"
    host: "$CONSOLE_HOST"
    tls:
      enabled: true
      secretName: "$TLS_SECRET"
EOF
) </dev/tty
```

对于独立管理的 HTTPS 网关，在 `$INSTALLATION_CONFIG_DIR` 中创建 `console-values.yaml`，配置 `adminapi.ingress.enabled: false`、`adminapi.service.type: ClusterIP` 和 `adminapi.console.allowInsecureLocalhost: false`。将 `/` 和 `/openapi.json` 的精确路径匹配及 `/console` 和 `/api/v1` 的路径前缀匹配路由至同一 ClusterIP Service。将 `/healthz`、`/metrics` 和其他监听路径保留在内部。保留公开请求的 `Host` 头。将 `adminapi.console.publicOrigin` 设置为浏览器使用的准确 HTTPS 源，包含非默认端口（如有），不包含路径及末尾斜杠。对于私有网络，向用户提供相同的可达 HTTPS 地址。可使用内部 DNS 名称或 HTTPS 网关的私有 IP。浏览器打开 `https://10.20.30.40/console/` 时，必须信任证书且证书的 IP 主题备用名称中包含 `10.20.30.40`；安装环境还必须设置 `adminapi.console.publicOrigin: https://10.20.30.40`。在网关上为 IP 地址配置 TLS。Kubernetes Ingress 规则的 `host` 字段接受 DNS 名称。

### 通过回环地址访问 Console

使用本地端口转发的开发环境，运行以下命令创建 `console-values.yaml`。此处的 origin 和下文的端口转发都使用 `localhost:18080`。

```bash
(
  set -eC
  umask 077
  cd -- "${INSTALLATION_CONFIG_DIR:?Create the installation configuration first}"
  cat > console-values.yaml <<'EOF'
adminapi:
  console:
    publicOrigin: http://localhost:18080
    allowInsecureLocalhost: true
  service:
    type: ClusterIP
    port: 8080
  ingress:
    enabled: false
EOF
)
```

### 账户恢复联系方式

如需将密码重置请求引导至支持团队，请在 `console-values.yaml` 中设置 `adminapi.console.recoveryContact`。使用公开 HTTPS 支持地址（如 `https://help.example.com/orbitjob`），或 `mailto:` 地址（如 `mailto:help@example.com`）。部署后，检查 **Forgot
password? → Contact account support** 是否打开已配置的目标。安装实例管理员签发[密码重置链接](../accounts.md#change-or-reset-a-password)前，支持人员应验证账户持有者身份。

### 执行网络与存储

根据实际集群审查执行网络和采集器存储。声明生产配置时，将已验证的设置添加到 `installation-values.yaml`。

- 将 `executionNetwork.profile` 设为 `production`，并在 `executionNetwork.allowedEgress` 中列出各执行命名空间及其所需的目标 CIDR、协议和端口。验证流量限制实际生效后，才可将 `executionNetwork.enforcementVerified` 设为 `true`。
- 采集器使用 hostPath 存储时，将 `logs.collectorPersistence.mode` 设为 `hostPath`，将同层的 `profile` 设为 `production`。按实际节点存储设置 `hostPathBase` 和 `quotaBytes`。核对真实文件系统配额后，才可将 `quotaVerified` 设为 `true`。

先配置网络限制和存储，再通过 values 声明配置。如果默认 StorageClass 无法满足归档要求，应设置 `logs.storageClass`。

### 检查工作负载的执行容量

对于已有安装环境，从其[命名空间映射](#check-execution-namespace-ownership)确认工作区的执行命名空间。记录已保存的 Job 修订版本，以及单个工作负载 Pod 实际生效的 CPU、内存及临时存储请求。Kubernetes 调度器将每个 Pod 调度到单个节点，应分别将请求与每个符合条件的节点比较。

使用所选安装环境的上下文，并将 `EXECUTION_NAMESPACE` 设置为工作区的执行命名空间。以下读取需要访问 Node、指定命名空间及其中的 ResourceQuota 和 LimitRange 的权限。

```bash
(
  set -e
  : "${KUBE_CONTEXT:?Select the installation context first}"
  : "${EXECUTION_NAMESPACE:?Select the workspace execution namespace first}"
  kube=(kubectl --context "$KUBE_CONTEXT" --request-timeout=10s)
  printf 'UTC %s  Context %s  Execution namespace %s\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$KUBE_CONTEXT" "$EXECUTION_NAMESPACE"
  "${kube[@]}" get namespace "$EXECUTION_NAMESPACE" -o name
  "${kube[@]}" -n "$EXECUTION_NAMESPACE" describe resourcequota,limitrange --show-events=false
  "${kube[@]}" get nodes -o 'custom-columns=NODE:.metadata.name,READY:.status.conditions[?(@.type=="Ready")].status,CORDONED:.spec.unschedulable,ARCH:.status.nodeInfo.architecture,TAINTS:.spec.taints,CAPACITY-CPU:.status.capacity.cpu,ALLOCATABLE-CPU:.status.allocatable.cpu,ALLOCATABLE-MEMORY:.status.allocatable.memory,ALLOCATABLE-EPHEMERAL:.status.allocatable.ephemeral-storage'
)
```

检查节点是否 Ready 且未禁止调度。核对工作负载 Pod 的调度约束，包括架构、选择器、亲和性及容忍项。禁止调度字段为空（本表中显示 `<none>`）表示节点未设置禁止调度。检查命名空间配额及限制中的默认值、最小值、最大值和剩余配额。读取失败表示相应部分尚未验证。

将 `EXECUTION_NODE` 设置为一个符合条件的节点，并为每个符合条件的节点重复执行以下命令。读取分配概况需要具备跨命名空间列举已分配至该节点的 Pod 的权限。

```bash
(
  set -o pipefail
  : "${EXECUTION_NODE:?Select an eligible execution node first}"
  printf 'UTC %s  Context %s  Node %s\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
    "${KUBE_CONTEXT:?Select the installation context first}" "$EXECUTION_NODE"
  kubectl --context "$KUBE_CONTEXT" --request-timeout=10s \
    describe node "$EXECUTION_NODE" --show-events=false |
    awk '
      /^Allocated resources:/ {show=found=1; print; next}
      show && /^[[:space:]]/ {print; next}
      {show=0}
      END {if (!found) exit 1}
    '
)
```

对每种资源，从节点可分配总量中减去显示的 **Requests**。例如，可分配 CPU 为 `10`、已有请求为 `600m` 时，此快照中的剩余量为 `9400m`。如果一个新 Pod 请求 `10` CPU，则超出剩余量。应在同一单位下比较数值。Kubernetes [Pod 的实际生效请求](https://kubernetes.io/docs/concepts/resource-management/effective-pod-requests-limits/)可能包含运行时开销或附加容器。

在交接记录中保留时间戳、上下文、执行命名空间、已保存的 Job 修订版本及各符合条件节点的观测结果。当其他 Pod 进入或离开时，这些值可能发生变化。通过[已接受的请求](../tasks/trigger-and-observe.md#follow-the-accepted-request)确认该次执行的调度与启动情况。

### 检查执行环境的 GPU 前提

向编写者交接 GPU 工作负载之前，记录执行命名空间及 OrbitJob 版本。当前 ScheduledJob Schema 的资源请求及限制接受 `cpu`、`memory` 和 `ephemeral-storage`，拒绝 GPU 扩展资源键。准备 GPU 定义前，应记录所选发行的这一限制。

如需检查以节点扩展资源形式公开的 GPU，请向集群管理员获取准确资源名称，并将 `GPU_RESOURCE` 设置为该名称。从所选管理上下文执行以下只读检查。参阅 [Kubernetes GPU 调度](https://kubernetes.io/docs/tasks/manage-gpus/scheduling-gpus/)。

```bash
(
  set -o pipefail
  : "${GPU_RESOURCE:?Set the resource name supplied by the cluster administrator}"
  kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    --request-timeout=5s get nodes -o json |
    python3 -c '
import json
import sys

resource = sys.argv[1]
for node in json.load(sys.stdin)["items"]:
    name = node["metadata"]["name"]
    status = node["status"]
    ready = any(c["type"] == "Ready" and c["status"] == "True"
                for c in status["conditions"])
    cordoned = node["spec"].get("unschedulable", False)
    count = status["allocatable"].get(resource, "not advertised")
    print(f"{name}\tReady={ready}\tCordoned={cordoned}\t{resource}={count}")
' "$GPU_RESOURCE"
)
```

向编写者提供观测到的节点容量及所选发行支持的资源。对于设备插件资源，符合条件的节点均未声明可分配容量时，记录为不可用。对于其他分配机制，使用集群管理员提供的容量检查。GPU 工作负载检查成功要求存在符合条件的节点、兼容镜像，并在实际执行中观测到设备分配。

## 渲染与安装

将安装及 Console 配置值渲染到新的私有文件中。发行包安装在渲染时包含已验证的镜像配置值。清单包含生成的 TLS 私钥。

```bash
unset RENDERED_MANIFEST
HELM_VALUES=()
if [[ -n ${RELEASE_IMAGE_VALUES_FILE:-} ]]; then
  HELM_VALUES+=(-f "$RELEASE_IMAGE_VALUES_FILE")
fi
if VALUES_FILE="${INSTALLATION_CONFIG_DIR:?Create the installation configuration first}/installation-values.yaml" &&
  CONSOLE_VALUES_FILE="$INSTALLATION_CONFIG_DIR/console-values.yaml" &&
  HELM_VALUES+=(-f "$VALUES_FILE" -f "$CONSOLE_VALUES_FILE") &&
  helm lint "${CHART:?Select the chart first}" "${HELM_VALUES[@]}" &&
  RENDERED_MANIFEST=$(mktemp "$INSTALLATION_CONFIG_DIR/rendered.XXXXXXXX") &&
  helm template "$RELEASE_NAME" "$CHART" --namespace "$RELEASE_NAMESPACE" \
    "${HELM_VALUES[@]}" > "$RENDERED_MANIFEST"; then
  printf 'Rendered manifest: %s\n' "$RENDERED_MANIFEST"
else
  unset RENDERED_MANIFEST
  false
fi
```

检查镜像引用、命名空间映射、Secret、PVC 要求、网络目标和公开路由。渲染错误或前提条件缺失时应停止。Helm 渲染不能证明数据库连通、网络策略已执行或仓库可访问。

### 验证镜像访问

在仅可访问内部仓库的集群中，检查渲染后的完整镜像清单。发布的安装包中，镜像配置值固定了七个 OrbitJob 组件的镜像清单摘要。`global.imageRegistry` 控制这些组件的仓库前缀。启用日志采集时，Fluent Bit DaemonSet 使用完整的 `logs.collectorImage` 引用，包括其独立的仓库及摘要。仅输出镜像引用和目标节点平台：

```bash
awk '$1 == "image:" { sub(/^"/, "", $2); sub(/"$/, "", $2); print $2 }' \
  "${RENDERED_MANIFEST:?Render the installation first}" | LC_ALL=C sort -u
kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
  get nodes -o 'custom-columns=NAME:.metadata.name,OS:.status.nodeInfo.operatingSystem,ARCH:.status.nodeInfo.architecture'
```

对于每个引用，确认经过批准的镜像仓库及完整仓库路径、所需的清单摘要和符合条件的节点平台。如果从显式指定的内部仓库请求镜像，组件镜像应使用该仓库经批准的准确前缀，`logs.collectorImage` 应使用其完整引用。将镜像复制到其他仓库时保留记录的摘要。如果使用节点级镜像站，保留上游镜像引用，并为渲染结果中的每个上游主机配置镜像访问路径。组件镜像和采集器镜像可能来自不同的主机。

对于 OCI 索引，应确认仓库能够提供记录的索引摘要及各必需节点平台选择的清单。按照平台描述符中的摘要从同一仓库获取子清单。对于单平台镜像，逐一核对所有符合条件的节点。对于混合架构安装环境，验证每个组件或工作负载镜像所需的全部操作系统和 CPU 组合。镜像配置 ID 和清单摘要标识不同的字节内容。即使仓库基础端点能够响应，也应检查完整仓库路径及摘要。在安装了 Docker Buildx 的工作站上，`docker buildx imagetools inspect --raw` 可以按仓库及摘要读取索引及各平台清单。参阅 [Buildx 清单检查参考](https://docs.docker.com/reference/cli/docker/buildx/imagetools/inspect/)。使用安装环境实际采用的仓库访问路径及凭据验证[节点拉取](../operations/registry-mirrors.md#verify-a-pull-from-an-eligible-node)。依赖预加载镜像时，请[检查每个符合条件节点上的本地引用](../operations/registry-mirrors.md#check-local-images-before-an-offline-change)。如果安装依赖仓库交付，请使用全新的验证性拉取确认交付能力。

验证所需的镜像交付路径、摘要及节点平台后，再开始安装。变更镜像配置值后重新渲染，并为受影响的仓库或本地引用重复执行检查。

### 安装发行

完成审查后安装：

```bash
test -s "${RENDERED_MANIFEST:?Render the installation first}" &&
  helm install "$RELEASE_NAME" "$CHART" --kube-context "${KUBE_CONTEXT:?Select the installation context first}" \
    --namespace "$RELEASE_NAMESPACE" "${HELM_VALUES[@]}" \
    --wait --wait-for-jobs --timeout 10m
```

安装工作负载前，Helm 先初始化数据库所有者和角色，再按顺序运行迁移。工作负载安装后，Helm 执行应用引导。成功的钩子 Job 可能被删除。后续钩子失败时，先检查其日志和迁移台账再重试。较早的迁移可能已经提交，卸载 Helm 发行版不会撤销这些变更。

## 验证安装

如果 Helm 客户端断开连接，请先[检查记录的发行修订版本](#reopen-the-installation-instructions)，再继续操作。确认是预期的已部署修订版本，并检查所有长期运行的组件。

```bash
(
  set -e
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" -n "$RELEASE_NAMESPACE")
  for component in admin-api scheduler operator admission; do
    "${kube[@]}" rollout status "deployment/orbitjob-$component" --timeout=5m
  done
  "${kube[@]}" rollout status statefulset/orbitjob-log-archive --timeout=5m
  "${kube[@]}" rollout status daemonset/orbitjob-log-collector --timeout=5m
  "${kube[@]}" get pods,jobs,pvc
  helm status "$RELEASE_NAME" --kube-context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE"
)
```

### 记录已安装修订版本的 Hook 结果

将 `RELEASE_REVISION` 设置为[发行确认](#reopen-the-installation-instructions)得到的预期修订版本。Helm 通常在此 Chart 的 Hook Job 成功后将其删除。即使 `kubectl get jobs` 结果为空，其结果仍保存在存储的发行修订版本中。使用以下命令检查当前 Chart 的所有者初始化、Schema 迁移和应用引导 Job。命令仅输出发行及 Job 状态和完成时间。请将输出与 Chart 版本及安装交接记录一并保留。[Helm Hook 删除策略](https://helm.sh/docs/topics/charts_hooks/#hook-deletion-policies)说明何时删除运行中的 Job 对象。

```bash
(
  set -euo pipefail
  release=${RELEASE_NAME:?Select the release first}
  namespace=${RELEASE_NAMESPACE:?Select the release namespace first}
  revision=${RELEASE_REVISION:?Set the confirmed deployed revision first}
  helm status "$release" --kube-context "${KUBE_CONTEXT:?Select the installation context first}" \
    --namespace "$namespace" --revision "$revision" --output json |
    python3 -c '
import json
import sys

name, namespace, revision = sys.argv[1:]
try:
    record = json.load(sys.stdin)
except ValueError:
    raise SystemExit("Helm did not return a readable release receipt.")
if (not isinstance(record, dict) or record.get("name") != name
        or record.get("namespace") != namespace or str(record.get("version")) != revision):
    raise SystemExit("Helm did not return the requested release revision.")
info = record.get("info")
status = (info.get("status") if isinstance(info, dict) else None) or "not recorded"
print(f"Release {namespace}/{name} revision {revision}: {status}")
jobs = {hook.get("name"): hook for hook in (record.get("hooks") or [])
        if isinstance(hook, dict) and hook.get("kind") == "Job"}
complete = status == "deployed"
for action in ("owner-init", "migrate", "bootstrap"):
    job = f"{name}-{action}-{revision}"
    run = jobs.get(job, {}).get("last_run")
    run = run if isinstance(run, dict) else {}
    phase = run.get("phase") or "not recorded"
    finished = run.get("completed_at")
    if not isinstance(finished, str) or not finished or finished.startswith("0001-01-01"):
        finished = "not recorded"
    print(f"{job}: {phase}; completion {finished}")
    complete = complete and phase == "Succeeded" and finished != "not recorded"
if not complete:
    raise SystemExit("The deployed release and all expected hook outcomes could not be confirmed.")
' "$release" "$namespace" "$revision"
)
```

记录中的 Hook 结果证明该 Helm 修订版本的 Hook 执行结果。如果 Hook 失败或未记录结果，请通过[迁移 Hook 故障排查](../operations/troubleshooting.md#a-migration-hook-fails)解决，再判断安装环境是否就绪。还应独立验证迁移台账、应用访问及工作负载执行。

### 检查数据库和 Console 访问

使用数据库维护账户检查 `SELECT version, name, checksum FROM schema_migrations ORDER BY version;`。验证选定的完整迁移链，不能只检查最高版本。为后续升级保留 Helm 挂载 SQL 输入通道。

对于回环访问，请使用 Helm 输出的端口转发命令。在运行浏览器的机器上加载该安装环境的 kubeconfig，并将 `KUBE_CONTEXT` 设置为其上下文。使用 Console 期间保持端口转发运行。打开 URL 前，确认终端显示预期的本地监听地址。对于没有 `--address` 的较早说明，已配置 IPv4 回环 URL 时添加 `--address 127.0.0.1`，已配置 IPv6 回环 URL 时添加 `--address ::1`。对于 `localhost`，[kubectl 可以在任一回环地址上进行转发](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_port-forward/)。登录前检查转发输出并解决本地端口冲突。

在安装终端中，从 Admin API Deployment 读取已配置的源，并检查 Console、API 契约及匿名会话路由。会话检查发送已配置的浏览器 Origin，以验证网关保留预期地址。每条公开路径都必须直接返回 HTTP 200，其中 Console 返回 HTML，API 路由返回 JSON。JSON 检查验证 OpenAPI 会话路径及匿名会话响应。如果路径返回重定向或非预期响应，请检查网关的主机、端口及路由。发生证书错误时，请先从用户所在网络验证证书名称和信任链，再向用户提供该地址。本文的回环访问配置使用 `localhost`。

```bash
unset CONSOLE_ORIGIN
if CONSOLE_ORIGIN=$(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    -n "$RELEASE_NAMESPACE" get deployment/orbitjob-admin-api \
    -o 'jsonpath={.spec.template.spec.containers[?(@.name=="admin-api")].env[?(@.name=="CONSOLE_PUBLIC_ORIGIN")].value}') &&
  [[ -n $CONSOLE_ORIGIN ]] && (
    set -o pipefail
    check_console_route() {
      local path=$1
      shift
      curl --disable --no-location --silent --show-error --connect-timeout 5 --max-time 15 \
        --write-out '\n%{http_code}\t%{content_type}' "$@" "$CONSOLE_ORIGIN$path" |
        python3 -c '
import json
import sys

path = sys.argv[1]
body, separator, result = sys.stdin.buffer.read().rpartition(b"\n")
status, _, raw_type = result.partition(b"\t")
if not separator or len(status) != 3 or not status.isdigit() or status == b"000":
    raise SystemExit(f"Connection check failed at {path}.")
if status != b"200":
    raise SystemExit(f"Expected HTTP 200 at {path}. Received HTTP {status.decode()}.")
media = raw_type.split(b";", 1)[0].strip().lower()
expected = b"text/html" if path == "/console/" else b"application/json"
if media != expected:
    raise SystemExit(f"Unexpected content type at {path}. Expected {expected.decode()}.")
if expected == b"application/json":
    try:
        document = json.loads(body)
    except ValueError:
        raise SystemExit(f"Expected a JSON document at {path}.")
    if not isinstance(document, dict):
        raise SystemExit(f"Expected a JSON object at {path}.")
    if path == "/openapi.json":
        version = document.get("openapi")
        paths = document.get("paths")
        session = paths.get("/api/v1/auth/session") if isinstance(paths, dict) else None
        if (not isinstance(version, str) or not version.startswith("3.")
                or not isinstance(session, dict) or not isinstance(session.get("get"), dict)):
            raise SystemExit(f"Expected the OpenAPI session operation at {path}.")
    elif document.get("authenticated") is not False:
        raise SystemExit(f"Expected an anonymous session response at {path}.")
' "$path"
    }
    check_console_route /console/ &&
      check_console_route /openapi.json &&
      check_console_route /api/v1/auth/session -H "Origin: $CONSOLE_ORIGIN"
  ); then
  printf 'Console origin: %s\n' "$CONSOLE_ORIGIN"
else
  unset CONSOLE_ORIGIN
  printf 'Check the Console origin and public routes.\n' >&2
  false
fi
```

将成功的回环检查记录为运行端口转发的机器上的本地访问结果。对于团队访问，请遵循 [Console 交接检查](#confirm-a-team-console-handoff)。如果路由检查失败，请[分别排查 Admin 后端和公开路由](../operations/troubleshooting.md#the-console-or-api-is-unreachable)。接受新工作前，请使用下方检查验证工作负载执行。

在已配置的源上打开 `/console/`。采用 HTTPS 时，输入凭据前应解决浏览器证书错误。对于新数据库，遵循 Helm 输出中的 **First sign-in**。在使用安装环境 Kubernetes 上下文的私有终端中执行其 `kubectl` 密码读取命令。以 `admin` 登录并更换初始密码，再用新密码登录，确认能够打开 Default 工作区，最后执行说明中的清理命令移除初始凭据。Helm 输出中的凭据读取及清理命令均包含发行命名空间。对于已有账户的数据库，使用已有账户登录。参阅[首次登录和凭据清理](../accounts.md#fresh-helm-installation)。

接受正常工作前，请在映射的命名空间中[运行 Shell 示例](../tutorials/first-job.md#create-a-job-as-an-author)。等待修订版本就绪，触发该版本并检查 Run 成功且归档包含预期输出。使用权限适当受限的身份验证一项被拒绝的操作。配置[监控](../operations/monitoring.md)，并测试[备份和恢复](../operations/backup-and-recovery.md)。日常运维使用[批量执行交接检查](../operations/monitoring.md#hand-off-an-installation-before-a-batch)。在 Admission 及日志归档证书到期前安排[内部 TLS 证书续期](../operations/upgrading.md#renew-internal-tls-certificates)。

### 重新打开安装说明

使用 Bash、Helm 4 及 Python 3。在另一个终端中加载安装 OrbitJob 所用的 kubeconfig。使用 `kubectl config get-contexts -o name` 确定安装环境的上下文。在用于 Console 端口转发、凭据操作或恢复的各终端中将 `KUBE_CONTEXT` 设置为该名称并导出。根据安装记录设置 `RELEASE_NAME` 和 `RELEASE_NAMESPACE`。如果客户端在变更期间断开连接，将最新修订版本和 Chart 版本与预期变更核对。已知预期修订版本时，请设置 `EXPECTED_RELEASE_REVISION`。命令仅在最新已部署修订版本符合此项检查时打开该版本的说明。

```bash
(
  set -e
  release=("${RELEASE_NAME:?Select the release name}"
    --kube-context "${KUBE_CONTEXT:?Select the installation context}"
    --namespace "${RELEASE_NAMESPACE:?Select the release namespace}")
  metadata=$(helm get metadata "${release[@]}" --output json)
  revision=$(printf '%s\n' "$metadata" | python3 -c '
import json
import sys

try:
    release = json.load(sys.stdin)
except json.JSONDecodeError:
    raise SystemExit("Helm did not return readable release metadata.")
if not isinstance(release, dict):
    raise SystemExit("Helm did not return the requested release metadata.")
name, namespace, expected = sys.argv[1:]
revision = release.get("revision")
status = release.get("status")
version = release.get("version")
if (release.get("name") != name or release.get("namespace") != namespace
        or type(revision) is not int or revision < 1):
    raise SystemExit("Helm did not confirm the requested release and revision.")
print(f"Latest Helm revision {revision} for {namespace}/{name}. Chart {version}. Status {status}.", file=sys.stderr)
if status != "deployed":
    raise SystemExit("The latest revision is not deployed. Check its Helm history and hook state before continuing.")
if expected and expected != str(revision):
    raise SystemExit(f"Expected revision {expected}. Check the intended change against Helm history.")
print(revision)
' "$RELEASE_NAME" "$RELEASE_NAMESPACE" "${EXPECTED_RELEASE_REVISION:-}")
  helm get notes "${release[@]}" --revision "$revision"
)
```

客户端断开连接后，如果已部署的修订版本早于尝试执行的变更，则确认当前运行的是先前部署。当变更结果不确定时，使用[安装环境快照](../operations/troubleshooting.md#collect-an-installation-snapshot)检查修订历史及 Hook。对于 pending 状态的修订版本，应确认原 Helm 操作是否仍在进行。对于失败的修订版本，保留 Hook 及迁移证据，并遵循[安装恢复](#if-installation-fails)或[升级恢复](../operations/upgrading.md#recover-from-a-failed-upgrade)。选择恢复措施之前，应先解决上下文、访问权限或连接错误。

对于说明中不包含 `--context` 的发行，请在执行其中的 kubectl 命令前添加 `--context "$KUBE_CONTEXT"`。

### 从另一台管理工作站继续运维

向接收运维人员提供集群标识及批准的管理端点或访问路径、Helm 发行名称及命名空间、最近确认的 Helm 修订版本及 Chart 版本、Console 的源及访问模式。将经过验证的 Chart 或安装归档及校验和保存到共享安装记录中。明确授予集群访问权限的角色和授予 Console 访问权限的角色。kubeconfig 凭据、API 密钥、数据库凭据及私有文件应分别使用获准的交付渠道。

由集群访问权限提供方为接收运维人员及工作站提供 kubeconfig。需要时使用批准的 VPN 或网关。将 `ADMIN_KUBECONFIG` 设置为该文件，列出其上下文，并将 `KUBE_CONTEXT` 设置为当前工作站用于该集群的上下文名称。两台工作站的上下文名称可以不同。根据交接记录设置 `RELEASE_NAME` 和 `RELEASE_NAMESPACE`。

```bash
kubectl --kubeconfig "${ADMIN_KUBECONFIG:?Select the receiving kubeconfig}" \
  config get-contexts -o name
kubectl --kubeconfig "${ADMIN_KUBECONFIG:?Select the receiving kubeconfig}" \
  --context "${KUBE_CONTEXT:?Select the installation context}" config view --minify \
  -o 'jsonpath={.clusters[0].cluster.server}{"\n"}'
```

与集群访问权限提供方核实 API 端点。仅绑定在原宿主机回环地址的 kind API 只能从该宿主机访问。如果宿主机不可用，请在此项检查处停止，直到存在获准的管理访问路径。使用经过验证的 Chart 确认构建产物版本。

在具备管理访问路径的工作站上，运行以下只读版本及元数据检查。

```bash
kubectl --kubeconfig "${ADMIN_KUBECONFIG:?Select the receiving kubeconfig}" \
  --context "${KUBE_CONTEXT:?Select the installation context}" \
  --request-timeout=5s version &&
helm get metadata "${RELEASE_NAME:?Select the release name}" \
  --kubeconfig "$ADMIN_KUBECONFIG" --kube-context "$KUBE_CONTEXT" \
  -n "${RELEASE_NAMESPACE:?Select the release namespace}"
```

根据交接记录核对发行状态、修订版本及 Chart 版本等结果。开始维护前，应解决连接、证书、权限或发行查询错误。复用本指南中的其他命令时，导出 `KUBECONFIG="$ADMIN_KUBECONFIG"`，并保持同一上下文及发行。

独立检查 Console 访问。对于团队访问，遵循 [Console 交接检查](#confirm-a-team-console-handoff)。对于回环 Console，应先建立集群访问，再在运行浏览器的工作站启动端口转发。[重新打开 Helm 说明](#reopen-the-installation-instructions)，获取端口转发命令。

### 确认团队 Console 交接

向接收团队发送已配置的 HTTPS Console URL，包括非默认端口（如有）及 `/console/`，同时提供各账户的工作区及预期角色。使用 Helm 说明中 **Open the Console and sign in** 部分的地址，并与运行中的 Admin 源核对。将 Ingress 主机名、节点地址及负载均衡器端口保留在路由记录中。如果站点使用内部证书颁发机构，应使用组织批准的信任分发方式为接收工作站提供信任配置。

从接收方网络打开提供的 URL，在浏览器中检查主机名及证书，并使用自己的账户登录。打开 **Account**，确认获分配的工作区。展开 **Workspace access
and environment** 检查 **Workspace role**。如果出现证书警告、变更的源或非预期工作区，请与安装环境维护人员解决后再继续。

维护人员通过核对 HTTPS 网关到 Admin API 后端的路由，并将运行中的镜像与目标安装环境核对，从而确认安装环境。记录准确的 HTTPS 源，以及[管理工作站检查](#continue-operations-from-another-administration-workstation)得到的发行名称、命名空间、修订版本及 Chart 版本。将此记录与工作区访问结果一起保存。Console 用户使用分配的网络路由及账户；维护人员使用集群管理路径执行部署检查。

查看者在 Console 中确认工作区访问权限及角色。Helm 发行及集群身份应从维护人员的网关和发行记录中确认。`/openapi.json` 中的版本属于 API 契约。

## 为另一个工作区添加执行命名空间

为目标工作区分配首个执行命名空间时，打开该工作区的 **Administration → Workspaces →
Execution setup**，选择 **Copy workspace ID**，使用该行的 ID。请 Kubernetes 管理员在安装环境的集群中准备专用执行命名空间，并检查其标签、配额及策略。将命名空间名称写入工作区记录。添加映射前，使用该执行命名空间及目标已有发行运行[所有权检查](#check-execution-namespace-ownership)。

使用[安装环境快照](../operations/troubleshooting.md#collect-an-installation-snapshot)选择现有的 `KUBE_CONTEXT`、`RELEASE_NAMESPACE` 和 `RELEASE_NAME`。将 `CHART` 设置为与已安装版本一致的、经过验证的 Chart 包。以下命令显示已安装修订版本及候选 Chart 版本。本流程适用于已经部署的发行及匹配的 Chart 版本。

```bash
helm get metadata "${RELEASE_NAME:?Select the release first}" \
  --kube-context "${KUBE_CONTEXT:?Select the installation context first}" \
  --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" &&
  helm show chart "${CHART:?Select the verified installed Chart first}"
```

命名空间映射是一个完整的 Helm 配置值。添加只包含新映射的配置值文件会替换已有映射。使用以下 Bash 命令块读取所选发行的配置值，保留原有值并追加一项映射。输出目录为私有目录。

```bash
unset WORKSPACE_EXPANSION_DIR
if WORKSPACE_EXPANSION_DIR=$(mktemp -d "${TMPDIR:-/tmp}/orbitjob-workspace.XXXXXXXX") && (
  umask 077
  : "${KUBE_CONTEXT:?Select the installation context first}"
  : "${RELEASE_NAMESPACE:?Select the release namespace first}"
  : "${RELEASE_NAME:?Select the release first}"
  : "${CHART:?Select the verified installed Chart first}"
  IFS= read -r -p 'Prepared execution namespace: ' NEW_EXECUTION_NAMESPACE || exit 1
  IFS= read -r -p 'Workspace ID from Execution setup: ' TARGET_WORKSPACE || exit 1
  [[ -n $NEW_EXECUTION_NAMESPACE ]] || exit 1
  phase=$(kubectl --context "$KUBE_CONTEXT" get namespace \
    -o 'jsonpath={.status.phase}' -- "$NEW_EXECUTION_NAMESPACE") || exit 1
  if [[ $phase != Active ]]; then
    printf 'The execution namespace must be Active.\n' >&2
    exit 1
  fi
  if [[ $CHART != /* ]]; then
    CHART="$PWD/$CHART"
  fi
  cd -- "$WORKSPACE_EXPANSION_DIR" || exit 1
  helm get values "$RELEASE_NAME" --kube-context "$KUBE_CONTEXT" \
    --namespace "$RELEASE_NAMESPACE" -o json > installed-values.json || exit 1
  python3 - "$NEW_EXECUTION_NAMESPACE" "$TARGET_WORKSPACE" <<'PY' || exit 1
import json
import re
import sys
from pathlib import Path

namespace, workspace = sys.argv[1:]
if not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", namespace):
    raise SystemExit("The execution namespace name is invalid.")
if not re.fullmatch(r"[0-7][0-9A-HJKMNP-TV-Z]{25}", workspace):
    raise SystemExit("Copy the workspace ID from Execution setup.")
values = json.loads(Path("installed-values.json").read_text())
try:
    operator = values["operator"]
    raw = operator["namespaceTenants"]
except (KeyError, TypeError):
    raise SystemExit("The selected release has no saved execution namespace mapping.")
if not isinstance(raw, str) or not raw:
    raise SystemExit("The selected release has no usable execution namespace mapping.")
if operator.get("enabled") is False:
    raise SystemExit("The selected release has disabled the Operator.")
existing = {}
for entry in raw.split(","):
    parts = [part.strip() for part in entry.split("=")]
    if len(parts) != 2 or not all(re.fullmatch(r"[^\s,=]+", part) for part in parts):
        raise SystemExit("The saved execution namespace mapping is invalid.")
    current_namespace, current_workspace = parts
    if current_namespace in existing:
        raise SystemExit(f"The saved mapping repeats namespace {current_namespace}.")
    existing[current_namespace] = current_workspace
if namespace in existing:
    raise SystemExit(f"Execution namespace {namespace} is already assigned.")
if workspace in existing.values():
    raise SystemExit("This workspace already has an execution mapping. Check the selected workspace ID.")
operator["namespaceTenants"] = f"{raw},{namespace}={workspace}"
Path("pending-values.json").write_text(json.dumps(values, indent=2) + "\n")
print(f"Preserved {len(existing)} existing namespace mappings and added {namespace}={workspace}.")
PY
  helm template "$RELEASE_NAME" "$CHART" --namespace "$RELEASE_NAMESPACE" \
    --is-upgrade -f pending-values.json > candidate-manifest.yaml || exit 1
  mv -- pending-values.json candidate-values.json
); then
  printf 'Candidate values: %s/candidate-values.json\n' "$WORKSPACE_EXPANSION_DIR"
else
  unset WORKSPACE_EXPANSION_DIR
  printf 'Resolve the workspace or release check before continuing.\n' >&2
  false
fi
```

从私有渲染结果中检查执行映射、任务 ServiceAccount 及 RoleBinding。确认原工作区保留原命名空间和 ID，新工作区使用目标命名空间，两个命名空间均具有 `orbitjob-admin-api` 和 `orbitjob-operator` RoleBinding。启用日志归档时，还应检查 `orbitjob-log-archive`。这些 RoleBinding 必须引用发行命名空间中的服务账户。
每个映射执行命名空间还必须包含 `taskNamespace.serviceAccountName` 选择的任务账户，默认名称为 `orbitjob-task`。Chart 会创建不带 API 授权的该账户，即使已禁用 Namespace 创建。启动工作负载前，在各命名空间的任务账户上配置私有镜像拉取凭据。

```bash
(
  cd -- "${WORKSPACE_EXPANSION_DIR:?Prepare the workspace change first}" || exit 1
  grep -E -A 1 '^[[:space:]]*- name: OPERATOR_(NAMESPACE_TENANTS|TASK_SERVICE_ACCOUNT)$' candidate-manifest.yaml &&
    awk '/^---$/ { resource = 0 } /^kind: (RoleBinding|ServiceAccount)$/ { resource = 1 } resource' \
      candidate-manifest.yaml
)
```

当生成的映射和 RoleBinding 与交接记录一致时，在[获准的升级流程](../operations/upgrading.md#prepare-the-candidate)中使用私有目录的 `candidate-values.json`。部署更新后，在 **Execution setup** 中重新检查原工作区及新工作区。如果此期间发行配置值发生变化，请从当前发行重新准备候选配置。

## 安装失败时

保留数据库、安装状态、Secret、归档及失败 Hook 的证据。收集[安装环境快照](../operations/troubleshooting.md#collect-an-installation-snapshot)，并检查失败的 Hook 及迁移台账。如果确认 Helm 从未[记录发行](../operations/troubleshooting.md#a-first-install-failed-before-helm-recorded-a-release)，纠正故障后使用相同凭据及构建产物重新安装。如果发行已经存在，使用同名执行第二次安装会产生冲突。重试 Helm 前，应检查保留的安装环境并遵循[升级与恢复](../operations/upgrading.md)流程。不得在引导密钥已经提交至数据库后重新生成该密钥，也不得为了使安装成功而改写迁移校验和或移除用于保留证据的 finalizer。

如果失败的 initial-admin Job 留下初始凭据 Secret，而新的 Job 报告该 Secret 属于另一个 Job，请使用匿名会话端点检查账户状态。对于未初始化数据库且 Admin Deployment 已就绪的环境，遵循[手动初始化](../accounts.md#manual-initialization)流程。对于已初始化但没有可用管理员凭据的数据库，遵循[管理员恢复](../accounts.md#recover-installation-administration)流程。

完成审查后删除私有渲染清单。移除失败的发行与删除数据库或归档数据应分别处理。对于可丢弃集群，仅在保留所需证据后才删除整个隔离环境；对于需要保留的安装，应在卸载前遵循备份、排空和恢复流程。
