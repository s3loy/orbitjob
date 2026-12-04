# 升级 OrbitJob

如果集群中已有 OrbitJob 数据或工作负载，请在维护窗口内升级。先确认正在运行的版本。v0.2.1 尚无执行控制和日志归档，需要使用专门的排空流程。

升级期间须一并保留数据库、归档、采集器状态、工作负载身份和凭据。重新开放提交前，在候选版本上检查历史记录并验证一次受控执行。如果需要保留 `orbitjob-dev` kind 集群，节点网络和采集器存储的操作见[本地安装维护](../local-maintenance.md)。

## 开始前

安装实例管理员需要 Kubernetes 写入权限、数据库维护权限，以及暂停所有受影响工作负载的授权。准备以下内容：

- 当前部署的 Helm values、渲染清单、镜像摘要、组件副本数、CRD、工作负载 CR，以及命名空间与租户映射。
- 来自同一个已审查版本的候选 Chart、CRD、有序迁移和全部七个组件镜像。确认每个节点均可访问仓库。
- 协调的[备份与恢复计划](backup-and-recovery.md)，包含 PostgreSQL、归档、采集器、Secret 和迁移输入通道。
- 明确的维护窗口、测试工作负载和恢复决策点。

按五个阶段完成升级：

1. 确认已安装的发行，在工作负载继续运行时准备候选配置。
2. 保存实时配置，阻止新提交，再排空已接受的工作。
3. 停止旧写入方，完成并验证协调备份。
4. 应用已审查的 CRD，使用候选配置执行升级。
5. 检查历史、账户访问和日志，完成一次受控执行，再恢复本次维护所作的暂停。

页末的证书续期和卸载是独立任务。某个阶段无法完成时，转到升级失败后的恢复章节。

