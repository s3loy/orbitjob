# 选择镜像仓库镜像站

镜像站配置将上游镜像仓库映射到提供相同仓库路径的 HTTPS 端点。
无法从上游拉取镜像，或节点使用内部镜像站时，可提供此配置。Kubernetes 中的镜像引用保持不变。
对于按摘要固定的镜像，应使用能够提供原始摘要的镜像站。

根据[渲染后的镜像清单](../setup/installation.md#verify-image-access)，确定已安装集群中哪些上游主机需要配置访问路径。日志采集器的上游仓库独立于 OrbitJob 组件镜像仓库。

## 开始前

- 在所选源码检出目录使用 Bash 和 Python 3.10 或更高版本。创建配置还需要用户配置目录的写入权限。
- 准备能提供所需仓库路径和摘要的 HTTPS 镜像站。修改运行时路由前，检查镜像站的访问策略和节点凭据。
- 开发安装需要准备本地 Docker、kind 和 Helm 工具。自行管理节点时，取得当前生效的 containerd hosts 目录的管理权限，并与管理该目录的其他工具协调变更。

## 创建配置

在源码检出目录的交互式终端中执行以下命令。按提示输入一个上游镜像仓库及其镜像站。
命令会验证配置，并将其保存在用户配置目录下的 OrbitJob 子目录中，已有配置会保留。

成功后，终端会输出已保存配置的路径。保留该文件，供下文的开发环境或节点流程使用。

```bash
(
  set -eu
  umask 077
  profile_dir="${XDG_CONFIG_HOME:-$HOME/.config}/orbitjob"
  profile="$profile_dir/image-sources.json"
  if [ -e "$profile" ] || [ -L "$profile" ]; then
    printf 'Profile already exists at %s. Edit that file to change its mirrors.\n' "$profile" >&2
    exit 1
  fi

  printf 'Upstream registry [docker.io]: ' >/dev/tty
  IFS= read -r registry </dev/tty
  printf 'Mirror HTTPS origin without credentials: ' >/dev/tty
  IFS= read -r mirror </dev/tty
  printf 'Image for a new kind cluster (Enter to omit): ' >/dev/tty
  IFS= read -r node_image </dev/tty

  mkdir -p "$profile_dir"
  draft=$(mktemp "$profile_dir/.image-sources.XXXXXXXX")
  trap 'rm -f "$draft"' EXIT
  python3 - "${registry:-docker.io}" "$mirror" "$node_image" >"$draft" <<'PY'
import json
import sys

registry, mirror, node_image = sys.argv[1:]
profile = {"mirrors": {registry: mirror}}
if node_image:
    profile["kindNodeImage"] = node_image
print(json.dumps(profile, indent=2))
PY
  python3 scripts/registry_mirrors.py --profile "$draft" node-image >/dev/null
  python3 -c 'import os, sys; os.link(sys.argv[1], sys.argv[2])' "$draft" "$profile"
  printf 'Saved registry mirror profile at %s\n' "$profile"
)
```

打开保存的 JSON 文件，为每个需要重定向的上游仓库在 `mirrors` 对象中添加单独条目。
键使用小写仓库名，不含端口。HTTPS 源地址应使用完全限定的镜像站主机名，或包含端口。
访问时沿用镜像仓库和节点的身份验证设置。Docker Hub 镜像站覆盖 `docker.io`
条目，包括 `busybox` 等短名称。未映射的仓库仍使用原有拉取路径。

`kindNodeImage` 指定新 kind 集群的节点镜像。如果新集群需要通过镜像站访问 Docker Hub，
请填写已安装 kind 版本推荐的节点镜像。已知摘要时使用摘要。生产节点可以省略此设置。

## 启动或验证开发安装

核对[本地开发前提](../local-deployment.md#prerequisites)。
新建可丢弃安装时，在源码检出目录运行快速启动。对于需要保留的安装，变更 Chart 或启动写入方前先按[升级流程](upgrading.md)操作。如果配置保存在其他位置，先将
`ORBITJOB_REGISTRY_MIRRORS` 指向该文件，再运行命令。

```bash
(
  set -eu
  profile="${ORBITJOB_REGISTRY_MIRRORS:-${XDG_CONFIG_HOME:-$HOME/.config}/orbitjob/image-sources.json}"
  python3 scripts/registry_mirrors.py --profile "$profile" node-image >/dev/null
  ORBITJOB_REGISTRY_MIRRORS="$profile" bash scripts/quickstart.sh
)
```

配置映射了相应仓库时，Go、Node 构建镜像及 Dockerfile 前端通过镜像站下载。
PostgreSQL 和采集器镜像在其仓库被映射时，通过所选 kind 节点的仓库配置拉取。
新建 kind 集群时，OrbitJob 会将 `.runtime/kind-registry-mirrors/` 下的一个目录挂载到各节点，使 CRI 在集群引导期间即可读取配置。集群存续期间应保留该目录，删除集群后可以清理对应的挂载目录。
对于需要保留的开发集群，其 containerd 必须已经读取受支持的仓库配置目录。

### 移除开发环境镜像站路由

运行下方命令，可以移除现有开发集群中之前由 OrbitJob 配置的镜像仓库路由。

```bash
(
  set -eu
  reset_profile=$(mktemp)
  trap 'rm -f "$reset_profile"' EXIT
  printf '%s\n' '{"mirrors":{}}' >"$reset_profile"
  ORBITJOB_REGISTRY_MIRRORS="$reset_profile" bash scripts/registry-mirror-kind.sh apply orbitjob-dev
)
```

### 验证隔离安装

如需验收已安装的 Console，使用固定验收集群及私有 kubeconfig。
如果 kubeconfig 已存在，命令会停止。后续验收步骤沿用同一终端。

```bash
export ORBITJOB_REGISTRY_MIRRORS="${ORBITJOB_REGISTRY_MIRRORS:-${XDG_CONFIG_HOME:-$HOME/.config}/orbitjob/image-sources.json}"
export KUBECONFIG="$PWD/.runtime/console-kind/kubeconfig"
(
  set -eu
  umask 077
  python3 scripts/registry_mirrors.py --profile "$ORBITJOB_REGISTRY_MIRRORS" node-image >/dev/null
  if [ -e "$KUBECONFIG" ] || [ -L "$KUBECONFIG" ]; then
    printf 'Kubeconfig already exists at %s. Inspect the existing verification cluster first.\n' "$KUBECONFIG" >&2
    exit 1
  fi
  mkdir -p "$(dirname "$KUBECONFIG")"
  bash scripts/registry-mirror-kind.sh create orbitjob-console-e2e \
    --kubeconfig "$KUBECONFIG" --wait 5m
  KIND_CLUSTER_NAME=orbitjob-console-e2e make kind-verify TAG=dev
)
```

继续按[隔离安装指南](../local-deployment.md#isolated-installation-and-console-checks)授权测试数据，
并执行已安装的 Console 验收流程。此配置仅用于拉取 OCI 镜像。
Go、npm 和操作系统包管理器各自使用其配置的下载源。

## 切换自管 containerd 节点

运行节点工具需要 Python 3.10 或更高版本，以及对 containerd 实际使用的 hosts 目录的写入权限。
检查节点当前的 CRI 配置，确认 containerd 读取哪个目录。使用预构建或外部管理的节点镜像时，
可能需要通过节点供应系统启用相关设置。

先在一个节点上操作。在已审查的源码检出目录中，按提示输入实际使用的 hosts 目录。
命令使用已保存的配置，或使用 `ORBITJOB_REGISTRY_MIRRORS` 指定的文件。

```bash
(
  set -eu
  profile="${ORBITJOB_REGISTRY_MIRRORS:-${XDG_CONFIG_HOME:-$HOME/.config}/orbitjob/image-sources.json}"
  python3 scripts/registry_mirrors.py --profile "$profile" node-image >/dev/null
  printf 'Active absolute containerd hosts directory: ' >/dev/tty
  IFS= read -r hosts_dir </dev/tty
  if [ "${hosts_dir#/}" = "$hosts_dir" ] || [ ! -d "$hosts_dir" ]; then
    printf 'Enter an existing absolute containerd hosts directory.\n' >&2
    exit 1
  fi
  sudo python3 scripts/registry-mirror-node.py apply \
    --hosts-dir "$hosts_dir" --profile "$profile"
  sudo python3 scripts/registry-mirror-node.py status --hosts-dir "$hosts_dir"
)
```

## 离线变更前检查本地镜像

如果变更依赖节点本地存储中已有的镜像，请执行此项检查。先准备经过审核的候选清单，明确目标集群。使用该安装环境的上下文，列出 Linux 节点及其污点。检查渲染出的 Deployment、StatefulSet、Hook Job 和 DaemonSet 的调度位置。纳入每个能够运行相应 Pod 的节点，包括 DaemonSet 可以通过容忍污点使用的控制平面节点。如果各组件的节点选择器、亲和性、容忍或存储拓扑不同，应按镜像确定节点范围。

```bash
kubectl --context "${KUBE_CONTEXT:?Select the target context first}" get nodes \
  -o 'custom-columns=NAME:.metadata.name,OS:.status.nodeInfo.operatingSystem,ARCH:.status.nodeInfo.architecture,UNSCHEDULABLE:.spec.unschedulable,TAINTS:.spec.taints[*].key'
awk '$1 == "image:" { sub(/^"/, "", $2); sub(/"$/, "", $2); print $2 }' \
  "${RENDERED_MANIFEST:?Render the candidate first}" | LC_ALL=C sort -u
```

为每个符合调度条件的节点将渲染器给出的必需镜像引用保存到文本文件，每行一个完整仓库引用。保留渲染结果中的完整标签、摘要和仓库前缀。仅当多个节点能够运行完全相同的镜像集合时，才使用同一清单。记录每个符合条件的节点与镜像组合的检查结果。尤其应检查维护窗口开始后可能被调度到其他节点的 Hook 和副本。

在节点终端中，将 `NODE_NAME` 设置为该节点的 Kubernetes 名称，并将 `IMAGE_REFS_FILE` 设置为执行命令的机器上的引用清单。命令假定 `crictl` 能够访问该节点正在使用的 CRI 端点。如果从 kind 宿主机操作，将 `KIND_NODE_CONTAINER` 设置为对应的节点容器名称，再通过 Docker 运行同一命令块。两种方式都应使用节点自身的运行时端点。

```bash
(
  set -euo pipefail
  : "${NODE_NAME:?Select an eligible node first}" "${IMAGE_REFS_FILE:?Prepare the node image list first}"
  cri=(sudo crictl)
  if [[ -n ${KIND_NODE_CONTAINER:-} ]]; then
    [[ $KIND_NODE_CONTAINER == "$NODE_NAME" ]] || {
      printf '%s\n' 'Use the kind container name reported as the target Kubernetes node.' >&2
      exit 2
    }
    cri=(docker exec "$KIND_NODE_CONTAINER" crictl)
  fi
  errors=$(mktemp)
  trap 'rm -- "$errors"' EXIT
  checked=0 missing=0 unverified=0
  while IFS= read -r image || [[ -n $image ]]; do
    [[ -n $image ]] || continue
    checked=$((checked + 1))
    state=unverified
    if [[ $image =~ ^[[:alnum:]][^[:space:]@]*/[^[:space:]@]+(@sha256:[a-f0-9]{64})?$ ]]; then
      if result=$("${cri[@]}" inspecti --output json -- "$image" 2>"$errors"); then
        if printf '%s\n' "$result" | python3 -c '
import json
import sys

def repository_digest(reference):
    repository, separator, digest = reference.partition("@")
    if ":" in repository.rsplit("/", 1)[-1]:
        repository = repository.rsplit(":", 1)[0]
    return repository + separator + digest

expected = sys.argv[1]
try:
    status = json.load(sys.stdin)["status"]
    if "@" in expected:
        matches = any(repository_digest(ref) == repository_digest(expected)
                      for ref in status.get("repoDigests", []))
    else:
        matches = expected in status.get("repoTags", [])
except (ValueError, KeyError, TypeError, AttributeError):
    matches = False
raise SystemExit(0 if matches else 1)
' "$image"; then
          state=cached
        fi
      elif grep -Fq 'rpc error: code = NotFound' "$errors" ||
        { grep -Fq 'no such image ' "$errors" && grep -Fq -- "$image" "$errors"; }; then
        state=missing
      fi
    fi
    printf '%s\t%s\t%s\n' "$NODE_NAME" "$state" "$image"
    case $state in
      missing) missing=1 ;;
      unverified) unverified=1 ;;
    esac
  done < "$IMAGE_REFS_FILE"
  if (( checked == 0 || unverified )); then exit 2; fi
  if (( missing )); then exit 1; fi
)
```

`cached` 要求请求的准确引用能够通过节点自身的 CRI 解析。对于摘要引用，返回的摘要必须属于同一仓库。`missing` 表示 CRI 明确报告本地缓存缺失。`unverified` 表示命令无法确认缓存状态。使用该结果前，应检查节点访问权限、CRI 端点和渲染后的引用。退出码 `0` 表示该节点的全部请求引用均已解析；退出码 `1` 表示存在一项或多项缺失；退出码 `2` 表示证据不完整。

离线变更前，请补全所有符合条件节点上的缺失镜像。此项检查仅证明本地引用能够解析。还应通过实际拉取检查仓库交付能力，并独立验证容器实际启动情况。`IfNotPresent` 在本地缓存缺失后可能尝试拉取，`Always` 要求能够访问仓库，`Never` 则要求本地能够解析对应镜像。应结合各项缓存检查结果检查渲染出的拉取策略。

## 验证符合条件节点的镜像拉取

选择具有目标安装环境所用平台、运行时、仓库访问路径及凭据的验证节点。输入经过批准的完整仓库引用及其预期清单摘要。如果使用节点级镜像站，应填写上游仓库；如果显式指定内部仓库，则填写该仓库。将此次拉取与获准使用的仓库日志中相同仓库及摘要的请求对应起来。

```bash
(
  set -euo pipefail
  printf 'Approved image reference with its SHA-256 digest: ' >/dev/tty
  IFS= read -r image </dev/tty
  if ! printf '%s\n' "$image" | grep -Eq '^[^[:space:]@]+@sha256:[a-f0-9]{64}$'; then
    printf 'Enter a complete image reference ending in a SHA-256 digest.\n' >&2
    exit 1
  fi
  errors=$(mktemp)
  trap 'rm -- "$errors"' EXIT
  if sudo crictl inspecti "$image" >/dev/null 2>"$errors"; then
    printf '%s\n' 'This reference already resolves in the local image store. Use an uncached canary.' >&2
    exit 1
  elif ! grep -Fq 'rpc error: code = NotFound' "$errors" &&
    ! { grep -Fq 'no such image ' "$errors" && grep -Fq -- "$image" "$errors"; }; then
    printf '%s\n' 'The local cache state is unverified. Check node access and the CRI endpoint before pulling.' >&2
    exit 1
  fi
  sudo crictl pull "$image"
  sudo crictl inspecti --output json "$image" | python3 -c '
import json
import sys

def repository_digest(reference):
    repository, separator, digest = reference.partition("@")
    if ":" in repository.rsplit("/", 1)[-1]:
        repository = repository.rsplit(":", 1)[0]
    return repository + separator + digest

expected = repository_digest(sys.argv[1])
matches = [ref for ref in json.load(sys.stdin)["status"].get("repoDigests", [])
           if repository_digest(ref) == expected]
if not matches:
    raise SystemExit("CRI did not report the expected repository digest.")
print("\n".join(matches))
' "$image"
)
```

返回的摘要必须属于请求的仓库。仅在其他仓库下报告相同摘要，不能确认本次拉取引用。
首次检查必须明确报告缓存缺失。连接或权限错误不能证明验证节点没有缓存该镜像。

## 推广或恢复节点路由

验证首个节点后，通过集群的节点管理工具在其余目标节点上执行相同应用命令。
应用、查看状态和回滚应使用同一账户。如果已有工具管理实际生效的仓库配置，
应在分批部署前协调其设置。

使用回滚命令恢复节点上各仓库的原有配置。工具会恢复已保存的文件内容、所有者、所属组及权限。

```bash
(
  set -eu
  printf 'Active absolute containerd hosts directory: ' >/dev/tty
  IFS= read -r hosts_dir </dev/tty
  if [ "${hosts_dir#/}" = "$hosts_dir" ] || [ ! -d "$hosts_dir" ]; then
    printf 'Enter an existing absolute containerd hosts directory.\n' >&2
    exit 1
  fi
  sudo python3 scripts/registry-mirror-node.py rollback --hosts-dir "$hosts_dir"
)
```

Admin API 解析镜像标签与节点拉取镜像是独立操作。节点级镜像站不会配置 Admin 的仓库访问。保存经过检查的定义时，使用获准且按摘要固定的镜像可以省去标签解析；镜像仓库仍须经过批准。当前 Chart 没有扩展 Admin 镜像仓库策略的配置项。仓库需要额外配置时，应准备持续维护的部署定制。镜像要求见
[工作负载资源](../reference/workload-resources.md)。
