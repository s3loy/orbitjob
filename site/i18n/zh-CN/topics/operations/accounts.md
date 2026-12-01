# Console 账户与工作区访问

如果已有账户，请打开安装环境运维人员提供的 Console 地址，并[登录并选择工作区](#sign-in-and-choose-a-workspace)。安装实例管理员可以为您[创建账户](#create-an-account)，随后工作区管理员可以[为该账户授予访问权限](#invite-and-manage-members)。OrbitJob 使用个人用户名和密码。脚本通过 `Authorization: Bearer <key>` 中带名称的 API 密钥独立进行认证。每个个人账户都有独立、稳定的用户 ID。

包括引导密钥在内的 API 密钥均不能用于登录 Console。目前不提供 OIDC、通行密钥、电子邮件投递及多因素认证。

## 登录并选择工作区

1. 打开安装环境可信的 `/console/` 地址，输入用户名和密码，选择 **Sign in**。
2. 在 **Account** 中选择活动工作区，再选择 **Open workspace**。选择器显示各工作区的显示名称及 slug；如果两个工作区同名，通过 slug 区分。如果已有账户但没有活动工作区，将用户名提供给所需工作区的管理员。

默认情况下，登录会创建浏览器会话 Cookie，其服务器端绝对有效期为八小时。选择 **Stay signed in on this device** 可使用持久 Cookie，其服务器端绝对有效期为七天。请求及轮询不会延长这两种有效期。到期后需重新登录。浏览器会话恢复功能可能保留会话 Cookie；在共享设备上请明确执行退出登录。

如果从工作负载或监控页面打开 **Account**，选择 **Return to previous page** 可在同一工作区及会话中继续原操作。每次工作负载请求均需要当前有效的成员资格及生效的策略授权。安装实例管理员身份允许管理全局账户及工作区元数据，但不会自动授予工作负载访问权限。创建工作区时，创建者取得明确的所有者成员资格，但执行仍需要安装环境中的命名空间映射及 Kubernetes RBAC。执行工作负载前应由安装环境运维人员完成这些配置。

浏览器在 `sessionStorage` 中保存非秘密的已选工作区 ID 及尚未确认的 **Execution controls** 变更。保留的变更按已认证主体、工作区及来源限定，使同一账户重新连接后仍可审核。退出登录、收到 401、身份变更或工作区变更时，内存中受保护的查询和操作状态会清除。403 表示操作被拒绝，并不能据此确定会话到期。工作负载请求被拒绝后，Console 会重新检查工作区成员资格。如果已选工作区的访问权限被撤销，Console 会清除旧工作区绑定并返回 **Account**。用户仍处于登录状态，应先选择可用工作区再打开其记录。重新加载账户页面可检查访问权限是否恢复。

Job、Workflow 及 Function 的编写草稿保留在当前浏览器标签页中，并限定于已登录会话及工作区，包括从 Workflow 任务起草的 Job。重新加载标签页或返回同一工作区即可继续编辑。退出登录或丢失会话会清除草稿。如果在结束会话后仍需使用未完成内容，请先导出。已接受的定义保存及 Function 创建会保留操作主体和请求身份，以便后续核对。

## 检查指定权限

在 **Account** 中展开 **Workspace access and environment**，确认活动工作区及自己的角色。在 **Check a permission** 中输入下一项操作的准确 Action 和资源 ARN，选择 **Check policy grant**。结果标明所检查的 Action 和资源。如果变更任一输入，应重新提交检查以获取新值对应的判定结果。

如果工作负载的资源 ARN 指向您所属的另一个工作区，检查器会在提交请求前识别该工作区。选择列明名称的 **Switch to**。检查器保留 Action 和资源字段，以便在该工作区中选择 **Check policy grant**。如果您的账户不是所引用工作区的成员，检查器无法打开该工作区。

策略授权描述对指定目标的访问权限。打开共享的 Job 或 Run 时，安装环境服务仍会检查相应操作的权限。

如果 Job 的 **Execution controls** 显示 **Check change permission**，选择该项可打开权限检查，并填入服务器为该修订版本报告的 Action 及资源。选择 **Check policy grant**，使用自己的账户进行评估。显示判定结果后，选择 **Copy permission check**，复制工作区 ID、Action、资源及判定结果。请求工作区管理员审查权限时，请同时提供这些信息及自己的用户名。使用 **Return to previous page** 返回该 Job。

## 共享浏览器交接前完成编写工作

当前浏览器标签页存在本地编写草稿时，**Account → Sign out** 会在清除草稿前要求确认。如果原编辑器仍属于当前工作区及会话，选择 **Keep editing** 可返回原编辑器。如果对话框提供 **Stay signed in**，请在原工作区重新打开编辑器。保存或导出需要保留的内容，随后在下一位用户需要使用浏览器时选择 **Discard drafts and sign out**。下一账户独立登录并创建自己的草稿。重新登录会创建新的会话及其独立的本地草稿。

## 查看并结束浏览器会话

在 **Account** 中展开 **Signed-in sessions**，查看每个会话以 UTC 表示的登录及到期时间。对于另一台工作站的会话，核对其登录时间并选择 **Sign out session**。在确认对话框中再次核对时间，选择 **Confirm sign out**。该会话从列表消失，当前浏览器保持登录。要结束当前会话，请使用 **Sign out this browser**。安装环境确认退出后，同一浏览器会话中其他打开的 Console 标签页会重新检查当前登录状态，并清除先前会话的私有记录。如果安装环境无法在此次检查中确认登录状态，这些标签页会清除旧记录并提供恢复会话的操作。其他标签页成功登录并变更账户时，已经登录的标签页会在显示受保护记录前重新检查当前浏览器账户。账户变更后，再次使用 **Check policy grant** 获取当前身份对应的判定结果。独立浏览器会话不受影响。离开共享设备前应退出登录，即使未选择记住登录选项。

## 邀请和管理成员

打开当前工作区的 **Administration → Accounts**。如需管理其他工作区，打开 **Administration → Workspaces** 并在其对应行选择 **Manage
members**。此操作打开该工作区的成员列表，不会切换当前工作区域。刷新成员页面会保留标题所显示的工作区。这两种操作均需要在目标工作区中具有管理员成员资格。

读取工作区成员列表或安装账户列表，以及变更访问权限，均要求在此前 15 分钟内完成密码认证。在 **Confirm your password** 中输入密码并选择 **Confirm password**。若取消操作，可在 Accounts 面板选择 **Confirm password** 重新打开对话框。要求密码确认的已打开列表会自动重新加载。如果正在编辑成员访问权限，请检查保留的选择，再次选择 **Save access** 以应用。其他写入操作同样需要明确重试。通过浏览器会话写入 API 密钥、策略及资源组时也需要密码确认。每次请求都会重新检查当前账户、成员资格和策略状态，因此撤销访问权限及角色变更会影响后续请求。

添加成员时，在 **What will they do?** 中选择访问范围，输入已有账户的用户名并选择 **Add member**。账户持有者无需重新登录即可使用该工作区。如果账户已属于此工作区，请使用其所在行的 **Change access** 或 **Enable member**。

使用工作区成员表上方的 **Find member**，按登录用户名或显示名称筛选成员。两名成员同名时，请在打开成员访问权限前比较显示名称下方的登录用户名。选择 **Clear search** 可再次显示该工作区的完整成员列表。

| 工作区访问权限 | 允许的操作 |
|---|---|
| Review runs | 查看 Job、Workflow、其 Run 及记录的结果。 |
| Run workloads | 审查、启动及取消 Job 和 Workflow 的 Run，并读取执行日志。 |
| Build workloads | 执行工作负载，并创建、编辑及恢复 Job 和 Workflow 定义草稿。 |
| Manage members | 编写工作负载并管理工作区成员资格。 |

当成员需要不同操作、更狭窄的资源范围或其他资源权限时，选择 **Custom policies**。自定义访问要求一个工作区角色及一项或多项显式策略。授权委派会检查工作区管理员的有效权限，包括 Deny 语句及权限边界。对于受资源组范围限制的 Check 授权，遵循[资源组交接](tasks/manage-access.md#hand-off-a-resource-groups-checks)。初始管理员及各工作区创建者在其工作区具有明确的 `ConsoleOwnerAccess` 授权。已有授权和邀请保留其原有访问权限。

降低工作区管理员的角色或禁用其成员资格前，请确认另一个账户能够管理该工作区。遵循[交接工作区管理权限](tasks/manage-access.md#hand-off-workspace-administration)。

通过邀请加入时，选择 **Invite by link** 并选择访问权限；可输入用户名以限制只有该用户名能够接受邀请。选择 **Create invitation**。复制一次性的 **Invitation link** 并私下交付。链接在 24 小时后到期，并且仅适用于其记录的工作区。新用户通过该链接创建账户。已有用户选择 **I already have an account**，登录并使用该账户的有效会话接受邀请。对于限定用户名的邀请，用户名必须匹配。邀请不会替换已有密码。已过期、已使用或不匹配的链接会被拒绝。

在成员表中选择 **Change access**，替换工作区角色及策略。检查新访问权限后选择 **Save access**。已有策略边界继续适用。选择 **Disable member**，从下一次请求起撤销工作区访问权限。恢复时，选择 **Enable member**，并审核已保存的角色、分配的策略及边界。如果成员需要不同授权，请取消操作，并在成员资格保持禁用时使用 **Change access**。确认已保存授权后，选择 **Enable member and restore access**，并验证同一成员行的 **Active** 状态。如果授权在审核后发生变更，请关闭并刷新，再启用该成员。

展开 **Installation accounts** 管理账户状态及安装实例管理员权限。停用账户时，找到对应用户名，选择 **Disable account**，检查其在整个安装环境内的影响范围，再选择 **Disable account and revoke sessions**。验证账户行显示 **Disabled**。确认操作会撤销现有会话并禁止在所有工作区中进行新的登录，但会保留成员资格。禁用安装账户可能导致工作区中唯一能够登录的管理员无法访问。**Enable account** 允许账户持有者再次登录，其成员资格中记录的访问权限保持不变。如果 Console 无法确认结果，请在重试前选择 **Close
and check status**。最后一位活动的安装实例管理员不能被禁用或降级。

### 替换权限边界

使用已登录的工作区管理员会话，并按[授予 Job 编写权限](#grant-job-authoring-access)说明确认密码。使用 `GET /api/v1/auth/members?tenant_id=WORKSPACE_ID` 查找成员，并检查当前策略及边界。使用 `PATCH /api/v1/auth/members/USER_ID`，将 `tenant_id` 和 `boundary_policy_id` 分别设置为工作区 ID 和替代策略 ID。服务端会检查您的权限是否允许变更后的授权。省略 `role` 和 `policy_ids` 时，将保留已有角色和策略分配。

### 授予作业编写权限

需要在整个工作区内编写时，在添加账户时选择 **Build workloads**。对于现有成员，使用 **Change access → Build
workloads → Save access**。该操作会替换成员当前角色及策略。

如果需要仅为一个 Job 添加编写权限并保留其他授权，请遵循下方限定范围的流程。使用具有有效管理员成员资格且可以委派变更后权限的账户。

1. 在 **Administration → Policies** 中选择目标工作区，没有适用策略时创建一个。
   创建策略需要 `policy:Create`。选择 **Advanced JSON**，填写以下文档，
   授予编写指定作业定义所需的权限。将 `EXECUTION_NAMESPACE` 替换为已映射的
   执行命名空间，将 `JOB_NAME` 替换为约定的作业名称。

   ```json
   {
     "version": "1",
     "statement": [
       {
         "effect": "Allow",
         "action": ["job:Apply"],
         "resource": ["orbitjob:self:*:job/EXECUTION_NAMESPACE/JOB_NAME"]
       }
     ]
   }
   ```

   记录策略 ID。如果该作者需要在工作区映射的各命名空间内编写作业，且已获批该
   范围的权限，使用 `orbitjob:self:*:job/*`。资源模式见
   [访问策略参考](reference/access-policies.md)。
2. 在已安装 Console 的源地址上，使用已登录管理员的会话 Cookie 调用以下
   API，省略 `Authorization` 请求头。读取成员列表前，先调用
   `GET /api/v1/auth/session`，检查 `recent_auth_until`。如果已经到期，向
   `POST /api/v1/auth/reauth` 发送 `{"password":"YOUR_PASSWORD"}`。
   此请求和后续写入都要求设置 `Content-Type: application/json`，使用与配置
   完全匹配的 `Origin`，并在 `X-CSRF-Token` 中提供当前会话的 `csrf_token`。
   确认后，使用返回的 CSRF 令牌和新的密码确认到期时间。
3. 调用 `GET /api/v1/auth/members?tenant_id=WORKSPACE_ID`。按 `user.id`
   确认目标成员，记录当前 `policy_ids`、角色、状态和权限边界。成员未设置
   权限边界时，请由未设置权限边界的授权管理员执行，以保留这一状态。若授权
   中没有权限边界，系统会继承管理员的权限边界。
4. 向 `PATCH /api/v1/auth/members/USER_ID` 发送以下请求体前，再次核对
   密码确认的有效期。如果已经到期，或 API 返回 HTTP 403 和
   `recent_auth_required`，按第 2 步再次确认密码，重新读取成员权限后再提交更改。

   ```json
   {
     "tenant_id": "WORKSPACE_ID",
     "policy_ids": ["EXISTING_POLICY_ID", "JOB_AUTHOR_POLICY_ID"]
   }
   ```

   发送请求前立即检查该成员当前策略列表。与其他正在更新该成员的管理员协调变更。每个当前策略 ID 都应包含一次，并加入编写者策略 ID。`policy_ids` 会替换整个列表。根据上述边界规则，省略 `role`、`status` 和 `boundary_policy_id` 以保留成员当前值。Console 中 **Change access** 会按照您确认的选择替换角色和策略列表。
5. 收到 HTTP 204 后，再次列举成员以核对策略 ID、角色、状态和边界。请编写者打开同一工作区，通过[首个 Job 教程](tutorials/first-job.md#create-a-job-as-an-author)检查目标定义。如果操作被拒绝，应先检查委派权限、显式 Deny 及成员的边界，再变更授权。

## 创建账户

使用安装实例管理员账户，并在此前 15 分钟内完成密码确认。

1. 打开 **Administration → Accounts**，选择 **Create account**。输入用户名及可选的显示名称，再选择 **Create account**。
2. 将用户名和密码设置链接私下发送给账户持有者。链接仅能使用一次，并在一小时后到期。
3. 请持有者打开链接、设置密码并在相同 Console 地址登录。在账户列表中确认 **Password set**。访问工作负载前，还需单独分配工作区成员资格。

如果持有者设置密码前链接已丢失，打开 **Installation
accounts**，找到标记为 **Password setup pending** 的账户行。选择 **Create
new password setup link**，并私下交付。这会使先前链接失效。如果接收者打开先前链接，Console 会提示其向发送者请求新链接。持有者设置密码后，重新打开账户列表并验证 **Password set**。在较早的安装环境中，Console 可能显示 **Password setup status unavailable**。

新账户没有安装实例管理员权限或工作区权限。如需使某个工作区可用，由其管理员完成[成员分配](#invite-and-manage-members)。同一用户名及密码适用于分配给该账户的所有工作区。

## 更改或重置密码

在 **Account → Change password** 中提供当前密码和新密码，选择
**Change password and sign out**。成功后撤销该账户的全部会话，包括当前
浏览器会话。随后重新登录。

在登录页选择 **Forgot password?**。如果安装环境提供了联系方式，可使用 **Contact account support**；否则，请向管理安装环境的团队寻求帮助。**Copy request details** 包含 Console 地址及登录页已填写的用户名（如有）。收到重置链接后，在浏览器中打开，或粘贴至 **Use a reset
link**。设置新密码并重新登录。

安装环境运维人员可以将 Helm 的 `adminapi.console.recoveryContact`（或 Helm 以外的 `CONSOLE_RECOVERY_CONTACT`）设置为公开 HTTPS 支持页面或单个 `mailto:` 地址。Console 在退出登录后的密码恢复页面展示该联系方式。联系方式指向由运维人员管理的请求者身份验证及重置链接签发流程。

安装实例管理员确认自己的密码后，可从 **Administration → Accounts → Installation accounts** 中对应账户的行选择 **Reset password**。替换尚未使用的设置链接时，遵循[创建账户](#create-an-account)。链接出现时复制并私下交付账户持有者。每条链接仅能使用一次，并在一小时后到期。签发另一条链接会使该账户先前的未使用链接失效。持有者重置密码时，OrbitJob 撤销其全部会话。

## 创建首个管理员

使用尚未认领的数据库安装时，Helm 会[初始化 `admin` 账户](#fresh-helm-installation)。升级后，已有账户继续有效。丢失密码后如需重新获得管理员访问权限，参阅[管理员恢复](#recover-installation-administration)。账户功能需要匹配的 Admin 镜像及迁移 `0027_personal_accounts.up.sql`。直接创建账户及分配成员资格需要迁移 `0030_direct_account_access.up.sql` 及匹配的 Admin 镜像。[成员访问历史](tasks/manage-access.md#review-a-members-access-history)需要迁移 `0031_workspace_member_access_history.up.sql` 及匹配的 Admin 镜像。

### 全新 Helm 安装

Helm 创建 Console 账户 `admin`，生成密码，并授予其 Default 工作区所有权。使用执行 `helm install` 时选择的同一 Kubernetes 上下文。Helm 输出发行命名空间、Console URL、回环访问配置下的端口转发命令及 **First sign-in** 步骤。可使用安装命令中的发行名称和命名空间，通过 `helm get notes` 再次获取说明：

```sh
helm get notes "$RELEASE_NAME" --kube-context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE"
```

1. 打开输出的 Console URL。对于回环访问，在单独终端中保持输出的 `kubectl port-forward` 命令运行。
2. 在私有终端中执行输出的 `kubectl get secret` 命令读取密码，并以 `admin` 登录。该命令使用实际发行命名空间，仅读取 `orbitjob-initial-admin` 的 `password` 字段。安装人员需要具备读取此 Secret 的权限。
3. 使用 **Account → Change password**。使用新密码登录，然后执行输出的 `kubectl delete secret` 命令清理初始凭据。

以上步骤使用 Helm 和 kubectl。编辑或删除 Secret 不会变更账户密码。

Helm 升级及基于已认领数据库的安装均使用数据库中的已有账户。如果升级来源版本不支持个人账户，且 Console 显示 **Finish installation setup**，请遵循下方手动流程。

### 手动初始化

升级后仍未认领的安装环境或非 Helm 部署使用本流程。先完成数据库引导和迁移，并确保 Default 工作区处于活动状态。按照 [HTTPS 和本地开发](#https-and-local-development)配置准确的 Console 源。

使用 Helm 时，参阅发行说明中的 **Manual setup**。使用安装环境的 Kubernetes 上下文及能够定位 Admin Deployment 并在其 Pod 中执行命令的身份。对于手动 Kubernetes 部署，在私有终端中运行以下命令。`CONSOLE_ORIGIN` 为打开 Console 时使用的准确协议、主机及可选端口。`RELEASE_NAMESPACE` 为包含 Admin Deployment 的命名空间。Admin 容器的 `ADMIN_DSN` 必须使用 `orbitjob_admin` 数据库角色。

```sh
setup_file=$(mktemp) &&
  kubectl --context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" \
    exec deployment/orbitjob-admin-api -c admin-api -- /orbitjob-identity \
    -action setup -origin "$CONSOLE_ORIGIN" > "$setup_file" &&
  printf 'Private setup file: %s\n' "$setup_file"
```

在私有终端读取输出路径对应的 JSON 文件并打开其 `url` 值。设置链接在 15 分钟后到期。签发设置或恢复链接会使先前未使用的安装链接失效。使用后删除私有文件。

对于 Kubernetes 以外的部署，使用安装环境的私有 `ADMIN_DSN`、`-action setup` 及 `-origin` 运行匹配的 `orbitjob-identity` 二进制文件。恢复时使用 `-action recovery -username USERNAME`。其 `-expires-in` 选项接受大于零且不超过一小时的有效时长。

通过私密渠道将设置链接交给指定管理员。管理员在可信浏览器中打开链接，填写 **Username**，按需填写 **Display name**，在 **New password** 和 **Confirm password** 中输入同一密码，然后选择 **Create administrator account**。

用户名包含 3–64 个 ASCII 字母、数字、点、连字符或下划线，以字母或数字开头，
并规范化为小写。密码至少 15 个字符，最多 1,024 个 UTF-8 字节。本地常见密码
阻止列表中的密码和短重复模式会被拒绝。使用唯一密码。

设置过程在同一事务中消费一次性凭据、创建安装实例管理员，并授予其 Default 工作区的明确所有者成员资格。随后 Console 登录该账户。即使后续删除账户记录，安装环境仍保持已认领状态。设置不会自动重新开放。新账户需要由管理员创建用户名或签发工作区邀请。

Console 从地址栏移除链接片段，并将令牌保存在页面内存中。重新加载或选择
**Discard link** 会清除该副本。未使用的能力令牌在到期或被替换前仍然有效。

## 恢复安装管理权限

如果没有安装实例管理员能够登录，请打开 Helm 发行说明中的 **Administrator recovery**。使用能够在安装环境的 Admin Pod 中执行命令的身份。在 Console 中，**Forgot password? → Recover
installation access** 也说明如何查找发行说明及打开恢复链接。对于手动 Kubernetes 部署，使用[手动初始化](#manual-initialization)所述的相同上下文、命名空间及准确源。将 `ADMIN_USERNAME` 设置为待恢复的管理员用户名。

```sh
recovery_file=$(mktemp) &&
  kubectl --context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" \
    exec deployment/orbitjob-admin-api -c admin-api -- /orbitjob-identity \
    -action recovery -username "$ADMIN_USERNAME" -origin "$CONSOLE_ORIGIN" > "$recovery_file" &&
  printf 'Private recovery file: %s\n' "$recovery_file"
```

在 15 分钟内打开私有文件的 `url` 值。输入相同管理员用户名，设置密码后选择 **Recover administrator account**。

恢复要求安装环境已被认领且 Default 工作区处于活动状态。恢复可以重新激活现有账户、重置其密码及恢复其安装实例管理员身份，或创建替代账户。恢复会在 Default 中授予明确的所有者成员资格，并撤销已恢复账户的现有会话。在私有终端读取保存的文件，并在使用链接后删除文件。旧版 API 密钥不能证明个人账户所有权，也不能重新开放设置。

## HTTPS 与本地开发

生产使用 `__Host-orbitjob_session`，带有 `HttpOnly`、`Secure`、
`SameSite=Strict`、`Path=/`，且不设置 `Domain`。PostgreSQL 存储会话秘密值
的哈希。独立 CSRF 令牌保存在页面内存中。通过 cookie 认证的写入要求 `Origin`
与允许的源地址精确匹配，并携带 `X-CSRF-Token`；登录和能力令牌提交也检查 Origin。
显式无效的 Bearer 请求头会失败，不回退到会话 cookie。

将 `CONSOLE_PUBLIC_ORIGIN` 或 Helm `adminapi.console.publicOrigin` 设置为
精确公开 HTTPS 源地址。省略时，Admin 要求 `https://` 加请求 Host。反向代理
必须保留公开 Host。转发请求头不选择可信源地址，也不放宽 cookie 安全。地址改变时
检查此设置，无需重新构建前端。

`CONSOLE_ALLOW_INSECURE_LOCALHOST` 默认为 `false`。显式 HTTP 开发使用
`true` 或 Helm `adminapi.console.allowInsecureLocalhost: true`，仅允许
`localhost`、`127.0.0.1` 和 `::1` 等回环主机。它使用不带 `Secure` 的
`orbitjob_session_local`。节点 IP 或公开 HTTP 地址不能通过此例外登录。
使用前端开发代理时，保持浏览器 Host 和 Origin 一致，并将 `publicOrigin`
留空或设为前端源地址。请参阅[前端开发](local-deployment.md#change-check-and-redeploy)。

HttpOnly cookie 仍对其持有者授权，同源脚本执行可以通过它执行操作。通过 HTTPS
提供 Console，保留其 CSP，并保护管理员设备。密码哈希使用 Argon2id，内存为
64 MiB、迭代三次、并行度为一。API key 继续使用独立的 bcrypt 校验和自动化策略。
