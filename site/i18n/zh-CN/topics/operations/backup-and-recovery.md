# 备份和恢复 OrbitJob

恢复 OrbitJob 时，需要使用同一维护窗口内备份的数据库、凭据和 Kubernetes 配置。启用了执行日志采集的安装还要备份归档，以及每个采集器的排队数据块和读取偏移量。恢复后的安装开始执行工作前，先查清原集群中的 Job 是否仍在运行。

Chart 不提供备份控制器。以下命令导出配置和 PostgreSQL 数据。另行选择适合存储系统的快照或复制工具，确保归档和采集器文件的内容、所有者和权限都能恢复。在隔离环境中用这些副本完成一次恢复，再将其用于实际故障恢复。

## 开始前

运维人员需要获得授权的数据库维护权限、Kubernetes 读写权限，以及所有归档卷和采集器卷的访问权限。备份目标应位于受保护集群和节点存储之外。采用适合 Secret、账户数据和原始工作负载输出的加密及访问控制。

定义所需恢复点、恢复窗口和原始工作负载核对计划。项目不为本流程设定恢复点目标（RPO）或恢复时间目标（RTO）。归档列表可读或快照请求成功，均不等于恢复已经测试。

按以下顺序备份安装环境：

1. 记录源安装环境、实时配置和存储位置。
2. 阻止提交，排空已接受的工作，再停止写入方。
3. 保存工作负载声明和执行证据，再复制 PostgreSQL、归档内容和各采集器停写后的状态。
4. 验证副本、记录校验和，将完整备份保存在源集群和节点存储之外。
5. 在隔离环境恢复并检查数据，再切换服务。

在同一 Bash 会话中运行备份命令。从升级流程进入本节时，沿用该 Bash 会话和已选定的发行版。独立执行备份时，打开新的 Bash 会话，输入现有安装的上下文、命名空间和发行版名称。输入独立存储上已有且受访问控制的目录的绝对路径。以下命令检查发行版，并输出新建私有目录的路径。

```bash
umask 077
unset BACKUP_DIR
if {
  { [[ -n ${KUBE_CONTEXT:-} && -n ${RELEASE_NAMESPACE:-} && -n ${RELEASE_NAME:-} ]] ||
    { kubectl config get-contexts &&
      printf '%s' 'Installation Kubernetes context: ' >&2 &&
      IFS= read -r KUBE_CONTEXT &&
      printf '%s' 'Release namespace: ' >&2 &&
      IFS= read -r RELEASE_NAMESPACE &&
      printf '%s' 'Helm release name: ' >&2 &&
      IFS= read -r RELEASE_NAME; }; } &&
    [[ -n $KUBE_CONTEXT && -n $RELEASE_NAMESPACE && -n $RELEASE_NAME ]] &&
    printf 'Selected Kubernetes context: %s\n' "$KUBE_CONTEXT" &&
    helm status --kube-context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" -- "$RELEASE_NAME" &&
    printf '%s' 'Absolute path of the protected backup storage directory: ' >&2 &&
    IFS= read -r BACKUP_ROOT &&
    [[ $BACKUP_ROOT == /* && -d $BACKUP_ROOT && -w $BACKUP_ROOT ]] &&
    BACKUP_DIR=$(mktemp -d "$BACKUP_ROOT/orbitjob-backup.XXXXXXXX")
} </dev/tty; then
  export KUBE_CONTEXT RELEASE_NAMESPACE RELEASE_NAME BACKUP_DIR
  printf 'Backup directory: %s\n' "$BACKUP_DIR"
else
  unset BACKUP_DIR KUBE_CONTEXT RELEASE_NAMESPACE RELEASE_NAME
  printf 'Backup preparation failed. Check the selected release and backup storage.\n' >&2
  false
fi
```

采集数据前，核对输出中的上下文、命名空间和发行版。与目标安装不符时，停止操作并重新选择目标。导出和转储命令在首次出错时停止，并拒绝覆盖已有输出。导出失败后，将部分文件与已验证的备份分开保存。重试时创建新的备份目录。

如果安装环境已经暂停或停止，将经过验证的维护前配置和维护记录复制到新目录。恢复服务时，使用这些已保存的副本数和暂停值。

## 记录源安装环境

导出前记录所选发行。使用准备备份时的同一 Bash 会话。以下命令读取源集群中 `kube-system` 命名空间的 UID 及所选 Helm 发行的元数据。此引用可区分复用相同上下文别名、命名空间、发行名称或修订版本的不同安装环境。

