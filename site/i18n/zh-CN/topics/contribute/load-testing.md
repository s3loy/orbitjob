# 负载测试

在已安装 OrbitJob 的集群上，可用负载测试测量定时和手动触发的作业。先用 `smoke` 检查环境和证据采集流程。需要判定安装是否满足指定负载的验收要求时，使用 `standard`。验证程序将每次运行的结论写入 `result.json`。

请使用专用安装。准备过程会创建租户并重启 Operator，故障测试还可能停止应用或数据库组件。每次只运行一套配置，清理前先保存本次结果。

## 负载配置

| 配置文件（位于 `test/load/config/`） | `--profile` | 虚拟调度时长 | 是否要求负载验收 | 调度时段内注入的故障 |
|---|---|---|---|---|
| `smoke.yaml` | `smoke` | 30 分钟 | 否 | 无 |
| `smoke-faults.yaml` | `smoke` | 30 分钟 | 否 | 第 25 分钟为 Operator，第 27 分钟为 PostgreSQL |
| `standard.yaml` | `standard` | 4 小时 | 是，至少 10,000 次符合条件的执行 | 第 180 分钟为 Scheduler，第 190 分钟为 Operator，第 210 分钟为 Admin，第 220 分钟为 PostgreSQL |
| `standard-dynamic.yaml` | `standard` | 4 小时，动态调速可延长耗时 | 是，至少 10,000 次符合条件的执行 | 与标准配置相同 |
| `long.yaml` | `long` | 8 小时 | 否 | 第 370 分钟为 Scheduler，第 390 分钟为 Operator，第 400 分钟为 Admin，第 410 分钟为 PostgreSQL |

将文件中的 `profile` 值传给 `--profile`。预检会检查 Docker 配置的资源上限。冒烟测试至少需要 6 个 CPU 和 8 GiB 内存，标准测试和长时间测试至少需要 10 个 CPU 和 8 GiB 内存。标准测试还要求 Git 工作区干净。

随仓库提供的配置在四个租户中共创建 1,200 个 ScheduledJob。其中 360 个用 cron 调度，其余 840 个手动触发，包括 120 个 webhook 用例。用例涵盖数据处理、SQL、HTTP、运维检查和预期失败场景。这里测量的对象是 ScheduledJob。函数和工作流的执行方式见[函数和工作流指南](tasks/functions-and-workflows.md)。

保存本次运行生成的 `tenant-ids.json`。准备、执行和验证阶段都使用其中的租户 ULID 定位同一批工作负载。使用新的运行 ID 会生成不同的租户和声明标识。

静态标准配置每十分钟调度一次 cron 作业，冒烟和长时间测试每小时调度一次。动态标准配置依据 Prometheus 指标调整速率。若转发地址与默认的 `http://localhost:9090` 不同，请设置 `--prometheus-url`。Prometheus 不可用时，工具会记录警告并沿用上一次的速率设置。分析动态测试结果前请检查这些警告。

## 开始前

按[本地开发](local-deployment.md)的步骤安装当前源码，复用 `orbitjob-dev` kind 集群。在整个运行期间专门使用这套安装：独立的工作负载命名空间不能阻止 Operator 重启或数据库故障影响同一安装的其他使用者。负载工具要求使用仓库本地部署的 PostgreSQL：Deployment 名为 `orbitjob-postgres`，数据库为 `orbitjob`，用户为 `postgres`，且 Pod 内可以运行 `psql`。准备环境、重置数据和注入故障都依赖此部署方式。

准备好集群管理员权限和安装时生成的初始化 API 密钥。准备程序会扩展 Operator 的命名空间映射，并直接在集群中部署测试资源。请按下文授权 Admin API 在测试命名空间中创建运行请求。常规租户应按[工作区管理](accounts.md)和 Chart 的命名空间映射配置。

安装 Docker、kind、kubectl、Helm 4、Go 1.27.4 或更高版本、curl、Git、OpenSSL 和 Bash。测试期间主机须保持唤醒。在 macOS 上，测试引擎通过 `caffeinate -i -s` 在进程运行期间阻止休眠，标准配置的预检还要求接入交流电源。其他平台请自行配置防止休眠。休眠会推迟调度，使延迟测量失效。动态调速和故障恢复也可能让实际运行时间超过虚拟调度时长。

以下命令均在所选源码仓库的根目录执行。整个过程使用同一套配置和运行标识：

```bash
export CONFIG=test/load/config/smoke.yaml
export PROFILE=smoke
export RUN_ID="smoke-$(date -u +%Y%m%dT%H%M%SZ)"
export ORBITJOB_NAMESPACE=orbitjob-system
export ORBITJOB_DB_NAMESPACE=orbitjob
export ORBITJOB_API_URL=http://localhost:18080
kubectl config current-context
```

