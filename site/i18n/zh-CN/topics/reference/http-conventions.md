# HTTP 客户端约定

从安装实例的 Admin API 地址获取 `/openapi.json`，即可查看该实例开放的操作，以及每项操作所需的参数和权限。[API 调用指南](../tasks/call-api.md)演示如何触发作业并查找对应的 Run。

## 标识符与 JSON 整数

将数字 ID 保留为精确十进制值。JavaScript `Number` 对超过 `9007199254740991`
的整数会丢失精度。将 ID 用于路径前，先使用无损解析器解码响应；将已经舍入的
数字转换为字符串无法恢复原值。Console 传输层将超出安全整数范围的值保留为十进制文本。
Python 的 JSON 整数也能保留这一精度。

声明为整数的请求字段要求 JSON 整数字面值，不能使用带引号的字符串。客户端
可以在内部保留精确十进制表示，并直接序列化为声明的 JSON 类型，无需经过浮点
数转换。比较值、资源版本和修订版本 ID 必须保持精确。

| 标识符 | 获取与使用方式 |
| --- | --- |
| 租户、策略、API key 和分组 ID | 管理响应中的不透明字符串；显示名称或 slug 不是 ID。 |
| Job 或 Workflow 定义 `id` | 已授权列表中的不可变修订版本数字 ID。编辑可能产生新的活动 ID。 |
| `source_uid` | 跨修订版本保持稳定的工作负载来源身份。 |
| 实例 `id` | 执行台账数字 ID，用于实例详情、Attempt、取消和实例日志。 |
| Function `id` | Function 数字身份，与其活动修订版本不同。 |
| Function 历史 `run_id` | 历史 UUID，用于 Function 调用详情和 Function 日志。 |
| Workflow 历史 `id` | 工作流台账数字 ID，与定义 ID 和子 Run ID 不同。 |
| `occurrence_key` | 回执关联身份；不是台账 ID 或 Function 历史 UUID。 |

对应台账行可见前，触发可能已经被接受。保留来源和触发身份，并在设定的时限内继续查询；
请参阅[触发并观察](../tasks/trigger-and-observe.md)。

## 过滤器与时间窗口

仅使用操作声明的参数。Job 和 Workflow 支持按名称及命名空间进行字面搜索；Function
支持名称及描述搜索。搜索不会将 SQL 通配字符解释为匹配模式。

实例和 Workflow 历史按台账创建时间筛选，包含 `created_from` 边界，不包含 `created_before` 边界。Function 历史使用调用触发时间。边界使用带时区的 RFC3339，
最多九位小数。起止时间相同或结束时间早于开始时间的窗口会被拒绝。历史按时间戳降序排序，时间相同
时按 ID 降序排序。

以下示例使用三个环境变量：`ORBITJOB_API_URL` 是不带末尾斜杠的安装实例 API 基础 URL，`ORBITJOB_TENANT_ID` 是目标租户的 ID，`ORBITJOB_API_KEY` 是具有该租户实例列表读取权限的已签发密钥。不要将密钥写入 shell 历史。查询值应进行 URL 编码；以下实例摘要请求展示了该用法。

```bash
curl --silent --show-error --fail-with-body --get \
  -H "Authorization: Bearer $ORBITJOB_API_KEY" \
  --data-urlencode "tenant_id=$ORBITJOB_TENANT_ID" \
  --data-urlencode 'phase=Succeeded' \
  --data-urlencode 'created_from=2026-11-01T00:00:00Z' \
  --data-urlencode 'created_before=2026-11-16T00:00:00Z' \
  "$ORBITJOB_API_URL/api/v1/instances/summary"
```

实例摘要使用不带分页边界的已授权列表过滤条件，并要求 `instance:List`。
它返回 `total` 和阶段计数，保留实例路由要求凭据不受分组限制的约束。

## 分页

对于使用偏移量分页的列表，从 `offset=0` 开始，将 `limit` 设为正整数，且不超过接口规定的上限（通常为 100）。多数列表响应在 `items` 中返回本页条目，不提供总数。将本页实际条目数加到偏移量上，即可请求下一页。当返回条目数少于请求数时停止。如果最后一页恰好满页，还需再请求一次，收到空页后停止。

工作区目录默认返回 20 项，并通过 `has_more` 表示是否还有可见的匹配结果，不披露全局总数。
日志归档使用自身游标和 `has_more` 协议；应跟随返回游标，不要使用偏移量分页规则。
并发写入可能改变偏移量对应的页面内容。使用稳定 ID 去重，并限定查询时间范围，以便重复进行
历史调查。

## 认证、错误与诊断

自动化使用 `Authorization: Bearer <issued-key>`。Console 使用个人会话 Cookie
及精确 Origin/CSRF 检查。显式 Authorization 请求头优先于 Cookie。账户管理
不能使用 API key；请遵循[账户与会话](../accounts.md)。

标准 Admin 错误封装包含 `error.code`、`error.message` 和可选的 `error.field`。
使用 HTTP 状态和机器可读代码，不要将自然语言消息解析为稳定契约。认证、授权、
校验、冲突、限流和服务不可用需要分别处理；请参阅
[调用 API](../tasks/call-api.md#handle-failures)。

凭据、能力令牌和敏感响应体不得进入共享请求日志。操作支持请求核对时，每次重试都必须保留
其原始标识、认证主体和范围。

### 响应头

| 响应头 | 客户端处理 |
| --- | --- |
| `X-Trace-ID` | 服务回显请求提供的追踪 ID，请求未提供时生成。排查问题时同时保留追踪 ID、响应状态和错误代码。 |
| `Retry-After` | 响应包含此头时，至少等待指定秒数再重试。限制重试次数或总时长，重放修改请求时保留其原始标识。 |