```bash
(
  set -eCuo pipefail
  cd -- "${BACKUP_DIR:?Create a new backup directory first}"
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}")
  release=("${RELEASE_NAME:?Select the release name first}" --kube-context "$KUBE_CONTEXT"
    --namespace "${RELEASE_NAMESPACE:?Select the release namespace first}")
  cluster_uid=$("${kube[@]}" get namespace kube-system -o jsonpath='{.metadata.uid}')
  source_ref=$(helm get metadata "${release[@]}" --output json |
    python3 -c '
import json
import sys

cluster, namespace, name = sys.argv[1:]
metadata = json.load(sys.stdin)
revision = metadata.get("revision")
chart_version = metadata.get("version")
if (not cluster or metadata.get("namespace") != namespace or metadata.get("name") != name
        or type(revision) is not int or revision < 1
        or not isinstance(chart_version, str) or not chart_version):
    raise SystemExit("Kubernetes and Helm did not identify the selected source installation.")
print(f"{cluster} {namespace}/{name} revision={revision} chart={chart_version}")
' "$cluster_uid" "$RELEASE_NAMESPACE" "$RELEASE_NAME")
  printf '%s\n' "$source_ref" > backup-source.txt
  printf 'Backup source reference: %s\n' "$source_ref"
)
```

将此引用保留于维护记录。导出配置时确认是同一发行及修订版本，并在整个采集期间保持选中该发行。