修改需要保留的安装前，先在隔离环境验证候选版本。阅读[数据库兼容性](../database-setup.md#migration-execution-and-compatibility)和适用的[已知限制](../known-issues.md)。[验证记录](../verification.md)记录了一次 Linux arm64 升级，起点是已发布的五个 v0.2.1 镜像，演练包括隔离恢复旧数据库，以及在候选版本上执行工作负载。请按实际要升级的版本、架构、数据库历史和存储配置进行验证。

输入已有安装环境的上下文、命名空间及 Helm 发行名称。确认 `helm status` 标识目标发行。从候选配置准备至验证（包括备份步骤），使用同一 Bash 会话。[记录已部署的镜像身份](troubleshooting.md#record-deployed-image-identities)，并与保留的构建产物及备份记录一起用于升级交接。

```bash
unset KUBE_CONTEXT RELEASE_NAMESPACE RELEASE_NAME
if {
  kubectl config get-contexts &&
    printf '%s' 'Installation Kubernetes context: ' >&2 &&
    IFS= read -r KUBE_CONTEXT && [[ -n $KUBE_CONTEXT ]] &&
    printf '%s' 'Release namespace: ' >&2 &&
    IFS= read -r RELEASE_NAMESPACE && [[ -n $RELEASE_NAMESPACE ]] &&
    printf '%s' 'Helm release name: ' >&2 &&
    IFS= read -r RELEASE_NAME && [[ -n $RELEASE_NAME ]] &&
    helm status --kube-context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" -- "$RELEASE_NAME"
} </dev/tty; then
  export KUBE_CONTEXT RELEASE_NAMESPACE RELEASE_NAME
else
  unset KUBE_CONTEXT RELEASE_NAMESPACE RELEASE_NAME
  printf 'Select the existing OrbitJob release before continuing.\n' >&2
  false
fi
```

### 验证与所选安装环境匹配的 kubectl

准备候选配置前，记录当前 `kubectl` 可执行文件，并将其主版本和次版本与所选 Kubernetes API Server 的版本比较。参阅[本流程要求的工具版本](../setup/prerequisites.md#tools)。Helm 可以独立于 `kubectl` 读取发行元数据。`kubectl
version` 命令也可能在报告版本偏差警告的同时成功退出。

```bash
if command -v kubectl &&
  kube_versions=$(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    --request-timeout=10s version --output json) &&
  printf '%s\n' "$kube_versions" | python3 -c '
import json
import re
import sys

def minor_version(entry):
    return re.fullmatch(r"[0-9]+\.[0-9]+\+?", "{}.{}".format(entry["major"], entry["minor"]))

try:
    versions = json.load(sys.stdin)
    client = minor_version(versions["clientVersion"])
    server = minor_version(versions["serverVersion"])
except (KeyError, TypeError, ValueError):
    client = server = None
if client is None or server is None:
    raise SystemExit("Could not establish the kubectl and server major/minor versions.")
client_minor = client.group().rstrip("+")
server_minor = server.group().rstrip("+")
print(f"kubectl {client_minor} / Kubernetes server {server_minor} in {sys.argv[1]}", flush=True)
if client_minor != server_minor:
    raise SystemExit(f"Select kubectl {server_minor}.x before continuing.")
' "$KUBE_CONTEXT"; then
  printf '%s\n' 'kubectl major/minor matches the selected cluster.'
else
  printf '%s\n' 'Resolve the kubectl version or cluster access before preparing the candidate.' >&2
  false
fi
```

如果版本不同，请从集群运维人员或已验证的软件分发渠道取得与管理工作站匹配的客户端。在当前 Bash 会话中将其目录置于 `PATH` 首位，运行 `hash -r`，并重复检查。将成功结果与升级计划一并保留。该结果证明工作站客户端与所选集群匹配。后续还需分别检查候选 Chart、数据库及存储。

### 确认升级目标

获取站点配置值或准备候选文件前，在同一 Bash 会话中记录目标。将 Kubernetes UID 及已部署的发行引用与批准的维护记录核对。另一集群可能复用相同的上下文别名、命名空间及发行名称。

```bash
read_upgrade_target() (
  set -o pipefail
  context=${KUBE_CONTEXT:?Select the installation context first}
  namespace=${RELEASE_NAMESPACE:?Select the release namespace first}
  release=${RELEASE_NAME:?Select the release name first}
  cluster_uid=$(kubectl --context "$context" --request-timeout=10s \
    get namespace kube-system -o jsonpath='{.metadata.uid}') || exit 1
  helm get metadata "$release" --kube-context "$context" --namespace "$namespace" --output json |
    python3 -c '
import json
import sys

cluster_uid, namespace, release = sys.argv[1:]
metadata = json.load(sys.stdin)
if not isinstance(metadata, dict):
    raise SystemExit("Could not read the selected Helm release metadata.")
revision, chart = metadata.get("revision"), metadata.get("version")
if (not cluster_uid or metadata.get("namespace") != namespace or metadata.get("name") != release
        or metadata.get("status") != "deployed" or type(revision) is not int or revision < 1
        or not isinstance(chart, str) or not chart):
    raise SystemExit("Could not establish the selected deployed release and cluster UID.")
print(f"{cluster_uid} {namespace}/{release} revision={revision} chart={chart}")
' "$cluster_uid" "$namespace" "$release"
)

verify_upgrade_target() {
  local actual
  if [[ -z ${UPGRADE_TARGET_REF:-} ]]; then
    printf '%s\n' 'Record the upgrade target before continuing.' >&2
    return 1
  fi
  if ! actual=$(read_upgrade_target); then
    printf '%s\n' 'Could not recheck the recorded upgrade target.' >&2
    return 1
  fi
  if [[ $actual != "$UPGRADE_TARGET_REF" ]]; then
    printf 'Upgrade target changed.\nExpected %s\nObserved %s\n' "$UPGRADE_TARGET_REF" "$actual" >&2
    return 1
  fi
  printf 'Verified upgrade target: %s\n' "$actual"
}

if [[ -n ${UPGRADE_TARGET_REF:-} ]]; then
  verify_upgrade_target
elif UPGRADE_TARGET_REF=$(read_upgrade_target); then
  printf 'Recorded upgrade target: %s\n' "$UPGRADE_TARGET_REF"
else
  unset UPGRADE_TARGET_REF
  false
fi
```

如果目标随后发生变更或无法验证，请停止操作，重新连接记录中的安装环境。对于新集群或新的已部署修订版本，启动新的 Bash 会话，并依据新证据为该目标准备变更。在原会话中重新运行命令块时，它会再次检查已记录目标。从验证开始直至执行每条命令，所选 kubeconfig 必须保持固定。若需替换凭据或配置文件，请完成当前步骤，再次验证目标后才执行进一步变更。各命令均在其启动时读取配置。

## 准备候选版本

在停机前构建或取得全部组件镜像。使用唯一标签并记录摘要；重新构建可变标签可能使已有 Pod 不发生变化。将候选配置值与安装环境当前值核对。保留租户映射、存储类、容量预算、TLS 源、Secret 及允许的网络目标。不得使用全新示例配置文件替换已有值。增加执行命名空间时，先对目标发行使用[命名空间所有权检查](../setup/installation.md#check-execution-namespace-ownership)，再准备更新后的映射。

检查现有 Helm 清单中是否有由发行版管理的 `Namespace`。如果发行版管理执行命名空间，本次升级应保留其名称及 `taskNamespace.create: true`。当前 Chart 在该命名空间清单中记录 `helm.sh/resource-policy: keep`。升级时从旧版发行版清单移除命名空间可能删除该命名空间及其内容。升级后检查 Helm 存储的清单，再变更命名空间归属或卸载发行版。

对于发行包候选，仅完成[发行包获取及验证](../setup/installation.md#use-a-packaged-release)部分，以设置 `CHART` 和 `RELEASE_IMAGE_VALUES_FILE`。将安装环境显式覆盖的 Helm 配置值以 JSON 格式导出到私有文件，并以这些覆盖值为审核起点。`--all` 的输出包含旧 Chart 默认值，可能将其作为显式配置带入候选版本。

```bash
umask 077
verify_upgrade_target &&
  SITE_OVERRIDES=$(mktemp "${TMPDIR:-/tmp}/orbitjob-site-values.XXXXXXXX") &&
  helm get values "${RELEASE_NAME:?Select the existing release first}" \
    --kube-context "${KUBE_CONTEXT:?Select the installation context first}" \
    --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" \
    --output json > "$SITE_OVERRIDES" &&
  printf 'Review site overrides in: %s\n' "$SITE_OVERRIDES"
```

对于发行包升级，检查 JSON 文件，包括目标仓库前缀、组件仓库路径及镜像拉取策略。下方渲染过程保留这些站点配置，并使用匹配的发行包提供全部七个 OrbitJob 镜像的摘要及标签。它按名称列出被替换的固定镜像字段。如果安装环境有意采用组件的完整仓库路径，请保留这些路径及相应的空 `global.imageRegistry`。使用[镜像访问检查](../setup/installation.md#verify-image-access)验证生成的仓库路径上的候选摘要。

保持选中上方已有发行上下文及数据库。对于源码候选，使用经过审核的检出版本，取消设置 `CHART` 和 `RELEASE_IMAGE_VALUES_FILE`，在审核过的 Helm 配置值中指定目标源镜像引用。输入审核过的配置值文件绝对路径，以渲染清单。该文件及渲染输出必须保持私有，因为可能包含凭据或 TLS 密钥。

```bash
umask 077
unset CANDIDATE_VALUES_FILE CANDIDATE_SITE_VALUES CANDIDATE_MANIFEST CANDIDATE_HELM_VALUES CANDIDATE_CRDS
unset CANDIDATE_MIGRATION_LEDGER CANDIDATE_MIGRATION_MANIFEST
CANDIDATE_CHART=${CHART:-./charts/orbitjob}
if {
  printf '%s' 'Absolute path of the reviewed candidate values: ' >&2 &&
  IFS= read -r CANDIDATE_VALUES_FILE &&
    [[ $CANDIDATE_VALUES_FILE == /* && -f $CANDIDATE_VALUES_FILE && -r $CANDIDATE_VALUES_FILE ]] &&
    CANDIDATE_HELM_VALUES=(-f "$CANDIDATE_VALUES_FILE") &&
    {
      if [[ -n ${RELEASE_IMAGE_VALUES_FILE:-} ]]; then
        CANDIDATE_SITE_VALUES=$(mktemp "${TMPDIR:-/tmp}/orbitjob-site-reviewed.XXXXXXXX") &&
          python3 - "$CANDIDATE_VALUES_FILE" > "$CANDIDATE_SITE_VALUES" <<'PY' &&
import json
import sys

try:
    with open(sys.argv[1]) as stream:
        values = json.load(stream)
except (OSError, ValueError):
    raise SystemExit("Use the reviewed JSON export of explicit Helm overrides for a packaged upgrade.")
if values is None:
    values = {}
if not isinstance(values, dict):
    raise SystemExit("The reviewed Helm overrides must be a JSON object.")

images = ["images.admin", "images.scheduler", "images.migrate", "images.bootstrap",
          "operator.image", "logs.image", "admission.image"]
pins = ["global.imageTag", *(f"{image}.{field}" for image in images for field in ("tag", "digest"))]
for pin in pins:
    *parents, field = pin.split(".")
    entry = values
    for parent in parents:
        entry = entry.get(parent) if isinstance(entry, dict) else None
    if isinstance(entry, dict) and field in entry:
        del entry[field]
        print(f"Using package pin instead of site override {pin}.", file=sys.stderr)
json.dump(values, sys.stdout)
PY
          CANDIDATE_HELM_VALUES=(-f "$RELEASE_IMAGE_VALUES_FILE" -f "$CANDIDATE_SITE_VALUES")
      else
        make helm-migrations-check
      fi
    } &&
    helm lint "$CANDIDATE_CHART" "${CANDIDATE_HELM_VALUES[@]}" &&
    CANDIDATE_MANIFEST=$(mktemp "${TMPDIR:-/tmp}/orbitjob-candidate.XXXXXXXX") &&
    helm template "${RELEASE_NAME:?Select the existing release first}" "$CANDIDATE_CHART" \
      --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" \
      --is-upgrade "${CANDIDATE_HELM_VALUES[@]}" > "$CANDIDATE_MANIFEST"
} </dev/tty; then
  printf 'Rendered candidate manifest: %s\n' "$CANDIDATE_MANIFEST"
else
  unset CANDIDATE_VALUES_FILE CANDIDATE_SITE_VALUES CANDIDATE_MANIFEST CANDIDATE_HELM_VALUES
  printf 'Check the candidate chart and reviewed values before continuing.\n' >&2
  false
fi
```

检查渲染出的每个镜像的仓库及完整仓库路径、标签和摘要。采集器使用其独立的 `logs.collectorImage` 配置。进入维护窗口前，确认实际节点能够取得通过镜像站提供的候选镜像摘要，且所选拉取策略适用于这些节点。离线升级时，设置 `RENDERED_MANIFEST="$CANDIDATE_MANIFEST"`，使用[逐节点本地镜像检查](registry-mirrors.md#check-local-images-before-an-offline-change)，确认所有符合条件的调度位置。将渲染出的 Console 源、命名空间 RBAC、PVC 行为、Admission 配置及网络规则与已安装配置比较。Chart 的 pre-upgrade Hook 在更新 Deployment 前执行迁移，不会停止旧进程。即使 Helm 回滚成功，也不能撤销已提交的迁移或外部工作负载影响。

核对候选版本的 `taskNamespace.serviceAccountName`，以及每个映射执行命名空间中的任务 ServiceAccount。新任务 Pod 使用该账户，默认名称为 `orbitjob-task`；已有 Job 保留原 Pod 身份。新 Pod 从所选账户继承镜像拉取凭据。旧安装仅在 `default` 账户上配置私有仓库凭据时，应在任何受控执行或恢复的工作负载启动前，将对应引用配置到所选任务账户。

Chart 也会在其他映射命名空间管理该任务账户。命名空间中已有同名账户时，升级前检查其 Helm 所有权。优先使用专用于该安装、尚未占用的名称。接管现有账户需要单独审查其所有者、使用方及拉取凭据；不要为使升级成功而接管无关资源。

审查维护写入如何通过候选版本的准入策略。`admission.nativeWriters` 默认为 `[]`；此前使用 `kubectl` 的主体在升级后可能无法恢复工作负载 CR。资源受支持时，使用获授权的已检查定义 API；否则，应在停机前审查并配置实际原生写入方身份。不要为了使恢复通过而将 `kubernetes-admin` 广泛加入原生写入方允许范围。兼容旧版 v0 执行配置，不代表已检查 v1 定义 API 能够替代所有历史资源。

### 升级前检查归档存储

对于保留日志归档，请在停止写入方前检查已有 StatefulSet 模板、当前 Pod 绑定的 PVC 及该 PVC 的 StorageClass。`logs.storage` 和 `logs.storageClass` 设置归档 StatefulSet 的申请模板。修改已有 PVC 是独立的 Kubernetes 操作。默认归档 PVC 为 `data-orbitjob-log-archive-0`。

```bash
(
  set -euo pipefail
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}")
  namespace=${RELEASE_NAMESPACE:?Select the release namespace first}
  claim=${ARCHIVE_CLAIM:-data-orbitjob-log-archive-0}
  "${kube[@]}" -n "$namespace" get statefulset orbitjob-log-archive \
    -o 'custom-columns=STATEFULSET:.metadata.name,TEMPLATE:.spec.volumeClaimTemplates[*].metadata.name,REQUEST:.spec.volumeClaimTemplates[*].spec.resources.requests.storage,CLASS:.spec.volumeClaimTemplates[*].spec.storageClassName'
  "${kube[@]}" -n "$namespace" get pvc "$claim" \
    -o 'custom-columns=CLAIM:.metadata.name,STATE:.status.phase,REQUEST:.spec.resources.requests.storage,CAPACITY:.status.capacity.storage,CLASS:.spec.storageClassName,PV:.spec.volumeName'
  volume=$("${kube[@]}" -n "$namespace" get pvc "$claim" -o jsonpath='{.spec.volumeName}')
  storage_class=$("${kube[@]}" -n "$namespace" get pvc "$claim" -o jsonpath='{.spec.storageClassName}')
  "${kube[@]}" get pv "${volume:?The archive claim has no bound PV}" \
    -o 'custom-columns=CAPACITY:.spec.capacity.storage,CLASS:.spec.storageClassName,RECLAIM:.spec.persistentVolumeReclaimPolicy'
  if [[ -n $storage_class ]]; then
    "${kube[@]}" get storageclass "$storage_class" \
      -o 'custom-columns=CLASS:.metadata.name,PROVISIONER:.provisioner,CAN-EXPAND:.allowVolumeExpansion'
  else
    printf '%s\n' 'The live claim has no StorageClass. Review the bound volume with the storage administrator.'
  fi
)
```

随后，使用当前会话中的候选 Chart 及审核过的配置值，仅将归档模板作为 Kubernetes 服务端 dry-run Patch 提交。当已有归档及候选归档都启用时执行此项检查。命令使用集群更新校验，但不持久化 Patch。它需要对已有 StatefulSet 的 Patch 权限。仅执行渲染或 Helm 服务端 dry run 可能成功，即使此 API 检查会拒绝申请模板变更。

```bash
(
  set -euo pipefail
  umask 077
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}")
  namespace=${RELEASE_NAMESPACE:?Select the release namespace first}
  : "${CANDIDATE_MANIFEST:?Render the candidate first}"
  patch_file=$(mktemp "${TMPDIR:-/tmp}/orbitjob-archive-template.XXXXXXXX")
  trap 'rm -- "$patch_file"' EXIT
  helm template "${RELEASE_NAME:?Select the existing release first}" "${CANDIDATE_CHART:?Select the candidate chart first}" \
    --namespace "$namespace" --is-upgrade "${CANDIDATE_HELM_VALUES[@]}" \
    --show-only templates/log-archive.yaml |
    "${kube[@]}" create --dry-run=client --validate=false -f - -o json |
    python3 -c '
import json
import sys

remaining = sys.stdin.read().lstrip()
templates = []
decoder = json.JSONDecoder()
while remaining:
    obj, end = decoder.raw_decode(remaining)
    remaining = remaining[end:].lstrip()
    if obj.get("kind") == "StatefulSet" and obj["metadata"].get("name") == "orbitjob-log-archive":
        templates.append(obj["spec"]["volumeClaimTemplates"])
if len(templates) != 1 or not templates[0]:
    raise SystemExit("Could not identify the existing archive template in the candidate.")
for claim in templates[0]:
    print("Candidate template:", claim["metadata"]["name"], claim["spec"]["resources"]["requests"]["storage"], file=sys.stderr)
json.dump({"spec": {"volumeClaimTemplates": templates[0]}}, sys.stdout)
' > "$patch_file"
  "${kube[@]}" -n "$namespace" patch statefulset orbitjob-log-archive \
    --dry-run=server --type merge --patch-file "$patch_file" -o name
)
```

如需检查 API 是否接受对已绑定 PVC 的单独扩容，请输入存储计划中的拟定申请值。该服务端 dry run 验证 PVC 更新，不会调整卷大小。请使用已批准的申请值及上方清单中的实际绑定 PVC。

```bash
(
  set -euo pipefail
  printf '%s' 'Proposed archive PVC request (for example, 20Gi): ' >&2
  IFS= read -r request
  : "${request:?Enter the proposed storage request}"
  patch=$(python3 -c 'import json, sys; print(json.dumps({"spec": {"resources": {"requests": {"storage": sys.argv[1]}}}}))' "$request")
  kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" \
    patch pvc "${ARCHIVE_CLAIM:-data-orbitjob-log-archive-0}" \
    --dry-run=server --type merge --patch "$patch" -o name
) </dev/tty
```

- 如果 Kubernetes 接受模板检查，则保留原 PVC 继续审核升级。另行检查容量及文件系统可用空间。
- 如果 Kubernetes 拒绝模板变更，普通升级应保留已安装的 `logs.storage` 和 `logs.storageClass` 值。已有归档需要更多空间时，如果当前 StorageClass 允许扩容且其卷驱动支持，则可单独扩展 PVC。请与存储管理员一同遵循 [Kubernetes PVC 扩容](https://kubernetes.io/docs/concepts/storage/persistent-volumes/#expanding-persistent-volumes-claims)流程。即使直接调整 PVC 大小的请求已被接受，也仍需监控存储驱动和挂载的文件系统。即使实际 PVC 容量增大，也应保留已安装的申请模板。
- 如果不支持扩容、必须变更存储类或要替换归档，应就单独的存储迁移达成一致。按照协调的[备份和恢复流程](backup-and-recovery.md)操作，并在切换前将副本与归档数据库目录及采集器状态核对。

提高[归档分配及保留配置](../execution-logs.md#installation-and-capacity)之前，应检查新 PVC 容量及可用文件系统空间。这些配置控制归档准入，容量由存储后端提供。

### 验证候选 Hook 的 Secret 键

停止写入方或开始升级之前，将候选版本所有者初始化、迁移及引导 Hook 的引用与已有发行命名空间核对。渲染出的 Hook 或成功的 Job 服务端 dry run 仍可能引用 kubelet 在 Pod 启动时无法提供的键。

在用于渲染候选版本的同一 Bash 会话中运行以下检查。Kubernetes 身份需要具备读取所选命名空间中指定 Secret 的权限。命令检查三个 Hook 容器环境中必需的 `secretKeyRef` 键，只输出名称及结果。

```bash
(
  set -euo pipefail
  ns=${RELEASE_NAMESPACE:?Select the release namespace first}
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}"
    --namespace "$ns" --request-timeout=10s)
  refs=$(helm template "${RELEASE_NAME:?Select the existing release first}" \
    "${CANDIDATE_CHART:?Select the candidate chart first}" --namespace "$ns" \
    --is-upgrade "${CANDIDATE_HELM_VALUES[@]}" \
    --show-only templates/owner-init-job.yaml \
    --show-only templates/migrate-job.yaml \
    --show-only templates/bootstrap-job.yaml |
    "${kube[@]}" create --dry-run=client --validate=false -f - -o go-template='
{{- $job := .metadata.name -}}
{{- range .spec.template.spec.containers -}}
  {{- range .env -}}
    {{- with .valueFrom -}}{{- with .secretKeyRef -}}
      {{- if not .optional -}}{{printf "%s\t%s\t%s\n" $job .name .key}}{{- end -}}
    {{- end -}}{{- end -}}
  {{- end -}}
{{- end -}}')
  if [[ -z $refs ]]; then
    printf '%s\n' 'No required hook Secret key references could be established.' >&2
    exit 1
  fi
  failed=0
  while IFS=$'\t' read -r job secret key; do
    if ! keys=$("${kube[@]}" get "secret/$secret" --ignore-not-found -o go-template='
{{- range $name, $_ := .data -}}{{printf "%s\n" $name}}{{- end -}}'); then
      printf '[UNVERIFIED] %s needs %s/%s key %s\n' "$job" "$ns" "$secret" "$key"
      failed=1
    elif grep -Fxq -- "$key" <<< "$keys"; then
      printf '[PRESENT] %s needs %s/%s key %s\n' "$job" "$ns" "$secret" "$key"
    else
      printf '[ABSENT] %s needs %s/%s key %s\n' "$job" "$ns" "$secret" "$key"
      failed=1
    fi
  done <<< "$refs"
  exit "$failed"
)
```

如果键缺失，请与安装环境凭据所有者核对目标 Secret 及键。为候选配置准备正确的已有凭据，在进入维护窗口前重复检查。未验证的结果需要具备相应读取权限的维护人员处理。显示的 Job 名称来自本地渲染。Helm 在运行 Hook 时分配升级修订版本。键存在仅证明 Kubernetes 引用成立。应通过数据库流程验证凭据及迁移输入。

### 验证候选数据库迁移

暂停提交之前，使用已有安装环境受保护的 libpq 服务及具有 `public.schema_migrations` 表 `SELECT` 权限的账户。确认服务选择目标 PostgreSQL 数据库及 TLS 配置。使用[PostgreSQL 备份流程](backup-and-recovery.md#back-up-postgresql)中的密码文件或服务配置连接。

在当前 Bash 会话中，将 `PGSERVICE` 设置为数据库管理员提供的服务名称。下方迁移查询要求提供该名称，并显式选择该服务；仅在备份子 Shell 中选择的服务不会保留到此处。采集台账前，使用 `psql --dbname="service=$PGSERVICE" -X -w -c '\conninfo'` 核对连接目标。

如果已验证的发行包中的 `orbitjob-configure` 提供 `check-migrations`，请使用该工具。如果候选归档早于此命令，请将 `ORBITJOB_MIGRATION_CHECKER` 设置为已验证且包含该命令的安装包中的配置二进制文件。保持选中审核过的候选 Chart 及组件镜像。源码安装可使用审核过的检出版本中的命令。

```bash
unset CANDIDATE_MIGRATION_LEDGER CANDIDATE_MIGRATION_MANIFEST
migration_checker=(go run ./cmd/configure)
if [[ -n ${ORBITJOB_MIGRATION_CHECKER:-${ORBITJOB_CONFIGURE:-}} ]]; then
  migration_checker=("${ORBITJOB_MIGRATION_CHECKER:-$ORBITJOB_CONFIGURE}")
fi
if test -n "${PGSERVICE:?Set the approved installation libpq service name first}" &&
  test -s "${CANDIDATE_MANIFEST:?Render the candidate first}" &&
  CANDIDATE_MIGRATION_LEDGER=$(mktemp "${TMPDIR:-/tmp}/orbitjob-migration-ledger.XXXXXXXX") &&
  CANDIDATE_MIGRATION_MANIFEST=$(mktemp "${TMPDIR:-/tmp}/orbitjob-migrations.XXXXXXXX") &&
  PGOPTIONS="${PGOPTIONS:+$PGOPTIONS }-c default_transaction_read_only=on" \
    psql --dbname="service=$PGSERVICE" -X -w --csv -v ON_ERROR_STOP=1 \
      -c 'SELECT version, name, checksum FROM public.schema_migrations ORDER BY version;' \
      > "$CANDIDATE_MIGRATION_LEDGER" &&
  helm template "${RELEASE_NAME:?Select the existing release first}" "$CANDIDATE_CHART" \
    --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" \
    --is-upgrade "${CANDIDATE_HELM_VALUES[@]}" \
    --show-only templates/migrations-configmap.yaml > "$CANDIDATE_MIGRATION_MANIFEST" &&
  "${migration_checker[@]}" check-migrations --ledger "$CANDIDATE_MIGRATION_LEDGER" \
    --manifest "$CANDIDATE_MIGRATION_MANIFEST"; then
  printf 'Saved verified migration inputs to %s and %s.\n' \
    "$CANDIDATE_MIGRATION_LEDGER" "$CANDIDATE_MIGRATION_MANIFEST"
else
  unset CANDIDATE_MIGRATION_LEDGER CANDIDATE_MIGRATION_MANIFEST
  printf 'Resolve the migration check failure before starting maintenance.\n' >&2
  false
fi
```

检查器将已应用的迁移名称及校验和与候选挂载的 ConfigMap 字节内容进行比较，并报告后续待执行的迁移数量。缺失或已改变的已应用迁移需要兼容候选版本或经过审核的兼容方案。将检查过的文件与升级记录一起保留。如果数据库目标、Chart 或候选配置值变更，则重新执行检查。前缀匹配证明文件身份一致。进入维护窗口前，应在安装环境的隔离副本中测试待执行 SQL。

### 验证候选 CRD

暂停提交或停止组件之前，保存候选 Chart 的 CRD，并通过服务端 dry run 请求目标 API Server 进行校验。该操作根据已安装 CRD（包括其已存储版本）检查拟定定义，不会持久化变更。将已检查的文件与候选计划一并保存，以供后续应用。如果候选 Chart 发生变化，则重复检查。

```bash
unset CANDIDATE_CRDS
if verify_upgrade_target &&
  test -s "${CANDIDATE_MANIFEST:?Render the candidate first}" &&
  CANDIDATE_CRDS=$(mktemp "${TMPDIR:-/tmp}/orbitjob-candidate-crds.XXXXXXXX") &&
  helm show crds "${CANDIDATE_CHART:?Select the candidate chart first}" > "$CANDIDATE_CRDS" &&
  test -s "$CANDIDATE_CRDS" &&
  kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    apply --dry-run=server -f "$CANDIDATE_CRDS"; then
  printf 'Validated candidate CRDs: %s\n' "$CANDIDATE_CRDS"
else
  unset CANDIDATE_CRDS
  printf 'Candidate CRDs did not pass preflight. Check the chart and the API server error before starting maintenance.\n' >&2
  false
fi
```

如果 API Server 报告缺少已存储版本，应选择保留该版本的候选版本，或先完成经过审核的存储版本迁移，再移除该版本。保留已安装的存储版本状态，作为迁移记录。

选择备份目标位置前，运行 `verify_upgrade_target`。暂停来源或停止组件前，按照[备份流程](backup-and-recovery.md)创建新目录，并保存源码引用、当前配置及凭据。返回此处开始排空操作。保留同一目录，用于存放排空后取得的数据库及存储副本。

## 停止提交并排空

在暂停任何来源或停止组件前，立即确认已记录的升级目标。进行应用写入时，检查客户端是否使用同一安装环境获准的 Admin 源。

```bash
verify_upgrade_target
```

停止并阻止手动触发、Function 调用、Webhook 和其他提交客户端，包括原生工作负载 CR 提交者。根据已安装版本选择流程。v0.2.1 没有 `execution-controls` API、`ManageExecution` 权限或来源控制暂停列。

### 提供执行控制的安装

仅当已安装版本提供 `GET /api/v1/<kind>/<id>/execution-controls` 时使用本流程。对每个受影响的 Job、Workflow、Function 和 Check，读写都应使用相同租户范围。使用平台凭据时，在查询参数
`tenant_id` 中传入目标租户。使用租户密钥时，可省略该参数或传入其所属租户 ID。

1. 使用所需的资源 Get 权限读取其 `GET /api/v1/<kind>/<id>/execution-controls` 响应。在私有维护记录中保存发起请求时选定的有效租户，以及响应返回的来源身份、版本和两个暂停值。
2. 使用当前 `version`、`schedule_paused: true` 和原始 `execution_paused` 值 PATCH 控制设置。写入需要独立的 `ManageExecution` 权限。保留已有执行暂停。
3. 等待已接受工作完成，或通过支持的 API 取消。清单应包含已接受但尚未发布的运行、工作流步骤和保留 Pod。`ExecutionUnknown` 和 `CancelUnknown` 仍属于未解决状态。
4. 排空后，使用已确认的当前 `version` 执行 PATCH，并传入两个必填字段
   `schedule_paused: true` 和 `execution_paused: true`。确认最终边界期间没有提交被接受。

收到 409 后，需要重新读取并与最后一次已确认写入比较。不要覆盖其他管理员在此期间的变更。写入超时表示结果未知；之后观察到相等值不能证明该写入由本次维护产生。将每次成功 PATCH 的响应保存为维护写入收据。如果已有执行暂停阻止 Workflow 排空，应停止受影响流程，并取得该来源所有者的决定。

对于 Check 循环尚不执行来源调度暂停的旧镜像，还应使用 `POST /api/v1/checks/<id>/pause` 和从定义读取获得的 `{"version":N}` 暂停每个活动 Check 定义。此操作需要 `check:Get` 和 `check:Pause`。保留原始状态、租户、ID、创建时间、定义版本和已确认暂停响应。Check 定义版本必须与来源控制版本分开记录。已读取的批次仍可能接受迟到调度项，较早的已暂停 Check 循环也可能不会修复已接受但未发布的运行。连续几个间隔未观察到活动，不能证明此类工作已排空。

### 从 v0.2.1 升级

排空已接受工作期间，保持旧 Operator 可用。停止所有旧写入方前，完成以下步骤：

1. 保存每个 ScheduledJob 和 WorkflowJob 的原始 `spec`、UID、`resourceVersion`、generation 和 `spec.suspend` 值。核对 UID，以保存的 Kubernetes `resourceVersion` 为写入前提，仅设置 `spec.suspend: true`。保留原本已挂起的 CR。记录已确认的对象，并核对其 `status.observedGeneration` 和实际投影定义，之后才能认定挂起已生效。
2. 保存 Function 身份和状态。v0.2.1 为 Function 提供读取和调用接口，没有暂停或恢复写入 API。继续阻止调用方；不要直接在 PostgreSQL 中修改 Function 状态。
3. 使用 `GET /api/v1/checks/<id>` 读取每个 Check，仅对活动定义使用 `POST /api/v1/checks/<id>/pause` 和 `{"version":N}`，其中 `N >= 1` 为当前定义版本。此操作需要 `check:Get` 和 `check:Pause`。保存租户、ID、`created_at`、原始状态和版本，以及成功响应中的新版本。原本已暂停的 Check 继续保持暂停。收到 409 或写入超时后需要审查；超时后状态相等不能证明存在已确认的维护写入。
4. 将所有已接受请求的回执与执行台账、JobRun CR 和物理 Kubernetes Job、Pod 关联核对。分页读取 `GET /api/v1/instances`，再读取每个运行的 `GET /api/v1/instances/<run_id>` 和 `GET /api/v1/instances/<run_id>/attempts`。这些读取需要 `instance:List` 和 `instance:Get`；`POST /api/v1/instances/<run_id>/cancel` 需要 `instance:Cancel`。Function 专属运行历史只包含终态运行，因此历史为空不能证明已排空。使用 v0.2.1 支持的筛选条件；不要向其实例 API 发送较新版本的 `ExecutionUnknown` 阶段。
5. 单独分页检查 Workflow 运行，使用 `GET /api/v1/workflows/<id>/runs` 和 `GET /api/v1/workflows/<id>/runs/<run_id>`，并核对每个运行的步骤。这些读取需要 `workflow:List` 和 `workflow:Get`。v0.2.1 的取消端点 `POST /api/v1/workflows/<id>/runs/<run_id>/cancel` 需要 `workflow:Trigger`。保持旧 Operator 可用，直到现有 Workflow 运行达到已确认终态或取消完成：旧 Operator 推进已有运行时不会检查任务 Job 的 `spec.suspend`。

如果无法单独隔离经 Admin API 提交的客户端，在完成上述 API 操作后，保存 Admin API 规格和副本数，再停止其入口。原生 CR 提交者必须另行阻止；无法做到时，应停止升级。保持 Operator 运行以完成排空。Admin API 停止后，通过只读数据库、CR 和物理工作负载检查重新核对并持续维护完整的运行与 Workflow 清单；后续观测不得依赖已停止的 HTTP 接口。

旧 ScheduledJob 调度器在挂起后会先于 `repairOpenRuns` 返回；旧 Check 循环暂停后也可能不会修复已接受但尚未发布的工作。如果仍存在任何已接受但尚未发布或其他状态未知的工作，应停止升级，保留收据、台账、CR 和物理证据。一段时间无活动和挂起本身都不能证明已排空。确认清单中的工作均已排空后，再[停止所有旧写入方](#stop-the-writers)并执行最终复查。

v0.2.1 的台账和绑定 Attempt 已进入终态后，JobRun CR 仍可能暂时保留活动阶段。保持旧 Operator 可用，结合台账和物理工作负载检查其正常状态协调结果。不要手工将 CR 标记为终态以满足排空检查。

v0.2.1 暴露 Workflow 的 `schedule` 和 `suspend` 字段，但没有 Workflow cron 调度器。候选版本能够调度这些 Workflow。候选版本验证完成前，应保持其 CR 挂起；启用此前未生效的调度需要明确审查，且属于行为变更。

### 保留的执行证据

对安装映射中的每个执行命名空间运行以下命令，检查保留的证据 Pod。

```bash
(
  set -e
  printf '%s' 'Mapped execution namespace: ' >&2
  IFS= read -r EXECUTION_NAMESPACE || exit 1
  kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    get pods -n "${EXECUTION_NAMESPACE:?Enter the execution namespace}" \
    -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.metadata.finalizers}{"\n"}{end}'
) </dev/tty
```

任何尚未完成的 `orbitjob.io/termination-evidence` 义务都需要兼容 Operator 和 PostgreSQL 持续可用，直到证据提交且 Operator 释放其自身终结器。不要强制删除保留 Pod、清除终结器，或仅凭 API 对象缺失释放 Forbid 并发槽。

## 停止旧写入方并备份

### 停止写入方

停止组件前，保存实际的组件规格和副本数。暂停可以重新创建旧工作负载或调整其副本数的外部协调器。完成核对或记录所有正在处理的已检查定义保存操作，包括结果未知的保存操作。Admin API 提交对应的 Kubernetes 请求后，准入 Webhook 仍可更新定义操作。保留 Webhook 配置，使后端不可用时继续拒绝写入。

对于使用标准 Deployment 名称的安装，停止 Admin API、Scheduler、Operator，以及已安装的准入组件。确认这些组件的旧 Pod 均已退出。

```bash
(
  set -e
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}"
    -n "${RELEASE_NAMESPACE:?Select the release namespace first}")
  admission=$("${kube[@]}" get deployment orbitjob-admission --ignore-not-found -o name)
  deployments=(deployment/orbitjob-admin-api deployment/orbitjob-scheduler deployment/orbitjob-operator)
  if [[ -n $admission ]]; then
    deployments+=("$admission")
  fi
  verify_upgrade_target || exit 1
  "${kube[@]}" scale "${deployments[@]}" --replicas=0
  selector='app.kubernetes.io/name in (orbitjob-admin-api,orbitjob-scheduler,orbitjob-operator,orbitjob-admission)'
  "${kube[@]}" wait --for=delete pod -l "$selector" --timeout=5m
  remaining=$("${kube[@]}" get pods -l "$selector" -o name)
  [[ -z $remaining ]] || { printf 'Writer Pods remain:\n%s\n' "$remaining" >&2; exit 1; }
)
```

恢复服务时，使用维护前记录的实际副本数。停止写入后，重新核对执行台账、实际运行的工作负载和已记录的定义保存结果。如果存在迟到或未解决的工作，保持提交暂停，迁移前先查明原因。

已安装发行版包含日志采集器时，应保持归档可用，直到采集器发送完待处理数据。
检查偏移量、排队数据块和最后几次执行的归档输出。仅凭就绪状态无法确认队列为空。
记录每个采集器所在的节点和状态目录。采集器使用临时存储时，先确认归档已保留
所需的全部输出，因为删除 Pod 会一并移除其本地存储。

暂停可能在维护期间重新创建采集器的外部协调器。确认排空后，如果此发行版拥有
标准采集器 DaemonSet，请使用 `jq` 执行以下命令。命令先将当前清单保存到
已有备份目录，再使用 Kubernetes UID 和资源版本作为前置条件执行前台删除。
此操作仅删除 DaemonSet 及其依赖的 Pod。保留归档 PVC 和节点状态目录。

```bash
(
  set -e
  set -o pipefail
  umask 077
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}"
    -n "${RELEASE_NAMESPACE:?Select the release namespace first}")
  collector=orbitjob-log-collector
  manifest=$("${kube[@]}" get daemonset "$collector" -o json) || exit 1
  uid=$(jq -er --arg release "${RELEASE_NAME:?Select the release first}" \
    --arg namespace "$RELEASE_NAMESPACE" '
      select(.metadata.annotations["meta.helm.sh/release-name"] == $release and
             .metadata.annotations["meta.helm.sh/release-namespace"] == $namespace)
      | .metadata.uid | strings | select(length > 0)
    ' <<< "$manifest") || exit 1
  version=$(jq -er '.metadata.resourceVersion | strings | select(length > 0)' <<< "$manifest") || exit 1
  printf 'Collector: %s/%s; UID: %s; cluster: %s\n' \
    "$RELEASE_NAMESPACE" "$collector" "$uid" "$KUBE_CONTEXT" >&2
  printf '%s' 'After verifying the flush and storage paths, type "stop collector": ' >&2
  IFS= read -r CONFIRM || exit 1
  [[ $CONFIRM == 'stop collector' ]] || exit 1
  verify_upgrade_target || exit 1
  saved=$(mktemp "${BACKUP_DIR:?Create the backup directory first}/collector-daemonset.XXXXXXXX") || exit 1
  printf '%s\n' "$manifest" > "$saved" || exit 1
  printf 'Saved previous collector manifest to %s\n' "$saved"
  jq -n --arg uid "$uid" --arg version "$version" '{
      apiVersion: "v1", kind: "DeleteOptions", propagationPolicy: "Foreground",
      preconditions: {uid: $uid, resourceVersion: $version}
    }' |
    "${kube[@]}" delete --raw "/apis/apps/v1/namespaces/$RELEASE_NAMESPACE/daemonsets/$collector" -f - >/dev/null || exit 1
  "${kube[@]}" wait --for=delete "daemonset/$collector" --timeout=5m || exit 1
  remaining=$("${kube[@]}" get pods -l "app.kubernetes.io/name=$collector" -o name) || exit 1
  [[ -z $remaining ]] || { printf 'Collector Pods remain:\n%s\n' "$remaining" >&2; exit 1; }
) </dev/tty
```

如果删除操作被拒绝或超时，请在继续前检查当前所有权、DaemonSet 及剩余 Pod。在 pre-upgrade Hook 执行期间保持旧采集器不存在。采集器停止后，先运行 `verify_upgrade_target`，再停止归档。确认归档 Pod 已退出，并保持 PostgreSQL 可用以执行协调备份。迁移前，将各宿主机承载的采集器目录作为整体复制到独立目标位置。对于未包含这两个组件的 v0.2.1，或禁用了任一组件的安装环境，请记录缺失的组件并备份实际存储。检查候选版本新增的采集器或归档所需的存储及容量。

### 备份已排空的安装

在已有备份目录中[转储 PostgreSQL](backup-and-recovery.md#back-up-postgresql)，复制安装中存在的归档与采集器存储，并在模式变更前验证协调后的备份。

## 应用 CRD 并升级

普通升级期间，Helm 不会更新 Chart 的 `crds/` 目录中的 CRD。执行此步骤前请审查 CRD 变更，其兼容性属于维护范围。在旧发布方停止且备份已验证后，应用[候选预检](#validate-the-candidate-crds)中保存的 CRD 文件。

```bash
verify_upgrade_target &&
  test -s "${CANDIDATE_MANIFEST:?Render the candidate first}" &&
  test -s "${CANDIDATE_CRDS:?Validate the candidate CRDs first}" &&
  kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" apply -f "$CANDIDATE_CRDS"
```

CRD 应用成功后，沿用同一发行版命名空间、Secret、迁移输入通道和已审查的 values 文件运行升级。

```bash
verify_upgrade_target &&
  test -s "${CANDIDATE_MANIFEST:?Render the candidate first}" &&
  test -s "${CANDIDATE_CRDS:?Validate the candidate CRDs first}" &&
  test -s "${CANDIDATE_MIGRATION_LEDGER:?Validate the candidate database migrations first}" &&
  test -s "${CANDIDATE_MIGRATION_MANIFEST:?Validate the candidate database migrations first}" &&
  helm upgrade "${RELEASE_NAME:?Select the existing release first}" "${CANDIDATE_CHART:?Select the candidate chart first}" \
    --kube-context "${KUBE_CONTEXT:?Select the installation context first}" \
    --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" \
    --reset-values "${CANDIDATE_HELM_VALUES[@]}" \
    --wait --wait-for-jobs --timeout 10m
```

钩子成功后，Helm 应用候选版本的清单。候选版本启用采集时，Helm 会重新创建 Chart
管理的 DaemonSet。此前删除了采集器时，将新 UID 与保存的清单核对，确认两者不同。
检查滚动发布状态，确认 `desiredNumberScheduled` 大于零，且 `numberReady` 与其相等。
确认 Pod 使用预期节点路径，且新采集的输出已写入归档。启动期间应保持来源控制暂停、旧版 CR 挂起、Check 定义暂停，并继续阻止提交客户端。如果需要逐组件手动启动，应在使用 Helm 前准备并审查清单转换，使相关工作负载保持停止；Chart 没有通用副本保持设置。

任何钩子失败后都应保持提交暂停。重试前检查完整迁移台账。此前迁移可能已经提交。保留原始 Helm ConfigMap 字节表示。绝不能通过编辑台账或历史 SQL 绕过校验和失败。

### 建立候选版本执行控制记录

对于保留的 Job 和 Workflow，通过候选版本获授权的定义接口重新查明各自当前的活动修订 ID；Function 和 Check 使用保留的定义 ID。沿用上述租户范围。使用相应 ID 读取 `GET /api/v1/<kind>/<id>/execution-controls`。记录发起请求时选定的有效租户，保存响应返回的 `source_mode`、`source_uid`、`version`、两个暂停值、`actor` 和 `updated_at`，并记录缺失的审计字段。迁移 `0022` 不回填控制记录：没有行时，读取结果为版本 `0`，两个暂停值均为 `false`。这些值不能证明旧版 CR 或 Check 暂停由本次维护产生。

如果本次维护新增候选版本控制暂停，使用 `ManageExecution` 权限，按实际当前版本和两个预期暂停值执行 PATCH。将已确认响应与旧版维护记录分开保存。候选版本检查期间，继续保持旧版 CR、Check 定义和客户端的停止状态。候选版本控制的恢复只能依据本次维护自身已确认的写入，并遵循下述规则。

使用 `executionPolicyVersion: 1` 的 Workflow 要求每个引用 Job 的活动修订具有完整解析的执行策略版本 1 设置和不可变镜像摘要。保留的执行策略版本 0 Job 不会自动满足该要求。通过 [Job 编写流程](../tasks/manage-jobs.md)审查并发布符合要求的 Job，再从这类 Workflow 引用它们。

引用 Job 尚未就绪时，API 仍可能接受已投影 Workflow 的触发请求。其 WorkflowRun 可能以 `workflow_reference_not_ready` 保持 `Pending`，此时尚无执行台账记录或步骤。保留已接受的 WorkflowRun 收据，检查其条件和引用的 Job 版本；触发已接受本身不能证明父运行已获准入。

### Admin API 更新后验证 Console

等待 Admin API Deployment 完成更新。如果新旧副本在更新期间同时处理请求，一个副本返回的文档可能引用另一个副本没有的模块。

```bash
kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
  --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" \
  rollout status deployment/orbitjob-admin-api --timeout=5m
```

检查用户实际打开的同一 HTTPS 源。在没有缓存 Console 资源的浏览器中，记录 Network 面板并打开 Console。确认文档、入口模块及其引用的样式和预加载模块均返回 HTTP 200 及预期内容类型。使用已获授权的账户登录并打开一个加载其他模块的工作区路由。验证路由正确显示，且其模块通过同一源加载。

Admin API 对新的 Console 入口文档发送 `Cache-Control: no-store`，包括直接导航至工作区路由的情况。反向代理应保留该策略。采用哈希命名的静态资源仍可缓存。如果浏览器收到文档 HTTP 200 而入口模块 HTTP 404，请将请求的模块路径与当前 Admin 响应比较。如果反向代理保留了较早 HTML，请使其已缓存的 Console 文档失效或绕过缓存，再在用户实际访问的源上重复检查。新的缓存策略不会删除此前缓存的响应。

如果升级期间标签页保持打开，用户访问尚未打开的路由时可能请求旧模块。如果标签页显示 **Page unavailable**，记录 **Activity** 中待处理或结果未知的请求 ID 及回执。重新加载前，使用导航重新打开编辑器，保留仅存在于内存中的变更。选择 **Reload page**，并在同一浏览器标签页、活动会话及工作区中重新打开编辑器。编辑器可以恢复上一版本保存在该标签页中的草稿。重新加载无法恢复上一版本仅保存在内存中的输入。

较早的 Console 可能将普通重新加载标记为 **Reload and clear local
state**。重新加载会保留已有标签页存储，但清除内存中的 Activity。清除浏览器存储是独立操作，可能删除草稿及恢复记录。

## 验证并恢复提交

恢复正常提交前，必须满足以下所有条件：

1. 预期组件镜像正在运行，滚动发布检查成功，数据库迁移行与候选输入匹配，凭据保持一致。
2. 历史定义、Run 及 Attempt 身份、账户登录和保留输出仍可通过获准的接口访问。[Console 可通过用户实际使用的源访问](#verify-console-after-the-admin-api-rollout)。
3. 采集器存储与归档预算匹配真实容量；采集和读取能够在预期重启后继续工作。检查内部证书有效期。
4. 执行隔离清单完整且为最新状态，排空未留下未解决义务。应结合观测时间戳、采集成功状态和计数判断。不得汇总相加各副本快照。
5. 一个有意启用的测试来源能够验证、保存、投影、触发，并以正确身份和日志达到预期终态结果。检查幂等重放、取消，以及允许和拒绝的网络目标。
6. [监控](monitoring.md)目标和规则健康，且所有缺失监控器或证据来源均已查明。

只有来源 UID、控制版本和两个暂停值仍与最后一次已确认维护写入一致，才能恢复来源控制暂停状态。使用验证后的 CAS 版本和两个原始暂停值执行恢复。身份或版本变化、并发编辑或响应不明确时，需要审查。原本已暂停的来源应恢复为原始暂停状态。不要将旧版 CR 或 Check 暂停记录当作候选版本控制写入收据。

按审查结果，通过定义检查与保存 API 或获准的 Kubernetes 写入方式，单独恢复旧版 CR。将维护记录、当前 UID、`resourceVersion` 和相关 `spec` 与已确认挂起记录核对；计入已审查的候选版本投影变更，发现并发或无法解释的编辑时停止恢复。以当前已验证的 Kubernetes `resourceVersion` 为前提，仅恢复原始 `spec.suspend` 值。保留原本的挂起状态。对于 v0.2.1 未执行的 Workflow 调度，在解除挂起前完成明确的调度审查。

Check 定义应单独恢复，且仅当本次维护将其从活动改为暂停时才可恢复。确认租户、ID、创建时间、状态，以及完全一致的已确认定义版本，然后使用该版本和 `check:Resume` 调用 `POST /api/v1/checks/<id>/resume`。游标时间戳或旧审计操作者不能证明暂停由本次维护产生。

在安装维护记录中记录实际候选版本、环境、检查和剩余限制。升级证据适用于记录的版本和配置。生产吞吐量与高可用性需要单独验证。

## 从失败升级恢复

保持提交暂停，并保留失败 Hook、应用日志及数据。收集[安装环境快照](troubleshooting.md#collect-an-installation-snapshot)，在决定恢复方案前记录准确命名空间、发行名称、修订版本及状态。如果 Helm 客户端断开连接，请使用[发行修订版本检查](../setup/installation.md#reopen-the-installation-instructions)将最新修订版本和预期变更比较。对于 pending 状态的修订版本，重试前应确定其 Helm 操作是否仍在运行。优先选择能够保留已记录 Schema 和执行事实的兼容修正版本。只有旧二进制仍遵循新的数据库、资源地址及执行契约时，才可以安全恢复旧 Deployment 规格。

### 决定回滚前审查保留的修订版本

在维护窗口前开始此项审核。记录当前修订版本、拟定升级及考虑用于恢复的准确较早修订版本。将较早修订版本存储的镜像引用及配置与目标恢复点比较。相同的 Chart 和应用版本仍可能对应采用不同镜像及迁移输入的修订版本。

尝试变更后，使用新的当前数据库台账只读导出来重复审核。使用[验证候选数据库迁移](#validate-candidate-database-migrations)中的 CSV 查询及连接说明。将 `ROLLBACK_LEDGER` 设置为该导出文件，将 `ROLLBACK_TARGET_REVISION` 设置为从 `helm history` 选择的、较早且曾部署过的修订版本。使用候选迁移审核中验证过的 `ORBITJOB_MIGRATION_CHECKER` 二进制文件，或将其设置为包含 `check-migrations` 的已验证工具。

已安装 OrbitJob 修订版本的迁移 ConfigMap 与其 Helm Hook 一同存储。常规存储清单有助于审核已部署资源。以下只读检查提取历史迁移 Job 在 `/migrations` 挂载的 ConfigMap，再将其字节内容及名称与当前台账比较。将私有目录与维护记录一并保留。保留的清单可能包含 Secret。

```bash
unset ROLLBACK_REVIEW_DIR
if ROLLBACK_REVIEW_DIR=$(mktemp -d "${TMPDIR:-/tmp}/orbitjob-rollback-review.XXXXXXXX") && (
  set -euo pipefail
  umask 077
  ns=${RELEASE_NAMESPACE:?Select the installed release namespace first}
  name=${RELEASE_NAME:?Select the installed release first}
  ctx=${KUBE_CONTEXT:?Select the installation context first}
  target=${ROLLBACK_TARGET_REVISION:?Select the earlier deployed revision from Helm history}
  [[ $target =~ ^[1-9][0-9]*$ ]] || { printf '%s\n' 'Enter an explicit positive revision.' >&2; exit 1; }
  helm_release=("$name" --kube-context "$ctx" --namespace "$ns")
  kube=(kubectl --context "$ctx" --namespace "$ns" --request-timeout=10s)
  helm get metadata "${helm_release[@]}" -o json > "$ROLLBACK_REVIEW_DIR/current.json"
  helm get metadata "${helm_release[@]}" --revision "$target" -o json > "$ROLLBACK_REVIEW_DIR/target.json"
  python3 - "$ROLLBACK_REVIEW_DIR" "$ns" "$name" "$target" <<'PY'
import json
from pathlib import Path
import sys

directory, namespace, name, revision = sys.argv[1:]
current = json.loads((Path(directory) / "current.json").read_text())
target = json.loads((Path(directory) / "target.json").read_text())
if (any(record.get("name") != name or record.get("namespace") != namespace for record in (current, target))
        or target.get("revision") != int(revision) or target["revision"] >= current["revision"]
        or target.get("status") not in ("deployed", "superseded")):
    raise SystemExit("Cannot verify the selected earlier deployment from retained Helm history.")
for label, record in (("Latest", current), ("Review target", target)):
    print(f"{label} {namespace}/{name} revision {record['revision']}: {record['status']}, chart {record['version']}, app {record['appVersion']}.")
PY
  helm get manifest "${helm_release[@]}" --revision "$target" > "$ROLLBACK_REVIEW_DIR/target-manifest.yaml"
  helm get hooks "${helm_release[@]}" --revision "$target" |
    "${kube[@]}" create --dry-run=client --validate=false -f - -o json |
    python3 -c '
import json
import sys

objects = []
remaining = sys.stdin.read().lstrip()
decoder = json.JSONDecoder()
while remaining:
    obj, end = decoder.raw_decode(remaining)
    objects.append(obj)
    remaining = remaining[end:].lstrip()
jobs = []
for job in objects:
    if job["kind"] != "Job":
        continue
    spec = job["spec"]["template"]["spec"]
    mounts = {mount["name"] for container in spec["containers"] for mount in container.get("volumeMounts", [])
              if mount["mountPath"] == "/migrations" and not (mount.get("subPath") or mount.get("subPathExpr"))}
    for volume in spec.get("volumes", []):
        source = volume.get("configMap", {})
        if volume["name"] in mounts and source.get("name") and not source.get("items"):
            jobs.append((job["metadata"]["name"], source["name"]))
if len(jobs) != 1:
    raise SystemExit("The retained hooks did not identify a single whole migration ConfigMap mount.")
job_name, source_name = jobs[0]
configs = [obj for obj in objects if obj["kind"] == "ConfigMap" and obj["metadata"]["name"] == source_name]
if len(configs) != 1 or not configs[0].get("data"):
    raise SystemExit("The migration ConfigMap mounted by the historical Job is unavailable.")
print(f"Historical migration hook {job_name} mounts {source_name}.", file=sys.stderr)
json.dump(configs[0], sys.stdout)
' > "$ROLLBACK_REVIEW_DIR/target-migrations.json"
  "${ORBITJOB_MIGRATION_CHECKER:?Select the verified checker}" check-migrations \
    --ledger "${ROLLBACK_LEDGER:?Export the current migration ledger first}" \
    --manifest "$ROLLBACK_REVIEW_DIR/target-migrations.json"
); then
  printf 'Read-only revision review: %s\n' "$ROLLBACK_REVIEW_DIR"
else
  printf '%s\n' 'Stop the rollback review until the target revision and the current migration ledger can be verified.' >&2
  false
fi
```

| 证据 | 决策 |
|---|---|
| 较早修订版本或其 Hook 不可用，或者某项已应用迁移缺失或字节内容不同 | 停止于只读审核。变更失败后保持写入方暂停。选择兼容的修正版本或审核协调恢复方案。 |
| 较早修订版本匹配全部已应用迁移，且无待执行迁移 | 将匹配结果记录为迁移文件证据。批准变更前，将较早的二进制与当前 Schema、API 版本及执行契约比较。 |
| 较早修订版本显示待执行 SQL，或最新 Helm 操作仍处于 pending 状态 | 应用任何较早修订版本前，先解决已记录状态。保留历史、当前台账及失败 Hook 的证据。 |
| 资源变更仍需要验证 | 在审查资源的所有权及输入后，对该资源执行有针对性的 Kubernetes 服务端 dry run。将结果作为 API 准入证据。 |

Helm 修订历史记录的是发行，不能撤销先前已提交的 SQL，也不能重建缺失的迁移归档。数据库、归档、采集器及执行证据应与所选恢复边界保持一致。

### 从协调备份恢复数据

需要恢复数据时，停止所有写入方，并恢复协调一致的备份，包含数据库和备份边界上存在的归档或采集器状态。条件允许时，先在隔离环境中验证。不要将旧偏移量数据库与较新采集器数据块组合，不要移除不确定性事实，也不要独立于审计历史回滚账户。参见[备份与恢复](backup-and-recovery.md)。

## 续期内部 TLS 证书

在服务器或客户端证书到期前执行续期。Chart 生成的这些证书有效期为 365 天。使用升级准备阶段选中的安装环境及审核过的配置值。记录 Admission 服务证书，以及归档服务端、读取方及采集器证书的到期日期。使用提供的监控组件时，已加载的 Admission 服务证书剩余有效期少于 30 天将触发 `OrbitJobAdmissionCertificateExpiring` 告警。

### 检查 Admission 公开证书

使用已经验证的 `KUBE_CONTEXT` 和 `RELEASE_NAMESPACE`。列出 Admission Service 对应的 Ready Pod 及目标端口。Chart 使用 Service 端口 443 和 Pod 端口 8443。

```bash
kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
  -n "${RELEASE_NAMESPACE:?Select the release namespace first}" \
  get endpointslices -l kubernetes.io/service-name=orbitjob-admission \
  -o 'jsonpath={range .items[*]}{.ports[?(@.name=="admission")].port}{"\t"}{range .endpoints[*]}{.targetRef.name}{"="}{.conditions.ready}{" "}{end}{"\n"}{end}'
```

在选择同一安装环境的单独终端中，将 `ADMISSION_POD` 设置为一个 Ready 端点。在检查该 Pod 时保持此端口转发运行。对每个 Ready 端点重复执行；复用本地端口前关闭上一次端口转发。

```bash
kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
  -n "${RELEASE_NAMESPACE:?Select the release namespace first}" \
  port-forward --address 127.0.0.1 "pod/${ADMISSION_POD:?Select a Ready admission Pod}" \
  "${ADMISSION_LOCAL_PORT:-18443}:8443"
```

在检查终端使用 Bash、Python 3 及支持主机名验证的 OpenSSL。命令从所选 Webhook 读取公开 CA，并且仅从本地 TLS 流读取服务证书。如果改变了转发端口，请使用与端口转发相同的 `ADMISSION_LOCAL_PORT`。

```bash
(
  set -euo pipefail
  umask 077
  public_files=$(mktemp -d "${TMPDIR:-/tmp}/orbitjob-admission.XXXXXXXX")
  ca="$public_files/webhook-ca.pem"
  leaf="$public_files/serving.pem"
  trap 'rm -f -- "$ca" "$leaf"; rmdir -- "$public_files"' EXIT
  namespace=${RELEASE_NAMESPACE:?Select the release namespace first}
  hostname="orbitjob-admission.$namespace.svc"
  kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" \
    get validatingwebhookconfiguration "orbitjob-definitions-$namespace" -o json |
    python3 -c '
import base64
import json
import sys

namespace = sys.argv[1]
webhooks = json.load(sys.stdin)["webhooks"]
entries = [item["clientConfig"] for item in webhooks
           if item["name"] == "definitions." + namespace + ".orbitjob.io"]
if len(entries) != 1:
    raise SystemExit("The expected Admission webhook was not found.")
service = entries[0].get("service", {})
if service.get("namespace") != namespace or service.get("name") != "orbitjob-admission" or service.get("port", 443) != 443:
    raise SystemExit("The webhook does not target the expected Admission Service.")
sys.stdout.buffer.write(base64.b64decode(entries[0]["caBundle"], validate=True))
' "$namespace" > "$ca"
  printf 'Webhook trust root\n'
  openssl x509 -in "$ca" -noout -subject -enddate -fingerprint -sha256
  verified=false
  if openssl s_client -connect "127.0.0.1:${ADMISSION_LOCAL_PORT:-18443}" \
    -servername "$hostname" -verify_hostname "$hostname" \
    -verify_return_error -CAfile "$ca" -showcerts </dev/null |
    awk '/-----BEGIN CERTIFICATE-----/ && !found { copy=1 }
         copy { print }
         /-----END CERTIFICATE-----/ && copy { copy=0; found=1 }' > "$leaf"; then
    verified=true
  fi
  if [[ -s $leaf ]]; then
    printf 'Serving certificate for %s\n' "$hostname"
    openssl x509 -in "$leaf" -noout -subject -issuer -enddate -fingerprint -sha256
  fi
  if [[ $verified != true || ! -s $leaf ]]; then
    printf 'Admission TLS was not verified. Review the certificate and connection error.\n' >&2
    exit 1
  fi
  openssl verify -purpose sslserver -verify_hostname "$hostname" -trusted "$ca" "$leaf" >/dev/null
  printf 'Admission TLS verified against the webhook trust root.\n'
)
```

规划续期时比较到期日期。较早 Chart 生成的 Admission CA 及服务证书使用相同的主题名称。部分 OpenSSL 版本会将其报告为自签名证书。将此结果视为尚未验证的诊断结果，并通过下方获准的操作检查 Kubernetes Admission。公开证书检查覆盖与所选 Pod 的身份及信任关系；Kubernetes 检查则覆盖 API Server 的访问路径及准入判定。

### 轮换并验证内部证书

在暂停提交且备份已验证的维护窗口中操作。对于 Admission，在候选配置值中将 `admission.tls.rotation` 设置为本次续期的新标识符。再次使用该标识符进行升级时，Chart 复用生成的同组证书。API Server 信任包与 Admission 副本切换期间，Webhook 配置保持失败关闭。再次开放提交之前，检查各副本均 Ready，对每个端点重复公开证书检查，并通过通常使用的 API 验证一次获准的定义写入操作。

续期日志归档证书时，按写入方切换流程排空采集器并停止归档。保留归档 PVC 和每个采集器的状态目录。在一次 Helm 升级中设置 `logs.tls.rotate: true`。Chart 签发归档 TLS 证书组，并滚动更新归档、Admin API 和采集器以加载证书。下次升级前，从已保存的 values 中移除此设置或将其设为 `false`。验证一次受控执行的输出由采集器送入归档，且获授权的读取方能通过 Admin API 读取该输出。重新检查证书到期时间，任一读写检查失败时保持提交暂停。

## 卸载需要保留的安装

遵循协调的[备份流程](backup-and-recovery.md)，先导出运行中的配置。完成暂停提交、排空和证据终结器检查，停止写入方并验证备份后，再执行卸载。

运行下列命令前，先用 `helm get manifest` 查看目标发行版的存储清单。逐一确认清单中的 `Namespace` 带有 `helm.sh/resource-policy: keep` 注解。旧版 Chart 可能管理没有该注解的执行命名空间。如果缺少注解，暂停卸载并保留发行版，先通过保留同名命名空间的升级记录该策略。对保留安装执行操作前，先用相同 Helm 版本在可丢弃安装中验证这一行为。仅在运行中的命名空间对象添加注解，不会更新 Helm 存储的清单。

```bash
helm uninstall --kube-context "${KUBE_CONTEXT:?Select the installation context first}" \
  --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}" \
  -- "${RELEASE_NAME:?Select the existing release first}"
```

检查剩余 PVC、Secret、CRD、工作负载 CR 和采集器目录。Helm 卸载不是完整数据擦除流程，也不能证明所有物理工作负载已停止。仅在安装所有者明确作出保留决策后，才可删除保留数据。不要通过删除共享命名空间清理 OrbitJob 资源。
