# 监控 OrbitJob

在本地 kind 环境中，可将随仓库提供的 Prometheus 和 Grafana 配置作为独立的 Helm 发行版安装，查看抓取目标、告警规则和 OrbitJob 执行台账仪表盘。在共享集群中，可将相应的抓取选择器和告警规则接入现有监控栈。

排查执行问题时，先用指标定位受影响的组件，再查看具体 Run 及其 Attempt，确认工作负载的执行结果。

## 开始前

准备一个正在运行的 OrbitJob 安装环境，并检出所选版本的源码。在管理工作站安装 Bash、GNU make、Helm 4、kubectl、Python 3 和 curl。本地操作还需要空闲的回环端口 9090 和 3000，分别供 Prometheus 和 Grafana 使用。

确认 kubectl 能访问目标集群，并取得安装监控 CRD 及集群级只读组件的权限。集群必须有足够的容量，并提供可用于持久存储的 StorageClass。辅助工具在 `monitoring` 中安装 `kube-prometheus-stack`，使用 10-GiB Prometheus PVC、36 小时保留期和 8-GiB 保留大小。Makefile 固定 Chart 版本为 91.4.1。

提供的监控器面向控制平面命名空间 `orbitjob-system` 和 PostgreSQL 命名空间 `orbitjob`。应用前，应在持续维护的副本中调整其他命名空间、端口或工作负载标签。辅助工具 values 禁用 kind 中不可用的 controller-manager、scheduler、etcd 和 proxy 抓取端点，还配置 Grafana `admin` / `admin` 和匿名 Viewer 访问。此配置仅限受信任本地环境；暴露共享监控服务前应设置安装的正常访问策略。

## 安装本地监控栈

先安装监控栈，按需添加本地数据库 exporter，再启动两个回环端口转发。确认这些服务可以响应后，再继续执行检查。

在仓库根目录打开交互式 Bash 终端并粘贴完整命令。选择目标本地上下文，核对列出的
节点后再确认。Make 目标使用只包含该上下文的私有 kubeconfig。操作结束后，Shell
会删除临时文件。后续命令沿用此终端。

```bash
unset MONITORING_CONTEXT
if kubectl config get-contexts -o name &&
   printf '%s' 'Local Kubernetes context to install into: ' >&2 &&
   IFS= read -r MONITORING_CONTEXT </dev/tty &&
   [[ -n $MONITORING_CONTEXT ]] &&
  (
    umask 077
    selected=$(mktemp "${TMPDIR:-/tmp}/orbitjob-monitoring-kubeconfig.XXXXXXXX") || exit 1
    trap 'rm -f -- "$selected"' EXIT
    trap 'exit 1' HUP INT TERM
    kubectl --context "$MONITORING_CONTEXT" config view --minify --flatten --raw \
      > "$selected" || exit 1
    [[ $(kubectl --kubeconfig "$selected" config current-context) == "$MONITORING_CONTEXT" ]] || exit 1
    export KUBECONFIG="$selected" HELM_KUBECONTEXT="$MONITORING_CONTEXT" || exit 1
    unset HELM_KUBEAPISERVER HELM_KUBEASGROUPS HELM_KUBEASUSER HELM_KUBECAFILE \
      HELM_KUBEINSECURE_SKIP_TLS_VERIFY HELM_KUBETLS_SERVER_NAME HELM_KUBETOKEN || exit 1
    kubectl get nodes || exit 1
    printf 'To install into %s, type "install monitoring": ' "$MONITORING_CONTEXT" >&2
    IFS= read -r CONFIRM || exit 1
    [[ $CONFIRM == 'install monitoring' ]] || exit 1
    make monitoring-up || exit 1
    kubectl rollout status -n monitoring deployment/kube-prometheus-stack-grafana --timeout=5m &&
      kubectl get pods,pvc -n monitoring
  ) </dev/tty; then
  printf 'Monitoring installed in %s.\n' "$MONITORING_CONTEXT"
else
  unset MONITORING_CONTEXT
  printf 'Check the context, confirmation and installation result before continuing.\n' >&2
  false
fi
```

辅助工具安装 kube-prometheus-stack、OrbitJob 监控器、告警规则和执行台账仪表盘。它不会部署 PostgreSQL exporter。对于仓库本地 PostgreSQL 清单，应单独部署 exporter：