执行修改集群的命令前，请确认当前上下文指向专用安装。每次执行都使用新的 `RUN_ID`。下文以冒烟测试为例，正式验收请选择 `standard` 和 `test/load/config/standard.yaml`。`test/load/runs/` 中包含明文测试密钥，请私下保存这些文件，勿将其写入报告或公开日志。

## 1. 预检并生成测试定义

```bash
go run ./scripts/loadtest preflight --config "$CONFIG" \
  --images test/load/config/images.lock.yaml --profile "$PROFILE" --check-only
go run ./scripts/loadtest generate --config "$CONFIG" \
  --images test/load/config/images.lock.yaml --profile "$PROFILE" --run-id "$RUN_ID"
```

预检会核对本机工具、Docker 资源、负载配置和镜像摘要锁定文件。对于静态验收配置，还会估算调度计划能否达到最低执行次数。预检只校验锁定文件本身，继续前请另行确认节点可以拉取其中的镜像。

生成完成后，请查看 `test/load/runs/$RUN_ID/generated/definitions.json` 和分类汇总。用于探测恢复情况的作业单独生成，不计入负载规模和验收所需的最低执行次数。

## 2. 部署共享测试资源并配置访问

使用默认命名空间时，通过 Make 目标部署测试所需的基础设施：

```bash
make loadtest-prepare
kubectl rollout status -n orbitjob-load deployment/load-fixture --timeout=5m
kubectl rollout status -n orbitjob-load deployment/load-postgres --timeout=5m
```

该目标会创建共享的负载和任务命名空间，配置运维操作所需的 RBAC，并部署 HTTP/TLS 测试服务和独立的测试用 PostgreSQL。各次运行的租户在后续步骤中创建。若控制平面使用自定义命名空间，请用 `scripts/render-local-manifest.sh load-operations "$ORBITJOB_NAMESPACE"` 生成对应的运维 RBAC，勿直接应用默认绑定。后面的 Go 准备命令也会按该命名空间生成配置并部署基础设施。

如果两次运行之间更改了测试服务代码或为其生成的证书，请在下一次运行前重启 `deployment/load-fixture` 并等待就绪。更新 ConfigMap 或 Secret 不会重启现有 Pod。测试期间须保持服务持续运行，因为计数器、去重集合和只追加事件日志均保存在进程内存中。验证程序依据这个单副本服务的启动标识和日志序号检查记录是否连续。

另开三个终端，每个终端分别运行一条端口转发命令。三个终端都要使用专用集群的 kubeconfig。如果使用私有 kubeconfig，请在每个终端中设置它的绝对路径。命令使用本地开发上下文 `kind-orbitjob-dev`、控制平面命名空间 `orbitjob-system`、测试服务命名空间 `orbitjob-load` 和数据库命名空间 `orbitjob`。实际值如有不同，请替换为在原终端核实的上下文和命名空间。保持三个端口转发运行。

```bash
kubectl --context kind-orbitjob-dev -n orbitjob-system port-forward svc/orbitjob-admin-api 18080:8080
```

```bash
kubectl --context kind-orbitjob-dev -n orbitjob-load port-forward svc/load-fixture 18081:8080
```

```bash
kubectl --context kind-orbitjob-dev -n orbitjob port-forward deployment/orbitjob-postgres 15432:5432
```

确认各端口均已成功绑定。如果端口被其他进程占用，请先停止后续操作。确认 `http://localhost:18080/healthz` 和 `http://localhost:18081/ledger` 均返回 HTTP 200。此处仅检查测试前提，作业执行结果需在后续步骤验证。

回到已设置运行 ID、命名空间和 API 地址的原终端，在仓库根目录加载凭据。后续命令均在此终端运行：

```bash
export ORBITJOB_API_KEY="$(kubectl get secret bootstrap-api-key \
  -n "$ORBITJOB_NAMESPACE" -o jsonpath='{.data.api-key}' | base64 -d)"
ORBITJOB_DSN="$(kubectl get secret orbitjob-database \
  -n "$ORBITJOB_NAMESPACE" -o jsonpath='{.data.admin-dsn}' | base64 -d)"
export ORBITJOB_DSN="${ORBITJOB_DSN/orbitjob-postgres.${ORBITJOB_DB_NAMESPACE}.svc:5432/127.0.0.1:15432}"
```

上述地址替换适用于本地安装的 DSN。如果自定义了数据库地址，请私下核对实际值。验证程序使用 admin 数据库账号，在事务内设置当前租户，读取指定修订版本的执行记录。初始化使用的数据库所有者账号不能代替该读取账号。

