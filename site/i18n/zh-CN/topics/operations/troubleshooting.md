# 安装故障排查

安装或升级失败时，先检查发行版所在命名空间，找到最早失败的 Pod 或钩子 Job。如果工作负载已受理，请根据回执检查对应的 [Run](#a-trigger-was-accepted-but-the-run-is-not-complete) 或 [Workflow](#a-workflow-stays-pending)，再决定是否重新提交。

在事件仍可查询时，记录原始错误、请求或运行标识、时间戳以及相关 Kubernetes 事件。凭据和原始执行输出应存放在访问受限的位置。

## 开始前

- 排查安装环境时，从安装记录取得 Kubernetes 上下文、发行命名空间和 Helm 发行名称。在管理工作站使用 Bash、Helm 4、kubectl 和 Python 3。示例会单独说明额外需要的对象读取或代理权限。
- 排查工作负载时，保留已接受的回执、工作区和原始请求或 Run 标识，再从下文选择对应症状。只有 Console 访问权限的用户可以检查授权范围内的 Run 证据，由安装维护人员执行 Kubernetes 检查。

## 采集安装快照

在交互式 Bash 终端输入实际的上下文、命名空间及发行名称。快照首先检查指定的 Helm 发行，然后读取其修订历史及已确认命名空间中的资源。保留当前终端以执行后续读取。

```bash
unset KUBE_CONTEXT RELEASE_NAMESPACE RELEASE_NAME
if {
  kubectl config get-contexts -o name &&
  printf '%s' 'Installation Kubernetes context: ' >&2 &&
  IFS= read -r KUBE_CONTEXT && [[ -n $KUBE_CONTEXT ]] &&
  printf '%s' 'Release namespace: ' >&2 &&
  IFS= read -r RELEASE_NAMESPACE && [[ -n $RELEASE_NAMESPACE ]] &&
  printf '%s' 'Helm release name: ' >&2 &&
  IFS= read -r RELEASE_NAME && [[ -n $RELEASE_NAME ]] &&
  helm status --kube-context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" -- "$RELEASE_NAME"
} </dev/tty; then
  export KUBE_CONTEXT RELEASE_NAMESPACE RELEASE_NAME
  helm history --kube-context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" --max 10 -- "$RELEASE_NAME" &&
    kubectl --context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" get pods,jobs,pvc &&
    kubectl --context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" get events --sort-by=.metadata.creationTimestamp
else
  unset KUBE_CONTEXT RELEASE_NAMESPACE RELEASE_NAME
  printf 'The release was not confirmed. Check the context, namespace and Helm error before inspecting resources.\n' >&2
  false
fi
```

如果发行查找报告 `not found`，将 `KUBE_CONTEXT` 设置为安装环境的上下文；如果具备跨命名空间列举发行的权限，使用 `helm list --kube-context "$KUBE_CONTEXT"
--all-namespaces --max 0`。重新运行快照前，确认 `NAME` 及 `NAMESPACE`。如果禁止列举，请从安装记录获取发行名称和命名空间。连接或权限错误表示发行状态未知。

### 使用受限支持权限收集证据

如果支持凭据能够读取指定 Kubernetes 对象，但无法取得 Helm 快照，请使用此流程。从安装环境维护人员的交接中取得集群上下文、发行命名空间及名称，以及受影响对象的类型及名称。重新确认这些信息后，运行下方独立诊断。Helm 查找被拒绝可能清除完整快照所使用的变量。

根据交接设置 `KUBE_CONTEXT`、`RELEASE_NAMESPACE` 和 `RELEASE_NAME`。将 `SUPPORT_OBJECT_KIND` 设置为 `pod`、`job` 或 `pvc`，并将 `SUPPORT_OBJECT_NAME` 设置为准确对象名称。命令对该对象发出 GET 请求。列举一种资源与查看指定对象在 Kubernetes 中是不同权限。

```bash
(
  set -eu
  context=${KUBE_CONTEXT:?Set the installation context from the handoff}
  namespace=${RELEASE_NAMESPACE:?Set the release namespace from the handoff}
  release=${RELEASE_NAME:?Set the release name from the handoff}
  kind=${SUPPORT_OBJECT_KIND:?Set pod, job or pvc}
  name=${SUPPORT_OBJECT_NAME:?Set the affected object name}
  case $kind in
    pod) detail='phase={.status.phase}{"\n"}ready={.status.conditions[?(@.type=="Ready")].status}{"\n"}' ;;
    job) detail='conditions={range .status.conditions[*]}{.type}:{.status}{" "}{end}{"\n"}active={.status.active}{"\n"}succeeded={.status.succeeded}{"\n"}failed={.status.failed}{"\n"}' ;;
    pvc) detail='phase={.status.phase}{"\n"}storageClass={.spec.storageClassName}{"\n"}request={.spec.resources.requests.storage}{"\n"}capacity={.status.capacity.storage}{"\n"}' ;;
    *) printf '%s\n' 'Select pod, job or pvc.' >&2; exit 1 ;;
  esac
  format='uid={.metadata.uid}{"\n"}resourceVersion={.metadata.resourceVersion}{"\n"}'
  observed=$(date -u '+%Y-%m-%dT%H:%M:%SZ')
  errors=$(mktemp)
  trap 'rm -- "$errors"' EXIT
  printf 'observedAt=%s\ncontext=%s\nnamespace=%s\nreportedRelease=%s\nobject=%s/%s\n' \
    "$observed" "$context" "$namespace" "$release" "$kind" "$name"
  printf '%s\n' 'helmRevision=unverified'
  if result=$(kubectl --context "$context" -n "$namespace" --request-timeout=5s \
    get "$kind" -o "jsonpath=$format$detail" -- "$name" 2>"$errors"); then
    printf 'objectRead=verified\n%s\n' "$result"
  else
    case $(cat "$errors") in
      *Forbidden*|*forbidden*) reason='access denied' ;;
      *NotFound*|*'not found'*) reason='object not found in the selected namespace' ;;
      *) reason='connection or object read failed' ;;
    esac
    printf 'objectRead=unverified (%s)\n' "$reason"
    exit 1
  fi
)
```

仅记录服务器实际返回的字段。空字段表示没有已记录值。成功读取指定对象可确认其在观察时刻的 UID 和状态。将报告交给安装环境维护人员，使其能够利用现有安装环境访问权限将资源与目标发行核对，并检查 Helm 历史。原始日志及凭据应另行保留。仅有 Console 访问权限时，请使用 [Run 调查流程](#a-trigger-was-accepted-but-the-run-is-not-complete)，并在交接中纳入已获授权的 Run 或 Attempt 身份。工作负载记录及 Kubernetes 发行验证使用独立的访问权限。

### 记录已部署的镜像身份

进行交接或升级时，记录已部署 Helm 修订版本请求的镜像以及当前 Pod 报告的镜像。使用快照中确认的 `KUBE_CONTEXT`、`RELEASE_NAMESPACE` 和 `RELEASE_NAME`。以下命令使用 Helm、kubectl 及 Python 3。它写入私有 JSON 报告，包括源集群 UID 和采集时间，但不包含发行配置值、完整清单、凭据或容器输出。

```bash
umask 077
DEPLOYED_IMAGE_REPORT=$(mktemp "${TMPDIR:-/tmp}/orbitjob-image-report.XXXXXXXX") &&
  python3 - "${KUBE_CONTEXT:?Confirm the installation context first}" \
    "${RELEASE_NAMESPACE:?Confirm the release namespace first}" \
    "${RELEASE_NAME:?Confirm the release first}" > "$DEPLOYED_IMAGE_REPORT" <<'PY' &&
from datetime import datetime, timezone
import json
import re
import subprocess
import sys

context, namespace, release = sys.argv[1:]
helm = ["helm", "--kube-context", context, "--namespace", namespace]
kube = ["kubectl", "--context", context, "--request-timeout=10s"]

def read(command):
    try:
        return subprocess.run(command, capture_output=True, text=True, check=True, timeout=20).stdout
    except (OSError, subprocess.SubprocessError):
        raise SystemExit("Could not collect image evidence. Check the selected release, cluster access and tooling.")

def metadata():
    result = json.loads(read([*helm, "get", "metadata", release, "--output", "json"]))
    return {key: result[key] for key in ("name", "namespace", "revision", "status", "version", "appVersion")}

def images(text):
    matches = re.findall(r'^\s*image:[ \t]*(?:"([^"\n]+)"|(\S+))[ \t]*$', text, re.MULTILINE)
    return sorted({quoted or plain for quoted, plain in matches})

def controller(obj):
    return next((ref["uid"] for ref in obj["metadata"].get("ownerReferences", []) if ref.get("controller")), None)

installed = metadata()
if (installed["namespace"], installed["name"], installed["status"]) != (namespace, release, "deployed"):
    raise SystemExit("Select the intended deployed release before collecting image evidence.")
revision = str(installed["revision"])
live = json.loads(read([*kube, "--namespace", namespace, "get",
                       "deployment,statefulset,daemonset,job,replicaset,pod", "-o", "json"]))["items"]
parents = set()
for item in live:
    if item["kind"] not in ("Deployment", "StatefulSet", "DaemonSet", "Job"):
        continue
    annotations = item["metadata"].get("annotations", {})
    if (annotations.get("meta.helm.sh/release-namespace"), annotations.get("meta.helm.sh/release-name")) == (namespace, release):
        parents.add(item["metadata"]["uid"])
owners = parents | {item["metadata"]["uid"] for item in live
                   if item["kind"] == "ReplicaSet" and controller(item) in parents}
observed = []
for item in live:
    if item["kind"] != "Pod" or controller(item) not in owners:
        continue
    pod, spec, status = item["metadata"], item["spec"], item.get("status", {})
    for containers, statuses in (("containers", "containerStatuses"), ("initContainers", "initContainerStatuses")):
        runtime = {entry["name"]: entry for entry in status.get(statuses, [])}
        for container in spec.get(containers, []):
            record = runtime.get(container["name"], {})
            observed.append({"pod": pod["name"], "pod_uid": pod["uid"], "node": spec.get("nodeName"),
                             "phase": status.get("phase"),
                             "container": container["name"], "requested_image": container["image"],
                             "runtime_image_id": record.get("imageID") or None})

report = {
    "captured_at_utc": datetime.now(timezone.utc).isoformat(),
    "cluster_uid": json.loads(read([*kube, "get", "namespace", "kube-system", "-o", "json"]))["metadata"]["uid"],
    "release": installed,
    "helm_manifest_images": images(read([*helm, "get", "manifest", release, "--revision", revision])),
    "helm_hook_images": images(read([*helm, "get", "hooks", release, "--revision", revision])),
    "observed_pod_images": observed,
}
if metadata() != installed:
    raise SystemExit("The release changed during capture. Repeat the report for the intended revision.")
json.dump(report, sys.stdout, indent=2)
print()
PY
  printf 'Deployed image report: %s\n' "$DEPLOYED_IMAGE_REPORT"
```

Helm 清单中的镜像是所选修订版本记录的请求引用。Hook 镜像描述存储的 Hook 模板。Pod 记录报告该 Pod 请求的镜像，以及运行时当前镜像 ID（如可用）。报告跟踪发行命名空间中由 Helm 管理的运行中控制器。旧 Hook Pod 可能在清理后不存在，因此需要时应单独保存历史 Hook 执行证据。

镜像 ID 可能仅在运行时本地有效。单独的 `sha256:` 值不能标识可拉取的仓库清单。为保证交接可复现，请将匹配的 Chart 和已验证的[镜像交付证据](../setup/installation.md#verify-image-access)与[协调备份](backup-and-recovery.md)一起保留。每个镜像使用已确认的仓库及摘要，或已验证的离线归档。报告帮助接收方在无需原工作站的情况下核对记录与候选版本。先前的组件回执可以佐证本地镜像 ID 和标签。还应验证接收方能够取得的材料中确有匹配镜像。

### 首次安装在 Helm 记录发行之前失败

确认 Helm 未记录发行后，使用此只读流程。根据首次安装计划设置 `KUBE_CONTEXT` 和 `RELEASE_NAMESPACE`；即使命名空间尚未创建，也应使用计划所指定的名称。

```bash
kubectl --context "${KUBE_CONTEXT:?Select the installation context}" \
  -n "${RELEASE_NAMESPACE:?Select the planned release namespace}" get pods,jobs,pvc &&
  kubectl --context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" \
    get events --sort-by=.metadata.creationTimestamp
```

使用 `kubectl describe pod` 和 `kubectl logs` 检查具体故障 Pod。对于重启过的容器，`kubectl logs --previous` 可能保留较早失败。调查执行时，应匹配命名空间、来源 UID、修订版本、调度项，以及原始 Job/Pod UID。仅按资源名称可能定位到无关替代资源。

写请求的结果不明确时，先根据原请求标识查询回执，再决定是否发起新的变更。排查过程中切勿删除数据库、清除迁移校验和、移除终结器，或重新触发执行结果未知的工作负载。

## Console 或 API 无法访问

首先对受影响的上下文及发行收集[安装环境快照](#collect-an-installation-snapshot)。已部署的修订版本确认 Helm 中记录的状态。检查 Admin Service 及其 EndpointSlice，以了解集群当前将哪些 Pod 声明为后端。

```bash
(
  set -euo pipefail
  ns=${RELEASE_NAMESPACE:?Select the release namespace first}
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}"
    --namespace "$ns" --request-timeout=10s)
  "${kube[@]}" get service orbitjob-admin-api
  "${kube[@]}" get endpointslices -l kubernetes.io/service-name=orbitjob-admin-api \
    -o 'custom-columns=SLICE:.metadata.name,PORT:.ports[*].port,POD:.endpoints[*].targetRef.name,READY:.endpoints[*].conditions.ready,SERVING:.endpoints[*].conditions.serving,TERMINATING:.endpoints[*].conditions.terminating'
  "${kube[@]}" get --raw "/api/v1/namespaces/$ns/services/orbitjob-admin-api:http/proxy/api/v1/auth/session" |
    python3 -c '
import json
import sys

try:
    session = json.load(sys.stdin)
except ValueError:
    raise SystemExit("The Admin Service proxy did not return a readable JSON session.")
if not isinstance(session, dict) or session.get("authenticated") is not False:
    raise SystemExit("The Admin Service proxy did not return an anonymous session.")
print("The Admin Service proxy returned an anonymous session.")
'
)
```

如果 Service 没有 Ready 后端，检查 Admin Deployment 的 Pod 条件、选择器及目标端口。匿名读取通过 [Kubernetes API Server 的 Service 代理](https://kubernetes.io/docs/tasks/access-application-cluster/access-cluster-services/#manually-constructing-apiserver-proxy-urls)，需要 `services/proxy` 权限。代理被拒绝或不可用表示该项读取未验证。它通过管理路径检查选中的后端。

从受影响的网络对已配置的用户源运行 [Console 路由检查](../setup/installation.md#verify-the-installation)。如果后端返回匿名会话，而公开会话路由返回 HTML 或非预期 JSON 对象，请检查网关的 `/api/v1` 后端及路由优先级。Console 文档的回退路由应仅限于 Console 路径。交接故障时，分别记录连接、证书、状态及内容错误。

如果两条路由都能响应但登录或工作区读取失败，请使用受影响的账户经同一源访问，并记录首个失败请求的状态及追踪 ID。遵循[认证及授权排查](#the-api-rejects-authentication-or-authorization)。Admin 的 `/healthz` 探针及匿名会话响应不能证明数据库和账户功能已经验证。

## 钩子 Pod 报告 CreateContainerConfigError

读取 Pod 事件，确认缺失 Secret 或键。Owner-init、migrate 和 bootstrap 在普通应用使用前就会使用安装 Secret。默认情况下，它是发行版命名空间中的 `orbitjob-database`，包含[数据库配置](../database-setup.md#create-the-installation-secret)所列八个键。

新建本地 kind 安装时，`make kind-db` 准备该 Secret 和 PostgreSQL 服务器。外部 PostgreSQL 应在重试 Helm 前完成数据库配置。数据库命名空间中的 Secret 不能满足发行版命名空间内的 Pod。已初始化安装应恢复已有凭据，不要生成新的引导 API key。

## 迁移钩子失败

读取[受影响 Helm 修订版本中存储的执行结果](../setup/installation.md#record-the-installed-revisions-hook-outcomes)。使用回执中的 Job 名称查找运行中的 Job 或保留的日志。如果 Helm 报告未记录结果且 Job 已不存在，则在检查维护记录及 Schema 台账期间，将其结果保持为未验证。

在钩子 TTL 删除失败 Job 或 Pod 前，检查它们及其日志：

```bash
(
  set -e
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}"
    -n "${RELEASE_NAMESPACE:?Select the release namespace first}")
  "${kube[@]}" get jobs || exit 1
  printf '%s' 'Failed migration Job name from the list: ' >&2
  IFS= read -r MIGRATION_JOB_NAME || exit 1
  [[ $MIGRATION_JOB_NAME =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]] || exit 1
  "${kube[@]}" logs "job/$MIGRATION_JOB_NAME"
) </dev/tty
```

使用维护权限检查全部迁移行。每个成功迁移独立提交；后续失败可能使模式处于部分推进状态。重试前检查数据库可达性、角色设置、对象所有权和选定 SQL 输入通道。

对于 `checksum mismatch`，比较原始输入和已安装 ConfigMap。Helm 的 `|-` 移除末尾换行，因此原始目录 SQL 不是可互换的迁移通道。对于旧版版本 7 开发迁移链，应停止并使用[兼容性流程](../database-setup.md#existing-development-lineages)。不要编辑迁移台账或 SQL 来隐藏错误。

Owner-init 角色偏差错误会指出需要修复的角色或属性。数据库管理员必须恢复所需角色属性和管理授权。应用连接不能替代该权限。

## 数据库认证或 TLS 失败

检查选定数据库、URI 编码、网络端点、引导账户和证书信任。在配置机器上可达的端点，在 Pod 内可能不可用。仅供主机使用的端口转发或 `sslrootcert` 路径不会自动供集群组件使用。

外部数据库配置要求私有 DSN 文件及每个生成角色的初始连接能力。重复执行配置可能更新本地环境文件，而不会为每个应用角色建立新连接。检查实际 Secret 键映射及部署环境变量的引用，不得将凭据输出到报告。

如果 Secret 已轮换，应协调 PostgreSQL 密码、本地状态、全部 DSN 及密码键和使用方重启。使用[候选角色凭据检查](../database-setup.md#check-a-candidate-role-credential-before-restarting-consumers)在新连接上验证拟定的配对值。Pod 在重新启动前会保留现有环境变量。

## Operator 退出或定义没有活动修订版本

读取启动和协调日志：

```bash
kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
  -n "${RELEASE_NAMESPACE:?Select the release namespace first}" \
  logs deployment/orbitjob-operator --tail=100
```

`OPERATOR_NAMESPACE_TENANTS` 为空或格式错误会阻止启动。当前 Chart 在启用 Operator 时会拒绝缺失映射；如果在线值不同，应检查旧清单或手动 Deployment 编辑。映射必须指定预期的已有租户，以及包含来源 CR 的命名空间。

对于尚未投影的定义，应检查 CR 条件、准入错误、修订版本状态和原始来源 UID。检查 Webhook 就绪状态、证书有效期和原生写入方策略。普通客户端应使用 checked-definition API。采用失败关闭策略的 Webhook 未就绪，不构成禁用准入并创建未检查来源的理由。

## Pod 镜像拉取失败或容器无法启动

保存版本 1 作业前，如果 **Check against cluster** 报告镜像错误，检查镜像引用、
Admin 允许的镜像仓库，以及 Admin 解析标签所需的仓库访问。检查已固定的摘要时，
镜像仓库也必须经过批准。检查成功表示准入后的配置包含该镜像引用。之后由运行
工作负载 Pod 的节点按需拉取镜像。

如果 Run 已有 Job 和 Pod，请在执行命名空间中查看该 Pod 的详情。出现
`ErrImagePull` 或 `ImagePullBackOff` 时，检查事件消息、确切镜像和分配的节点。
确认节点可访问镜像仓库，具有所需凭据，并且镜像清单包含节点平台。镜像已拉取但
容器无法启动时，检查容器状态、命令、环境和安全上下文。如果没有 Pod，请检查
所属 Job 的事件中是否报告准入拒绝。

安装实例组件的镜像使用 `global.imagePullPolicy: Never` 时，每个节点必须
预先包含渲染后的精确名称和标签。普通贡献者集群可使用以下命令加载镜像。

```bash
make kind-load TAG=dev
```

使用安装 values 选定的标签。本地 Docker 登录不会配置节点镜像拉取凭据。重新构建 `:dev` 后，重启每个受影响的镜像使用方；未改变的 Pod 模板可能继续使用旧代码。

## API 拒绝认证或授权

HTTP 401 表示认证不可用或无效；检查该客户端使用的凭据。本地交付的引导集成 API key 位于 Secret `bootstrap-api-key`、键 `api-key`；`source <(make kind-env)` 为脚本加载它。该 API key 不是 Console 密码。

Console 登录使用个人账户和配置的 HTTPS origin，或显式启用的 HTTP 回环模式。检查浏览器精确 origin 是否匹配 `adminapi.console.publicOrigin`，包括协议和端口。转发头不受信任，不能用于选择该 origin。失去安装管理权限时应遵循[账户恢复](../accounts.md#recover-installation-administration)。

HTTP 403 需要检查精确操作、租户和分组边界、显式 Deny 和权限边界。ReadLogs、DeleteLogs、执行控制和取消是独立授权。资源详情在授权范围外可能返回 404；安装管理不会授予工作负载访问权限。不要仅为让一个诊断请求通过而扩大权限。

## 触发已接受但运行未完成

先查找[已接受的请求](../tasks/trigger-and-observe.md#follow-the-accepted-request)，
使用工作区以及回执中的命名空间、名称和 `occurrence_key` 核对。修正权限或
筛选问题后，继续观察同一次请求。

1. 台账中没有对应的 Run 时，在回执所列的执行命名空间中检查原始 JobRun。
   以下命令需要 Kubernetes 读取权限。按提示输入回执中的命名空间和名称。

   ```bash
   (
     set -e
     printf "%s" "Execution namespace from the receipt: " >&2
     IFS= read -r EXECUTION_NAMESPACE || exit 1
     printf "%s" "JobRun name from the receipt: " >&2
     IFS= read -r JOBRUN_NAME || exit 1
     [[ $EXECUTION_NAMESPACE =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?$ &&
        $JOBRUN_NAME =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]] || exit 1
     kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
       -n "$EXECUTION_NAMESPACE" get jobruns.workloads.orbitjob.io "$JOBRUN_NAME" -o yaml
   ) </dev/tty
   ```

   核对 `spec.occurrenceKey`、`spec.scheduledJobRef.uid` 和
   `spec.definitionRevision`，再读取 `status.conditions`。
   如果使用 Forbid 策略且准入消息为 `concurrency`，
   先检查此前仍在执行或结果仍不确定的运行。如果仍未观测到状态，请检查
   Operator 领导权、日志和执行命名空间的访问权限。
2. 如果已有对应 Run，查看运行阶段和各个 Attempt。根据 UID 和归属关系
   核对原始 Kubernetes Job 及所属 Pod。Attempt 没有 Pod 时，检查 Job
   和命名空间事件中的准入、配额、Pod Security 或调度错误。如果 Pod 无法
   启动，见 [Pod 镜像拉取和启动](#pods-cannot-pull-or-start-their-image)。
   容器已经启动时，按报错检查容器状态、保留的输出和执行网络访问。

Admin Service 的 `/healthz` 不检查数据库。Scheduler 和 Operator 就绪检查包含数据库 ping，但都不能证明已接受 Job 完成。控制平面没有明显活动时，物理工作负载仍可能在运行。

对于 `ExecutionUnknown` 或 `CancelUnknown`，检查原始 Attempt 身份、未知原因、首次未知时间和已保存停止证据。恢复对原始对象的可信观测。Pod 缺失、时间经过或取消请求被接受，都不能证明终止。在支持的恢复路径解决证据问题前，应继续占用并发。参见[执行恢复](../architecture.md)和[执行日志](../execution-logs.md)。

## Workflow 一直处于 Pending

在 Console 回执中选择 **Check execution history again**。如果回执报告 Job 引用不符合条件，请检查其活动修订版本及镜像。纠正引用期间，应通过原回执观察同一请求。

使用已接受的 WorkflowRun 回执中的命名空间和名称。有 Kubernetes 读取权限时，
在执行命名空间中检查该资源。

```bash
(
  set -e
  printf '%s' 'Execution namespace from the receipt: ' >&2
  IFS= read -r EXECUTION_NAMESPACE || exit 1
  printf '%s' 'WorkflowRun name from the receipt: ' >&2
  IFS= read -r WORKFLOWRUN_NAME || exit 1
  [[ $EXECUTION_NAMESPACE =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?$ &&
     $WORKFLOWRUN_NAME =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]] || exit 1
  kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    -n "$EXECUTION_NAMESPACE" get workflowruns.workloads.orbitjob.io "$WORKFLOWRUN_NAME" -o yaml
) </dev/tty
```

对照原请求核对 `spec.occurrenceKey`、`spec.workflowRef.uid` 和
`spec.definitionRevision`，并检查 `status.conditions`。如果
`ConcurrencyBlocked` 条件的消息为 `workflow_reference_not_ready`，
检查固定 Workflow 修订版本引用的 ScheduledJob。确认各引用作业均存在于
同一命名空间，其活动修订版本包含已解析的版本 1 执行策略和不可变镜像摘要。
升级后保留的版本 0 作业即使仍可单独运行，也可能无法通过此检查。Operator
会在写入父运行的执行台账记录或创建子 Run 之前报告该条件。

与作业作者协调，检查并保存符合要求的引用作业定义，等待相应修订版本生效。
Operator 重试准入期间，继续观察原 WorkflowRun。如果需要在写入台账前停止
请求，由安装实例授权的 Kubernetes 写入方核对原资源的 UID，并以 UID 和
资源版本为前置条件设置 `spec.cancelRequested: true`。等 Operator 在
该 WorkflowRun 上报告 `Canceled` 后，再发出新触发。已有台账运行 ID 时，
使用 [Workflow 取消流程](../tasks/cancel-a-run.md)。

## 取消或卸载被阻塞

保持 PostgreSQL 和兼容 Operator 可用，直到原始 Job 确认停止且所需 Pod 终止证据已提交。检查 `orbitjob.io/termination-evidence` 终结器和 Attempt 的待释放状态。手动移除终结器会丢弃这一恢复边界。

停止新提交，并遵循[排空流程](upgrading.md#stop-submissions-and-drain)。保留证据义务尚未完成时，不要删除命名空间或 PVC。卸载命令返回不代表已获得可恢复备份或物理停止证据。

## 执行日志缺失、部分可用或达到容量限制

先检查获授权运行、Attempt 和归档身份，再检查采集器队列和偏移量状态、mTLS 连通性、归档就绪状态，以及目录报告状态。`partial`、`capacity`、`expired` 和 `deleted` 描述不同证据条件。空输出不能替代缺失的采集。

分别检查归档分配量、实际 PVC 容量、元数据存储和每个采集器的物理配额。Helm 配额声明不会创建文件系统配额。不要删除排队数据块，也不要将旧 `tail.db` 与新数据块混合。需要恢复时，应恢复一致的已停止采集器快照。清理权限和容量恢复参见[执行日志](../execution-logs.md)。

## 监控缺失或不完整

遵循[监控检查](monitoring.md#check-targets-rules-and-dashboard)。检查监控器命名空间、标签和端口选择器，发现的 Prometheus 目标、规则健康，以及准确的执行台账仪表盘 UID。本地监控辅助工具不会部署 PostgreSQL exporter 或归档和采集器监控器。

解读执行隔离计数前，检查采集成功状态和时间戳。提供的 CR StateSet 不包含 `ExecutionUnknown`，不能证明不存在执行不确定性。`kubectl top` 需要独立 Metrics API。

## 负载测试结论不明确

读取该次运行的 `result.json` 和 `report.md`。确认原始配置、生成语料、来源身份、已接受回执、租户 API key、命名空间、测试夹具启动身份和观测日志（journal）序列。工作被拒绝或跳过、运行未完成，以及缺失独立故障证据，都会阻止形成完整结论。重启测试夹具会丢失内存证据，无法修复该次运行的连续性。遵循[负载测试](../loadtest-guide.md)，并在开始新运行 ID 前保留原始制品。