独立备份正在运行的安装环境时，在停止组件前，使用上方选定的发行，在同一 Bash 会话完成[确认升级目标](upgrading.md#confirm-the-upgrade-target)。该步骤定义后文排空和停止写入方命令所使用的 `verify_upgrade_target`。将记录的引用与 `backup-source.txt` 比较，两者必须标识相同集群、发行、修订版本及 Chart 版本。目标检查要求发行修订版本处于已部署状态。Helm 操作处于 pending 或 failed 时，先通过[安装环境快照](troubleshooting.md#collect-an-installation-snapshot)及已有维护记录查明结果，再变更写入方。

## 保存 Kubernetes 配置与凭据

暂停或停止组件前，保存 Helm 状态和 Kubernetes 当前配置。运行中的对象可能包含在 Helm 之外作出的变更。以下命令会导出发行版命名空间内的全部 Secret 和所列工作负载类型。按提示确认该命名空间专供 OrbitJob 使用。若与其他应用共用命名空间，应按名称逐个选择 OrbitJob 对象，包括数据库 Secret、准入服务和日志服务的 TLS Secret。导出凭据前先确认其归属。

```bash
(
  set -eC
  cd -- "${BACKUP_DIR:?Create a new backup directory first}"
  printf '%s' "Confirm $KUBE_CONTEXT/$RELEASE_NAMESPACE is dedicated to OrbitJob [y/N]: " >&2
  IFS= read -r DEDICATED_NAMESPACE
  [[ $DEDICATED_NAMESPACE == y ]] || exit 1
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}")
  helm get values "$RELEASE_NAME" --kube-context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" -a -o json > helm-values.yaml
  helm get manifest "$RELEASE_NAME" --kube-context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" > helm-manifest.yaml
  "${kube[@]}" get deployment,statefulset,daemonset,service,configmap,secret \
    -n "$RELEASE_NAMESPACE" -o yaml > control-plane.yaml
  "${kube[@]}" get pvc -n "$RELEASE_NAMESPACE" -o yaml > archive-claims.yaml
  "${kube[@]}" get crd scheduledjobs.workloads.orbitjob.io jobruns.workloads.orbitjob.io \
    workflowjobs.workloads.orbitjob.io workflowruns.workloads.orbitjob.io \
    -o yaml > crds-inventory.yaml
) </dev/tty
```

配置值文件为 JSON 格式，Helm 同样可以将其作为 YAML 接受。此外，应保存原始迁移 ConfigMap、相关 PV 定义、发行元数据、命名空间、RBAC 及 Admission Webhook。记录实际镜像 ID 和摘要、副本数量、挂载的归档 PVC/PV 及采集器在节点上的路径。从管理员受保护的存储中复制私有的已生成数据库状态及运行时环境文件。

配置导出包含明文或 base64 编码的敏感数据；base64 不是加密。应与报告和普通源码版本控制分开保存。将导出应用到另一集群前，先审查其中由服务器分配的字段、已存储凭据和资源身份。

### 为备份记录归档及采集器的存储

停止或移除归档及采集器前，读取存储拓扑。在所选备份会话运行以下命令。它们读取已安装对象，不读取卷或节点上的文件。运维人员需要具备读取 Node、PersistentVolume 及发行命名空间对象的权限。将结果与[备份来源](#record-the-source-installation)一起保存。

```bash
(
  set -e
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" --request-timeout=10s)
  ns=${RELEASE_NAMESPACE:?Select the release namespace first}
  printf 'UTC %s  Context %s  Release %s/%s\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$KUBE_CONTEXT" "$ns" \
    "${RELEASE_NAME:?Select the release name first}"
  "${kube[@]}" get namespace "$ns" -o name
  "${kube[@]}" -n "$ns" get statefulset/orbitjob-log-archive daemonset/orbitjob-log-collector \
    --ignore-not-found -o 'custom-columns=KIND:.kind,NAME:.metadata.name,UID:.metadata.uid,HELM-RELEASE:.metadata.annotations.meta\.helm\.sh/release-name,READY-REPLICAS:.status.readyReplicas,DESIRED-NODES:.status.desiredNumberScheduled,READY-NODES:.status.numberReady'
  "${kube[@]}" -n "$ns" get pods -l 'app.kubernetes.io/name in (orbitjob-log-archive,orbitjob-log-collector)' \
    -o 'custom-columns=POD:.metadata.name,OWNER-UID:.metadata.ownerReferences[?(@.controller==true)].uid,NODE:.spec.nodeName,READY:.status.conditions[?(@.type=="Ready")].status,ARCHIVE-CLAIM:.spec.volumes[?(@.name=="data")].persistentVolumeClaim.claimName,COLLECTOR-STATE-PATH:.spec.volumes[?(@.name=="state")].hostPath.path,COLLECTOR-EMPTYDIR:.spec.volumes[?(@.name=="state")].emptyDir'
  "${kube[@]}" get nodes -o 'custom-columns=NODE:.metadata.name,UID:.metadata.uid,READY:.status.conditions[?(@.type=="Ready")].status'
)
```

核对各控制器的 Helm 发行及各 Pod 的所有者 UID。对每个包含 `COLLECTOR-STATE-PATH` 的采集器 Pod，将节点 UID 和路径记录为一个来源。不同节点上的相同 hostPath 标识独立副本。应纳入运行采集器的控制平面节点。`emptyDir` 表明采集器状态为临时存储；停止 Pod 前应检查其数据丢失边界。如果采集期间所有者或卷绑定发生变化，重复读取。

将采集器 Pod 行与 DaemonSet 的期望和就绪节点数及先前存储记录核对。将缺失或不可达的节点及未验证的挂载标记为待处理，包括先前记录但已无采集器 Pod 的节点。如果归档或采集器不存在，请根据所选发行及先前记录确认其预期不存在。尚未解决的存储依赖应纳入恢复决策。

对于每个已观测的 `ARCHIVE-CLAIM`，将 `ARCHIVE_CLAIM` 设置为其名称并确认绑定卷。如果归档已经停止，请从已验证的维护前记录获取 PVC，并确认当前绑定。

```bash
(
  set -e
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" --request-timeout=10s)
  ns=${RELEASE_NAMESPACE:?Select the release namespace first}
  claim=${ARCHIVE_CLAIM:?Select the archive claim from the storage record first}
  printf 'UTC %s  Context %s  Claim %s/%s\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$KUBE_CONTEXT" "$ns" "$claim"
  "${kube[@]}" -n "$ns" get pvc "$claim" \
    -o 'custom-columns=CLAIM:.metadata.name,UID:.metadata.uid,PHASE:.status.phase,VOLUME:.spec.volumeName,CLASS:.spec.storageClassName'
  volume=$("${kube[@]}" -n "$ns" get pvc "$claim" -o jsonpath='{.spec.volumeName}')
  [[ -n $volume ]]
  "${kube[@]}" get pv "$volume" \
    -o 'custom-columns=VOLUME:.metadata.name,UID:.metadata.uid,CLAIM-UID:.spec.claimRef.uid,CLAIM-NAMESPACE:.spec.claimRef.namespace,RECLAIM:.spec.persistentVolumeReclaimPolicy,LOCAL-PATH:.spec.local.path,HOST-PATH:.spec.hostPath.path,CSI-DRIVER:.spec.csi.driver,CSI-VOLUME:.spec.csi.volumeHandle,PINNED-NODES:.spec.nodeAffinity.required.nodeSelectorTerms[*].matchExpressions[?(@.key=="kubernetes.io/hostname")].values'
)
```

确认 PVC 为 `Bound`，且其 UID 及命名空间与卷的申请引用一致。记录卷 UID、后端存储标识或节点及路径。已绑定 PVC 标识源存储；应在源存储之外取得经过验证的内容副本。

## 停止写入并记录执行状态

按已安装版本适用的步骤[停止提交并排空](upgrading.md#stop-submissions-and-drain)。随后[停止写入方](upgrading.md#stop-the-writers)，确认相关进程已终止。保存此次核对得到的运行清单，包含未解决的运行、不确定的 Attempt、原始来源、JobRun 和 Job UID、资源版本、保留的 Pod 与证据终结器。升级前须解决排空失败。若备份时仍有未解决的工作，应制定计划核对其物理执行状态。保持 PostgreSQL 运行以便转储。

## 保存工作负载声明与执行证据

将排空期间的来源控制记录以 `execution-boundary.md` 保存在私有备份目录中。纳入原始及已确认的暂停状态、已阻止的手动、Webhook 和原生调用方，以及未解决或仍在运行的工作。除 Job 和 Workflow 外，还应记录 Function 和 Check。对于旧版安装环境，使用[对应版本的排空流程](upgrading.md#stop-submissions-and-drain)保存的 `spec.suspend`、Check 状态及调用方记录。

停止写入方后，从已记录 Helm 映射的每个执行命名空间保存定义及执行证据。使用创建备份的同一终端。该命令写入私有对象，只输出命名空间、资源类型、采集结果及数量。成功返回空结果也视为完成采集。读取失败或中断表示对应清单条目不完整。

```bash
(
  set -e
  umask 077
  cd -- "${BACKUP_DIR:?Select the backup directory first}"
  : "${KUBE_CONTEXT:?Select the installation context first}"
  mkdir workloads
  python3 - "$KUBE_CONTEXT" <<'PY'
import json
from pathlib import Path
import re
import subprocess
import sys

values = json.loads(Path("helm-values.yaml").read_text())
operator = values["operator"]
mapping = operator.get("namespaceTenants", "")
resources = {"scheduledjobs": "ScheduledJob", "workflowjobs": "WorkflowJob",
             "jobruns": "JobRun", "workflowruns": "WorkflowRun"}
inventory = {}
for pair in mapping.split(",") if mapping else []:
    namespace, separator, workspace = map(str.strip, pair.partition("="))
    if (not separator or not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", namespace)
            or not workspace or namespace in inventory):
        raise SystemExit("Review the saved execution namespace mapping.")
    inventory[namespace] = {"workspace": workspace,
                            "resources": {key: {"state": "not-collected"} for key in resources}}
if not inventory and operator.get("enabled", True):
    raise SystemExit("The enabled Operator requires a recorded execution namespace mapping.")
record = Path("workload-inventory.json")
record.write_text(json.dumps(inventory, indent=2) + "\n")
failed = False
for namespace, entry in inventory.items():
    for resource, kind in resources.items():
        result = subprocess.run(["kubectl", "--context", sys.argv[1], "-n", namespace,
                                 "--request-timeout=15s", "get", resource + ".workloads.orbitjob.io", "-o", "json"],
                                capture_output=True, text=True)
        try:
            items = json.loads(result.stdout)["items"] if result.returncode == 0 else None
        except (json.JSONDecodeError, KeyError, TypeError):
            items = None
        if not isinstance(items, list):
            entry["resources"][resource] = {"state": "read-failed"}
            print(f"{namespace} {kind} read-failed")
            failed = True
        else:
            Path(f"workloads/{namespace}.{resource}.json").write_text(result.stdout)
            entry["resources"][resource] = {"state": "collected", "count": len(items)}
            print(f"{namespace} {kind} collected {len(items)}")
        record.write_text(json.dumps(inventory, indent=2) + "\n")
if failed:
    raise SystemExit("The workload backup is incomplete. Resolve the failed reads and collect a new copy.")
PY
)
```

将 `ScheduledJob` 和 `WorkflowJob` 导出文件作为声明源材料保存。在准备导入时，应检查目标命名空间、服务账户、Secret 引用及服务端分配的字段。将 `JobRun` 和 `WorkflowRun` 导出文件作为执行证据保存，以供核对。恢复流程在审核这些记录时保持发布方和调用方处于阻止状态。

## 备份 PostgreSQL

使用适合服务器版本的 PostgreSQL 客户端工具。选择已有的受保护 libpq 服务和密码文件配置；不要将密码或带凭据 DSN 放入 argv。维护账户必须能够读取全部所需表和角色定义。应用 RLS 登录账户不是通用备份身份。

对于管理员已配置名为 `orbitjob-backup` 的服务的外部服务器：

```bash
(
  set -eC
  cd -- "${BACKUP_DIR:?Create a new backup directory first}"
  export PGSERVICE=orbitjob-backup
  pg_dump --format=custom > database.dump
  pg_restore --list database.dump > database-list.txt
  psql -X -v ON_ERROR_STOP=1 -At -F $'\t' \
    -c 'SELECT version, name, checksum, applied_at FROM schema_migrations ORDER BY version' \
    > schema-migrations.tsv
  pg_dumpall --roles-only > roles.sql
)
```

libpq 服务选择目标数据库和 TLS 设置；执行命令前应验证其目标。角色转储可能包含密码哈希和集群范围角色。应限制访问，并在恢复前审查哪些角色属于本安装。如果托管服务拒绝导出角色，应排除未完成的角色转储，并在确认备份完整前取得数据库管理员批准的角色重建计划及匹配凭据。

对于仓库的本地 PostgreSQL Deployment，容器环境已经提供开发凭据：

```bash
(
  set -eC
  cd -- "${BACKUP_DIR:?Create a new backup directory first}"
  DB_NAMESPACE=orbitjob
  kube=(kubectl --context "${KUBE_CONTEXT:?Select the installation context first}" -n "$DB_NAMESPACE")
  "${kube[@]}" exec deployment/orbitjob-postgres -- \
    sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' \
    > database.dump
  pg_restore --list database.dump > database-list.txt
  "${kube[@]}" exec deployment/orbitjob-postgres -- \
    sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" exec psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"' sh \
    -X -v ON_ERROR_STOP=1 -At -F $'\t' \
    -c 'SELECT version, name, checksum, applied_at FROM schema_migrations ORDER BY version' \
    > schema-migrations.tsv
  "${kube[@]}" exec deployment/orbitjob-postgres -- \
    sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" exec pg_dumpall -U "$POSTGRES_USER" --roles-only' \
    > roles.sql
)
```

这些命令仅适用于本地清单；不要用其中的超级用户凭据替代外部安装的维护策略。

## 备份归档与采集器存储

使用[已记录的 PVC、卷及各节点采集器位置](#record-archive-and-collector-storage-for-the-backup)。默认归档 PVC 为 `data-orbitjob-log-archive-0`。如果安装环境不包含归档或采集器（例如 v0.2.1），请记录其不存在。

对于归档，使用具有所需一致性保证的存储快照，或复制已停止写入的文件系统。保留完整归档目录及其元数据。PostgreSQL 的执行日志目录和归档内容必须引用相同的保留身份。

对于每个符合条件的采集器节点，复制其完整的已停止状态目录，包含偏移量、SQLite 日志文件和排队数据块。默认路径为节点上的 `/var/lib/orbitjob-collectors/<release-namespace>/<release-name>`。队列配置大小不包含 SQLite 偏移量数据库和文件系统开销。还应包含物理配额、挂载配置，以及本地维护流程使用的任何持久有界文件系统镜像。

删除 kind 集群或节点容器时，kind 节点文件系统也会消失。同一节点内的第二份副本不是独立备份。删除集群前，应将验证后的备份转移到独立目标。

## 验证与保留备份

记录文件校验和前，读取转储内容。前面的 `pg_restore --list` 读取目录，即使数据已经截断，目录仍可能可读。本检查使用 `pg_restore` 读取存储的归档内容，并将生成的 SQL 丢弃到 `/dev/null`。它不需要数据库连接。仍需进行隔离还原，以测试还原后的数据库及应用状态。

所有复制完成后记录文件校验和。根据维护记录输入运维人员确认写入方已停止的 UTC 时间。封存操作另外记录自身的 UTC 时间。如果角色导出被拒绝，请保存批准的重建方案及其受保护凭据引用，再用该方案的文件名替换命令中的 `roles.sql`。备份清单中不得纳入不完整的导出文件。

```bash
(
  set -eC
  cd -- "${BACKUP_DIR:?Create a new backup directory first}"
  test -s backup-source.txt
  test -s workload-inventory.json
  test -s execution-boundary.md
  python3 -c '
import json
from pathlib import Path

inventory = json.loads(Path("workload-inventory.json").read_text())
for namespace, entry in inventory.items():
    for resource, result in entry["resources"].items():
        if result["state"] != "collected":
            raise SystemExit("The workload inventory contains unfinished collection results.")
        export = Path(f"workloads/{namespace}.{resource}.json")
        if not export.is_file() or not export.stat().st_size:
            raise SystemExit(f"Collected export is missing or empty: {export}")
'
  shopt -s nullglob
  workload_files=(workloads/*.json)
  pg_restore --exit-on-error --file=/dev/null database.dump
  printf '%s' 'Verified writer stop time, UTC (YYYY-MM-DDTHH:MM:SSZ): ' >&2
  IFS= read -r WRITERS_STOPPED_AT
  window=$(python3 - "$WRITERS_STOPPED_AT" <<'PY'
from datetime import datetime, timezone
import sys

timestamp = sys.argv[1]
format = "%Y-%m-%dT%H:%M:%SZ"
now = datetime.now(timezone.utc).replace(microsecond=0)
try:
    stopped = datetime.strptime(timestamp, format).replace(tzinfo=timezone.utc)
except ValueError:
    raise SystemExit("Use the recorded UTC writer stop time in the requested format.")
if stopped.strftime(format) != timestamp or stopped > now:
    raise SystemExit("The recorded writer stop time must be UTC and no later than the seal time.")
print(f"Verified writer stop time: {timestamp}")
print(f"Backup seal time: {now.strftime(format)}")
PY
  )
  printf '%s\n' "$window" > backup-window.txt
  shasum -a 256 database.dump database-list.txt schema-migrations.tsv roles.sql helm-values.yaml helm-manifest.yaml \
    control-plane.yaml archive-claims.yaml crds-inventory.yaml workload-inventory.json execution-boundary.md \
    backup-source.txt backup-window.txt \
    "${workload_files[@]}" > checksums.txt
  shasum -a 256 -c checksums.txt
) </dev/tty
```

将其他已保存的配置，以及各归档及采集器副本的清单和校验和补充到总清单中。将维护前记录的每个存储位置与其经过验证的目标副本或快照回执匹配。记录各外部快照的提供方及快照 ID。验证所有权、权限、文件数量及复制完成情况。卷缺失、转储不可读、队列不完整或迁移输入不一致时，应停止维护。在缺口解决或恢复决策通过审核之前，保持安装环境暂停。

依赖备份前先执行隔离恢复。在恢复环境中检查账户访问、历史、权限和保留输出前，保留原始安装和备份。

## 交接已封存的备份

将受保护的备份目录转交获准的接收方。通过独立途径向接收方提供受信任维护记录中的源安装引用及 `checksums.txt` 的最终 SHA-256。补全所有必需存储清单和校验和条目后再计算摘要。

```bash
(
  set -e
  cd -- "${BACKUP_DIR:?Select the sealed backup directory first}"
  printf 'Backup source reference: '
  cat backup-source.txt
  cat backup-window.txt
  shasum -a 256 checksums.txt
)
```

将该回执与约定的恢复点、未解决工作及归档或采集器复制状态一并保存。向接收方提供归档和各采集器节点的来源与副本映射。核心校验和命令块覆盖其中列出的文件。依赖另行提供的存储副本及快照回执前，请与完整存储清单核对。即使源集群不可用，接收方也应将引用及摘要与独立受信任的交接记录核对。校验和验证接收文件是否与记录清单一致。通过通常使用的交接渠道确认发送方、来源及预期维护窗口。记录的写入方停止时间是运维人员的验证时间；封存时间记录运维人员准备核心校验和清单的时间。依据恢复方案和隔离还原结果决定何时切换服务。

## 隔离恢复

选择已验证的备份，在导入任何内容前检查其记录的校验和、转储内容及存储副本清单。使用新的隔离数据库或服务器及存储目标，采用兼容的 PostgreSQL 和应用版本。阻止普通客户端，保持调度及执行发布方停止。恢复环境应与原执行命名空间保持隔离。

在 Bash 中输入已验证备份目录的绝对路径，并保留当前会话用于角色导入及数据库还原。对于已封存的交接，输入受信任维护交接中的来源引用及小写清单摘要。身份或校验和不匹配时停止选择。默认的 `full` 选择还会在导入前检查记录的执行命名空间及工作负载文件。若要在隔离 PostgreSQL 中演练缺少来源和时间记录的旧备份，应显式设置 `RESTORE_SCOPE=database-only`。在依据另行审核的证据确认来源、声明及暂停记录之前，应保持工作负载发布方和调用方受阻。

```bash
unset RESTORE_BACKUP_DIR
RESTORE_SCOPE=${RESTORE_SCOPE:-full}
if {
  [[ $RESTORE_SCOPE == full || $RESTORE_SCOPE == database-only ]] &&
  printf '%s' 'Absolute path of the verified backup directory: ' >&2 &&
  IFS= read -r RESTORE_BACKUP_DIR &&
    [[ $RESTORE_BACKUP_DIR == /* && -r $RESTORE_BACKUP_DIR/database.dump ]] &&
    (
      set -o pipefail
      cd -- "$RESTORE_BACKUP_DIR" || exit 1
      if [[ -e backup-source.txt || -e backup-window.txt ]]; then
        printf '%s' 'SHA-256 of checksums.txt from the trusted handoff: ' >&2
        IFS= read -r EXPECTED_MANIFEST && [[ $EXPECTED_MANIFEST =~ ^[0-9a-f]{64}$ ]] &&
          manifest_digest=$(shasum -a 256 checksums.txt) && [[ ${manifest_digest%% *} == "$EXPECTED_MANIFEST" ]] || {
            printf 'Checksum manifest does not match the trusted handoff.\n' >&2; exit 1;
          }
        awk '$2 == "backup-source.txt" {source = 1} $2 == "backup-window.txt" {window = 1}
             END {exit !(source && window)}' checksums.txt || {
          printf 'The checksum manifest must cover both handoff files.\n' >&2; exit 1;
        }
        printf '%s' 'Backup source reference from the trusted handoff: ' >&2
        IFS= read -r EXPECTED_SOURCE && [[ -n $EXPECTED_SOURCE && $EXPECTED_SOURCE == "$(cat backup-source.txt)" ]] || {
          printf 'Backup source does not match the trusted handoff.\n' >&2; exit 1;
        }
      elif [[ $RESTORE_SCOPE == database-only ]]; then
        printf 'Legacy backup source and stop time are unverified. Isolated database rehearsal only.\n' >&2
      else
        printf 'Full selection requires a sealed backup handoff.\n' >&2
        exit 1
      fi
      shasum -a 256 -c checksums.txt && pg_restore --exit-on-error --file=/dev/null database.dump &&
        { [[ ! -e backup-window.txt ]] || cat backup-window.txt; }
    )
} </dev/tty; then
  if [[ $RESTORE_SCOPE == full ]] && ! (
    cd -- "$RESTORE_BACKUP_DIR" || exit 1
    python3 - <<'PY'
import json
from pathlib import Path

required = {"helm-values.yaml", "workload-inventory.json", "execution-boundary.md"}
checksummed = {line.partition("  ")[2] for line in Path("checksums.txt").read_text().splitlines()}
if not required <= checksummed or not Path("execution-boundary.md").is_file() or not Path("execution-boundary.md").stat().st_size:
    raise SystemExit("A full recovery needs checksummed workload and execution-boundary records.")
try:
    operator = json.loads(Path("helm-values.yaml").read_text())["operator"]
    raw_mapping = operator.get("namespaceTenants", "")
    expected = dict(tuple(part.strip() for part in entry.split("="))
                    for entry in raw_mapping.split(",")) if raw_mapping else {}
    inventory = json.loads(Path("workload-inventory.json").read_text())
    actual = {namespace: entry["workspace"] for namespace, entry in inventory.items()}
except (OSError, ValueError, KeyError, TypeError, AttributeError):
    raise SystemExit("The saved namespace mapping or workload inventory is unreadable.")
if expected != actual or (not actual and operator.get("enabled", True)):
    raise SystemExit("The workload inventory differs from the saved Helm namespace mapping.")
for namespace, entry in inventory.items():
    for resource, kind in {"scheduledjobs": "ScheduledJob", "workflowjobs": "WorkflowJob",
                           "jobruns": "JobRun", "workflowruns": "WorkflowRun"}.items():
        result = entry.get("resources", {}).get(resource, {"state": "not-collected"})
        if result.get("state") != "collected":
            raise SystemExit(f"{namespace} {kind}: {result.get('state')}")
        file = f"workloads/{namespace}.{resource}.json"
        if file not in checksummed:
            raise SystemExit(f"{namespace} {kind}: export has no recorded checksum")
        try:
            items = json.loads(Path(file).read_text())["items"]
        except (OSError, ValueError, KeyError, TypeError):
            raise SystemExit(f"{namespace} {kind}: export is unreadable")
        if (not isinstance(items, list) or len(items) != result.get("count")
                or any(item.get("kind") != kind or item.get("metadata", {}).get("namespace") != namespace for item in items)):
            raise SystemExit(f"{namespace} {kind}: export does not match the inventory")
        summary = f"{namespace} {kind} verified {len(items)}"
        if kind in ("ScheduledJob", "WorkflowJob"):
            scheduled = sum(bool(item.get("spec", {}).get("schedule")) for item in items)
            suspended = sum(item.get("spec", {}).get("suspend") is True for item in items)
            summary += f"; schedule configured {scheduled}; spec.suspend true {suspended}"
        print(summary)
PY
  ); then
    unset RESTORE_BACKUP_DIR
    printf 'Collect the missing workload or pause evidence before a full recovery.\n' >&2
    false
  else
    printf 'Restore source (%s scope): %s\n' "$RESTORE_SCOPE" "$RESTORE_BACKUP_DIR"
  fi
else
  unset RESTORE_BACKUP_DIR
  printf 'Select a backup with matching checksums and readable dump contents before restoring.\n' >&2
  false
fi
```

进行完整恢复时，应检查私有声明文件中的 `spec.schedule` 及旧版 `spec.suspend`，并与保存的执行边界记录核对。已配置的计划、其实际暂停状态及先前 Run 的状态分别回答不同问题。将待处理或结果不确定的 Run 与源安装环境的执行台账及实际工作负载核对，再记录哪些来源及调用方可以恢复。实际变更暂停状态时，采用[受控恢复流程](upgrading.md#verify-and-resume)。在完成相同审核之前，仅数据库选择应作为离线数据库恢复处理。

由数据库管理员准备私有的 `roles-reviewed.sql`，包含安装所需的角色和凭据。配置受保护的 libpq 服务 `orbitjob-recovery-admin`，使其连接新隔离服务器上的维护数据库。输入已审查文件的绝对路径，核对 `psql` 输出的连接目标属于隔离服务器，再确认导入角色。

```bash
(
  set -e
  test -s "${RESTORE_BACKUP_DIR:?Verify the backup first}/database.dump"
  printf '%s' 'Absolute path of the reviewed role SQL: ' >&2
  IFS= read -r REVIEWED_ROLES_FILE
  if [[ $REVIEWED_ROLES_FILE != /* || ! -f $REVIEWED_ROLES_FILE || ! -r $REVIEWED_ROLES_FILE || ! -s $REVIEWED_ROLES_FILE ]]; then
    printf 'Enter a readable, nonempty reviewed SQL file.\n' >&2
    exit 1
  fi
  psql --dbname='service=orbitjob-recovery-admin' -X -v ON_ERROR_STOP=1 -c '\conninfo'
  printf '%s' 'Import the reviewed roles on this isolated server [y/N]: ' >&2
  IFS= read -r RESTORE_CONFIRMED
  [[ $RESTORE_CONFIRMED == y ]] || exit 1
  psql --dbname='service=orbitjob-recovery-admin' -X -v ON_ERROR_STOP=1 -f "$REVIEWED_ROLES_FILE"
) </dev/tty
```

角色导入成功后，准备具有所需所有权及扩展权限的空恢复数据库。配置受保护的 libpq 服务 `orbitjob-recovery` 以选中该数据库。在检查和导入期间，目标应只供恢复运维人员使用。以下命令块报告连接，并在请求写入确认前检查已有的 Schema 范围应用对象。空目标中允许存在 PostgreSQL 系统对象及预先配置的扩展所拥有的对象。

```bash
(
  set -e
  dump="${RESTORE_BACKUP_DIR:?Verify the backup first}/database.dump"
  psql --dbname='service=orbitjob-recovery' -X -v ON_ERROR_STOP=1 -c '\conninfo'
  occupied=$(psql --dbname='service=orbitjob-recovery' -X -qAt -v ON_ERROR_STOP=1 <<'SQL'
BEGIN READ ONLY;
SELECT object.type, count(*)
FROM pg_catalog.pg_depend AS dependency
JOIN pg_catalog.pg_namespace AS namespace ON namespace.oid = dependency.refobjid
CROSS JOIN LATERAL pg_catalog.pg_identify_object(dependency.classid, dependency.objid, 0) AS object
WHERE dependency.refclassid = 'pg_catalog.pg_namespace'::regclass
  AND dependency.deptype = 'n'
  AND dependency.classid <> 'pg_catalog.pg_extension'::regclass
  AND namespace.nspname !~ '^pg_'
  AND namespace.nspname <> 'information_schema'
  AND NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_depend AS extension_member
    WHERE extension_member.classid = dependency.classid
      AND extension_member.objid = dependency.objid
      AND extension_member.refclassid = 'pg_catalog.pg_extension'::regclass
      AND extension_member.deptype = 'e'
  )
GROUP BY object.type ORDER BY object.type;
COMMIT;
SQL
  )
  if [[ -n $occupied ]]; then
    printf 'The recovery database contains application objects. Select an empty isolated database.\n%s\n' \
      "$occupied" >&2
    exit 1
  fi
  printf '%s' 'Restore the dump to this empty isolated database [y/N]: ' >&2
  IFS= read -r RESTORE_CONFIRMED
  [[ $RESTORE_CONFIRMED == y ]] || exit 1
  pg_restore --single-transaction --exit-on-error --dbname='service=orbitjob-recovery' "$dump"
) </dev/tty
```

数据库导入使用同一事务处理 Schema、数据及授权。先前的服务器角色导入是独立操作。再次尝试隔离还原前，检查数据库错误及角色状态。

从同一备份边界恢复归档及各采集器状态。保持偏移量和数据块配套。经过审查后恢复 Secret 和配置，保留原始迁移输入表示形式和所需凭据身份。仅启动验证恢复数据所需的组件，保持 Scheduler、Operator 和采集器停止。验证完成前，将 Admin API 访问限制在维护客户端，并阻止通过 API 和 Kubernetes 写入工作负载。

重建 Kubernetes 对象会分配新 UID。重新应用 YAML 不会恢复原始来源、JobRun 或 Job 身份。如果恢复机制支持，应保留原始集群状态；否则应明确核对历史工作负载和可能仍在运行的工作负载。不要改写历史身份使恢复对象看似原始对象，也不要让隔离恢复为不确定工作执行替代 Attempt。

## 验证与切换

启用发布方或用户前，应验证：

- 完整迁移台账和挂载迁移校验和匹配已保存安装通道；没有引入新 baseline 或 down 迁移。
- 账户、会话和能力凭据、成员资格、策略、密钥和审计历史符合预期状态。失去访问时应使用支持的运维恢复流程。
- 历史定义、运行和 Attempt 事实、不确定执行及保留输出仍可在正确授权范围内读取。
- 归档容量、采集器偏移量和数据块、证书及配额保持一致。缺失输出继续明确显示为证据缺失。
- 只有一个预期控制平面能够向执行命名空间发布工作，且原始物理执行已经核对。

完成这些检查后，仅启用运行受控测试来源所需的组件。按适用的[版本与写入归属检查](upgrading.md#verify-and-resume)，恢复本次维护设置的暂停状态。按安装发布计划切换客户端和端点。在恢复验收完成前，保持旧安装停止并予以保留。

验证失败时应继续暂停发布方和提交。保留恢复目标和诊断证据；选择兼容修正版本，或重新执行干净的隔离恢复。仅为更换二进制而恢复较旧数据库，可能丢失较新的执行或账户事实。