```bash
kubectl --context "${MONITORING_CONTEXT:?Select the monitoring context first}" \
  apply -f deploy/monitoring/postgres-exporter.yaml &&
kubectl --context "$MONITORING_CONTEXT" rollout status -n orbitjob \
  deployment/orbitjob-postgres-exporter --timeout=3m
```

该 exporter 读取本地 `orbitjob-postgres` Secret 和端点。外部 PostgreSQL 需要范围适当的监控凭据，以及外部服务自己的 exporter 或监控流程；不要原样应用本地凭据清单。

在不同终端分别启动端口转发。执行命令前，在每个终端中将 `MONITORING_CONTEXT`
设为同一已验证的上下文。

```bash
kubectl --context "${MONITORING_CONTEXT:?Set the verified monitoring context}" \
  port-forward -n monitoring svc/kube-prometheus-stack-prometheus 9090:9090
```

```bash
kubectl --context "${MONITORING_CONTEXT:?Set the verified monitoring context}" \
  port-forward -n monitoring svc/kube-prometheus-stack-grafana 3000:80
```

在 `http://localhost:9090` 打开 Prometheus，在 `http://localhost:3000` 打开 Grafana。除非安装访问控制允许更大暴露范围，否则应保持绑定回环地址。检查监控栈时保持两个转发终端运行；完成后，在各终端按 Ctrl+C 停止转发。

## 检查目标、规则与仪表盘

保持两个端口转发指向所选安装实例。使用该 Kubernetes 上下文的私有快照执行检查。

```bash
(
  context=${MONITORING_CONTEXT:?Set the context used for the port-forwards}
  umask 077
  selected=$(mktemp "${TMPDIR:-/tmp}/orbitjob-monitoring-kubeconfig.XXXXXXXX") || exit 1
  trap 'rm -f -- "$selected"' EXIT
  trap 'exit 1' HUP INT TERM
  kubectl --context "$context" config view --minify --flatten --raw > "$selected" || exit 1
  [[ $(kubectl --kubeconfig "$selected" config current-context) == "$context" ]] || exit 1
  export KUBECONFIG="$selected" HELM_KUBECONTEXT="$context" || exit 1
  unset HELM_KUBEAPISERVER HELM_KUBEASGROUPS HELM_KUBEASUSER HELM_KUBECAFILE \
    HELM_KUBEINSECURE_SKIP_TLS_VERIFY HELM_KUBETLS_SERVER_NAME HELM_KUBETOKEN || exit 1
  make observability-status
)
```

分别检查以下结果：

- **Prometheus**：确认监控发行版已安装、Prometheus 已就绪，且 OrbitJob 抓取池中有健康目标。脚本只检查当前 Prometheus 配置中已有的 OrbitJob
  抓取池，无法发现整个抓取池未纳入配置的情况。在 Prometheus 的 **Targets** 页核对
  所有预期的抓取池及各个目标，确认目标为 `UP`。如果另外部署了示例数据库 exporter，
  确认 `orbitjob-postgres-exporter` Deployment 就绪并且 Prometheus 已发现其抓取目标。
  抓取成功表示能连接 exporter。另行检查数据库健康指标 `pg_up`。抓取池缺失或为空时，
  检查选择器、Pod 标签和端口。缺少 Prometheus PVC 时，脚本会给出警告。
- **告警**：确认 OrbitJob 规则已加载并参与求值。如果抓取池和规则均未出现，检查监控器和规则选择器，并确认 Prometheus 能发现对应的 CRD。
- **Grafana**：仪表盘 ConfigMap 必须包含 sidecar 标签 `grafana_dashboard=1` 和仪表盘 UID `orbitjob-run-ledger`。Grafana 端口转发不可用时，脚本会发出警告，无法通过 Grafana 核实仪表盘。转发正常时，仪表盘缺失、HTTP 错误、JSON 无效或 UID 不符都会导致检查失败。

## 组件端点

运维端点属于安装内部接口。默认公开 Ingress 转发 Console/API 路径，不包含健康和指标路径。NodePort 或 LoadBalancer 会暴露整个 Admin 监听器。