使用动态标准配置时，请先安装并检查[监控组件](operations/monitoring.md)，并保持 Prometheus 在 9090 端口的转发。静态配置不读取 Prometheus 反馈。

## 3. 准备本次运行

```bash
go run ./scripts/loadtest prepare --config "$CONFIG" --profile "$PROFILE" \
  --run-id "$RUN_ID" --api-url "$ORBITJOB_API_URL"
```

等待准备完成后再执行测试。工具会为每个已保存的租户创建一个 `orbitjob-tasks-<tenant-id>` 命名空间，扩展 `OPERATOR_NAMESPACE_TENANTS`，并在映射变化时重启 Operator。工具还会等待各 ScheduledJob 的修订版本生效，并将版本信息与触发和验证所需的测试密钥一并保存。

如果在执行前中断准备，可使用相同的运行 ID 重试，沿用仍有效的密钥和未改变的修订版本。执行开始后，重新测试需要新的运行 ID。请保留生成的 Operator Role。Operator 需要对 Pod 的 `patch` 权限，才能在终止记录持久化后释放 finalizer。

### 授予发布测试运行请求的权限

测试命名空间是在 Chart 安装后创建的。请仅在工具创建的这些命名空间中，授予 Admin API 发布测试用运行 CR 所需的权限：

```bash
for namespace in $(kubectl get namespace \
    -l orbitjob.io/managed-by=orbitjob-loadtest \
    -o jsonpath='{.items[*].metadata.name}'); do
  kubectl apply -n "$namespace" -f - <<MANIFEST
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: orbitjob-admin-api
rules:
  - apiGroups: ["workloads.orbitjob.io"]
    resources: ["jobruns", "workflowruns"]
    verbs: ["create", "get", "patch"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: orbitjob-admin-api
roleRef: {apiGroup: rbac.authorization.k8s.io, kind: Role, name: orbitjob-admin-api}
subjects:
  - kind: ServiceAccount
    name: orbitjob-admin-api
    namespace: ${ORBITJOB_NAMESPACE}
MANIFEST
done
```

缺少上述授权时，即使 API 已收到手动触发请求，也可能无法创建对应的运行资源。该循环按归属标签筛选测试命名空间。常规安装的命名空间变更应通过经过审查的 Helm values 配置。

## 4. 执行测试

```bash
go run ./scripts/loadtest run --config "$CONFIG" --profile "$PROFILE" \
  --run-id "$RUN_ID" --api-url "$ORBITJOB_API_URL" \
  --fixture-url http://localhost:18081
```

故障恢复使用先前导出的 `ORBITJOB_DSN`。动态调速还使用 `--prometheus-url`。在动态配置下，显式启用 `--tune-deployments` 会修改 Admin API 控制触发速率的环境变量并重启组件。启用前请查看 `--dry-run-tuning` 的输出。

工具记录源码提交、工作区是否有改动、配置哈希以及每个已受理的手动触发请求的标识。即便 HTTP 返回 200 或 201，也只有在响应中取得完整标识后才计为受理。验证程序用这些回执将请求与 Run 对应。对于取消场景，工具会另发 API 请求，并在随后检查执行终态。

故障注入与调速共用虚拟阶段时钟。注入器会在限定时间内执行恢复，再写入最终统计。PostgreSQL 故障测试跟踪一个属于本次测试、在故障发生时已在执行的探测作业，并在稍后检查新作业的执行情况。验证 Scheduler 恢复需要实际的 SLI/SLO 评估记录。验证 Admin 和 Operator 恢复时，还须核对独立探测作业的具体来源、修订版本、执行台账、Kubernetes 对象和事件日志记录的实际效果。组件就绪本身不足以确认业务恢复。四类故障均不覆盖租约丢失或任意网络分区。

中断运行时只会保留截至中断时的证据。清理或再次测试前，请检查组件的实际状态及故障恢复记录。请使用新的运行 ID，保留已中断运行的记录。

## 5. 等待执行结束并验证

调度结束时，最后受理的作业可能仍在执行。查询本次运行已写入执行台账的状态：

```bash
go run ./scripts/loadtest settle --run-id "$RUN_ID"
```

`settle` 每次查询并返回当时尚未进入终态的 Run 数量。等待完成期间可重复执行。如果查询失败，或有租户查不到相应记录，该次计数为未知。即便计数为零，仍需尽快执行验证，检查未写入台账的运行，并单独核对 cron 调度产生的执行。

使用原配置运行验证程序：

```bash
go run ./scripts/loadtest verify --run-id "$RUN_ID" --config "$CONFIG" \
  --api-url "$ORBITJOB_API_URL" --fixture-url http://localhost:18081
```