| 组件 | 监听端口 | 健康与就绪 | 指标 |
|---|---|---|---|
| Admin API | 8080 | `/healthz`；没有依赖数据库的 `/readyz` | `/metrics` |
| Scheduler | 6060 | `/healthz`；`/readyz` 检查数据库 | `/metrics` |
| Operator | 默认 8082 | `/healthz`、`/readyz` | `/metrics` |
| 日志归档 | 8083，独立于 mTLS 归档端口 8443 | `/healthz`、`/readyz` | `/metrics` |
| 准入 | 8084，独立于 Webhook 端口 8443 | `/healthz`、`/readyz` 检查服务端证书和数据库 | `/metrics` |
| Fluent Bit 采集器 | 2020 | 使用 `/api/v1/metrics` 进行就绪检查 | Fluent Bit HTTP 指标接口 |

提供的 PodMonitor 覆盖 Admin API、Scheduler、Operator 和准入组件，未配置归档和采集器的指标抓取。依赖归档和采集器指标或告警前，应增加适合安装环境的监控器。`kubectl top` 还需要可用的 Kubernetes Metrics API；应用 Prometheus 抓取不提供该 API。

## 读取执行与存储信号

结合组件健康指标与执行事实判断：

| 信号 | 含义与下一步检查 |
|---|---|
| `orbitjob_operator_reconcile_errors_total` | 检查受影响资源的协调日志和原始 CR 身份 |
| `orbitjob_operator_job_creation_failures_total` | 检查准入、RBAC、配额和 Job 创建或接管响应 |
| Operator 单例 Lease | 续租缺失或过期会阻止单例调度与保留工作；检查 Operator 和 API 连通性 |
| `orbitjob_execution_isolated_runs` | 隔离执行阶段的台账快照；检查获授权运行的 Attempt 和证据 |
| `orbitjob_execution_isolation_collection_success` | 零表示清单未能完整采集 |
| `orbitjob_execution_isolation_observed_timestamp_seconds` | 解读隔离计数前检查新鲜度 |
| `orbitjob_admission_tls_not_after_seconds` | 检查服务端证书有效期，并在到期前[续期内部 TLS 证书](upgrading.md#renew-internal-tls-certificates) |
| `orbitjob_archive_storage_bytes` / `orbitjob_archive_budget_bytes` | 已分配归档字节与配置分配上限；需先抓取归档指标 |
| `orbitjob_http_requests_total` 和 `orbitjob_ratelimit_hits_total` | 请求错误和准入压力；比较路由、状态和租户范围 |

隔离 Gauge 是状态快照。应使用 Operator 的抓取目标，并对同一安装环境、同一阶段的各副本取 `max`。其他组件的监听端口可能以初始化值暴露共用的指标名称。采集过期或失败时会保留先前计数。快照覆盖 Operator 配置的租户映射，包括该映射中已暂停的租户。`ExecutionIsolationObservationStale` 也会报告缺失的 Operator 抓取目标，或者能够访问但未提供清点指标的目标。

提供的 kube-state-metrics `jobrun_phase` 是 StateSet：仅值为 `1` 的序列标识当前列出的阶段。仅有带阶段标签的序列存在，不能说明运行处于该阶段。当前阶段列表不包含 `ExecutionUnknown`；应使用专用隔离清单和获授权运行证据判断不确定性。CR 指标和数据库台账证据也可能相互滞后，因此判定两者矛盾前应检查身份和时间戳。

归档分配指标不衡量采集器目录配额或数据库元数据容量。三者应分别检查。ReadLogs 和 DeleteLogs 是独立能力；监控角色不应仅为检查存储而获得清理权限。

## 批量执行前交接安装环境

记录安装环境的上下文、发行命名空间、发行名称、修订版本和观察时间。先按照[安装环境快照](troubleshooting.md#collect-an-installation-snapshot)确认该安装环境的发行状态和各组件就绪情况，再独立检查 Operator Lease。

[CLI 诊断](../cli.md#configuration)报告已验证 Lease 的续约时间及到期时间。在已安装 Helm 和 kubectl 的工作站上，使用该快照所对应的上下文及发行命名空间：

```bash
kubectl --context "${KUBE_CONTEXT:?Select the installation context}" \
  -n "${RELEASE_NAMESPACE:?Select the release namespace}" --request-timeout=5s \
  get lease orbitjob-operator-singleton \
  -o 'jsonpath=holder={.spec.holderIdentity}{"\n"}renewed={.spec.renewTime}{"\n"}durationSeconds={.spec.leaseDurationSeconds}{"\n"}' &&
  date -u '+observed=%Y-%m-%dT%H:%M:%SZ'
```

将有效时长与续约时间相加即可计算 Lease 的到期时间。在时钟同步的条件下，存在持有者的 Lease 从续约时刻起至到期前有效；到期时或之后视为过期。如果观察时刻所在的一秒包含续约或到期时间戳，请使用 `orbitjob doctor` 或重复读取，直至能明确时间先后。Lease 无法读取、对象不存在、字段缺失或续约时间位于未来时，此项检查尚未验证。默认 `kubectl
get lease` 的 age 表示自对象创建以来的时间，请使用续约时间检查有效性。

请为后续运维人员记录三项结果：

- **控制平面。** 记录已确认的 Helm 修订版本，并注明哪些必需组件报告 Ready，哪些无法检查。
- **Operator 领导权。** 记录 Lease 的读取时间、续约时间和有效时长，或无法通过读取确认有效性的确切原因。
- **批量请求准入与执行。** 确认目标工作区及执行命名空间，检查配额和[Operator 的未解决执行证据观测](#verify-unresolved-execution-evidence-from-the-operator)，并核对该范围内代表性执行的近期证据。受控的验证执行需要工作负载授权；执行时遵循[触发并观察](../tasks/trigger-and-observe.md#follow-the-accepted-request)。在缺少必需的运维或工作负载证据期间，将批量执行就绪状态标记为未验证。

### 验证 Operator 的未解决执行证据

使用与 Lease 检查相同的发行上下文、命名空间及观察时间窗口。通过 Prometheus 检查所选安装环境的 `orbitjob-operator` 抓取目标。如果使用 kubectl 和 Python 3，并且集群允许在发行命名空间中读取 Lease、Pod 以及请求 `pods/proxy`，则可使用下方命令块。它通过实际的数值指标端口读取当前持有者的 Operator Pod，并在读取前后检查 Lease，以确保交接记录对应同一持有者。Operator 副本对台账的观测与是否持有领导权无关。应分别记录 Lease 和采集结果。

```bash
python3 - "${KUBE_CONTEXT:?Select the installation context}" \
  "${RELEASE_NAMESPACE:?Select the release namespace}" <<'PY'
from datetime import datetime, timezone
import json
import math
import subprocess
import sys

context, namespace = sys.argv[1:]
kube = ["kubectl", "--context", context, "--namespace", namespace, "--request-timeout=5s"]

def read(*args):
    try:
        return subprocess.run([*kube, "get", *args], check=True, capture_output=True, text=True).stdout
    except (OSError, subprocess.SubprocessError):
        raise SystemExit("Unverified: could not read the selected Operator's Kubernetes evidence.")

def lease():
    spec = json.loads(read("lease", "orbitjob-operator-singleton", "-o", "json")).get("spec", {})
    holder = spec.get("holderIdentity")
    duration = spec.get("leaseDurationSeconds")
    try:
        renewed = datetime.fromisoformat(spec["renewTime"].replace("Z", "+00:00"))
        age = (datetime.now(timezone.utc) - renewed).total_seconds()
    except (KeyError, ValueError, TypeError):
        raise SystemExit("Unverified: the Operator Lease has no valid renewal time.")
    if not holder or type(duration) is not int or not 0 <= age < duration:
        raise SystemExit("Unverified: the Operator Lease does not have a fresh holder.")
    return holder, spec.get("acquireTime"), spec.get("leaseTransitions")

before = lease()
pod_name = before[0].split("_", 1)[0]
pod = json.loads(read("pod", pod_name, "-o", "json"))
metadata = pod["metadata"]
if metadata.get("labels", {}).get("app.kubernetes.io/name") != "orbitjob-operator" or metadata.get("deletionTimestamp"):
    raise SystemExit("Unverified: the holder does not identify the expected Operator Pod.")
ports = [port["containerPort"] for container in pod["spec"]["containers"] if container["name"] == "operator"
         for port in container.get("ports", []) if port.get("name") == "metrics"]
if len(ports) != 1:
    raise SystemExit("Unverified: could not resolve the holder's metrics port.")
metrics = read("--raw", f"/api/v1/namespaces/{namespace}/pods/{pod_name}:{ports[0]}/proxy/metrics")
if lease() != before:
    raise SystemExit("Unverified: the Lease holder changed during the read. Repeat the observation.")

names = ["orbitjob_execution_isolation_collection_success", "orbitjob_execution_isolation_observed_timestamp_seconds",
         'orbitjob_execution_isolated_runs{phase="ExecutionUnknown"}', 'orbitjob_execution_isolated_runs{phase="CancelUnknown"}']
samples = {name: [] for name in names}
for line in metrics.splitlines():
    fields = line.split()
    if len(fields) >= 2 and fields[0] in samples:
        samples[fields[0]].append(fields[1])
try:
    (success,), (timestamp,), (execution,), (cancel,) = [samples[name] for name in names]
    success, timestamp, execution, cancel = map(float, (success, timestamp, execution, cancel))
except ValueError:
    raise SystemExit("Unverified: the expected Operator samples are missing or invalid.")
observed = datetime.now(timezone.utc)
age = observed.timestamp() - timestamp
if success != 1 or not 0 <= age <= 180 or any(not math.isfinite(n) or n < 0 or not n.is_integer() for n in (execution, cancel)):
    raise SystemExit("Unverified: the Operator has no fresh, complete isolation observation.")
print(f"Operator Pod {pod_name}, verified as the same fresh Lease holder before and after the read.")
print(f"Checked at {observed.isoformat()}.")
print(f"Last complete isolation observation: {age:.1f}s ago. ExecutionUnknown={int(execution)} CancelUnknown={int(cancel)}.")
if execution or cancel:
    print("Review unresolved execution evidence before handing off batch readiness.")
PY
```

180 秒有效窗口与所提供告警的观测时龄阈值一致。如果缺少必要样本或有效 Lease，请记录结果为未验证。完整观测中出现非零计数，表示 Operator 映射范围内存在未解决的执行证据。在决定是否允许计划中的批量执行继续前，请检查已获授权的 Run 和 Attempt。零计数只覆盖已测量的隔离阶段。

## 响应告警

提供的规则涵盖抓取失败、Admin API 可用性、Operator 协调和创建错误、领导权过期、Pending 运行、取消延迟、隔离积压与过期、exporter 失败、节点压力和 API 错误率。应根据工作负载审查阈值，不要将示例规则视为生产服务目标。

对于隔离或取消告警，应保留原始 Job 和 Pod 证据。不要通过清除终结器或重试不确定 Attempt 来消除告警。对于存储压力，遵循[执行日志](../execution-logs.md)和[故障排查](troubleshooting.md)，同时保留偏移量、数据块和归档身份。数据库审计和历史清理需要各自获得授权的维护流程。

## 移除本地监控

仅停止为本任务启动的端口转发进程。以下命令会删除整个 `monitoring` 命名空间。仅在该命名空间专用于本地监控时运行。删除前先核对 PVC 和 PV 的保留策略，并保存仍需使用的指标。选择目标上下文并核对节点后，
再确认删除。此操作使用该 kubeconfig 上下文的私有副本。

```bash
(
  kubectl config get-contexts -o name || exit 1
  printf '%s' 'Local Kubernetes context to remove from: ' >&2
  IFS= read -r MONITORING_CONTEXT || exit 1
  [[ -n $MONITORING_CONTEXT ]] || exit 1
  umask 077
  selected=$(mktemp "${TMPDIR:-/tmp}/orbitjob-monitoring-kubeconfig.XXXXXXXX") || exit 1
  trap 'rm -f -- "$selected"' EXIT
  trap 'exit 1' HUP INT TERM
  kubectl --context "$MONITORING_CONTEXT" config view --minify --flatten --raw \
    > "$selected" || exit 1
  [[ $(kubectl --kubeconfig "$selected" config current-context) == "$MONITORING_CONTEXT" ]] || exit 1
  export KUBECONFIG="$selected" HELM_KUBECONTEXT="$MONITORING_CONTEXT" || exit 1
  unset HELM_KUBEAPISERVER HELM_KUBEASGROUPS HELM_KUBEASUSER HELM_KUBECAFILE \
    HELM_KUBEINSECURE_SKIP_TLS_VERIFY HELM_KUBETLS_SERVER_NAME HELM_KUBETOKEN || exit 1
  kubectl get nodes || exit 1
  printf 'To delete the dedicated monitoring namespace in %s, type "remove monitoring": ' \
    "$MONITORING_CONTEXT" >&2
  IFS= read -r CONFIRM || exit 1
  [[ $CONFIRM == 'remove monitoring' ]] || exit 1
  make monitoring-down
) </dev/tty
```

OrbitJob 发行版和数据库命名空间中的 PostgreSQL exporter 会保留。如果单独部署了示例 exporter，可在不再需要时删除对应清单。