验证程序先检查各项输入是否属于同一次运行，然后将每份已受理的手动触发回执与唯一一条手动执行台账记录及原始 JobRun 对应，并按场景核对实际终态。检查项还包括同一运行是否有多次成功的 Attempt、是否重复产生执行效果、终态是否回退，以及租户是否隔离。验证完成前，请保留租户映射、Kubernetes 资源和测试服务的事件日志。

测试服务的事件日志和去重集合相互独立。验证需要启动标识一致、相应区间内的日志序号连续。若服务重启，日志丢失后便无法据此判断是否出现重复效果。故障检查点用于确认注入、恢复、就绪、提交和观测都对应同一次运行、同一次故障和同一个探测作业。独立采集的数据库时钟样本用于确定时间误差范围。证据缺失或来源不受支持时，验证无法判定为通过。

## 6. 查看并保存结果

```bash
go run ./scripts/loadtest report --run-id "$RUN_ID"
```

命令将 `report.md` 和 `checksums.txt` 写到 `result.json`、`run-record.json`、`run-stats.json` 所在目录。若结果文件缺少标识，或标识损坏、相互不一致，命令会报错。非验收测试的报告首行为 `NON-STANDARD RUN - NOT A RELEASE QUALIFICATION`。

| 结论 | 含义 |
|---|---|
| `PASS` | 本次记录范围内的必查项均通过。冒烟和长时间测试仍不用于发布验收。 |
| `FAIL` | 正确性或恢复检查失败，或验收测试中符合条件的执行次数未达到下限。 |
| `INCONCLUSIVE` | 证据不全、负载被拒绝或跳过、执行中断、仍有运行未结束、覆盖不足或恢复观测方式不受支持，因而无法得出所需结论。 |

负载验收还要求每个创建的定义都有实际运行记录，并且至少有 10,000 次执行到达终态、符合计数条件且具备相应的 CR 证据。冒烟测试允许部分测试定义未被触发；但如果缺少执行尝试、状态转换、租户探测或事件日志记录，仍无法得出完整结论。

查看统计总数时请一并核对各场景的结果。除手动触发外，调度也会产生 Run；预期失败的作业应进入 `Failed`。结论仅适用于本次记录的源码和配置。

用例包括 JSON 哈希计算、有效及无效 SQL、DNS、令牌缺失、HTTP 分页与下载、webhook、重试、超时、TLS 握手，以及显式失败和取消。生成的工作负载 Pod 会禁用 ServiceAccount 令牌投射。HTTPS 测试服务使用生成的自签名证书，客户端使用 `--insecure`，因此这些用例只检查握手，不检查证书链。报告结果时应说明这些限制。

## 快捷命令

快捷脚本还要求安装 netcat（`nc`），并支持 `-z` 端口探测选项。

`scripts/loadtest-ci.sh smoke` 或 `standard` 会自动部署本地测试资源、转发端口、重置状态、生成并准备负载、授予触发权限、执行、等待结束、验证并生成报告。脚本在测试开始前会重置所有已确认属于负载工具的旧测试租户，因此请先保存所需记录，并仅在专用安装中使用。脚本只接受上述两种配置，不支持任意配置文件变体。等待结束时，它每隔 15 秒采样一次，最多采样 60 次。等待期满仍会执行独立验证，等待状态未知不会计为成功。

`make loadtest-smoke` 和 `make loadtest-long` 仅执行预检。`make loadtest-full` 完成标准配置预检和测试定义生成后，需人工审查，不会启动四小时的验收测试。

## 重置和清理

保存报告及仍需保留的私有证据。以下命令会重置选定安装中所有属于负载工具的测试租户和命名空间。请先核对上下文，确认没有其他运行正在使用这套安装：

```bash
go run ./scripts/loadtest reset --confirm
```

重置命令按标签查找并删除负载命名空间，等待其中的工作负载停止后，再通过事务清除属于测试的数据库状态。只有 slug 以 `load-` 开头且元数据带有 `orbitjob.io/managed-by=orbitjob-loadtest` 标记的租户才能清理。缺少标记的旧测试数据须人工核对。若删除命名空间或执行 SQL 失败，重置会停止。请保留证据 finalizer，排查失败原因。

重置会保留共享测试资源、监控和本地结果文件。已删除命名空间对应的 Operator 映射仍在，但该命名空间中已无工作负载可处理。下一次运行会添加该次保存的租户。此行为只适用于测试环境，与生产环境通过 Helm values 维护映射的流程不同。

确认无需再保留某一次运行的本地文件后，可执行：

```bash
go run ./scripts/loadtest clean --run-id "$RUN_ID" --confirm
```

`clean` 只删除指定运行的目录。请只停止为本次运行启动的端口转发。核对归属并保存所需的执行证据后，单独清理共享测试资源。保留共享的 `orbitjob-dev` 集群，供后续本地任务使用。
